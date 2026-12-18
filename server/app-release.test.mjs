import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createAppServer } from './index.mjs'

function makeFakeApk(label) {
  return Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.from(`fake-android-apk-${label}`),
  ])
}

test('AC-REL-01 & AC-REL-02: release token publishes APK, public downloads work, rollback switches latest, and backup token is rejected', async () => {
  const root = mkdtempSync(join(tmpdir(), 'karma-release-test-'))
  const dbPath = join(root, 'data', 'karma-loop.sqlite')
  const backupDir = join(root, 'backups')
  const releasesDir = join(root, 'releases')
  const releaseApiToken = 'release-token-0123456789abcdef0123456789abcd'
  const backupApiToken = 'backup-token-0123456789abcdef0123456789abcde'

  const app = await createAppServer({
    dbPath,
    backupDir,
    releasesDir,
    backupIntervalMs: 0,
    releaseApiToken,
    backupApiToken,
  })
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done))
  const base = `http://127.0.0.1:${app.server.address().port}`

  try {
    // 1. Initially no releases
    const emptyLatest = await (await fetch(`${base}/api/app-releases/latest`)).json()
    assert.equal(emptyLatest.code, 0)
    assert.equal(emptyLatest.data.latest, null)

    // 2. Backup token MUST NOT be allowed to publish APK (least privilege isolation)
    const apk1 = makeFakeApk('1.0.0')
    const deniedByBackupToken = await fetch(`${base}/api/app-releases`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${backupApiToken}`,
        'content-type': 'application/vnd.android.package-archive',
        'x-release-version-name': '1.0.0',
        'x-release-version-code': '1',
      },
      body: apk1,
    })
    assert.equal(deniedByBackupToken.status, 401)

    // 3. Non-APK payload is rejected with 400
    const badFile = await fetch(`${base}/api/app-releases`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${releaseApiToken}`,
        'content-type': 'application/octet-stream',
        'x-release-version-name': '1.0.0',
        'x-release-version-code': '1',
      },
      body: Buffer.from('not-a-zip-or-apk'),
    })
    assert.equal(badFile.status, 400)

    // 4. Publish v1.0.0 with UTF-8 notes via Base64 header
    const pub1 = await fetch(`${base}/api/app-releases`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${releaseApiToken}`,
        'content-type': 'application/vnd.android.package-archive',
        'x-release-version-name': '1.0.0',
        'x-release-version-code': '1',
        'x-release-channel': 'stable',
        'x-release-notes-base64': Buffer.from('首个正式版：离线记账与同步', 'utf8').toString('base64'),
      },
      body: apk1,
    })
    assert.equal(pub1.status, 201)
    const rel1 = (await pub1.json()).data.release
    assert.equal(rel1.versionName, '1.0.0')
    assert.equal(rel1.versionCode, 1)
    assert.equal(rel1.isLatest, true)
    assert.equal(rel1.releaseNotes, '首个正式版：离线记账与同步')
    assert.equal(rel1.sha256, createHash('sha256').update(apk1).digest('hex'))

    // 5. Public download works without auth and matches SHA-256
    const dl1 = await fetch(`${base}${rel1.downloadUrl}`)
    assert.equal(dl1.status, 200)
    assert.equal(dl1.headers.get('content-type'), 'application/vnd.android.package-archive')
    assert.equal(dl1.headers.get('x-release-sha256'), rel1.sha256)
    const downloaded1 = Buffer.from(await dl1.arrayBuffer())
    assert.deepEqual(downloaded1, apk1)

    // 6. Publish v1.1.0 -> becomes latest; then rollback latest back to v1.0.0
    const apk2 = makeFakeApk('1.1.0')
    const pub2 = await fetch(`${base}/api/app-releases`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${releaseApiToken}`,
        'content-type': 'application/vnd.android.package-archive',
        'x-release-version-name': '1.1.0',
        'x-release-version-code': '2',
      },
      body: apk2,
    })
    assert.equal(pub2.status, 201)
    const rel2 = (await pub2.json()).data.release
    assert.equal(rel2.isLatest, true)

    const latestBeforeRollback = (await (await fetch(`${base}/api/app-releases/latest`)).json()).data.latest
    assert.equal(latestBeforeRollback.id, rel2.id)

    const setLatestRes = await fetch(`${base}/api/app-releases/${rel1.id}/set-latest`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${releaseApiToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({}),
    })
    assert.equal(setLatestRes.status, 200)

    const latestAfterRollback = (await (await fetch(`${base}/api/app-releases/latest`)).json()).data.latest
    assert.equal(latestAfterRollback.id, rel1.id)

    // 7. Delete v1.1.0 cleanly
    const del2 = await fetch(`${base}/api/app-releases/${rel2.id}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${releaseApiToken}` },
    })
    assert.equal(del2.status, 200)
    const remaining = (await (await fetch(`${base}/api/app-releases`)).json()).data.releases
    assert.equal(remaining.length, 1)
    assert.equal(remaining[0].id, rel1.id)
  } finally {
    await app.close()
    rmSync(root, { recursive: true, force: true })
  }
})
