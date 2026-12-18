import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createAppServer } from './index.mjs'
import { openDatabase, createUser, updateData } from './db.mjs'
import { createAuthService } from './auth-service.mjs'
import { createDeviceService } from './device-service.mjs'
import { createHabitService } from './habit-service.mjs'
import { createActionService } from './action-service.mjs'
import { calculateHabitStreak } from '../shared/habit-domain.mjs'

async function startTestServer(t) {
  const root = mkdtempSync(join(tmpdir(), 'karma-actions-test-'))
  const dbPath = join(root, 'data', 'karma.sqlite')
  const codes = new Map()
  const app = await createAppServer({
    dbPath,
    backupDir: join(root, 'backups'),
    backupIntervalMs: 0,
    logVerificationCode: (email, code) => codes.set(email, code),
  })
  const address = await app.listen({ port: 0, host: '127.0.0.1' })
  const base = typeof address === 'string' ? address : `http://127.0.0.1:${address.port}`

  t.after(async () => {
    await app.close()
    rmSync(root, { recursive: true, force: true })
  })

  async function api(path, { method = 'GET', headers = {}, body } = {}) {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
    const text = await res.text()
    const json = text ? JSON.parse(text) : null
    return { status: res.status, headers: res.headers, json }
  }

  async function createOwner(email = 'owner@example.com', password = 'password12345') {
    const reqCode = await api('/api/setup/code', {
      method: 'POST',
      body: { email },
    })
    assert.equal(reqCode.status, 200)
    const setup = await api('/api/setup', {
      method: 'POST',
      body: { email, password, code: codes.get(email) },
    })
    assert.equal(setup.status, 201)
    const cookie = setup.headers.get('set-cookie').split(';')[0]
    return { cookie, user: setup.json.data }
  }

  async function createChild(ownerCookie, email = 'child@example.com', password = 'childpassword123') {
    const reqCode = await api('/api/subaccounts/code', {
      method: 'POST',
      headers: { Cookie: ownerCookie },
      body: { email },
    })
    assert.equal(reqCode.status, 200)
    const created = await api('/api/subaccounts', {
      method: 'POST',
      headers: { Cookie: ownerCookie },
      body: { email, password, code: codes.get(email) },
    })
    assert.equal(created.status, 201)
    const login = await api('/api/login', {
      method: 'POST',
      body: { email, password },
    })
    assert.equal(login.status, 200)
    const cookie = login.headers.get('set-cookie').split(';')[0]
    return { cookie, user: login.json.data }
  }

  async function pairDevice(userCookie, { deviceName = 'Test Hub', scopes, timezone = 'Asia/Shanghai' } = {}) {
    const codeRes = await api('/api/device/pair/code', {
      method: 'POST',
      headers: { Cookie: userCookie },
      body: { deviceName, ...(scopes ? { scopes } : {}), timezone },
    })
    assert.equal(codeRes.status, 201)
    const claimRes = await api('/api/device/pair/claim', {
      method: 'POST',
      body: { pairCode: codeRes.json.data.pairCode, hardwareId: 'hw-test-1' },
    })
    assert.equal(claimRes.status, 201)
    return {
      deviceId: claimRes.json.data.deviceId,
      token: claimRes.json.data.deviceToken,
      accountFingerprint: claimRes.json.data.accountFingerprint,
      timezone: claimRes.json.data.timezone,
      tzOffsetMinutes: claimRes.json.data.tzOffsetMinutes,
      authHeader: { Authorization: `Bearer ${claimRes.json.data.deviceToken}` },
    }
  }

  async function seedAccount(cookie, overrides = {}) {
    const payload = {
      schemaVersion: 1,
      habitPlans: [
        {
          id: 'plan-1',
          name: '日常节奏',
          schedule: { period: 'week', interval: 1 },
          habits: [
            {
              id: 'habit-read',
              name: '阅读 20 分钟',
              schedule: { period: 'day', interval: 1 },
              target: { type: 'completion-days', count: 3 },
              karmaPoints: 5,
              allowMultipleCheckInsPerDay: false,
              tagIds: ['tag-read'],
              iconId: 'life.book_open',
              streakBonusPerPeriod: 2,
              streakBonusCap: 5,
            },
            {
              id: 'habit-focus',
              name: '专注冥想',
              schedule: { period: 'day', interval: 1 },
              target: { type: 'completion-days', count: 1 },
              karmaPoints: 8,
              allowMultipleCheckInsPerDay: false,
              timed: true,
              expectedDurationMinutes: 20,
              tagIds: [],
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
        {
          id: 'habit-late',
          name: '睡前拉伸',
          schedule: { period: 'day', interval: 1 },
          target: { type: 'completion-days', count: 1 },
          karmaPoints: 3,
          allowMultipleCheckInsPerDay: false,
          dayStartHour: 4,
          tagIds: [],
        },
        {
          id: 'habit-archived',
          name: '旧习惯',
          schedule: { period: 'day', interval: 1 },
          target: { type: 'completion-days', count: 1 },
          karmaPoints: 1,
          allowMultipleCheckInsPerDay: false,
          archivedAt: '2026-01-01T00:00:00.000Z',
          tagIds: [],
        },
      ],
      activePlanId: 'plan-1',
      checkIns: [],
      timedActivities: [],
      transactions: [],
      eventRecords: [],
      karmaEntries: [
        {
          id: 'ke-init',
          points: 100,
          source: { type: 'manual', label: '初始' },
          detail: '初始',
          occurredAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      tags: [],
      wishes: [],
      visions: [],
      floristryUnlocks: [],
      weeklyReflections: {},
      ...overrides,
    }
    const put = await api('/api/data', {
      method: 'PUT',
      headers: { Cookie: cookie },
      body: { revision: 0, payload },
    })
    assert.equal(put.status, 200)
    return put.json.data.revision
  }

  return { app, db: app.db, api, createOwner, createChild, pairDevice, seedAccount }
}

test('AC-A01-01, AC-A01-02, AC-A01-11: single habit checkIn, idempotent replay after timeout, and same-day duplicate rejection', async (t) => {
  const ctx = await startTestServer(t)
  const { cookie } = await ctx.createOwner()
  const rev0 = await ctx.seedAccount(cookie)

  // Query habit.listToday & habit.getProgress
  const listRes = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: {
      actionId: 'habit.listToday',
      version: 1,
      input: { timezone: 'Asia/Shanghai' },
    },
  })
  assert.equal(listRes.status, 200)
  assert.equal(listRes.json.data.executionId, null)
  assert.equal(listRes.json.data.status, 'succeeded')
  assert.equal(listRes.json.data.result.habits.length, 4) // excludes archived
  assert.equal(listRes.json.data.result.planProgress.totalHabits, 2)

  // AC-A01-01: normal habit check-in
  const checkInRes = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: {
      actionId: 'habit.checkIn',
      version: 1,
      idempotencyKey: 'req-single-0001',
      input: { habitId: 'habit-read', note: '晨读' },
      context: { timezone: 'Asia/Shanghai' },
    },
  })
  assert.equal(checkInRes.status, 201)
  const d1 = checkInRes.json.data
  assert.equal(d1.status, 'applied')
  assert.equal(d1.idempotentReplay, false)
  assert.equal(d1.revision, rev0 + 1)
  assert.equal(d1.result.checkIn.karmaPoints, 5)
  assert.equal(d1.result.karma.total, 105)
  assert.equal(d1.feedback.undoable, true)
  assert.equal(d1.feedback.undoExecutionId, d1.executionId)

  // AC-A01-02 & AC-A01-11: retry with same idempotencyKey returns identical result without duplicating
  const replayRes = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: {
      actionId: 'habit.checkIn',
      version: 1,
      idempotencyKey: 'req-single-0001',
      input: { habitId: 'habit-read', note: '晨读' },
      context: { timezone: 'Asia/Shanghai' },
    },
  })
  assert.equal(replayRes.status, 200)
  assert.equal(replayRes.json.data.status, 'replayed')
  assert.equal(replayRes.json.data.idempotentReplay, true)
  assert.equal(replayRes.json.data.executionId, d1.executionId)
  assert.equal(replayRes.json.data.result.checkIn.id, d1.result.checkIn.id)
  assert.equal(replayRes.json.data.revision, d1.revision)
  assert.equal(replayRes.json.data.result.karma.total, 105)

  // AC-A01-02: different idempotencyKey on same day -> 409 conflict, no duplicate check-in/karma
  const dupRes = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: {
      actionId: 'habit.checkIn',
      version: 1,
      idempotencyKey: 'req-single-0002',
      input: { habitId: 'habit-read' },
      context: { timezone: 'Asia/Shanghai' },
    },
  })
  assert.equal(dupRes.status, 409)
  assert.equal(dupRes.json.code, 40900)

  // Verify progress reflects only 1 check-in
  const progRes = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: {
      actionId: 'habit.getProgress',
      input: { habitId: 'habit-read', timezone: 'Asia/Shanghai' },
    },
  })
  assert.equal(progRes.status, 200)
  assert.equal(progRes.json.data.result.habit.todayCount, 1)
  assert.equal(progRes.json.data.result.karma.total, 105)
})

test('AC-A01-03, AC-A01-04, AC-A01-05, AC-A01-06: counter increment, consecutive increments, hash conflict, and targeted undo', async (t) => {
  const ctx = await startTestServer(t)
  const { cookie } = await ctx.createOwner()
  await ctx.seedAccount(cookie)

  // AC-A01-03: increment default delta=1
  const inc1 = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: {
      actionId: 'habit.increment',
      idempotencyKey: 'req-water-0001',
      input: { habitId: 'habit-water' },
    },
  })
  assert.equal(inc1.status, 201)
  assert.equal(inc1.json.data.result.delta, 1)
  assert.equal(inc1.json.data.result.checkIns.length, 1)
  assert.equal(inc1.json.data.result.habitProgress.todayCount, 1)
  assert.equal(inc1.json.data.result.karma.total, 102)

  // AC-A01-04: different idempotencyKey allows legitimate consecutive increment (delta=3, never toggles)
  const inc2 = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: {
      actionId: 'habit.increment',
      idempotencyKey: 'req-water-0002',
      input: { habitId: 'habit-water', delta: 3 },
    },
  })
  assert.equal(inc2.status, 201)
  assert.equal(inc2.json.data.result.delta, 3)
  assert.equal(inc2.json.data.result.checkIns.length, 3)
  assert.equal(inc2.json.data.result.habitProgress.todayCount, 4)
  assert.equal(inc2.json.data.result.karma.total, 108)

  // Validate delta upper bound (>20 rejected)
  const badDelta = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: {
      actionId: 'habit.increment',
      idempotencyKey: 'req-water-bad-delta',
      input: { habitId: 'habit-water', delta: 21 },
    },
  })
  assert.equal(badDelta.status, 400)

  // AC-A01-05: same idempotencyKey with different parameters -> 409 conflict
  const conflict = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: {
      actionId: 'habit.increment',
      idempotencyKey: 'req-water-0002',
      input: { habitId: 'habit-water', delta: 2 },
    },
  })
  assert.equal(conflict.status, 409)
  assert.equal(conflict.json.code, 40900)

  // AC-A01-06a: undo specific checkInId via habit.undoCheckIn -> other 3 remain intact
  const firstCheckInId = inc1.json.data.result.checkIns[0].id
  const undoOne = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: {
      actionId: 'habit.undoCheckIn',
      idempotencyKey: 'req-undo-ci-0001',
      input: { checkInId: firstCheckInId },
    },
  })
  assert.equal(undoOne.status, 201)
  assert.equal(undoOne.json.data.result.deletedCheckInId, firstCheckInId)
  assert.equal(undoOne.json.data.result.karmaDelta, -2)
  assert.equal(undoOne.json.data.result.habitProgress.todayCount, 3)
  assert.equal(undoOne.json.data.result.karma.total, 106)

  // AC-A01-06b: undo second execution (delta=3) via POST /api/actions/executions/:id/undo
  const exec2Id = inc2.json.data.executionId
  const execGet = await ctx.api(`/api/actions/executions/${exec2Id}`, {
    headers: { Cookie: cookie },
  })
  assert.equal(execGet.status, 200)
  assert.equal(execGet.json.data.undoable, true)

  const undoExec = await ctx.api(`/api/actions/executions/${exec2Id}/undo`, {
    method: 'POST',
    headers: { Cookie: cookie },
    body: { idempotencyKey: 'req-undo-exec-0002' },
  })
  assert.equal(undoExec.status, 200)
  assert.equal(undoExec.json.data.deletedCheckInIds.length, 3)
  assert.equal(undoExec.json.data.karmaDelta, -6)
  assert.equal(undoExec.json.data.karma.total, 100)

  // Replaying same undo idempotencyKey returns 200 replayed
  const undoReplay = await ctx.api(`/api/actions/executions/${exec2Id}/undo`, {
    method: 'POST',
    headers: { Cookie: cookie },
    body: { idempotencyKey: 'req-undo-exec-0002' },
  })
  assert.equal(undoReplay.status, 200)
  assert.equal(undoReplay.json.data.idempotentReplay, true)

  // Second undo with different key returns 409
  const undoAgain = await ctx.api(`/api/actions/executions/${exec2Id}/undo`, {
    method: 'POST',
    headers: { Cookie: cookie },
    body: { idempotencyKey: 'req-undo-exec-0003' },
  })
  assert.equal(undoAgain.status, 409)
})

test('AC-A01-07 & AC-A01-08: account/subaccount isolation, read-only device restrictions, and scope-filtered action discovery', async (t) => {
  const ctx = await startTestServer(t)
  const owner = await ctx.createOwner()
  await ctx.seedAccount(owner.cookie)
  const child = await ctx.createChild(owner.cookie)
  await ctx.seedAccount(child.cookie, {
    habitPlans: [
      {
        id: 'child-plan',
        name: '子账号计划',
        schedule: { period: 'day', interval: 1 },
        habits: [
          {
            id: 'child-habit-1',
            name: '写作业',
            schedule: { period: 'day', interval: 1 },
            target: { type: 'completion-days', count: 1 },
            karmaPoints: 5,
            allowMultipleCheckInsPerDay: false,
            tagIds: [],
          },
        ],
      },
    ],
    independentHabits: [],
    activePlanId: 'child-plan',
  })

  // Owner checks in own habit
  const ownerCheckIn = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: owner.cookie },
    body: {
      actionId: 'habit.checkIn',
      idempotencyKey: 'owner-ci-00001',
      input: { habitId: 'habit-read' },
    },
  })
  assert.equal(ownerCheckIn.status, 201)
  const ownerExecId = ownerCheckIn.json.data.executionId
  const ownerCiId = ownerCheckIn.json.data.result.checkIn.id

  // AC-A01-07: child cannot read or mutate owner's habit, checkIn, or execution (even with spoofed userId)
  const crossProgress = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: child.cookie },
    body: {
      actionId: 'habit.getProgress',
      userId: owner.user.id,
      input: { habitId: 'habit-read' },
    },
  })
  assert.equal(crossProgress.status, 404)

  const crossUndoCi = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: child.cookie },
    body: {
      actionId: 'habit.undoCheckIn',
      idempotencyKey: 'child-cross-undo-1',
      input: { checkInId: ownerCiId },
    },
  })
  assert.equal(crossUndoCi.status, 404)

  const crossExecGet = await ctx.api(`/api/actions/executions/${ownerExecId}`, {
    headers: { Cookie: child.cookie },
  })
  assert.equal(crossExecGet.status, 404)

  const crossExecUndo = await ctx.api(`/api/actions/executions/${ownerExecId}/undo`, {
    method: 'POST',
    headers: { Cookie: child.cookie },
    body: { idempotencyKey: 'child-cross-undo-2' },
  })
  assert.equal(crossExecUndo.status, 404)

  // Owner cannot operate child's habit either
  const ownerCross = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: owner.cookie },
    body: {
      actionId: 'habit.checkIn',
      idempotencyKey: 'owner-cross-0001',
      input: { habitId: 'child-habit-1' },
    },
  })
  assert.equal(ownerCross.status, 404)

  // AC-A01-08: read-only device (only ["device:read"])
  const roDevice = await ctx.pairDevice(owner.cookie, {
    deviceName: 'Read Only Screen',
    scopes: ['device:read'],
  })

  // GET /api/actions returns ONLY authorized read-only query subset (zero mutation actions)
  const listForRo = await ctx.api('/api/actions', { headers: roDevice.authHeader })
  assert.equal(listForRo.status, 200)
  const roIds = listForRo.json.data.actions.map((a) => a.actionId).sort()
  assert.deepEqual(roIds, [
    'event.listToday',
    'habit.getProgress',
    'habit.listToday',
    'stats.summary',
    'tag.list',
    'timer.listActive',
    'transaction.listToday',
  ])
  assert.ok(listForRo.json.data.actions.every((a) => a.kind === 'query'))

  // GET /api/actions/habit.checkIn returns 403 for read-only device
  const getWriteActionForRo = await ctx.api('/api/actions/habit.checkIn', {
    headers: roDevice.authHeader,
  })
  assert.equal(getWriteActionForRo.status, 403)

  // Read-only device can execute query actions
  const roQuery = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: roDevice.authHeader,
    body: { actionId: 'habit.listToday', input: {} },
  })
  assert.equal(roQuery.status, 200)

  // Read-only device CANNOT execute write actions or undo
  for (const body of [
    { actionId: 'habit.checkIn', idempotencyKey: 'ro-write-001', input: { habitId: 'habit-read' } },
    { actionId: 'habit.increment', idempotencyKey: 'ro-write-002', input: { habitId: 'habit-water' } },
    { actionId: 'habit.undoCheckIn', idempotencyKey: 'ro-write-003', input: { checkInId: ownerCiId } },
  ]) {
    const res = await ctx.api('/api/actions/execute', {
      method: 'POST',
      headers: roDevice.authHeader,
      body,
    })
    assert.equal(res.status, 403)
    assert.equal(res.json.code, 40300)
  }

  const roUndoExec = await ctx.api(`/api/actions/executions/${ownerExecId}/undo`, {
    method: 'POST',
    headers: roDevice.authHeader,
    body: { idempotencyKey: 'ro-undo-exec-001' },
  })
  assert.equal(roUndoExec.status, 403)

  // Unauthenticated access rejected with 401
  const unauth = await ctx.api('/api/actions')
  assert.equal(unauth.status, 401)
})

test('AC-A01-09: incompatible habit types and archived habits are rejected', async (t) => {
  const ctx = await startTestServer(t)
  const { cookie } = await ctx.createOwner()
  await ctx.seedAccount(cookie)

  // Counter habit with habit.checkIn -> 409
  const counterAsSingle = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: {
      actionId: 'habit.checkIn',
      idempotencyKey: 'mismatch-0001',
      input: { habitId: 'habit-water' },
    },
  })
  assert.equal(counterAsSingle.status, 409)

  // Single habit with habit.increment -> 409
  const singleAsCounter = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: {
      actionId: 'habit.increment',
      idempotencyKey: 'mismatch-0002',
      input: { habitId: 'habit-read' },
    },
  })
  assert.equal(singleAsCounter.status, 409)

  // Timed habit with both habit.checkIn and habit.increment -> 409
  const timedCheckIn = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: {
      actionId: 'habit.checkIn',
      idempotencyKey: 'mismatch-0003',
      input: { habitId: 'habit-focus' },
    },
  })
  assert.equal(timedCheckIn.status, 409)

  const timedInc = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: {
      actionId: 'habit.increment',
      idempotencyKey: 'mismatch-0004',
      input: { habitId: 'habit-focus' },
    },
  })
  assert.equal(timedInc.status, 409)

  // Archived habit rejected -> 409
  const archivedRes = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: {
      actionId: 'habit.checkIn',
      idempotencyKey: 'mismatch-0005',
      input: { habitId: 'habit-archived' },
    },
  })
  assert.equal(archivedRes.status, 409)
})

test('AC-A01-10: cross-day timezone and dayStartHour behavior matches domain rules', async (t) => {
  const ctx = await startTestServer(t)
  const { cookie } = await ctx.createOwner()
  await ctx.seedAccount(cookie)

  // Build two recent timestamps within 14 days:
  // Yesterday 22:00 Asia/Shanghai and Today 02:30 Asia/Shanghai (same habit day when dayStartHour = 4)
  const now = new Date()
  const y = now.getUTCFullYear()
  const m = now.getUTCMonth()
  const d = now.getUTCDate() - 2
  // 22:00 Asia/Shanghai = 14:00 UTC same date; next day 02:30 Asia/Shanghai = 18:30 UTC same date
  const eveningIso = new Date(Date.UTC(y, m, d, 14, 0, 0)).toISOString()
  const afterMidnightIso = new Date(Date.UTC(y, m, d, 18, 30, 0)).toISOString()
  const afterRolloverIso = new Date(Date.UTC(y, m, d, 20, 30, 0)).toISOString() // 04:30 Asia/Shanghai

  const r1 = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: {
      actionId: 'habit.checkIn',
      idempotencyKey: 'tz-daystart-001',
      input: { habitId: 'habit-late', occurredAt: eveningIso },
      context: { timezone: 'Asia/Shanghai' },
    },
  })
  assert.equal(r1.status, 201)

  // 02:30 Asia/Shanghai is still same habit day (dayStartHour = 4) -> 409
  const r2 = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: {
      actionId: 'habit.checkIn',
      idempotencyKey: 'tz-daystart-002',
      input: { habitId: 'habit-late', occurredAt: afterMidnightIso },
      context: { timezone: 'Asia/Shanghai' },
    },
  })
  assert.equal(r2.status, 409)

  // 04:30 Asia/Shanghai crosses dayStartHour = 4 -> new habit day -> 201
  const r3 = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: {
      actionId: 'habit.checkIn',
      idempotencyKey: 'tz-daystart-003',
      input: { habitId: 'habit-late', occurredAt: afterRolloverIso },
      context: { timezone: 'Asia/Shanghai' },
    },
  })
  assert.equal(r3.status, 201)
})

test('AC-A01-12: database transaction failure rolls back completely without partial writes', async (t) => {
  const ctx = await startTestServer(t)
  const { cookie } = await ctx.createOwner()
  const revBefore = await ctx.seedAccount(cookie)

  // Inject a DB trigger that aborts INSERT into action_executions AFTER account_data was updated
  ctx.db.exec(`
    CREATE TRIGGER fail_action_exec_insert
    BEFORE INSERT ON action_executions
    BEGIN
      SELECT RAISE(ABORT, 'simulated_tx_failure');
    END;
  `)

  const failedRes = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: {
      actionId: 'habit.increment',
      idempotencyKey: 'tx-rollback-0001',
      input: { habitId: 'habit-water', delta: 3 },
    },
  })
  assert.equal(failedRes.status, 500)

  ctx.db.exec('DROP TRIGGER fail_action_exec_insert;')

  // Verify account_data revision & checkIns were rolled back cleanly (zero partial write)
  const dataRes = await ctx.api('/api/data', { headers: { Cookie: cookie } })
  assert.equal(dataRes.status, 200)
  assert.equal(dataRes.json.data.revision, revBefore)
  assert.equal(dataRes.json.data.payload.checkIns.length, 0)
})

test('AC-A01-13 & AC-A01-14: Web parity (diff sync + streak bonus) and KL-D01 Device API compatibility', async (t) => {
  const ctx = await startTestServer(t)
  const { cookie } = await ctx.createOwner()

  // Seed 2 prior completed weeks for habit-read (target: 3 days/week, bonusPerPeriod=2, cap=5 -> +4)
  const now = new Date()
  const monday = new Date(now)
  const dow = monday.getUTCDay()
  monday.setUTCDate(monday.getUTCDate() - (dow === 0 ? 6 : dow - 1))
  monday.setUTCHours(4, 0, 0, 0)
  const priorCheckIns = []
  for (const weekOffset of [-14, -7]) {
    for (const dayOffset of [0, 1, 2]) {
      const dt = new Date(monday)
      dt.setUTCDate(dt.getUTCDate() + weekOffset + dayOffset)
      priorCheckIns.push({
        id: `seed-ci-${weekOffset}-${dayOffset}`,
        habitId: 'habit-read',
        occurredAt: dt.toISOString(),
        karmaPoints: 5,
        tagIds: ['tag-read'],
      })
    }
  }
  const rev0 = await ctx.seedAccount(cookie, { checkIns: priorCheckIns })

  // AC-A01-13: Actions check-in awards exact same streak bonus as shared/Web HS-004 formula (5 + 2*2 = 9)
  const actRes = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: {
      actionId: 'habit.checkIn',
      idempotencyKey: 'parity-streak-001',
      input: { habitId: 'habit-read' },
      context: { timezone: 'Asia/Shanghai' },
    },
  })
  assert.equal(actRes.status, 201)
  assert.equal(actRes.json.data.result.checkIn.karmaPoints, 9)

  // Verify Web incremental diff receives the Action check-in seamlessly
  const diffRes = await ctx.api(`/api/data/diff?sinceRevision=${rev0}`, {
    headers: { Cookie: cookie },
  })
  assert.equal(diffRes.status, 200)
  assert.equal(diffRes.json.data.status, 'diff')
  assert.equal(diffRes.json.data.revision, rev0 + 1)

  // AC-A01-14: KL-D01 Device API endpoints remain 100% compatible
  const device = await ctx.pairDevice(cookie)
  const devToday = await ctx.api('/api/device/today?timezone=Asia/Shanghai', {
    headers: device.authHeader,
  })
  assert.equal(devToday.status, 200)
  assert.equal(devToday.json.data.revision, rev0 + 1)
  const readHabit = devToday.json.data.habits.find((h) => h.id === 'habit-read')
  assert.equal(readHabit.isCompletedToday, true)

  const devCheckIn = await ctx.api('/api/device/checkins', {
    method: 'POST',
    headers: device.authHeader,
    body: {
      clientMutationId: 'dev-compat-0001',
      habitId: 'habit-water',
      timezone: 'Asia/Shanghai',
    },
  })
  assert.equal(devCheckIn.status, 201)
  const devCiId = devCheckIn.json.data.checkIn.id

  const devUndo = await ctx.api(`/api/device/checkins/${devCiId}?clientMutationId=dev-compat-undo-1`, {
    method: 'DELETE',
    headers: device.authHeader,
  })
  assert.equal(devUndo.status, 200)
  assert.equal(devUndo.json.data.deletedCheckInId, devCiId)
})

test('AC-A01-15: concurrent check-ins never lose counts or award duplicate karma', async (t) => {
  const ctx = await startTestServer(t)
  const { cookie } = await ctx.createOwner()
  await ctx.seedAccount(cookie)

  // 1. Concurrent single-habit check-ins with distinct keys -> exactly 1 succeeds (201), rest 409
  const singlePromises = Array.from({ length: 6 }, (_, i) =>
    ctx.api('/api/actions/execute', {
      method: 'POST',
      headers: { Cookie: cookie },
      body: {
        actionId: 'habit.checkIn',
        idempotencyKey: `conc-single-000${i}`,
        input: { habitId: 'habit-read' },
      },
    }),
  )
  const singleResults = await Promise.all(singlePromises)
  const singleOk = singleResults.filter((r) => r.status === 201)
  const singleConflict = singleResults.filter((r) => r.status === 409)
  assert.equal(singleOk.length, 1)
  assert.equal(singleConflict.length, 5)

  // 2. Concurrent counter increments with distinct keys -> all 8 succeed, count = 8, karma = 100 + 5 + 16 = 121
  const counterPromises = Array.from({ length: 8 }, (_, i) =>
    ctx.api('/api/actions/execute', {
      method: 'POST',
      headers: { Cookie: cookie },
      body: {
        actionId: 'habit.increment',
        idempotencyKey: `conc-water-000${i}`,
        input: { habitId: 'habit-water', delta: 1 },
      },
    }),
  )
  const counterResults = await Promise.all(counterPromises)
  assert.equal(counterResults.filter((r) => r.status === 201).length, 8)

  const progress = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: {
      actionId: 'habit.getProgress',
      input: { habitId: 'habit-water', timezone: 'Asia/Shanghai' },
    },
  })
  assert.equal(progress.status, 200)
  assert.equal(progress.json.data.result.habit.todayCount, 8)
  assert.equal(progress.json.data.result.karma.total, 121)
})

test('Joint M0 Review: timed canCheckIn=false, offline replay (14d window & historical snapshot), accountFingerprint, sortOrder, and Retry-After', async (t) => {
  const ctx = await startTestServer(t)
  const owner = await ctx.createOwner()
  const child = await ctx.createChild(owner.cookie)

  await ctx.seedAccount(owner.cookie, {
    habitPlans: [
      {
        id: 'plan-b',
        name: '计划 B',
        sortOrder: 20,
        schedule: { period: 'week', interval: 1 },
        habits: [
          {
            id: 'h-b1',
            name: 'B1',
            sortOrder: 10,
            schedule: { period: 'day', interval: 1 },
            target: { type: 'completion-days', count: 1 },
            karmaPoints: 3,
            allowMultipleCheckInsPerDay: false,
            tagIds: [],
          },
        ],
      },
      {
        id: 'plan-a',
        name: '计划 A',
        sortOrder: 10,
        schedule: { period: 'week', interval: 1 },
        habits: [
          {
            id: 'h-a2',
            name: 'A2',
            sortOrder: 20,
            schedule: { period: 'day', interval: 1 },
            target: { type: 'completion-days', count: 1 },
            karmaPoints: 5,
            allowMultipleCheckInsPerDay: false,
            tagIds: [],
          },
          {
            id: 'h-a1-timed',
            name: 'A1 计时',
            sortOrder: 10,
            schedule: { period: 'day', interval: 1 },
            target: { type: 'completion-days', count: 1 },
            karmaPoints: 8,
            allowMultipleCheckInsPerDay: false,
            timed: true,
            tagIds: [],
          },
        ],
      },
    ],
    independentHabits: [
      {
        id: 'h-ind-2',
        name: '独立 2',
        sortOrder: 20,
        schedule: { period: 'day', interval: 1 },
        target: { type: 'check-in-count', count: 6 },
        karmaPoints: 2,
        allowMultipleCheckInsPerDay: true,
        tagIds: [],
      },
      {
        id: 'h-ind-1',
        name: '独立 1',
        sortOrder: 10,
        schedule: { period: 'day', interval: 1 },
        target: { type: 'check-in-count', count: 6 },
        karmaPoints: 2,
        allowMultipleCheckInsPerDay: true,
        tagIds: [],
      },
    ],
    activePlanId: 'plan-a',
  })

  // 1. accountFingerprint stability across re-pairing & isolation across accounts
  const dev1 = await ctx.pairDevice(owner.cookie, { deviceName: 'Hub #1', timezone: 'Asia/Shanghai' })
  const dev2 = await ctx.pairDevice(owner.cookie, { deviceName: 'Hub #2', timezone: 'Asia/Shanghai' })
  const childDev = await ctx.pairDevice(child.cookie, { deviceName: 'Child Hub', timezone: 'Asia/Shanghai' })
  assert.match(dev1.accountFingerprint, /^acc_[0-9a-f]{16}$/)
  assert.equal(dev1.accountFingerprint, dev2.accountFingerprint)
  assert.notEqual(dev1.accountFingerprint, childDev.accountFingerprint)
  assert.equal(dev1.timezone, 'Asia/Shanghai')
  assert.equal(dev1.tzOffsetMinutes, 480)

  // 2. Deterministic sortOrder + timed canCheckIn === false
  const list = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: dev1.authHeader,
    body: { actionId: 'habit.listToday', input: { timezone: 'Asia/Shanghai' } },
  })
  assert.equal(list.status, 200)
  assert.deepEqual(
    list.json.data.result.habits.map((h) => h.id),
    ['h-a1-timed', 'h-a2', 'h-b1', 'h-ind-1', 'h-ind-2'],
  )
  const timedItem = list.json.data.result.habits.find((h) => h.id === 'h-a1-timed')
  assert.equal(timedItem.habitType, 'timed')
  assert.equal(timedItem.canCheckIn, false)
  assert.equal(list.json.data.result.planProgress.name, '计划 A')

  // Also verify /api/device/today returns ETag, 304, and timed canCheckIn=false
  const devToday1 = await ctx.api('/api/device/today?timezone=Asia/Shanghai', {
    headers: dev1.authHeader,
  })
  assert.equal(devToday1.status, 200)
  const etag = devToday1.headers.get('etag')
  assert.ok(etag)
  assert.equal(
    devToday1.json.data.habits.find((h) => h.id === 'h-a1-timed').canCheckIn,
    false,
  )
  const devToday304 = await ctx.api('/api/device/today?timezone=Asia/Shanghai', {
    headers: { ...dev1.authHeader, 'If-None-Match': etag },
  })
  assert.equal(devToday304.status, 304)

  // 3. Offline replay via Actions API: within 14d accepted, >14d rejected, >5m future rejected
  const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString()
  const fifteenDaysAgo = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString()
  const tenMinutesFuture = new Date(Date.now() + 10 * 60 * 1000).toISOString()

  const expiredRes = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: dev1.authHeader,
    body: {
      actionId: 'habit.checkIn',
      idempotencyKey: 'offline-expired-001',
      input: { habitId: 'h-a2', occurredAt: fifteenDaysAgo },
    },
  })
  assert.equal(expiredRes.status, 400)

  const futureRes = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: dev1.authHeader,
    body: {
      actionId: 'habit.checkIn',
      idempotencyKey: 'offline-future-001',
      input: { habitId: 'h-a2', occurredAt: tenMinutesFuture },
    },
  })
  assert.equal(futureRes.status, 400)

  const offlineOk = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: dev1.authHeader,
    body: {
      actionId: 'habit.checkIn',
      idempotencyKey: 'offline-valid-001',
      input: { habitId: 'h-a2', occurredAt: threeDaysAgo },
    },
  })
  assert.equal(offlineOk.status, 201)
  const firstRev = offlineOk.json.data.revision
  assert.ok(offlineOk.json.data.result.habitProgress)

  // Advance revision with another mutation
  const newerMut = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: dev1.authHeader,
    body: {
      actionId: 'habit.increment',
      idempotencyKey: 'offline-newer-002',
      input: { habitId: 'h-ind-1', delta: 1 },
    },
  })
  assert.equal(newerMut.status, 201)
  assert.equal(newerMut.json.data.revision, firstRev + 1)

  // Idempotent replay returns historical snapshot (revision === firstRev, includes habitProgress)
  const replay = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: dev1.authHeader,
    body: {
      actionId: 'habit.checkIn',
      idempotencyKey: 'offline-valid-001',
      input: { habitId: 'h-a2', occurredAt: threeDaysAgo },
    },
  })
  assert.equal(replay.status, 200)
  assert.equal(replay.json.data.status, 'replayed')
  assert.equal(replay.json.data.idempotentReplay, true)
  assert.equal(replay.json.data.revision, firstRev)
  assert.ok(replay.json.data.result.habitProgress)

  // 4. Retry-After header on 429 rate limit (exceed 30 writes/min for dev2)
  let rateLimitedRes = null
  for (let i = 0; i < 35; i += 1) {
    const res = await ctx.api('/api/actions/execute', {
      method: 'POST',
      headers: dev2.authHeader,
      body: {
        actionId: 'habit.increment',
        idempotencyKey: `rl-test-key-${String(i).padStart(4, '0')}`,
        input: { habitId: 'h-ind-2', delta: 1 },
      },
    })
    if (res.status === 429) {
      rateLimitedRes = res
      break
    }
  }
  assert.ok(rateLimitedRes, 'expected 429 rate limit response')
  assert.equal(rateLimitedRes.json.code, 42900)
  const retryAfterHeader = Number(rateLimitedRes.headers.get('retry-after'))
  assert.ok(Number.isInteger(retryAfterHeader) && retryAfterHeader >= 1)
  assert.equal(rateLimitedRes.json.data.retryAfter, retryAfterHeader)
})

test('Joint M0 Closure (1, 2, 7, 8): cross-day ETag/today update at same revision, dayStartHour boundary, exact 14d window, and 30d purge replay rejection', async () => {
  const db = openDatabase(':memory:')
  try {
    let fakeNowMs = Date.parse('2026-12-15T14:00:00.000Z') // 2026-12-15 22:00 Asia/Shanghai
    const now = () => fakeNowMs
    const codeSecret = 'test-stable-secret-0123456789abcdef0123456789abcdef'
    createUser(db, { id: 'u-clock', username: 'clock@example.com', passwordHash: 'x' })
    const seed = {
      schemaVersion: 1,
      habitPlans: [
        {
          id: 'p1',
          name: '测试计划',
          schedule: { period: 'day', interval: 1 },
          habits: [
            {
              id: 'h-normal',
              name: '阅读',
              schedule: { period: 'day', interval: 1 },
              target: { type: 'completion-days', count: 1 },
              karmaPoints: 5,
              allowMultipleCheckInsPerDay: false,
              tagIds: [],
            },
            {
              id: 'h-late4',
              name: '睡前拉伸',
              schedule: { period: 'day', interval: 1 },
              target: { type: 'completion-days', count: 1 },
              karmaPoints: 3,
              allowMultipleCheckInsPerDay: false,
              dayStartHour: 4,
              tagIds: [],
            },
            {
              id: 'h-cnt',
              name: '喝水',
              schedule: { period: 'day', interval: 1 },
              target: { type: 'check-in-count', count: 6 },
              karmaPoints: 2,
              allowMultipleCheckInsPerDay: true,
              tagIds: [],
            },
          ],
        },
      ],
      independentHabits: [],
      activePlanId: 'p1',
      checkIns: [],
      timedActivities: [],
      transactions: [],
      eventRecords: [],
      karmaEntries: [],
      tags: [],
      wishes: [],
      visions: [],
      floristryUnlocks: [],
      weeklyReflections: {},
    }
    updateData(db, 'u-clock', 0, seed)

    const auth = createAuthService(db, { secureCookie: false, mailProvider: { enabled: false }, codeSecret })
    const devices = createDeviceService(db, { codeSecret, now })
    const habits = createHabitService(db, { now })
    const actions = createActionService(db, { auth, devices, habits, now })

    const pair = devices.issuePairCode('u-clock', { deviceName: 'Clock Hub', timezone: 'Asia/Shanghai' })
    const claimed = devices.claimPairCode({ pairCode: pair.pairCode }, '127.0.0.1')
    const devReq = { headers: { authorization: `Bearer ${claimed.deviceToken}` } }
    const device = devices.requireDevice(devReq, 'device:read', 'read')

    // Check in both h-normal and h-late4 at 2026-12-15 22:00 Asia/Shanghai
    const ci1 = actions.execute(devReq, {
      actionId: 'habit.checkIn',
      idempotencyKey: 'clock-ci-normal-01',
      input: { habitId: 'h-normal' },
    })
    assert.equal(ci1.statusCode, 201)
    const ci2 = actions.execute(devReq, {
      actionId: 'habit.checkIn',
      idempotencyKey: 'clock-ci-late4-01',
      input: { habitId: 'h-late4' },
    })
    assert.equal(ci2.statusCode, 201)
    const revAfterCheckIn = ci2.payload.revision

    const todayBefore = devices.getToday(device, { timezone: 'Asia/Shanghai' })
    assert.equal(todayBefore.payload.dateKey, '2026-12-15')
    assert.equal(todayBefore.payload.revision, revAfterCheckIn)
    assert.equal(todayBefore.payload.habits.find((h) => h.id === 'h-normal').isCompletedToday, true)
    assert.equal(todayBefore.payload.habits.find((h) => h.id === 'h-late4').isCompletedToday, true)

    // 1 & 2. Advance clock across midnight to 2026-12-16 02:30 Asia/Shanghai (revision UNCHANGED!)
    fakeNowMs = Date.parse('2026-12-15T18:30:00.000Z')
    const todayAfterMidnight = devices.getToday(device, { timezone: 'Asia/Shanghai' })
    assert.equal(todayAfterMidnight.payload.revision, revAfterCheckIn)
    assert.equal(todayAfterMidnight.payload.dateKey, '2026-12-16')
    assert.notEqual(todayAfterMidnight.etag, todayBefore.etag)
    // h-normal rolled over at 00:00, while h-late4 (dayStartHour=4) is STILL completed on habit day 2026-12-15
    assert.equal(todayAfterMidnight.payload.habits.find((h) => h.id === 'h-normal').isCompletedToday, false)
    assert.equal(todayAfterMidnight.payload.habits.find((h) => h.id === 'h-late4').isCompletedToday, true)

    // Advance past dayStartHour=4 (2026-12-16 04:05 Asia/Shanghai) -> h-late4 now rolls over too
    fakeNowMs = Date.parse('2026-12-15T20:05:00.000Z')
    const listAfter4am = actions.execute(devReq, {
      actionId: 'habit.listToday',
      input: { timezone: 'Asia/Shanghai' },
    })
    assert.equal(listAfter4am.payload.result.habits.find((h) => h.id === 'h-late4').isCompletedToday, false)

    // 7. Exact 14-day & +5m boundary checks
    const justInside14d = new Date(fakeNowMs - 14 * 86_400_000 + 60_000).toISOString()
    const justOutside14d = new Date(fakeNowMs - 14 * 86_400_000 - 60_000).toISOString()
    const justInsideFuture = new Date(fakeNowMs + 4 * 60_000).toISOString()
    const justOutsideFuture = new Date(fakeNowMs + 6 * 60_000).toISOString()

    assert.equal(
      actions.execute(devReq, {
        actionId: 'habit.increment',
        idempotencyKey: 'bound-14d-inside-01',
        input: { habitId: 'h-cnt', occurredAt: justInside14d },
      }).statusCode,
      201,
    )
    assert.throws(
      () =>
        actions.execute(devReq, {
          actionId: 'habit.increment',
          idempotencyKey: 'bound-14d-outside-01',
          input: { habitId: 'h-cnt', occurredAt: justOutside14d },
        }),
      (err) => err.status === 400 && err.code === 40000,
    )
    assert.equal(
      actions.execute(devReq, {
        actionId: 'habit.increment',
        idempotencyKey: 'bound-fut-inside-01',
        input: { habitId: 'h-cnt', occurredAt: justInsideFuture },
      }).statusCode,
      201,
    )
    assert.throws(
      () =>
        actions.execute(devReq, {
          actionId: 'habit.increment',
          idempotencyKey: 'bound-fut-outside-01',
          input: { habitId: 'h-cnt', occurredAt: justOutsideFuture },
        }),
      (err) => err.status === 400 && err.code === 40000,
    )

    // 8. Advance 31 days -> action_executions expires & is purged -> replaying old event with original occurredAt is rejected (400)
    const oldOccurredAt = new Date(fakeNowMs).toISOString()
    const oldExec = actions.execute(devReq, {
      actionId: 'habit.increment',
      idempotencyKey: 'old-event-31d-0001',
      input: { habitId: 'h-cnt', occurredAt: oldOccurredAt },
    })
    assert.equal(oldExec.statusCode, 201)

    fakeNowMs += 31 * 86_400_000
    assert.throws(
      () =>
        actions.execute(devReq, {
          actionId: 'habit.increment',
          idempotencyKey: 'old-event-31d-0001',
          input: { habitId: 'h-cnt', occurredAt: oldOccurredAt },
        }),
      (err) => err.status === 400 && err.code === 40000,
    )
  } finally {
    db.close()
  }
})

test('Joint M0 Closure (3, 6, 9 + OpenAPI parity): pagination revision drift, revoke & re-pair flows, device isolation, and OpenAPI contract parity', async (t) => {
  const ctx = await startTestServer(t)
  const owner = await ctx.createOwner()
  const child = await ctx.createChild(owner.cookie)
  await ctx.seedAccount(owner.cookie)
  await ctx.seedAccount(child.cookie)

  const dev = await ctx.pairDevice(owner.cookie, { deviceName: 'Hub A', timezone: 'Asia/Shanghai' })

  // 3. Pagination with revision drift detection
  const page1 = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: dev.authHeader,
    body: { actionId: 'habit.listToday', input: { limit: 2, offset: 0, timezone: 'Asia/Shanghai' } },
  })
  assert.equal(page1.status, 200)
  const r0 = page1.json.data.revision
  assert.equal(page1.json.data.result.paging.hasMore, true)
  assert.equal(page1.json.data.result.paging.nextOffset, 2)

  // Mutate between page 1 and page 2
  const midMut = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: dev.authHeader,
    body: { actionId: 'habit.increment', idempotencyKey: 'page-drift-mut-01', input: { habitId: 'habit-water' } },
  })
  assert.equal(midMut.status, 201)

  const page2 = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: dev.authHeader,
    body: { actionId: 'habit.listToday', input: { limit: 2, offset: 2, timezone: 'Asia/Shanghai' } },
  })
  assert.equal(page2.status, 200)
  assert.notEqual(page2.json.data.revision, r0) // Client detects revision drift and restarts from offset=0

  // 9. Device Token isolation against all user full-data & management endpoints
  for (const [method, path] of [
    ['GET', '/api/data'],
    ['GET', '/api/data/bootstrap'],
    ['GET', '/api/data/diff?sinceRevision=0'],
    ['GET', '/api/subaccounts'],
    ['GET', '/api/backups'],
    ['POST', '/api/shop/actions'],
    ['POST', '/api/device/pair/code'],
    ['GET', '/api/device/bindings'],
  ]) {
    const res = await ctx.api(path, {
      method,
      headers: dev.authHeader,
      ...(method === 'POST' ? { body: {} } : {}),
    })
    assert.equal(res.status, 401, `Expected 401 for device token on ${method} ${path}`)
  }

  // 6. Revoke token -> 401 -> re-pair same account (same accountFingerprint, replay succeeds) vs cross-account (different fingerprint)
  const revoke = await ctx.api(`/api/device/bindings/${dev.deviceId}`, {
    method: 'DELETE',
    headers: { Cookie: owner.cookie },
  })
  assert.equal(revoke.status, 200)
  const afterRevoke = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: dev.authHeader,
    body: { actionId: 'habit.listToday', input: {} },
  })
  assert.equal(afterRevoke.status, 401)

  const devSameAccount = await ctx.pairDevice(owner.cookie, { deviceName: 'Hub A Re-paired', timezone: 'Asia/Shanghai' })
  assert.equal(devSameAccount.accountFingerprint, dev.accountFingerprint)
  // Replay previous idempotencyKey with new token on same account -> 200 replayed!
  const replayAfterRepair = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: devSameAccount.authHeader,
    body: { actionId: 'habit.increment', idempotencyKey: 'page-drift-mut-01', input: { habitId: 'habit-water' } },
  })
  assert.equal(replayAfterRepair.status, 200)
  assert.equal(replayAfterRepair.json.data.idempotentReplay, true)

  const devOtherAccount = await ctx.pairDevice(child.cookie, { deviceName: 'Hub Other', timezone: 'Asia/Shanghai' })
  assert.notEqual(devOtherAccount.accountFingerprint, dev.accountFingerprint)

  // OpenAPI Contract Parity Check: verify live responses contain all required fields declared in OpenAPI YAML
  const actionsOpenApi = readFileSync(resolve('design/integrations/actions.openapi.yaml'), 'utf8')
  const deviceOpenApi = readFileSync(resolve('design/integrations/device-api.openapi.yaml'), 'utf8')
  for (const field of ['accountFingerprint', 'timezone', 'tzOffsetMinutes', 'If-None-Match', 'ETag', '304']) {
    assert.ok(deviceOpenApi.includes(field), `device-api.openapi.yaml missing ${field}`)
  }
  for (const field of ['CheckInActionResult', 'IncrementActionResult', 'UndoCheckInActionResult', 'Retry-After', 'planProgress']) {
    assert.ok(actionsOpenApi.includes(field), `actions.openapi.yaml missing ${field}`)
  }
  const liveList = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: devSameAccount.authHeader,
    body: { actionId: 'habit.listToday', input: { timezone: 'Asia/Shanghai' } },
  })
  const r = liveList.json.data.result
  for (const reqKey of ['serverTime', 'dateKey', 'timezone', 'tzOffsetMinutes', 'revision', 'karma', 'activePlanId', 'plans', 'planProgress', 'habits', 'paging', 'activeTimers']) {
    assert.ok(Object.hasOwn(r, reqKey), `habit.listToday result missing required OpenAPI field: ${reqKey}`)
  }
  for (const reqKey of ['planId', 'name', 'totalHabits', 'completedHabits', 'overallPercent']) {
    assert.ok(Object.hasOwn(r.planProgress, reqKey), `planProgress missing required OpenAPI field: ${reqKey}`)
  }
})

test('users.account_fingerprint persists across secret rotation and backfills legacy SQLite databases', async () => {
  const { DatabaseSync } = await import('node:sqlite')
  const root = mkdtempSync(join(tmpdir(), 'karma-fp-migrate-'))
  const dbPath = join(root, 'legacy.sqlite')
  try {
    // 1. Create a legacy database whose users table lacks account_fingerprint
    const legacyDb = new DatabaseSync(dbPath)
    legacyDb.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        parent_user_id TEXT REFERENCES users(id),
        enabled INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );
      INSERT INTO users (id, username, password_hash, parent_user_id, enabled, created_at)
      VALUES ('u-legacy-1', 'legacy@example.com', 'hash', NULL, 1, '2026-01-01T00:00:00.000Z');
    `)
    legacyDb.close()

    // 2. Opening with openDatabase migrates and backfills account_fingerprint
    const db1 = openDatabase(dbPath)
    const devSvc1 = createDeviceService(db1, { codeSecret: 'secret-alpha-0123456789' })
    const p1 = devSvc1.issuePairCode('u-legacy-1', { deviceName: 'Hub 1' })
    const c1 = devSvc1.claimPairCode({ pairCode: p1.pairCode }, '127.0.0.1')
    assert.match(c1.accountFingerprint, /^acc_[0-9a-f]{16}$/)
    db1.close()

    // 3. Re-open with a COMPLETELY DIFFERENT codeSecret -> accountFingerprint MUST remain identical
    const db2 = openDatabase(dbPath)
    const devSvc2 = createDeviceService(db2, { codeSecret: 'secret-beta-9876543210' })
    const p2 = devSvc2.issuePairCode('u-legacy-1', { deviceName: 'Hub 2' })
    const c2 = devSvc2.claimPairCode({ pairCode: p2.pairCode }, '127.0.0.1')
    assert.equal(c2.accountFingerprint, c1.accountFingerprint)
    db2.close()
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
