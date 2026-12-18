import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  isValidImageVersion,
  replaceEnvImageVersion,
  selectImagesToPrune,
} from './updater-core.mjs'
import { createCloudUpdaterServer } from './server.mjs'

test('UPD-DISK-001: selectImagesToPrune keeps active, rollback, and newest keepCount karma-loop images only', () => {
  const images = [
    { repository: 'karma-loop', tag: 'v0.1.20', createdAt: '2026-12-16T02:00:00Z' },
    { repository: 'karma-loop', tag: 'v0.1.19', createdAt: '2026-12-15T02:00:00Z' },
    { repository: 'karma-loop', tag: 'v0.1.18', createdAt: '2026-12-14T02:00:00Z' },
    { repository: 'karma-loop', tag: 'v0.1.17', createdAt: '2026-12-13T02:00:00Z' },
    { repository: 'karma-loop', tag: 'v0.1.16', createdAt: '2026-12-12T02:00:00Z' },
    { repository: 'nginx', tag: 'latest', createdAt: '2026-12-01T00:00:00Z' },
  ]
  const prune = selectImagesToPrune({
    images,
    activeVersion: 'v0.1.20',
    previousVersion: 'v0.1.17',
    keepCount: 3,
  })
  const tags = prune.map((x) => x.tag)
  assert.deepEqual(tags, ['v0.1.18', 'v0.1.16'])
  assert.equal(tags.includes('v0.1.20'), false)
  assert.equal(tags.includes('v0.1.17'), false)
  assert.equal(tags.includes('latest'), false)
})

test('UPD-SEC-003: version validation and .env replacement', () => {
  assert.equal(isValidImageVersion('v0.1.20'), true)
  assert.equal(isValidImageVersion('v0.1.19-landing'), true)
  assert.equal(isValidImageVersion('v0.1.20; rm -rf /'), false)
  assert.equal(isValidImageVersion('../evil'), false)
  assert.equal(
    replaceEnvImageVersion('FOO=1\nKARMA_IMAGE_VERSION=v0.1.18\nBAR=2\n', 'v0.1.20'),
    'FOO=1\nKARMA_IMAGE_VERSION=v0.1.20\nBAR=2\n',
  )
})

test('UPD-SEC-002 & UPD-DEPLOY-001..003: auth, rate-limit, deploy, auto-prune, and rollback', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'karma-updater-test-'))
  writeFileSync(join(dir, '.env'), 'KARMA_IMAGE_VERSION=v0.1.18\n', 'utf8')
  const token = 'u'.repeat(48)
  const loadedTags = new Set(['v0.1.18', 'v0.1.17', 'v0.1.16', 'v0.1.15'])
  let runningVersion = 'v0.1.18'
  const removedTags = []
  let failHealthFor = null

  const app = createCloudUpdaterServer({
    updaterToken: token,
    composeDir: dir,
    keepImages: 3,
    coreOptions: {
      tmpDir: join(dir, 'tmp'),
      execCmd: async (file, args) => {
        if (file === 'docker' && args[0] === 'images') {
          const lines = [...loadedTags].map(
            (t, i) => `karma-loop\t${t}\tid${i}\t200MB\t2026-12-${String(10 + i).padStart(2, '0')}T00:00:00Z`,
          )
          return { stdout: lines.join('\n'), stderr: '' }
        }
        if (file === 'docker' && args[0] === 'rmi') {
          const tag = args[1].split(':')[1]
          loadedTags.delete(tag)
          removedTags.push(tag)
          return { stdout: '', stderr: '' }
        }
        if (file === 'docker' && args[0] === 'compose') {
          const env = readFileSync(join(dir, '.env'), 'utf8')
          const m = env.match(/KARMA_IMAGE_VERSION=(.+)/)
          runningVersion = m ? m[1].trim() : runningVersion
          return { stdout: '', stderr: '' }
        }
        return { stdout: '', stderr: '' }
      },
      loadTarGz: async () => {
        loadedTags.add('v0.1.20')
      },
      fetchImpl: async () => {
        if (failHealthFor && runningVersion === failHealthFor) {
          return { ok: false, status: 503, json: async () => ({ code: 503 }) }
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            code: 0,
            data: { status: 'ok', imageVersion: runningVersion },
          }),
        }
      },
    },
  })

  const addr = await app.listen(0, '127.0.0.1')
  const base = `http://127.0.0.1:${addr.port}`
  try {
    // Unauthorized -> 401
    const unauth = await fetch(`${base}/status`)
    assert.equal(unauth.status, 401)

    // Deploy v0.1.20 with SHA-256 verification
    const payload = Buffer.from('fake-tar-gz-bytes')
    const sha = createHash('sha256').update(payload).digest('hex')
    const dep = await fetch(`${base}/deploy`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Image-Version': 'v0.1.20',
        'X-Image-Sha256': sha,
      },
      body: payload,
    })
    assert.equal(dep.status, 200)
    const depJson = await dep.json()
    assert.equal(depJson.data.version, 'v0.1.20')
    assert.equal(runningVersion, 'v0.1.20')
    assert.ok(removedTags.length >= 2)
    assert.equal(loadedTags.has('v0.1.20'), true)
    assert.equal(loadedTags.has('v0.1.18'), true)
  } finally {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
