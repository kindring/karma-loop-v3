import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import {
  assertBackupDirOutsideData,
  createBackupService,
} from './backup-service.mjs'
import { createUser, emptyData, getData, openDatabase, updateData } from './db.mjs'
import { createAppServer } from './index.mjs'

function makeTempRoot() {
  return mkdtempSync(join(tmpdir(), 'karma-backup-test-'))
}

function makePayload(label, count = 1) {
  const data = emptyData()
  for (let i = 0; i < count; i += 1) {
    data.eventRecords.push({
      id: `ev-${label}-${i}`,
      title: `${label}-${i}`,
      occurredAt: '2026-12-04T10:00:00.000Z',
      tagIds: [],
    })
  }
  return data
}

test('BK-001: backup directory must stay strictly outside data directory', () => {
  const root = makeTempRoot()
  try {
    const dbPath = join(root, 'data', 'karma-loop.sqlite')
    assert.throws(
      () => assertBackupDirOutsideData(dbPath, join(root, 'data')),
      /独立于数据目录之外/,
    )
    assert.throws(
      () => assertBackupDirOutsideData(dbPath, join(root, 'data', 'backups')),
      /独立于数据目录之外/,
    )
    assert.throws(
      () => assertBackupDirOutsideData(dbPath, root),
      /独立于数据目录之外/,
    )
    const okDir = assertBackupDirOutsideData(dbPath, join(root, 'backups'))
    assert.equal(okDir, join(root, 'backups'))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BK-002 & BK-003: full baseline, incremental diffing, skip unchanged, chain promotion, and safe restore', async () => {
  const root = makeTempRoot()
  const dbPath = join(root, 'data', 'karma-loop.sqlite')
  const backupDir = join(root, 'backups')
  const db = openDatabase(dbPath)
  try {
    createUser(db, {
      id: 'u-owner',
      username: 'owner@example.com',
      passwordHash: 'hash-owner',
    })
    createUser(db, {
      id: 'u-child',
      username: 'child@example.com',
      passwordHash: 'hash-child',
      parentUserId: 'u-owner',
    })
    updateData(db, 'u-owner', 0, makePayload('v1', 2))

    const service = createBackupService({
      db,
      dbPath,
      backupDir,
      maxChainLength: 2,
    })

    // First backup is always full and yields a valid standalone SQLite snapshot
    const v1 = await service.createBackup({ trigger: 'manual', note: '初始基线' })
    assert.equal(v1.skipped, false)
    assert.equal(v1.version.kind, 'full')
    assert.equal(v1.version.summary.userCount, 2)
    assert.equal(v1.version.summary.totalRecords, 2)

    const baseGzPath = join(backupDir, 'versions', `${v1.version.id}.base.sqlite.gz`)
    assert.equal(existsSync(baseGzPath), true)
    const tmpInspect = join(root, 'inspect.sqlite')
    writeFileSync(tmpInspect, gunzipSync(readFileSync(baseGzPath)))
    const inspectDb = new DatabaseSync(tmpInspect, { readOnly: true })
    assert.equal(inspectDb.prepare('SELECT COUNT(*) AS c FROM users').get().c, 2)
    inspectDb.close()

    // Unchanged state is skipped automatically
    const skipped = await service.createBackup({ trigger: 'auto' })
    assert.equal(skipped.skipped, true)
    assert.equal(skipped.reason, 'no_changes')

    // Modify only owner account -> incremental delta only contains owner account
    updateData(db, 'u-owner', 1, makePayload('v2', 4))
    const v2 = await service.createBackup({ trigger: 'auto', note: '第二次变更' })
    assert.equal(v2.skipped, false)
    assert.equal(v2.version.kind, 'incremental')
    assert.equal(v2.version.parentId, v1.version.id)
    assert.equal(v2.version.baseId, v1.version.id)
    assert.equal(v2.version.summary.changedAccountCount, 1)

    const v2Delta = JSON.parse(
      gunzipSync(
        readFileSync(join(backupDir, 'versions', `${v2.version.id}.delta.json.gz`)),
      ).toString('utf8'),
    )
    assert.equal(v2Delta.users, null)
    assert.equal(v2Delta.accountDataUpserts.length, 1)
    assert.equal(v2Delta.accountDataUpserts[0].user_id, 'u-owner')

    // Second incremental (chain depth = 2 == maxChainLength)
    updateData(db, 'u-child', 0, makePayload('child-v3', 3))
    const v3 = await service.createBackup({ trigger: 'auto' })
    assert.equal(v3.version.kind, 'incremental')
    assert.equal(v3.version.parentId, v2.version.id)

    // Next backup exceeds maxChainLength -> promotes to new full baseline automatically
    updateData(db, 'u-owner', 2, makePayload('v4', 6))
    const v4 = await service.createBackup({ trigger: 'auto' })
    assert.equal(v4.version.kind, 'full')
    assert.equal(v4.version.parentId, null)

    // Make an unbacked-up mutation then restore back to v2
    updateData(db, 'u-owner', 3, makePayload('unsaved', 9))
    const restoreRes = await service.restoreVersion(v2.version.id)
    assert.equal(restoreRes.restoredVersionId, v2.version.id)
    assert.ok(restoreRes.safetyBackup, 'must create pre-restore safety backup')
    assert.equal(restoreRes.safetyBackup.trigger, 'pre-restore')

    // Live DB matches v2 exactly (owner has 4 v2 events, child has 0) with bumped revision
    const restoredOwner = getData(db, 'u-owner')
    const restoredChild = getData(db, 'u-child')
    assert.equal(restoredOwner.data.eventRecords.length, 4)
    assert.equal(restoredOwner.data.eventRecords[0].title, 'v2-0')
    assert.ok(restoredOwner.revision > 4)
    assert.equal(restoredChild.data.eventRecords.length, 0)

    // And we can roll forward again using the auto-created pre-restore safety backup!
    await service.restoreVersion(restoreRes.safetyBackup.id, {
      createSafetyBackup: false,
    })
    assert.equal(getData(db, 'u-owner').data.eventRecords.length, 9)
    assert.equal(getData(db, 'u-owner').data.eventRecords[0].title, 'unsaved-0')
  } finally {
    db.close()
    rmSync(root, { recursive: true, force: true })
  }
})

test('BK-004: deleting base/middle versions and pruning preserve complete recoverability', async () => {
  const root = makeTempRoot()
  const dbPath = join(root, 'data', 'karma-loop.sqlite')
  const backupDir = join(root, 'backups')
  const db = openDatabase(dbPath)
  try {
    createUser(db, {
      id: 'u1',
      username: 'u1@example.com',
      passwordHash: 'hash',
    })
    const service = createBackupService({
      db,
      dbPath,
      backupDir,
      maxChainLength: 10,
    })

    updateData(db, 'u1', 0, makePayload('step1', 1))
    const b1 = (await service.createBackup({ note: 'b1' })).version // full
    updateData(db, 'u1', 1, makePayload('step2', 2))
    const b2 = (await service.createBackup({ note: 'b2' })).version // inc
    updateData(db, 'u1', 2, makePayload('step3', 3))
    const b3 = (await service.createBackup({ note: 'b3' })).version // inc
    updateData(db, 'u1', 3, makePayload('step4', 4))
    const b4 = (await service.createBackup({ note: 'b4' })).version // inc

    // Delete middle incremental b2 -> b3 rebases onto b1
    await service.deleteVersion(b2.id)
    assert.equal(service.verifyAll().ok, true)

    // Delete root full baseline b1 -> b3 promotes to standalone full baseline
    await service.deleteVersion(b1.id)
    assert.equal(service.verifyAll().ok, true)
    const afterDelete = service.status()
    const promotedB3 = afterDelete.versions.find((v) => v.id === b3.id)
    assert.equal(promotedB3.kind, 'full')
    assert.equal(promotedB3.parentId, null)

    // Prune keeping only latest 1 version (b4) -> b4 promotes to full and restores cleanly
    const pruned = await service.pruneVersions({ keepCount: 1 })
    assert.deepEqual(pruned.deletedIds, [b3.id])
    assert.equal(pruned.remainingCount, 1)
    assert.equal(service.verifyAll().ok, true)

    // Mutate DB and restore from the lone promoted version b4
    updateData(db, 'u1', 4, makePayload('wiped', 0))
    await service.restoreVersion(b4.id, { createSafetyBackup: false })
    assert.equal(getData(db, 'u1').data.eventRecords.length, 4)
    assert.equal(getData(db, 'u1').data.eventRecords[0].title, 'step4-0')
  } finally {
    db.close()
    rmSync(root, { recursive: true, force: true })
  }
})

test('BK-005: HTTP backup API restricts access to primary admin and rejects tampered backup files', async () => {
  const root = makeTempRoot()
  const dbPath = join(root, 'data', 'karma-loop.sqlite')
  const backupDir = join(root, 'backups')
  const codes = new Map()
  const app = await createAppServer({
    dbPath,
    backupDir,
    backupIntervalMs: 0,
    logVerificationCode: (email, code) => codes.set(email, code),
  })
  const url = await app.listen({ port: 0, host: '127.0.0.1' })

  const req = async (path, options = {}, cookie = '') => {
    const res = await fetch(`${url}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { 'content-type': 'application/json' } : {}),
        ...(cookie ? { cookie } : {}),
      },
    })
    const setCookie = res.headers.get('set-cookie')?.split(';')[0] ?? ''
    const json = await res.json()
    return { status: res.status, json, cookie: setCookie }
  }

  const register = async (email, password) => {
    await req('/api/register/code', {
      method: 'POST',
      body: JSON.stringify({ email }),
    })
    const res = await req('/api/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, code: codes.get(email) }),
    })
    assert.equal(res.status, 201)
    return res.cookie
  }

  try {
    let adminCookie = await register('admin@example.com', 'AdminPass12345')
    const otherCookie = await register('other@example.com', 'OtherPass12345')

    // Create child account under admin
    await req(
      '/api/subaccounts/code',
      { method: 'POST', body: JSON.stringify({ email: 'kid@example.com' }) },
      adminCookie,
    )
    const childCreated = await req(
      '/api/subaccounts',
      {
        method: 'POST',
        body: JSON.stringify({
          email: 'kid@example.com',
          password: 'ChildPass12345',
          code: codes.get('kid@example.com'),
        }),
      },
      adminCookie,
    )
    assert.equal(childCreated.status, 201)
    const childLogin = await req('/api/login', {
      method: 'POST',
      body: JSON.stringify({
        username: 'kid@example.com',
        password: 'ChildPass12345',
      }),
    })
    const childCookie = childLogin.cookie

    // Verify /api/session, /api/login (after logout) expose canManageBackups accurately
    assert.equal((await req('/api/session', {}, adminCookie)).json.data.canManageBackups, true)
    assert.equal((await req('/api/session', {}, otherCookie)).json.data.canManageBackups, false)
    assert.equal((await req('/api/session', {}, childCookie)).json.data.canManageBackups, false)
    assert.equal(childLogin.json.data.canManageBackups, false)

    await req('/api/logout', { method: 'POST' }, adminCookie)
    const adminRelogin = await req('/api/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'admin@example.com',
        password: 'AdminPass12345',
      }),
    })
    assert.equal(adminRelogin.status, 200)
    assert.equal(adminRelogin.json.data.canManageBackups, true)
    adminCookie = adminRelogin.cookie

    const otherRelogin = await req('/api/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'other@example.com',
        password: 'OtherPass12345',
      }),
    })
    assert.equal(otherRelogin.json.data.canManageBackups, false)

    // Non-admin users are blocked with 403
    assert.equal((await req('/api/backups', {}, otherCookie)).status, 403)
    assert.equal((await req('/api/backups', {}, childCookie)).status, 403)
    assert.equal(
      (
        await req(
          '/api/backups',
          { method: 'POST', body: JSON.stringify({ mode: 'full' }) },
          otherCookie,
        )
      ).status,
      403,
    )

    // Admin saves data, creates full baseline, updates data, creates incremental
    const put1 = await req(
      '/api/data',
      {
        method: 'PUT',
        body: JSON.stringify({ revision: 0, payload: makePayload('http-v1', 2) }),
      },
      adminCookie,
    )
    assert.equal(put1.status, 200)

    const create1 = await req(
      '/api/backups',
      {
        method: 'POST',
        body: JSON.stringify({ mode: 'auto', note: '接口基线' }),
      },
      adminCookie,
    )
    assert.equal(create1.status, 201)
    const v1Id = create1.json.data.version.id

    const put2 = await req(
      '/api/data',
      {
        method: 'PUT',
        body: JSON.stringify({
          revision: put1.json.data.revision,
          payload: makePayload('http-v2', 5),
        }),
      },
      adminCookie,
    )
    assert.equal(put2.status, 200)

    // Restore back to v1 via HTTP
    const restoreRes = await req(
      `/api/backups/${v1Id}/restore`,
      { method: 'POST', body: JSON.stringify({}) },
      adminCookie,
    )
    assert.equal(restoreRes.status, 200)
    assert.ok(restoreRes.json.data.safetyBackup)

    // Admin session remains logged in and immediately reads v1 data
    const afterRestore = await req('/api/data', {}, adminCookie)
    assert.equal(afterRestore.status, 200)
    assert.equal(afterRestore.json.data.payload.eventRecords.length, 2)

    // Tamper with v1 file -> restore fails with 409 without modifying live DB
    const v1File = join(backupDir, 'versions', `${v1Id}.base.sqlite.gz`)
    const bytes = readFileSync(v1File)
    bytes[bytes.length - 1] ^= 0xff
    writeFileSync(v1File, bytes)

    const tampered = await req(
      `/api/backups/${v1Id}/restore`,
      { method: 'POST', body: JSON.stringify({}) },
      adminCookie,
    )
    assert.equal(tampered.status, 409)
    const stillIntact = await req('/api/data', {}, adminCookie)
    assert.equal(stillIntact.json.data.payload.eventRecords.length, 2)
  } finally {
    await app.close()
    rmSync(root, { recursive: true, force: true })
  }
})

test('SDEPLOY-004: least-privilege KARMA_BACKUP_API_TOKEN allows list/create/download only and rejects restore/delete/prune/data', async () => {
  const root = makeTempRoot()
  const dbPath = join(root, 'data', 'karma-loop.sqlite')
  const backupDir = join(root, 'backups')
  const backupApiToken = 'backup-token-0123456789abcdef0123456789abcdef'
  const app = await createAppServer({
    dbPath,
    backupDir,
    backupIntervalMs: 0,
    backupApiToken,
    logVerificationCode: () => {},
  })
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done))
  const base = `http://127.0.0.1:${app.server.address().port}`
  const tokenHeaders = { authorization: `Bearer ${backupApiToken}` }

  try {
    createUser(app.db, {
      id: 'owner-api',
      username: 'owner@example.com',
      passwordHash: 'hash-owner',
    })
    updateData(app.db, 'owner-api', 0, makePayload('api-v1', 2))

    // 1. Machine token can query status & create a full snapshot
    const list1 = await fetch(`${base}/api/backups`, { headers: tokenHeaders })
    assert.equal(list1.status, 200)

    const create1 = await fetch(`${base}/api/backups`, {
      method: 'POST',
      headers: { ...tokenHeaders, 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'full', force: false, note: 'manager-v1' }),
    })
    assert.equal(create1.status, 201)
    const create1Json = await create1.json()
    const v1 = create1Json.data.version
    assert.equal(v1.trigger, 'api-token')
    assert.match(v1.sha256, /^[0-9a-f]{64}$/)
    assert.match(v1.stateDigest, /^[0-9a-f]{64}$/)

    // 2. Unchanged data with force:false skips cleanly even when mode:'full'
    const skipRes = await fetch(`${base}/api/backups`, {
      method: 'POST',
      headers: { ...tokenHeaders, 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'full', force: false }),
    })
    assert.equal(skipRes.status, 200)
    const skipJson = await skipRes.json()
    assert.equal(skipJson.data.skipped, true)

    // 3. Download full snapshot -> verify Content-Type, SHA-256 header, and SQLite PRAGMA integrity_check
    const dl1 = await fetch(`${base}/api/backups/${v1.id}/download`, {
      headers: tokenHeaders,
    })
    assert.equal(dl1.status, 200)
    assert.equal(dl1.headers.get('content-type'), 'application/gzip')
    assert.equal(dl1.headers.get('cache-control'), 'no-store')
    const gzBytes1 = Buffer.from(await dl1.arrayBuffer())
    const actualSha1 = createHash('sha256').update(gzBytes1).digest('hex')
    assert.equal(actualSha1, dl1.headers.get('x-backup-sha256'))
    assert.equal(actualSha1, v1.sha256)

    const unpacked1 = join(root, 'unpacked-v1.sqlite')
    writeFileSync(unpacked1, gunzipSync(gzBytes1))
    const checkDb1 = new DatabaseSync(unpacked1, { readOnly: true })
    try {
      const integrity = checkDb1.prepare('PRAGMA integrity_check').get()
      assert.equal(integrity.integrity_check, 'ok')
      const rows = checkDb1.prepare('SELECT COUNT(*) AS c FROM users').get()
      assert.equal(rows.c, 1)
    } finally {
      checkDb1.close()
    }

    // 4. Incremental version download also materializes to valid standalone SQLite
    updateData(app.db, 'owner-api', 1, makePayload('api-v2', 4))
    const create2 = await fetch(`${base}/api/backups`, {
      method: 'POST',
      headers: { ...tokenHeaders, 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'auto', force: false }),
    })
    assert.equal(create2.status, 201)
    const v2 = (await create2.json()).data.version
    assert.equal(v2.kind, 'incremental')

    const dl2 = await fetch(`${base}/api/backups/${v2.id}/download`, {
      headers: tokenHeaders,
    })
    assert.equal(dl2.status, 200)
    const gzBytes2 = Buffer.from(await dl2.arrayBuffer())
    const actualSha2 = createHash('sha256').update(gzBytes2).digest('hex')
    assert.equal(actualSha2, dl2.headers.get('x-backup-sha256'))

    const unpacked2 = join(root, 'unpacked-v2.sqlite')
    writeFileSync(unpacked2, gunzipSync(gzBytes2))
    const checkDb2 = new DatabaseSync(unpacked2, { readOnly: true })
    try {
      const integrity = checkDb2.prepare('PRAGMA integrity_check').get()
      assert.equal(integrity.integrity_check, 'ok')
      const row = checkDb2
        .prepare('SELECT payload FROM account_data WHERE user_id = ?')
        .get('owner-api')
      assert.equal(JSON.parse(row.payload).eventRecords.length, 4)
    } finally {
      checkDb2.close()
    }

    // 5. Machine token is STRICTLY FORBIDDEN on destructive backup routes & normal business routes
    const restoreDeny = await fetch(`${base}/api/backups/${v1.id}/restore`, {
      method: 'POST',
      headers: { ...tokenHeaders, 'content-type': 'application/json' },
      body: JSON.stringify({}),
    })
    assert.equal(restoreDeny.status, 401)

    const deleteDeny = await fetch(`${base}/api/backups/${v1.id}`, {
      method: 'DELETE',
      headers: tokenHeaders,
    })
    assert.equal(deleteDeny.status, 401)

    const pruneDeny = await fetch(`${base}/api/backups/prune`, {
      method: 'POST',
      headers: { ...tokenHeaders, 'content-type': 'application/json' },
      body: JSON.stringify({ keepCount: 1 }),
    })
    assert.equal(pruneDeny.status, 401)

    const dataDeny = await fetch(`${base}/api/data`, { headers: tokenHeaders })
    assert.equal(dataDeny.status, 401)
  } finally {
    await app.close()
    rmSync(root, { recursive: true, force: true })
  }
})
