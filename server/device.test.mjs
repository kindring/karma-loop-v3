import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { createAppServer } from './index.mjs'
import { openDatabase, updateData } from './db.mjs'

async function setupServerWithUser(extraOpts = {}) {
  const root = mkdtempSync(join(tmpdir(), 'karma-device-test-'))
  const dbPath = join(root, 'data', 'karma.sqlite')
  const logFile = join(root, 'logs', 'api.log')
  const codes = new Map()
  const app = await createAppServer({
    dbPath,
    logFile,
    backupIntervalMs: 0,
    logVerificationCode: (email, code) => codes.set(email, code),
    ...extraOpts,
  })
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done))
  const base = `http://127.0.0.1:${app.server.address().port}`

  const api = async (path, { method = 'GET', body, headers = {} } = {}) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
    const text = await res.text()
    return {
      status: res.status,
      etag: res.headers.get('etag'),
      cookie: res.headers.get('set-cookie')?.split(';')[0] ?? '',
      body: text ? JSON.parse(text) : null,
    }
  }

  // Register primary user
  await api('/api/register/code', {
    method: 'POST',
    body: { email: 'hub-owner@example.com' },
  })
  const reg = await api('/api/register', {
    method: 'POST',
    body: {
      email: 'hub-owner@example.com',
      password: 'strong-password-123',
      code: codes.get('hub-owner@example.com'),
    },
  })
  assert.equal(reg.status, 201)
  const ownerCookie = reg.cookie
  const ownerId = reg.body.data.id

  // Seed habits + an active timer
  const seed = {
    habitPlans: [
      {
        id: 'plan-1',
        name: '每日计划',
        schedule: { period: 'week', interval: 1 },
        habits: [
          {
            id: 'habit-read',
            name: '阅读 20 分钟',
            schedule: { period: 'day', interval: 1 },
            target: { type: 'completion-days', count: 5 },
            karmaPoints: 5,
            allowMultipleCheckInsPerDay: false,
            tagIds: [],
            iconId: 'life.book_open',
            streakBonusPerPeriod: 2,
            streakBonusCap: 6,
          },
          {
            id: 'habit-focus',
            name: '专注运动',
            schedule: { period: 'week', interval: 1 },
            target: { type: 'check-in-count', count: 4 },
            karmaPoints: 10,
            allowMultipleCheckInsPerDay: false,
            tagIds: [],
            iconId: 'life.dumbbell',
            timed: true,
            expectedDurationMinutes: 30,
          },
        ],
      },
    ],
    independentHabits: [
      {
        id: 'habit-water',
        name: '喝水',
        schedule: { period: 'day', interval: 1 },
        target: { type: 'check-in-count', count: 6 },
        karmaPoints: 2,
        allowMultipleCheckInsPerDay: true,
        tagIds: [],
        iconId: 'life.water_glass',
      },
    ],
    activePlanId: 'plan-1',
    checkIns: [],
    timedActivities: [
      {
        id: 'timed-active-1',
        title: '专注运动',
        habitId: 'habit-focus',
        startedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
        autoEndAt: new Date(Date.now() + 25 * 60_000).toISOString(),
        tagIds: [],
      },
    ],
    transactions: [],
    eventRecords: [],
    karmaEntries: [{ id: 'ke-init', points: 100, source: { type: 'manual', label: '初始' }, detail: '初始', occurredAt: '2026-12-01T00:00:00.000Z' }],
    tags: [],
    wishes: [],
    visions: [],
    floristryUnlocks: [],
    weeklyReflections: {},
  }
  const putRes = await api('/api/data', {
    method: 'PUT',
    headers: { Cookie: ownerCookie },
    body: { revision: 0, payload: seed },
  })
  assert.equal(putRes.status, 200)

  return { root, dbPath, logFile, app, base, api, codes, ownerCookie, ownerId }
}

test('AC-D01-02 & AC-D01-03: pairing, single-use code, revocation, least-privilege isolation, and log scrubbing', async () => {
  const ctx = await setupServerWithUser()
  try {
    // 1. Issue pair code as logged-in owner
    const codeRes = await ctx.api('/api/device/pair/code', {
      method: 'POST',
      headers: { Cookie: ctx.ownerCookie },
      body: { deviceName: '书桌 Karma Hub', timezone: 'Asia/Shanghai' },
    })
    assert.equal(codeRes.status, 201)
    const pairCode = codeRes.body.data.pairCode
    assert.match(pairCode, /^[23456789A-HJ-NP-Z]{6}$/)

    // 2. Public-IP pair claim attempt must be rejected with 403 / 40300 (LAN-only pairing)
    const publicClaimRes = await ctx.api('/api/device/pair/claim', {
      method: 'POST',
      headers: { 'X-Forwarded-For': '203.0.113.42' },
      body: { pairCode, hardwareId: 'public-attacker-01' },
    })
    assert.equal(publicClaimRes.status, 403)
    assert.equal(publicClaimRes.body.code, 40300)

    // 2b. Claim pair code from LAN -> receive kl_dev_* token
    const claimRes = await ctx.api('/api/device/pair/claim', {
      method: 'POST',
      body: { pairCode, hardwareId: 'esp32s3-test-01', firmwareVersion: '0.1.0' },
    })
    assert.equal(claimRes.status, 201)
    const { deviceId, deviceToken } = claimRes.body.data
    assert.ok(deviceToken.startsWith('kl_dev_'))
    assert.equal(deviceToken.length, 7 + 64)

    // 3. Reusing same pair code is rejected
    const reuseRes = await ctx.api('/api/device/pair/claim', {
      method: 'POST',
      body: { pairCode },
    })
    assert.equal(reuseRes.status, 400)
    assert.equal(reuseRes.body.code, 40001)

    // 4. Least-privilege isolation: Device Token MUST be rejected on all non-device endpoints
    const devHeaders = { Authorization: `Bearer ${deviceToken}` }
    for (const [method, path] of [
      ['GET', '/api/data'],
      ['GET', '/api/data/diff?sinceRevision=0'],
      ['GET', '/api/session'],
      ['GET', '/api/subaccounts'],
      ['GET', '/api/backups'],
      ['POST', '/api/shop/actions'],
      ['GET', '/api/program-releases'],
      ['POST', '/api/device/pair/code'],
      ['GET', '/api/device/bindings'],
    ]) {
      const blocked = await ctx.api(path, {
        method,
        headers: devHeaders,
        body: method === 'POST' ? {} : undefined,
      })
      assert.equal(blocked.status, 401, `${method} ${path} should reject device token with 401`)
    }

    // 5. Device can access /api/device/today
    const todayRes = await ctx.api('/api/device/today', { headers: devHeaders })
    assert.equal(todayRes.status, 200)
    assert.equal(todayRes.body.data.apiVersion, 'kl-d01.v1')
    assert.equal(todayRes.body.data.timezone, 'Asia/Shanghai')
    assert.equal(todayRes.body.data.habits.length, 3)
    assert.equal(todayRes.body.data.activeTimers.length, 1)
    assert.ok(todayRes.etag)

    // 6. ETag 304 check
    const notMod = await ctx.api('/api/device/today', {
      headers: { ...devHeaders, 'If-None-Match': todayRes.etag },
    })
    assert.equal(notMod.status, 304)

    // 7. Pagination check (no silent truncation)
    const page1 = await ctx.api('/api/device/today?offset=0&limit=2', {
      headers: devHeaders,
    })
    assert.equal(page1.body.data.habits.length, 2)
    assert.equal(page1.body.data.paging.total, 3)
    assert.equal(page1.body.data.paging.hasMore, true)
    assert.equal(page1.body.data.paging.nextOffset, 2)

    // 8. Owner lists bindings & revokes device -> immediate 401
    const listRes = await ctx.api('/api/device/bindings', {
      headers: { Cookie: ctx.ownerCookie },
    })
    assert.equal(listRes.status, 200)
    assert.equal(listRes.body.data.devices.length, 1)
    assert.equal(listRes.body.data.devices[0].deviceId, deviceId)

    const revokeRes = await ctx.api(`/api/device/bindings/${deviceId}`, {
      method: 'DELETE',
      headers: { Cookie: ctx.ownerCookie },
    })
    assert.equal(revokeRes.status, 200)

    const afterRevoke = await ctx.api('/api/device/today', { headers: devHeaders })
    assert.equal(afterRevoke.status, 401)
    assert.equal(afterRevoke.body.code, 40100)

    // 9. Log scrubbing: raw pairCode and deviceToken must never appear in logs
    await ctx.app.close()
    const logText = readFileSync(ctx.logFile, 'utf8')
    assert.ok(!logText.includes(deviceToken), 'deviceToken must not leak to logs')
    assert.ok(!logText.includes(pairCode), 'pairCode must not leak to logs')
    assert.ok(logText.includes(deviceId), 'deviceId should be logged for auditability')
  } finally {
    await ctx.app.close().catch(() => {})
    rmSync(ctx.root, { recursive: true, force: true })
  }
})

test('AC-D01-05..08: idempotent check-in, request_hash conflict, authoritative karma, undo, batch sync, and Web diff interop', async () => {
  const ctx = await setupServerWithUser()
  try {
    const codeRes = await ctx.api('/api/device/pair/code', {
      method: 'POST',
      headers: { Cookie: ctx.ownerCookie },
      body: { deviceName: 'Hub', timezone: 'Asia/Shanghai' },
    })
    const claimRes = await ctx.api('/api/device/pair/claim', {
      method: 'POST',
      body: { pairCode: codeRes.body.data.pairCode },
    })
    const devHeaders = { Authorization: `Bearer ${claimRes.body.data.deviceToken}` }

    // 1. Create check-in with spoofed karmaPoints -> server ignores spoofed value
    const ci1 = await ctx.api('/api/device/checkins', {
      method: 'POST',
      headers: devHeaders,
      body: {
        clientMutationId: 'mut-checkin-0001',
        habitId: 'habit-read',
        karmaPoints: 9999,
      },
    })
    assert.equal(ci1.status, 201)
    assert.equal(ci1.body.data.status, 'applied')
    assert.equal(ci1.body.data.idempotentReplay, false)
    assert.equal(ci1.body.data.checkIn.karmaPoints, 5) // authoritative, NOT 9999
    assert.equal(ci1.body.data.karma.total, 105)
    const revAfterCi1 = ci1.body.data.revision

    // 2. Retry same clientMutationId with identical payload -> 200 idempotent replay
    const replay = await ctx.api('/api/device/checkins', {
      method: 'POST',
      headers: devHeaders,
      body: {
        clientMutationId: 'mut-checkin-0001',
        habitId: 'habit-read',
      },
    })
    assert.equal(replay.status, 200)
    assert.equal(replay.body.data.status, 'duplicate')
    assert.equal(replay.body.data.idempotentReplay, true)
    assert.equal(replay.body.data.revision, revAfterCi1)
    assert.equal(replay.body.data.karma.total, 105)

    // 3. Same clientMutationId with DIFFERENT payload -> 409 conflict
    const conflictMut = await ctx.api('/api/device/checkins', {
      method: 'POST',
      headers: devHeaders,
      body: {
        clientMutationId: 'mut-checkin-0001',
        habitId: 'habit-water',
      },
    })
    assert.equal(conflictMut.status, 409)
    assert.equal(conflictMut.body.code, 40900)

    // 4. Single habit second check-in same day with new mutationId -> 409
    const dupDay = await ctx.api('/api/device/checkins', {
      method: 'POST',
      headers: devHeaders,
      body: {
        clientMutationId: 'mut-checkin-0002',
        habitId: 'habit-read',
      },
    })
    assert.equal(dupDay.status, 409)
    assert.equal(dupDay.body.code, 40900)

    // 5. Offline >14d rejected (400) & future >5m rejected (400)
    const tooOld = await ctx.api('/api/device/checkins', {
      method: 'POST',
      headers: devHeaders,
      body: {
        clientMutationId: 'mut-old-0001',
        habitId: 'habit-water',
        occurredAt: new Date(Date.now() - 15 * 86_400_000).toISOString(),
      },
    })
    assert.equal(tooOld.status, 400)

    const tooFuture = await ctx.api('/api/device/checkins', {
      method: 'POST',
      headers: devHeaders,
      body: {
        clientMutationId: 'mut-fut-0001',
        habitId: 'habit-water',
        occurredAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      },
    })
    assert.equal(tooFuture.status, 400)

    // 6. Undo check-in + idempotent undo replay
    const delId = ci1.body.data.checkIn.id
    const del1 = await ctx.api(
      `/api/device/checkins/${delId}?clientMutationId=mut-undo-0001`,
      { method: 'DELETE', headers: devHeaders },
    )
    assert.equal(del1.status, 200)
    assert.equal(del1.body.data.karma.total, 100)

    const delReplay = await ctx.api(
      `/api/device/checkins/${delId}?clientMutationId=mut-undo-0001`,
      { method: 'DELETE', headers: devHeaders },
    )
    assert.equal(delReplay.status, 200)
    assert.equal(delReplay.body.data.idempotentReplay, true)

    // 7. Batch sync with mixed applied / duplicate / expired / payload-mismatch
    const batchRes = await ctx.api('/api/device/sync/batch', {
      method: 'POST',
      headers: devHeaders,
      body: {
        mutations: [
          {
            clientMutationId: 'batch-w-0001',
            type: 'checkin.create',
            habitId: 'habit-water',
            occurredAt: new Date(Date.now() - 60_000).toISOString(),
          },
          {
            clientMutationId: 'batch-w-0001',
            type: 'checkin.create',
            habitId: 'habit-water',
            occurredAt: new Date(Date.now() - 60_000).toISOString(),
          },
          {
            clientMutationId: 'batch-w-0001',
            type: 'checkin.create',
            habitId: 'habit-read',
          },
          {
            clientMutationId: 'batch-old-001',
            type: 'checkin.create',
            habitId: 'habit-water',
            occurredAt: new Date(Date.now() - 20 * 86_400_000).toISOString(),
          },
        ],
      },
    })
    assert.equal(batchRes.status, 200)
    assert.deepEqual(batchRes.body.data.summary, {
      applied: 1,
      duplicate: 1,
      rejected: 2,
    })
    assert.equal(batchRes.body.data.karma.total, 102)

    // 8. Web client incremental diff interoperability (revision 1 -> latest)
    const diffRes = await ctx.api('/api/data/diff?sinceRevision=1', {
      headers: { Cookie: ctx.ownerCookie },
    })
    assert.equal(diffRes.status, 200)
    assert.equal(diffRes.body.data.status, 'diff')
    assert.equal(diffRes.body.data.summary.karmaBalance, 102)

    // 9. Concurrency: Web writes a transaction while Device checks in -> both preserved
    const webBefore = await ctx.api('/api/data', {
      headers: { Cookie: ctx.ownerCookie },
    })
    const webRev = webBefore.body.data.revision
    const webData = webBefore.body.data.payload
    webData.transactions.unshift({
      id: 'tx-web-concurrent',
      type: 'expense',
      amount: 18,
      currency: 'CNY',
      category: '餐饮',
      occurredAt: new Date().toISOString(),
      tagIds: [],
    })
    const [webPut, devCheckIn] = await Promise.all([
      ctx.api('/api/data', {
        method: 'PUT',
        headers: { Cookie: ctx.ownerCookie },
        body: { revision: webRev, payload: webData },
      }),
      ctx.api('/api/device/checkins', {
        method: 'POST',
        headers: devHeaders,
        body: {
          clientMutationId: 'mut-concurrent-01',
          habitId: 'habit-water',
        },
      }),
    ])
    assert.equal(webPut.status, 200)
    assert.equal(devCheckIn.status, 201)

    const finalSnap = await ctx.api('/api/data', {
      headers: { Cookie: ctx.ownerCookie },
    })
    assert.ok(
      finalSnap.body.data.payload.transactions.some(
        (t) => t.id === 'tx-web-concurrent',
      ),
    )
    assert.ok(
      finalSnap.body.data.payload.checkIns.some(
        (c) => c.id === devCheckIn.body.data.checkIn.id,
      ),
    )
  } finally {
    await ctx.app.close().catch(() => {})
    rmSync(ctx.root, { recursive: true, force: true })
  }
})

test('AC-D01-09: pair/claim rate limit returns 42900 and legacy DB migrates cleanly', async () => {
  const ctx = await setupServerWithUser()
  try {
    // 5 failed claim attempts within 1 minute -> 6th returns 42900
    for (let i = 0; i < 5; i += 1) {
      const r = await ctx.api('/api/device/pair/claim', {
        method: 'POST',
        body: { pairCode: 'AAAAAA' },
      })
      assert.equal(r.status, 400)
    }
    const limited = await ctx.api('/api/device/pair/claim', {
      method: 'POST',
      body: { pairCode: 'AAAAAA' },
    })
    assert.equal(limited.status, 429)
    assert.equal(limited.body.code, 42900)

    // Legacy DB upgrade test: create a pre-KL-D01 SQLite DB without device_* tables
    const legacyPath = join(ctx.root, 'legacy.sqlite')
    const raw = new DatabaseSync(legacyPath)
    raw.exec(`
      CREATE TABLE users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, parent_user_id TEXT, enabled INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
      CREATE TABLE account_data (user_id TEXT PRIMARY KEY, revision INTEGER NOT NULL DEFAULT 0, payload TEXT NOT NULL, updated_at TEXT NOT NULL);
      INSERT INTO users VALUES ('u1', 'legacy@example.com', 'hash', NULL, 1, '2026-01-01T00:00:00.000Z');
      INSERT INTO account_data VALUES ('u1', 3, '{"habitPlans":[],"checkIns":[],"transactions":[],"eventRecords":[],"karmaEntries":[],"tags":[],"activePlanId":""}', '2026-01-01T00:00:00.000Z');
    `)
    raw.close()

    const upgraded = openDatabase(legacyPath)
    const tables = upgraded
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all()
      .map((r) => r.name)
    assert.ok(tables.includes('device_pair_codes'))
    assert.ok(tables.includes('device_tokens'))
    assert.ok(tables.includes('device_mutations'))
    const preserved = upgraded
      .prepare('SELECT revision FROM account_data WHERE user_id = ?')
      .get('u1')
    assert.equal(preserved.revision, 3)
    upgraded.close()
  } finally {
    await ctx.app.close().catch(() => {})
    rmSync(ctx.root, { recursive: true, force: true })
  }
})
