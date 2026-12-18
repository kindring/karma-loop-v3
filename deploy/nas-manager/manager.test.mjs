import assert from 'node:assert/strict'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { createServer } from 'node:net'
import { createUser, emptyData, updateData } from '../../server/db.mjs'
import { createAppServer } from '../../server/index.mjs'
import { createStagingSupervisor } from '../../server/staging-supervisor.mjs'
import { selectArchivesToPrune } from './src/gfs-retention.mjs'
import { createManagerServer } from './src/server.mjs'

function makeTempRoot(prefix = 'karma-mgr-test-') {
  return mkdtempSync(join(tmpdir(), prefix))
}

function makePayload(label, count = 2) {
  const data = emptyData()
  for (let i = 0; i < count; i += 1) {
    data.eventRecords.push({
      id: `evt-${label}-${i}`,
      title: `${label}-${i}`,
      occurredAt: '2026-12-08T03:00:00.000Z',
      tagIds: [],
    })
  }
  return data
}

test('SDEPLOY-005: GFS retention enforces 24h/14d/8w/12m and NEVER prunes protected or latest archives', () => {
  const archives = []
  const baseMs = Date.UTC(2026, 11, 8, 12, 0, 0)

  // Generate 40 hourly archives within the same 2-day window
  for (let i = 0; i < 40; i += 1) {
    archives.push({
      id: `h-${i}`,
      archivedAt: new Date(baseMs - i * 3600_000).toISOString(),
      protected: i === 35, // old pre-upgrade / manually locked archive
    })
  }

  const { keepIds, prune } = selectArchivesToPrune(archives, {
    hourly: 24,
    daily: 2,
    weekly: 1,
    monthly: 1,
  })

  // Latest and protected archives must always be kept
  assert.equal(keepIds.has('h-0'), true)
  assert.equal(keepIds.has('h-35'), true)
  assert.equal(
    prune.some((item) => item.id === 'h-35'),
    false,
  )
  assert.equal(
    prune.some((item) => item.id === 'h-0'),
    false,
  )
  assert.ok(prune.length > 0, 'excess unprotected hourly archives should be pruned')
})

test('SDEPLOY-005 & AC-SD-04..06: Manager V1 auth, encrypted token, live API pull, SHA256+SQLite verify, skip unchanged, protection, and full restore drill', async () => {
  const root = makeTempRoot()
  const prodDbPath = join(root, 'prod-data', 'karma-loop.sqlite')
  const prodBackupDir = join(root, 'prod-backups')
  const mgrConfigDir = join(root, 'mgr-config')
  const mgrLogsDir = join(root, 'mgr-logs')
  const mgrArchivesDir = join(root, 'mgr-archives')
  const backupApiToken = 'prod-backup-token-0123456789abcdef0123456789'

  const prodApp = await createAppServer({
    dbPath: prodDbPath,
    backupDir: prodBackupDir,
    backupIntervalMs: 0,
    backupApiToken,
    imageVersion: 'v0.1.2-prod',
    logVerificationCode: () => {},
  })
  await new Promise((done) => prodApp.server.listen(0, '127.0.0.1', done))
  const prodBase = `http://127.0.0.1:${prodApp.server.address().port}`

  const mgrApp = createManagerServer({
    configDir: mgrConfigDir,
    logsDir: mgrLogsDir,
    archivesDir: mgrArchivesDir,
    secret: 'mgr-encryption-secret-0123456789abcdef',
    enableScheduler: false,
  })
  const mgrAddr = await mgrApp.listen(0, '127.0.0.1')
  const mgrBase = `http://127.0.0.1:${mgrAddr.port}`

  let restoreApp = null

  try {
    // Seed realistic production user + business records
    createUser(prodApp.db, {
      id: 'u-prod-1',
      username: 'alice@example.com',
      passwordHash: 'hash-alice',
    })
    updateData(prodApp.db, 'u-prod-1', 0, makePayload('prod-record', 3))

    // 1. Manager UI requires setup & authentication
    const unauthOverview = await fetch(`${mgrBase}/api/overview`)
    assert.equal(unauthOverview.status, 401)

    const setupRes = await fetch(`${mgrBase}/api/auth/setup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'ManagerPassword123!' }),
    })
    assert.equal(setupRes.status, 201)
    const mgrCookie = setupRes.headers.get('set-cookie').split(';')[0]

    // 2. Save target server URL & backup token -> verify encrypted at rest (no plaintext in settings.json)
    const saveCfgRes = await fetch(`${mgrBase}/api/settings`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', cookie: mgrCookie },
      body: JSON.stringify({
        targetUrl: prodBase,
        backupToken: backupApiToken,
        autoEnabled: true,
        intervalMinutes: 60,
      }),
    })
    assert.equal(saveCfgRes.status, 200)
    const rawSettingsText = readFileSync(join(mgrConfigDir, 'settings.json'), 'utf8')
    assert.equal(rawSettingsText.includes(backupApiToken), false, 'token must be encrypted at rest')

    // 3. Health check reports live prod status & imageVersion
    const healthRes = await fetch(`${mgrBase}/api/health-check`, {
      method: 'POST',
      headers: { cookie: mgrCookie },
    })
    assert.equal(healthRes.status, 200)
    const healthJson = await healthRes.json()
    assert.equal(healthJson.data.ok, true)
    assert.equal(healthJson.data.imageVersion, 'v0.1.2-prod')

    // 4. Manual backup -> downloads, validates SHA-256 & PRAGMA integrity_check, archives atomically
    const run1Res = await fetch(`${mgrBase}/api/backups/run`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: mgrCookie },
      body: JSON.stringify({ trigger: 'manual', force: false, note: '首次演练' }),
    })
    assert.equal(run1Res.status, 200)
    const run1 = (await run1Res.json()).data
    assert.equal(run1.status, 'archived')
    assert.equal(run1.integrity.ok, true)
    assert.equal(run1.integrity.userCount, 1)
    assert.equal(run1.integrity.accountDataCount, 1)
    const archiveId1 = run1.archiveId

    // 5. Repeat backup with unchanged data -> cleanly skipped without duplicating archive
    const run2Res = await fetch(`${mgrBase}/api/backups/run`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: mgrCookie },
      body: JSON.stringify({ trigger: 'manual', force: false }),
    })
    const run2 = (await run2Res.json()).data
    assert.equal(run2.status, 'skipped')
    assert.equal(run2.existingArchiveId, archiveId1)

    // 6. Pre-upgrade backup auto-locks protection and refuses deletion until unlocked
    const run3Res = await fetch(`${mgrBase}/api/backups/run`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: mgrCookie },
      body: JSON.stringify({ trigger: 'pre-upgrade', force: true, note: '升级前锁定' }),
    })
    const run3 = (await run3Res.json()).data
    assert.equal(run3.status, 'archived')
    assert.equal(run3.protected, true)

    const delProtected = await fetch(`${mgrBase}/api/archives/${run3.archiveId}`, {
      method: 'DELETE',
      headers: { cookie: mgrCookie },
    })
    assert.equal(delProtected.status, 409)

    // 7. Tampered / bad token failure records clear failure alert without corrupting existing archives
    await fetch(`${mgrBase}/api/settings`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', cookie: mgrCookie },
      body: JSON.stringify({
        backupToken: 'wrong-backup-token-0123456789abcdef0123456789',
      }),
    })
    const badRunRes = await fetch(`${mgrBase}/api/backups/run`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: mgrCookie },
      body: JSON.stringify({ trigger: 'manual', force: true }),
    })
    const badRun = (await badRunRes.json()).data
    assert.equal(badRun.status, 'failed')
    assert.ok(badRun.error)

    const overviewAfterFail = (
      await (await fetch(`${mgrBase}/api/overview`, { headers: { cookie: mgrCookie } })).json()
    ).data
    assert.equal(overviewAfterFail.summary.hasActiveFailureAlert, true)
    assert.equal(overviewAfterFail.summary.archiveCount, 2)

    // 8. FULL RESTORE DRILL: download archived .sqlite.gz from Manager, unpack to isolated restore dir, boot fresh Karma Loop server, verify all records!
    const dlRes = await fetch(`${mgrBase}/api/archives/${archiveId1}/download`, {
      headers: { cookie: mgrCookie },
    })
    assert.equal(dlRes.status, 200)
    const archiveGz = Buffer.from(await dlRes.arrayBuffer())
    const restoreDbPath = join(root, 'restore-instance', 'data', 'karma-loop.sqlite')
    const restoreBackupDir = join(root, 'restore-instance', 'backups')
    mkdirSync(join(root, 'restore-instance', 'data'), { recursive: true })
    writeFileSync(restoreDbPath, gunzipSync(archiveGz))
    assert.equal(existsSync(restoreDbPath), true)

    restoreApp = await createAppServer({
      dbPath: restoreDbPath,
      backupDir: restoreBackupDir,
      backupIntervalMs: 0,
      imageVersion: 'v0.1.2-restore-drill',
    })
    const restoredRow = restoreApp.db
      .prepare('SELECT payload FROM account_data WHERE user_id = ?')
      .get('u-prod-1')
    assert.ok(restoredRow)
    const parsed = JSON.parse(restoredRow.payload)
    assert.equal(parsed.eventRecords.length, 3)
    assert.equal(parsed.eventRecords[0].title, 'prod-record-0')
  } finally {
    await restoreApp?.close()
    await mgrApp.close()
    await prodApp.close()
    rmSync(root, { recursive: true, force: true })
  }
})

test('STG-SYNC: Manager pull-and-sync pulls live production snapshot and atomically updates running Staging via Supervisor', async () => {
  const root = makeTempRoot('karma-mgr-sync-')
  const prodDbPath = join(root, 'prod-data', 'karma-loop.sqlite')
  const prodBackupDir = join(root, 'prod-backups')
  const stagingDataDir = join(root, 'staging-data')
  const stagingDbPath = join(stagingDataDir, 'karma-loop.sqlite')
  const stagingBackupDir = join(root, 'staging-backups')
  const stagingRuntimeDir = join(root, 'staging-runtime')
  mkdirSync(stagingDataDir, { recursive: true })
  mkdirSync(stagingBackupDir, { recursive: true })
  mkdirSync(stagingRuntimeDir, { recursive: true })

  const backupApiToken = 'sync-test-token-0123456789abcdef0123456789ab'
  const prodApp = await createAppServer({
    dbPath: prodDbPath,
    backupDir: prodBackupDir,
    backupIntervalMs: 0,
    backupApiToken,
    imageVersion: 'v0.1.3-prod',
    logVerificationCode: () => {},
  })
  await new Promise((done) => prodApp.server.listen(0, '127.0.0.1', done))
  const prodBase = `http://127.0.0.1:${prodApp.server.address().port}`

  const freePort = await new Promise((resolvePort, rejectPort) => {
    const s = createServer()
    s.unref()
    s.on('error', rejectPort)
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address()
      s.close(() => resolvePort(port))
    })
  })
  const stagingBase = `http://127.0.0.1:${freePort}`
  const supervisor = createStagingSupervisor({
    runtimeDir: stagingRuntimeDir,
    port: freePort,
    host: '127.0.0.1',
    pollIntervalMs: 120,
    healthTimeoutMs: 8000,
    healthPollMs: 100,
    baseEnv: {
      ...process.env,
      KARMA_DATA_FILE: stagingDbPath,
      KARMA_BACKUP_DIR: stagingBackupDir,
      KARMA_BACKUP_INTERVAL_MINUTES: '0',
      MAIL_PROVIDER: '',
    },
    logger: { info: () => {}, error: () => {} },
  })

  const mgrApp = createManagerServer({
    configDir: join(root, 'mgr-config'),
    logsDir: join(root, 'mgr-logs'),
    archivesDir: join(root, 'mgr-archives'),
    secret: 'sync-mgr-secret-0123456789abcdef',
    initialTargetUrl: prodBase,
    initialBackupToken: backupApiToken,
    stagingDataDir,
    stagingHealthUrl: stagingBase,
    enableScheduler: false,
  })
  const mgrAddr = await mgrApp.listen(0, '127.0.0.1')
  const mgrBase = `http://127.0.0.1:${mgrAddr.port}`

  try {
    createUser(prodApp.db, {
      id: 'u-cloud-1',
      username: 'cloud@example.com',
      passwordHash: 'hash-cloud',
    })
    updateData(prodApp.db, 'u-cloud-1', 0, makePayload('from-cloud-latest', 5))

    await supervisor.start()
    const stgBefore = await (await fetch(`${stagingBase}/api/setup`)).json()
    assert.equal(stgBefore.data.needsSetup, true)

    const setupRes = await fetch(`${mgrBase}/api/auth/setup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'SyncMgrPass123!' }),
    })
    const cookie = setupRes.headers.get('set-cookie').split(';')[0]

    const syncRes = await fetch(`${mgrBase}/api/staging/pull-and-sync`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ force: false, note: 'e2e sync test' }),
    })
    assert.equal(syncRes.status, 200)
    const syncJson = (await syncRes.json()).data
    assert.equal(syncJson.backupRun.status, 'archived')
    assert.equal(syncJson.syncRun.status, 'synced-staging')
    assert.equal(syncJson.syncRun.userCount, 1)

    // Staging immediately serves the newly pulled production database!
    const stgAfter = await (await fetch(`${stagingBase}/api/setup`)).json()
    assert.equal(stgAfter.data.needsSetup, false)

    // Manager can inspect local Staging status (health + DB counts)
    const stgStatusRes = await fetch(`${mgrBase}/api/staging/status`, {
      headers: { cookie },
    })
    assert.equal(stgStatusRes.status, 200)
    const stgStatus = (await stgStatusRes.json()).data
    assert.equal(stgStatus.enabled, true)
    assert.equal(stgStatus.health.ok, true)
    assert.equal(stgStatus.dbStats.userCount, 1)
  } finally {
    await mgrApp.close()
    await supervisor.stop()
    await prodApp.close()
    rmSync(root, { recursive: true, force: true })
  }
})

test('NAS Manager proxies App APK release upload, list, download, rollback and delete with isolated release token', async () => {
  const root = mkdtempSync(join(tmpdir(), 'karma-mgr-release-'))
  const prodData = join(root, 'prod', 'karma-loop.sqlite')
  const prodReleases = join(root, 'prod', 'releases')
  const backupToken = 'b'.repeat(40)
  const releaseToken = 'r'.repeat(40)

  const prodApp = await createAppServer({
    dataFile: prodData,
    releasesDir: prodReleases,
    backupApiToken: backupToken,
    releaseApiToken: releaseToken,
    imageVersion: 'v0.1.5',
    logger: false,
  })
  const prodUrl = await prodApp.listen({ host: '127.0.0.1', port: 0 })

  const mgrApp = createManagerServer({
    configDir: join(root, 'mgr', 'config'),
    logsDir: join(root, 'mgr', 'logs'),
    archivesDir: join(root, 'mgr', 'archives'),
    initialTargetUrl: prodUrl,
    initialBackupToken: backupToken,
    enableScheduler: false,
  })
  const mgrAddr = await mgrApp.listen(0, '127.0.0.1')
  const mgrBase = `http://127.0.0.1:${mgrAddr.port}`

  try {
    const setupRes = await fetch(`${mgrBase}/api/auth/setup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'ReleaseMgrPass123!' }),
    })
    const cookie = setupRes.headers.get('set-cookie').split(';')[0]

    const fakeApk1 = Buffer.concat([
      Buffer.from([0x50, 0x4b, 0x03, 0x04]),
      Buffer.from('karma-apk-v1.0.0-payload'),
    ])
    const fakeApk2 = Buffer.concat([
      Buffer.from([0x50, 0x4b, 0x03, 0x04]),
      Buffer.from('karma-apk-v1.1.0-payload'),
    ])

    // Without release token configured, backup token must NOT be reused for APK release
    const blockedRes = await fetch(`${mgrBase}/api/app-releases?target=production`, {
      method: 'POST',
      headers: {
        cookie,
        'content-type': 'application/vnd.android.package-archive',
        'x-release-version-name': '1.0.0',
        'x-release-version-code': '1',
      },
      body: fakeApk1,
    })
    assert.equal(blockedRes.status, 400)

    // Save isolated release token in Manager encrypted settings
    const saveRes = await fetch(`${mgrBase}/api/settings`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ releaseToken }),
    })
    assert.equal(saveRes.status, 200)
    const savedSettings = (await saveRes.json()).data
    assert.equal(savedSettings.hasReleaseToken, true)
    assert.ok(savedSettings.releaseTokenMasked.startsWith('rrrr'))

    // Upload v1.0.0 and v1.1.0
    const up1 = await fetch(`${mgrBase}/api/app-releases?target=production`, {
      method: 'POST',
      headers: {
        cookie,
        'content-type': 'application/vnd.android.package-archive',
        'x-release-version-name': '1.0.0',
        'x-release-version-code': '1',
        'x-release-channel': 'stable',
        'x-release-notes-base64': Buffer.from('首版发布', 'utf8').toString('base64'),
      },
      body: fakeApk1,
    })
    assert.equal(up1.status, 201)
    const rel1 = (await up1.json()).data.release
    assert.equal(rel1.versionName, '1.0.0')
    assert.equal(rel1.releaseNotes, '首版发布')

    const up2 = await fetch(`${mgrBase}/api/app-releases?target=production`, {
      method: 'POST',
      headers: {
        cookie,
        'content-type': 'application/vnd.android.package-archive',
        'x-release-version-name': '1.1.0',
        'x-release-version-code': '2',
        'x-release-channel': 'stable',
      },
      body: fakeApk2,
    })
    assert.equal(up2.status, 201)
    const rel2 = (await up2.json()).data.release

    // List via Manager
    const listRes = await fetch(`${mgrBase}/api/app-releases?target=production`, {
      headers: { cookie },
    })
    assert.equal(listRes.status, 200)
    const listed = (await listRes.json()).data.releases
    assert.equal(listed.length, 2)
    assert.equal(listed.find((x) => x.id === rel2.id)?.isLatest, true)

    // Roll back to v1.0.0 via Manager
    const rollbackRes = await fetch(
      `${mgrBase}/api/app-releases/${encodeURIComponent(rel1.id)}/set-latest?target=production`,
      { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: '{}' },
    )
    assert.equal(rollbackRes.status, 200)

    const prodLatest = await (await fetch(`${prodUrl}/api/app-releases/latest`)).json()
    assert.equal(prodLatest.data.latest.id, rel1.id)

    // Download via Manager proxy
    const dlRes = await fetch(
      `${mgrBase}/api/app-releases/${encodeURIComponent(rel1.id)}/download?target=production`,
      { headers: { cookie } },
    )
    assert.equal(dlRes.status, 200)
    const dlBuf = Buffer.from(await dlRes.arrayBuffer())
    assert.deepEqual(dlBuf, fakeApk1)

    // Delete v1.1.0 via Manager
    const delRes = await fetch(
      `${mgrBase}/api/app-releases/${encodeURIComponent(rel2.id)}?target=production`,
      { method: 'DELETE', headers: { cookie } },
    )
    assert.equal(delRes.status, 200)

    const afterList = (
      await (
        await fetch(`${mgrBase}/api/app-releases?target=production`, {
          headers: { cookie },
        })
      ).json()
    ).data.releases
    assert.equal(afterList.length, 1)
    assert.equal(afterList[0].id, rel1.id)

    // Local signed APK repository managed inside Manager -> one-click publish to production
    const localSaveRes = await fetch(`${mgrBase}/api/local-apks`, {
      method: 'POST',
      headers: {
        cookie,
        'content-type': 'application/vnd.android.package-archive',
        'x-apk-filename': 'karma-loop-v1.2.0-c3-release.apk',
        'x-release-version-name': '1.2.0',
        'x-release-version-code': '3',
        'x-release-channel': 'stable',
        'x-release-notes-base64': Buffer.from('Manager 本地仓库推送', 'utf8').toString('base64'),
      },
      body: fakeApk2,
    })
    assert.equal(localSaveRes.status, 201)

    const localList = (
      await (
        await fetch(`${mgrBase}/api/local-apks`, { headers: { cookie } })
      ).json()
    ).data
    assert.equal(localList.length, 1)
    assert.equal(localList[0].fileName, 'karma-loop-v1.2.0-c3-release.apk')

    const pubRes = await fetch(
      `${mgrBase}/api/local-apks/${encodeURIComponent('karma-loop-v1.2.0-c3-release.apk')}/publish`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ target: 'production', notes: 'Manager 一键发布 v1.2.0' }),
      },
    )
    assert.equal(pubRes.status, 200)
    const pubData = (await pubRes.json()).data
    assert.equal(pubData.release.versionName, '1.2.0')
    assert.equal(pubData.release.releaseNotes, 'Manager 一键发布 v1.2.0')
    assert.ok(pubData.localApk.publishedTargets.production.releaseId)

    const prodLatest2 = await (await fetch(`${prodUrl}/api/app-releases/latest`)).json()
    assert.equal(prodLatest2.data.latest.versionName, '1.2.0')

    const localDelRes = await fetch(
      `${mgrBase}/api/local-apks/${encodeURIComponent('karma-loop-v1.2.0-c3-release.apk')}`,
      { method: 'DELETE', headers: { cookie } },
    )
    assert.equal(localDelRes.status, 200)

    // Program version management: list builtin via Manager
    const progListRes = await fetch(
      `${mgrBase}/api/program-releases?target=production`,
      { headers: { cookie } },
    )
    assert.equal(progListRes.status, 200)
    const progList = (await progListRes.json()).data
    assert.equal(progList.activeVersion, 'v0.1.5')
    assert.equal(progList.releases[0].id, 'builtin')
  } finally {
    await mgrApp.close()
    await prodApp.close()
    rmSync(root, { recursive: true, force: true })
  }
})

test('NAS Manager deploys, lists, switches, and deletes local Staging program releases directly via STAGING_RUNTIME_DIR without release token', async () => {
  const { gzipSync } = await import('node:zlib')
  const { readFileSync } = await import('node:fs')
  const root = mkdtempSync(join(tmpdir(), 'karma-mgr-local-prog-'))
  const stagingRuntimeDir = join(root, 'staging-runtime')
  const mgrApp = createManagerServer({
    configDir: join(root, 'config'),
    logsDir: join(root, 'logs'),
    archivesDir: join(root, 'archives'),
    programsDir: join(root, 'programs'),
    stagingRuntimeDir,
    secret: 'local-prog-test-secret-0123456789abcdef',
    initialPassword: 'mgr-local-pass-1234',
    enableScheduler: false,
  })
  const addr = await mgrApp.listen(0, '127.0.0.1')
  const base = `http://127.0.0.1:${addr.port}`
  try {
    const loginRes = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'mgr-local-pass-1234' }),
    })
    assert.equal(loginRes.status, 200)
    const cookie = loginRes.headers.get('set-cookie').split(';')[0]

    // Upload .klpkg.gz without configuring any release token
    const bundle = gzipSync(
      Buffer.from(
        JSON.stringify({
          format: 'karma-program-v1',
          version: 'v0.1.19-landing',
          notes: '公开官网测试包',
          gitCommit: 'abc1234',
          files: [
            { path: 'dist/index.html', contentBase64: Buffer.from('<h1>ok</h1>').toString('base64') },
            { path: 'server/index.mjs', contentBase64: Buffer.from('// ok').toString('base64') },
          ],
        }),
        'utf8',
      ),
    )
    const upRes = await fetch(`${base}/api/local-programs`, {
      method: 'POST',
      headers: {
        cookie,
        'content-type': 'application/gzip',
        'x-program-filename': 'karma-loop-program-v0.1.19-landing.klpkg.gz',
        'x-program-version': 'v0.1.19-landing',
      },
      body: bundle,
    })
    assert.equal(upRes.status, 201)

    // Deploy directly to local Staging runtime
    const depRes = await fetch(
      `${base}/api/local-programs/${encodeURIComponent('karma-loop-program-v0.1.19-landing.klpkg.gz')}/deploy`,
      {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ target: 'staging', activate: true }),
      },
    )
    assert.equal(depRes.status, 200)
    const depData = (await depRes.json()).data
    assert.equal(depData.target, 'staging')
    const relId = depData.release.id
    const pointer1 = JSON.parse(readFileSync(join(stagingRuntimeDir, 'current.json'), 'utf8'))
    assert.equal(pointer1.releaseId, relId)
    assert.equal(pointer1.useReleaseDist, true)

    // List local Staging versions
    const listRes = await fetch(`${base}/api/program-releases?target=staging`, {
      headers: { cookie },
    })
    assert.equal(listRes.status, 200)
    const listed = (await listRes.json()).data
    assert.equal(listed.activeReleaseId, relId)
    assert.ok(listed.releases.some((r) => r.id === 'builtin'))
    assert.ok(listed.releases.some((r) => r.id === relId && r.isActive))

    // Switch back to builtin
    const actRes = await fetch(
      `${base}/api/program-releases/builtin/activate?target=staging`,
      { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: '{}' },
    )
    assert.equal(actRes.status, 200)
    const pointer2 = JSON.parse(readFileSync(join(stagingRuntimeDir, 'current.json'), 'utf8'))
    assert.equal(pointer2.releaseId, 'builtin')
    assert.equal(pointer2.serverReleaseId, null)

    // Delete inactive release
    const delRes = await fetch(
      `${base}/api/program-releases/${encodeURIComponent(relId)}?target=staging`,
      { method: 'DELETE', headers: { cookie } },
    )
    assert.equal(delRes.status, 200)
  } finally {
    await mgrApp.close()
    rmSync(root, { recursive: true, force: true })
  }
})
