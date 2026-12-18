import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { createUser, openDatabase } from './db.mjs'
import {
  computeCrashBackoffMs,
  createStagingSupervisor,
} from './staging-supervisor.mjs'

function getFreePort() {
  return new Promise((resolve, reject) => {
    const s = createServer()
    s.unref()
    s.on('error', reject)
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address()
      s.close(() => resolve(port))
    })
  })
}

function writeFakeServer(dir, { marker, failOnStart = false }) {
  mkdirSync(dir, { recursive: true })
  const code = failOnStart
    ? `console.error('intentional boot failure'); process.exit(1)\n`
    : `
import { createServer } from 'node:http'
const port = Number(process.env.PORT)
const releaseId = process.env.KARMA_STAGING_RELEASE_ID
const server = createServer((req, res) => {
  if (req.url === '/api/health') {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ code: 0, msg: 'ok', data: { status: 'ok', stagingReleaseId: releaseId, marker: ${JSON.stringify(marker)} } }))
    return
  }
  res.writeHead(200, { 'content-type': 'text/plain' })
  res.end(${JSON.stringify(marker)})
})
process.on('SIGTERM', () => server.close(() => process.exit(0)))
server.listen(port, '127.0.0.1')
`
  writeFileSync(join(dir, 'index.mjs'), code, 'utf8')
}

test('STG-FAST-004: crash backoff grows exponentially and caps at 30s', () => {
  assert.equal(computeCrashBackoffMs(1), 1000)
  assert.equal(computeCrashBackoffMs(2), 2000)
  assert.equal(computeCrashBackoffMs(3), 4000)
  assert.equal(computeCrashBackoffMs(4), 8000)
  assert.equal(computeCrashBackoffMs(10), 30000)
})

test('STG-FAST-004: supervisor switches on current.json marker and auto-rolls back when broken release fails to boot', async () => {
  const root = mkdtempSync(join(tmpdir(), 'karma-sup-test-'))
  const port = await getFreePort()
  const baseUrl = `http://127.0.0.1:${port}`

  const r1Server = join(root, 'releases', 'rel-1', 'server')
  const r2Server = join(root, 'releases', 'rel-2', 'server')
  const r3Broken = join(root, 'releases', 'rel-3-bad', 'server')
  writeFakeServer(r1Server, { marker: 'v1-good' })
  writeFakeServer(r2Server, { marker: 'v2-good' })
  writeFakeServer(r3Broken, { marker: 'v3-bad', failOnStart: true })

  writeFileSync(
    join(root, 'current.json'),
    JSON.stringify({ releaseId: 'rel-1', serverReleaseId: 'rel-1', serverRev: 1 }),
  )

  const supervisor = createStagingSupervisor({
    runtimeDir: root,
    port,
    host: '127.0.0.1',
    pollIntervalMs: 100,
    healthTimeoutMs: 2500,
    healthPollMs: 50,
    stopTimeoutMs: 2000,
    logger: { info: () => {}, error: () => {} },
  })

  try {
    await supervisor.start()
    const h1 = await (await fetch(`${baseUrl}/api/health`)).json()
    assert.equal(h1.data.stagingReleaseId, 'rel-1')
    assert.equal(h1.data.marker, 'v1-good')

    // Marker change -> graceful restart into rel-2
    writeFileSync(
      join(root, 'current.json'),
      JSON.stringify({ releaseId: 'rel-2', serverReleaseId: 'rel-2', serverRev: 2 }),
    )
    await supervisor.reconcile()
    const h2 = await (await fetch(`${baseUrl}/api/health`)).json()
    assert.equal(h2.data.stagingReleaseId, 'rel-2')
    assert.equal(h2.data.marker, 'v2-good')

    // Broken release -> rejected + automatic rollback to rel-2 (no crash loop)
    writeFileSync(
      join(root, 'current.json'),
      JSON.stringify({ releaseId: 'rel-3-bad', serverReleaseId: 'rel-3-bad', serverRev: 3 }),
    )
    await supervisor.reconcile()
    const hAfterBad = await (await fetch(`${baseUrl}/api/health`)).json()
    assert.equal(hAfterBad.data.stagingReleaseId, 'rel-2')
    assert.equal(hAfterBad.data.marker, 'v2-good')
    assert.ok(supervisor.getState().rejectedKeys.includes('3:rel-3-bad'))
  } finally {
    await supervisor.stop()
    rmSync(root, { recursive: true, force: true })
  }
})

test('STG-SYNC: supervisor gracefully stops child, verifies integrity, atomically swaps incoming DB, and restarts healthy', async () => {
  const root = mkdtempSync(join(tmpdir(), 'karma-sup-dbswap-'))
  const dataDir = join(root, 'data')
  const dbPath = join(dataDir, 'karma-loop.sqlite')
  mkdirSync(dataDir, { recursive: true })
  const port = await getFreePort()
  const baseUrl = `http://127.0.0.1:${port}`

  // Seed initial staging DB with 1 user
  const initialDb = openDatabase(dbPath)
  createUser(initialDb, { id: 'u1', username: 'old@example.com', passwordHash: 'h1' })
  initialDb.close()

  // Build incoming DB with 2 users
  const incomingPath = join(dataDir, '.incoming-restore.sqlite')
  const incomingDb = openDatabase(incomingPath)
  createUser(incomingDb, { id: 'u1', username: 'a@example.com', passwordHash: 'h1' })
  createUser(incomingDb, { id: 'u2', username: 'b@example.com', passwordHash: 'h2' })
  incomingDb.close()
  const incomingSha = createHash('sha256').update(readFileSync(incomingPath)).digest('hex')

  const r1Server = join(root, 'releases', 'rel-db', 'server')
  writeFakeServer(r1Server, { marker: 'db-swap-server' })
  writeFileSync(
    join(root, 'current.json'),
    JSON.stringify({ releaseId: 'rel-db', serverReleaseId: 'rel-db', serverRev: 1 }),
  )

  const supervisor = createStagingSupervisor({
    runtimeDir: root,
    port,
    host: '127.0.0.1',
    pollIntervalMs: 100,
    healthTimeoutMs: 2500,
    healthPollMs: 50,
    baseEnv: { ...process.env, KARMA_DATA_FILE: dbPath },
    logger: { info: () => {}, error: () => {} },
  })

  try {
    await supervisor.start()
    const h1 = await (await fetch(`${baseUrl}/api/health`)).json()
    assert.equal(h1.data.status, 'ok')

    writeFileSync(
      join(dataDir, '.incoming-restore.json'),
      JSON.stringify({
        requestId: 'req-swap-1',
        archiveId: 'v-test',
        sha256: incomingSha,
      }),
    )
    await supervisor.reconcile()

    const result = JSON.parse(
      readFileSync(join(dataDir, '.incoming-restore-result.json'), 'utf8'),
    )
    assert.equal(result.requestId, 'req-swap-1')
    assert.equal(result.ok, true)
    assert.equal(result.userCount, 2)

    const verifyDb = new DatabaseSync(dbPath, { readOnly: true })
    try {
      assert.equal(verifyDb.prepare('SELECT COUNT(*) AS c FROM users').get().c, 2)
    } finally {
      verifyDb.close()
    }
  } finally {
    await supervisor.stop()
    rmSync(root, { recursive: true, force: true })
  }
})
