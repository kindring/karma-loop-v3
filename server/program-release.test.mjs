import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { buildProgramBundle } from '../deploy/release-program.mjs'
import { createAppServer } from './index.mjs'
import { createStagingSupervisor } from './staging-supervisor.mjs'

const repoRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))

function getFreePort() {
  return new Promise((resolvePort, reject) => {
    const srv = createServer()
    srv.once('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address()
      srv.close(() => resolvePort(port))
    })
  })
}

test('AC-PVM-02: /api/program-releases isolates release token from backup token and rejects mismatched deps/schema', async () => {
  const root = mkdtempSync(join(tmpdir(), 'karma-pvm-guard-'))
  const backupToken = 'b'.repeat(40)
  const releaseToken = 'r'.repeat(40)
  const app = await createAppServer({
    dbPath: join(root, 'data', 'karma-loop.sqlite'),
    backupDir: join(root, 'backups'),
    programReleasesDir: join(root, 'program-releases'),
    backupIntervalMs: 0,
    backupApiToken: backupToken,
    releaseApiToken: releaseToken,
    imageVersion: 'v0.1.5',
  })
  const base = await app.listen({ host: '127.0.0.1', port: 0 })

  try {
    // Backup token must be rejected
    const badAuth = await fetch(`${base}/api/program-releases`, {
      headers: { Authorization: `Bearer ${backupToken}` },
    })
    assert.equal(badAuth.status, 401)

    // Release token lists builtin version
    const listRes = await fetch(`${base}/api/program-releases`, {
      headers: { Authorization: `Bearer ${releaseToken}` },
    })
    assert.equal(listRes.status, 200)
    const listData = (await listRes.json()).data
    assert.equal(listData.activeVersion, 'v0.1.5')
    assert.equal(listData.releases.length, 1)
    assert.equal(listData.releases[0].id, 'builtin')

    // Mismatched dependency hash must be rejected with 409
    const badDepsBundle = gzipSync(
      Buffer.from(
        JSON.stringify({
          format: 'karma-program-v1',
          version: 'v0.9.9',
          packageRuntimeHash: '0'.repeat(64),
          dbSchemaHash: listData.dbSchemaHash,
          files: [
            { path: 'dist/index.html', contentBase64: Buffer.from('<html></html>').toString('base64') },
            { path: 'server/index.mjs', contentBase64: Buffer.from('// stub').toString('base64') },
          ],
        }),
        'utf8',
      ),
    )
    const depRes = await fetch(`${base}/api/program-releases`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${releaseToken}`,
        'Content-Type': 'application/gzip',
        'X-Program-Version': 'v0.9.9',
      },
      body: badDepsBundle,
    })
    assert.equal(depRes.status, 409)
  } finally {
    await app.close()
    rmSync(root, { recursive: true, force: true })
  }
})

test('AC-PVM-01: supervisor switches actual running version on program upload & reverts cleanly to builtin', async () => {
  const root = mkdtempSync(join(tmpdir(), 'karma-pvm-sup-'))
  symlinkSync(join(repoRoot, 'node_modules'), join(root, 'node_modules'), 'junction')
  const runtimeDir = join(root, 'program-releases')
  const port = await getFreePort()
  const releaseToken = 'p'.repeat(40)

  const supervisor = createStagingSupervisor({
    runtimeDir,
    port,
    host: '127.0.0.1',
    pollIntervalMs: 100,
    healthTimeoutMs: 10_000,
    healthPollMs: 100,
    baseEnv: {
      ...process.env,
      KARMA_DATA_FILE: join(root, 'data', 'karma-loop.sqlite'),
      KARMA_BACKUP_DIR: join(root, 'backups'),
      KARMA_IMAGE_VERSION: 'v0.1.2',
      KARMA_RELEASE_API_TOKEN: releaseToken,
      KARMA_BACKUP_INTERVAL_MINUTES: '0',
    },
    logger: { info: () => {} },
  })

  try {
    await supervisor.start()
    const base = `http://127.0.0.1:${port}`

    const h0 = await (await fetch(`${base}/api/health`)).json()
    assert.equal(h0.data.imageVersion, 'v0.1.2')
    assert.equal(h0.data.stagingReleaseId, 'builtin')

    // Build real program bundle from current dist/ + server/ tagged v0.1.6
    const { gzBuffer } = buildProgramBundle({
      rootDir: repoRoot,
      version: 'v0.1.6',
      notes: '端到端版本切换测试',
    })

    const upRes = await fetch(`${base}/api/program-releases`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${releaseToken}`,
        'Content-Type': 'application/gzip',
        'X-Program-Version': 'v0.1.6',
        'X-Program-Notes-Base64': Buffer.from('端到端版本切换测试', 'utf8').toString('base64'),
        'X-Program-Activate': '1',
      },
      body: gzBuffer,
    })
    assert.equal(upRes.status, 201)
    const uploaded = (await upRes.json()).data.release

    await supervisor.reconcile()
    const h1 = await (await fetch(`${base}/api/health`)).json()
    assert.equal(h1.data.imageVersion, 'v0.1.6')
    assert.equal(h1.data.stagingReleaseId, uploaded.id)

    // Switch back to builtin base version
    const revRes = await fetch(`${base}/api/program-releases/builtin/activate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${releaseToken}`,
        'Content-Type': 'application/json',
      },
      body: '{}',
    })
    assert.equal(revRes.status, 200)

    await supervisor.reconcile()
    const h2 = await (await fetch(`${base}/api/health`)).json()
    assert.equal(h2.data.imageVersion, 'v0.1.2')
    assert.equal(h2.data.stagingReleaseId, 'builtin')
  } finally {
    await supervisor.stop()
    rmSync(root, { recursive: true, force: true })
  }
})
