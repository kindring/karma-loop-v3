import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createAppServer } from './index.mjs'
import { createUser, openDatabase, updateData } from './db.mjs'
import { createAuthService } from './auth-service.mjs'
import { createDeviceService } from './device-service.mjs'
import { createHabitService } from './habit-service.mjs'
import { createActivityService } from './activity-service.mjs'
import { createActionService } from './action-service.mjs'

async function startServer(t) {
  const root = mkdtempSync(join(tmpdir(), 'karma-a02-test-'))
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
    return { status: res.status, headers: res.headers, json: text ? JSON.parse(text) : null }
  }

  await api('/api/setup/code', { method: 'POST', body: { email: 'a02@example.com' } })
  const setup = await api('/api/setup', {
    method: 'POST',
    body: { email: 'a02@example.com', password: 'password12345', code: codes.get('a02@example.com') },
  })
  const cookie = setup.headers.get('set-cookie').split(';')[0]

  const seed = {
    schemaVersion: 1,
    habitPlans: [
      {
        id: 'plan-1',
        name: '日常',
        schedule: { period: 'week', interval: 1 },
        habits: [
          {
            id: 'h-timed-end',
            name: '专注写作',
            schedule: { period: 'day', interval: 1 },
            target: { type: 'completion-days', count: 1 },
            karmaPoints: 10,
            allowMultipleCheckInsPerDay: false,
            timed: true,
            expectedDurationMinutes: 25,
            rewardTiming: 'end',
            tagIds: ['t-focus'],
          },
          {
            id: 'h-timed-start',
            name: '晨间冥想',
            schedule: { period: 'day', interval: 1 },
            target: { type: 'completion-days', count: 1 },
            karmaPoints: 6,
            allowMultipleCheckInsPerDay: false,
            timed: true,
            expectedDurationMinutes: 15,
            rewardTiming: 'start',
            tagIds: [],
          },
          {
            id: 'h-normal',
            name: '阅读',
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
    activePlanId: 'plan-1',
    checkIns: [],
    timedActivities: [],
    transactions: [],
    eventRecords: [],
    karmaEntries: [],
    tags: [
      { id: 't-focus', name: '深度专注', color: '#22c55e', karmaPoints: 3, pinned: true },
      { id: 't-coffee', name: '外食咖啡', color: '#f97316', karmaPoints: -2, pinned: false },
      { id: 't-archived', name: '旧标签', color: '#999', karmaPoints: 9, archivedAt: '2026-01-01T00:00:00.000Z' },
    ],
    tagGroups: [{ id: 'g1', name: '效率', order: 1 }],
    transactionBaseKarma: 1,
    wishes: [],
    visions: [],
    floristryUnlocks: [],
    weeklyReflections: {},
  }
  const put = await api('/api/data', {
    method: 'PUT',
    headers: { Cookie: cookie },
    body: { revision: 0, payload: seed },
  })
  assert.equal(put.status, 200)

  async function pairDevice(scopes) {
    const code = await api('/api/device/pair/code', {
      method: 'POST',
      headers: { Cookie: cookie },
      body: { deviceName: 'Hub 86', ...(scopes ? { scopes } : {}), timezone: 'Asia/Shanghai' },
    })
    assert.equal(code.status, 201)
    const claim = await api('/api/device/pair/claim', {
      method: 'POST',
      body: { pairCode: code.json.data.pairCode },
    })
    assert.equal(claim.status, 201)
    return { Authorization: `Bearer ${claim.json.data.deviceToken}` }
  }

  return { api, cookie, pairDevice }
}

test('AC-A02-01 & AC-A02-03: habit timers (end/start reward), event timers, finish, cancel, and undo', async (t) => {
  const ctx = await startServer(t)
  const devAuth = await ctx.pairDevice() // default scopes: read + checkin + timer

  // Non-timed habit cannot start timer -> 409
  const badStart = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: devAuth,
    body: {
      actionId: 'habit.startTimer',
      idempotencyKey: 't-bad-0001',
      input: { habitId: 'h-normal' },
    },
  })
  assert.equal(badStart.status, 409)

  // Start rewardTiming=end habit timer
  const startEnd = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: devAuth,
    body: {
      actionId: 'habit.startTimer',
      idempotencyKey: 't-end-0001',
      input: { habitId: 'h-timed-end', durationMinutes: 20 },
    },
  })
  assert.equal(startEnd.status, 201)
  assert.equal(startEnd.json.data.result.karmaDelta, 0)
  const timerId1 = startEnd.json.data.result.timer.id

  // Starting second timer for same habit -> 409
  const dupStart = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: devAuth,
    body: {
      actionId: 'habit.startTimer',
      idempotencyKey: 't-end-0002',
      input: { habitId: 'h-timed-end' },
    },
  })
  assert.equal(dupStart.status, 409)

  // List active timers
  const active = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: devAuth,
    body: { actionId: 'timer.listActive', input: {} },
  })
  assert.equal(active.status, 200)
  assert.equal(active.json.data.result.activeTimers.length, 1)

  // Finish timer -> creates CheckIn and awards +10 Karma
  const fin = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: devAuth,
    body: {
      actionId: 'timer.finish',
      idempotencyKey: 't-fin-0001',
      input: { timerId: timerId1 },
    },
  })
  assert.equal(fin.status, 201)
  assert.equal(fin.json.data.result.karmaDelta, 10)
  assert.ok(fin.json.data.result.createdCheckIn)
  assert.equal(fin.json.data.result.karma.total, 10)

  // Start rewardTiming=start habit timer -> immediately awards +6, then cancel rolls back -6
  const startImmediate = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: devAuth,
    body: {
      actionId: 'habit.startTimer',
      idempotencyKey: 't-start-0001',
      input: { habitId: 'h-timed-start' },
    },
  })
  assert.equal(startImmediate.status, 201)
  assert.equal(startImmediate.json.data.result.karmaDelta, 6)
  assert.equal(startImmediate.json.data.result.karma.total, 16)

  const cancelRes = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: devAuth,
    body: {
      actionId: 'timer.cancel',
      idempotencyKey: 't-cancel-0001',
      input: { timerId: startImmediate.json.data.result.timer.id },
    },
  })
  assert.equal(cancelRes.status, 201)
  assert.equal(cancelRes.json.data.result.outcome, 'canceled')
  assert.equal(cancelRes.json.data.result.karmaDelta, -6)
  assert.equal(cancelRes.json.data.result.karma.total, 10)

  // Event timer -> finish creates EventRecord + tag Karma (+3)
  const evTimer = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: devAuth,
    body: {
      actionId: 'event.startTimer',
      idempotencyKey: 'ev-timer-0001',
      input: { title: '整理书桌', tagIds: ['t-focus'], durationMinutes: null },
    },
  })
  assert.equal(evTimer.status, 201)
  assert.equal(evTimer.json.data.result.timer.autoEndAt, null)

  const finEv = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: devAuth,
    body: {
      actionId: 'timer.finish',
      idempotencyKey: 'ev-timer-fin-0001',
      input: { timerId: evTimer.json.data.result.timer.id },
    },
  })
  assert.equal(finEv.status, 201)
  assert.equal(finEv.json.data.createdEvent?.title ?? finEv.json.data.result.createdEvent.title, '整理书桌')
  assert.equal(finEv.json.data.result.karmaDelta, 3)
  assert.equal(finEv.json.data.result.karma.total, 13)

  // Untitled event timer (no title passed) defaults to "未命名计时" and supports title backfill on finish
  const untitled1 = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: devAuth,
    body: {
      actionId: 'event.startTimer',
      idempotencyKey: 'ev-untitled-0001',
      input: { durationMinutes: null },
    },
  })
  assert.equal(untitled1.status, 201)
  assert.equal(untitled1.json.data.result.timer.title, '未命名计时')

  const finUntitled1 = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: devAuth,
    body: {
      actionId: 'timer.finish',
      idempotencyKey: 'ev-untitled-fin-0001',
      input: { timerId: untitled1.json.data.result.timer.id },
    },
  })
  assert.equal(finUntitled1.status, 201)
  assert.equal(finUntitled1.json.data.result.createdEvent.title, '未命名计时')

  const untitled2 = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: devAuth,
    body: {
      actionId: 'event.startTimer',
      idempotencyKey: 'ev-untitled-0002',
      input: { title: '   ', durationMinutes: 15 },
    },
  })
  assert.equal(untitled2.status, 201)
  assert.equal(untitled2.json.data.result.timer.title, '未命名计时')

  const finUntitled2 = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: devAuth,
    body: {
      actionId: 'timer.finish',
      idempotencyKey: 'ev-untitled-fin-0002',
      input: { timerId: untitled2.json.data.result.timer.id, title: '书房练字' },
    },
  })
  assert.equal(finUntitled2.status, 201)
  assert.equal(finUntitled2.json.data.result.timer.title, '书房练字')
  assert.equal(finUntitled2.json.data.result.createdEvent.title, '书房练字')
})

test('AC-A02-02: lazy auto-settlement settles expired timers at autoEndAt on query and cancel', () => {
  const db = openDatabase(':memory:')
  try {
    let fakeNowMs = Date.parse('2026-12-15T08:00:00.000Z')
    const now = () => fakeNowMs
    createUser(db, { id: 'u1', username: 't@example.com', passwordHash: 'x' })
    updateData(db, 'u1', 0, {
      schemaVersion: 1,
      habitPlans: [
        {
          id: 'p1',
          name: 'P',
          schedule: { period: 'day', interval: 1 },
          habits: [
            {
              id: 'h-t',
              name: '专注',
              schedule: { period: 'day', interval: 1 },
              target: { type: 'completion-days', count: 1 },
              karmaPoints: 7,
              allowMultipleCheckInsPerDay: false,
              timed: true,
              expectedDurationMinutes: 10,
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
    })
    const codeSecret = 'test-secret-0123456789abcdef0123456789'
    const auth = createAuthService(db, { secureCookie: false, mailProvider: { enabled: false }, codeSecret })
    const devices = createDeviceService(db, { codeSecret, now })
    const habits = createHabitService(db, { now })
    const activities = createActivityService(db, { now })
    const actions = createActionService(db, { auth, devices, habits, activities, now })
    const pair = devices.issuePairCode('u1', { deviceName: 'Hub' })
    const claim = devices.claimPairCode({ pairCode: pair.pairCode }, '127.0.0.1')
    const req = { headers: { authorization: `Bearer ${claim.deviceToken}` } }

    const started = actions.execute(req, {
      actionId: 'habit.startTimer',
      idempotencyKey: 'lazy-start-001',
      input: { habitId: 'h-t', durationMinutes: 10 },
    })
    assert.equal(started.statusCode, 201)
    const timerId = started.payload.result.timer.id

    // Advance clock 15 minutes past autoEndAt
    fakeNowMs += 15 * 60_000

    // Query timer.listActive reflects settled state without mutating DB
    const listed = actions.execute(req, { actionId: 'timer.listActive', input: {} })
    assert.equal(listed.payload.result.activeTimers.length, 0)
    assert.equal(listed.payload.result.pendingAutoSettledCount, 1)
    assert.equal(listed.payload.result.karma.total, 7)

    // Calling timer.cancel after autoEndAt auto-finishes instead of discarding
    const cancelExpired = actions.execute(req, {
      actionId: 'timer.cancel',
      idempotencyKey: 'lazy-cancel-001',
      input: { timerId },
    })
    assert.equal(cancelExpired.statusCode, 201)
    assert.equal(cancelExpired.payload.result.outcome, 'auto-finished')
    assert.equal(cancelExpired.payload.result.karmaDelta, 7)
    assert.equal(cancelExpired.payload.result.karma.total, 7)
  } finally {
    db.close()
  }
})

test('AC-A02-04, AC-A02-05, AC-A02-06, AC-A02-07: events, minimal-amount transactions, tags, stats summary, and scope isolation', async (t) => {
  const ctx = await startServer(t)
  const devAuth = await ctx.pairDevice()
  const roAuth = await ctx.pairDevice(['device:read'])

  // Full device discovers all 20 actions without re-pairing
  const allActions = await ctx.api('/api/actions', { headers: devAuth })
  assert.equal(allActions.status, 200)
  assert.equal(allActions.json.data.actions.length, 20)

  // Read-only device blocked from Phase 2 write actions -> 403
  for (const body of [
    { actionId: 'habit.startTimer', idempotencyKey: 'ro-p2-001', input: { habitId: 'h-timed-end' } },
    { actionId: 'event.create', idempotencyKey: 'ro-p2-002', input: { title: '散步' } },
    { actionId: 'transaction.create', idempotencyKey: 'ro-p2-003', input: { amount: 18.5 } },
  ]) {
    const res = await ctx.api('/api/actions/execute', { method: 'POST', headers: roAuth, body })
    assert.equal(res.status, 403)
  }

  // AC-A02-04: event.create + listToday + undo execution + event.delete
  const ev1 = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: devAuth,
    body: {
      actionId: 'event.create',
      idempotencyKey: 'ev-create-0001',
      input: { title: '跑步 5 公里', tagIds: ['t-focus', 't-archived'] },
    },
  })
  assert.equal(ev1.status, 201)
  assert.equal(ev1.json.data.result.karmaDelta, 3) // archived tag ignored
  assert.deepEqual(ev1.json.data.result.eventRecord.tagIds, ['t-focus'])

  const evList = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: devAuth,
    body: { actionId: 'event.listToday', input: { timezone: 'Asia/Shanghai' } },
  })
  assert.equal(evList.status, 200)
  assert.equal(evList.json.data.result.events.length, 1)

  // AC-A02-05: transaction.create with ONLY legal amount (category/tag/note optional)
  const tx1 = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: devAuth,
    body: {
      actionId: 'transaction.create',
      idempotencyKey: 'tx-create-0001',
      input: { amount: 28.5 },
    },
  })
  assert.equal(tx1.status, 201)
  assert.equal(tx1.json.data.result.transaction.category, '未分类')
  assert.equal(tx1.json.data.result.karmaDelta, 1) // transactionBaseKarma = 1

  // Transaction with tag (-2) + baseKarma (+1) = -1
  const tx2 = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: devAuth,
    body: {
      actionId: 'transaction.create',
      idempotencyKey: 'tx-create-0002',
      input: { amount: 15, category: '餐饮', tagIds: ['t-coffee'] },
    },
  })
  assert.equal(tx2.status, 201)
  assert.equal(tx2.json.data.result.karmaDelta, -1)

  const txList = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: devAuth,
    body: { actionId: 'transaction.listToday', input: { timezone: 'Asia/Shanghai' } },
  })
  assert.equal(txList.status, 200)
  assert.equal(txList.json.data.result.expenseTotal, 43.5)

  // Undo tx2 via executions/:id/undo -> restores +1 Karma, expenseTotal becomes 28.5
  const undoTx2 = await ctx.api(`/api/actions/executions/${tx2.json.data.executionId}/undo`, {
    method: 'POST',
    headers: devAuth,
    body: { idempotencyKey: 'tx-undo-0002' },
  })
  assert.equal(undoTx2.status, 200)
  assert.equal(undoTx2.json.data.karmaDelta, 1)

  // AC-A02-06: tag.list & stats.summary
  const tagsRes = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: devAuth,
    body: { actionId: 'tag.list', input: {} },
  })
  assert.equal(tagsRes.status, 200)
  assert.equal(tagsRes.json.data.result.tags.length, 2) // excludes archived
  assert.equal(tagsRes.json.data.result.tags[0].id, 't-focus') // pinned first

  const statsRes = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: devAuth,
    body: { actionId: 'stats.summary', input: { timezone: 'Asia/Shanghai' } },
  })
  assert.equal(statsRes.status, 200)
  assert.equal(statsRes.json.data.result.today.eventsCount, 1)
  assert.equal(statsRes.json.data.result.today.transactionsCount, 1)
  assert.equal(statsRes.json.data.result.today.expenseTotal, 28.5)
  assert.equal(statsRes.json.data.result.karma.today, 4) // +3 event +1 tx1

  // Delete event via event.delete
  const delEv = await ctx.api('/api/actions/execute', {
    method: 'POST',
    headers: devAuth,
    body: {
      actionId: 'event.delete',
      idempotencyKey: 'ev-del-0001',
      input: { eventId: ev1.json.data.result.eventRecord.id },
    },
  })
  assert.equal(delEv.status, 201)
  assert.equal(delEv.json.data.result.karmaDelta, -3)
})

test('Timer pause & resume: 19:00 start -> 19:25 pause 10m -> 20:10 finish counts pause in totalElapsedSeconds and pausedSeconds, shifts autoEndAt, and syncs', () => {
  const db = openDatabase(':memory:')
  try {
    let fakeNowMs = Date.parse('2026-12-15T11:00:00.000Z') // 19:00 Asia/Shanghai
    const now = () => fakeNowMs
    createUser(db, { id: 'u-pause', username: 'pause@example.com', passwordHash: 'x' })
    updateData(db, 'u-pause', 0, {
      schemaVersion: 1,
      habitPlans: [
        {
          id: 'p1',
          name: 'P',
          schedule: { period: 'day', interval: 1 },
          habits: [
            {
              id: 'h-focus',
              name: '专注阅读',
              schedule: { period: 'day', interval: 1 },
              target: { type: 'completion-days', count: 1 },
              karmaPoints: 8,
              allowMultipleCheckInsPerDay: false,
              timed: true,
              expectedDurationMinutes: 60,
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
    })
    const codeSecret = 'test-pause-secret-0123456789abcdef'
    const auth = createAuthService(db, { secureCookie: false, mailProvider: { enabled: false }, codeSecret })
    const devices = createDeviceService(db, { codeSecret, now })
    const habits = createHabitService(db, { now })
    const activities = createActivityService(db, { now })
    const actions = createActionService(db, { auth, devices, habits, activities, now })
    const pair = devices.issuePairCode('u-pause', { deviceName: 'Hub 86' })
    const claim = devices.claimPairCode({ pairCode: pair.pairCode }, '127.0.0.1')
    const req = { headers: { authorization: `Bearer ${claim.deviceToken}` } }

    // 19:00 start (autoEndAt = 20:00)
    const started = actions.execute(req, {
      actionId: 'habit.startTimer',
      idempotencyKey: 'pause-flow-start-01',
      input: { habitId: 'h-focus', durationMinutes: 60 },
    })
    assert.equal(started.statusCode, 201)
    const timerId = started.payload.result.timer.id
    const originalAutoEndMs = Date.parse(started.payload.result.timer.autoEndAt)

    // 19:25 pause
    fakeNowMs = Date.parse('2026-12-15T11:25:00.000Z')
    const paused = actions.execute(req, {
      actionId: 'timer.pause',
      idempotencyKey: 'pause-flow-pause-01',
      input: { timerId },
    })
    assert.equal(paused.statusCode, 201)
    assert.equal(paused.payload.result.timer.isPaused, true)
    assert.equal(paused.payload.result.timer.pauses.length, 1)

    // Double pause rejected -> 409
    assert.throws(
      () =>
        actions.execute(req, {
          actionId: 'timer.pause',
          idempotencyKey: 'pause-flow-pause-dup',
          input: { timerId },
        }),
      (err) => err.status === 409,
    )

    // 19:35 resume (10 minutes = 600s pause) -> autoEndAt shifts by +10m to 20:10
    fakeNowMs = Date.parse('2026-12-15T11:35:00.000Z')
    const resumed = actions.execute(req, {
      actionId: 'timer.resume',
      idempotencyKey: 'pause-flow-resume-01',
      input: { timerId },
    })
    assert.equal(resumed.statusCode, 201)
    assert.equal(resumed.payload.result.timer.isPaused, false)
    assert.equal(resumed.payload.result.resumedPauseSeconds, 600)
    assert.equal(resumed.payload.result.timer.pausedSeconds, 600)
    assert.equal(
      Date.parse(resumed.payload.result.timer.autoEndAt),
      originalAutoEndMs + 10 * 60_000,
    )

    // 20:10 finish -> totalElapsedSeconds = 70m = 4200s, pausedSeconds = 600s, activeSeconds = 3600s
    fakeNowMs = Date.parse('2026-12-15T12:10:00.000Z')
    const finished = actions.execute(req, {
      actionId: 'timer.finish',
      idempotencyKey: 'pause-flow-finish-01',
      input: { timerId },
    })
    assert.equal(finished.statusCode, 201)
    assert.equal(finished.payload.result.timer.totalElapsedSeconds, 4200)
    assert.equal(finished.payload.result.timer.pausedSeconds, 600)
    assert.equal(finished.payload.result.timer.activeSeconds, 3600)
    assert.equal(finished.payload.result.timer.pauses.length, 1)
    assert.equal(finished.payload.result.timer.pauses[0].pausedAt, '2026-12-15T11:25:00.000Z')
    assert.equal(finished.payload.result.timer.pauses[0].resumedAt, '2026-12-15T11:35:00.000Z')

    // Timed habit allows multiple sessions in the same day even when allowMultipleCheckInsPerDay=false
    fakeNowMs = Date.parse('2026-12-15T13:00:00.000Z') // 21:00 Asia/Shanghai
    const secondStart = actions.execute(req, {
      actionId: 'habit.startTimer',
      idempotencyKey: 'pause-flow-second-start',
      input: { habitId: 'h-focus', durationMinutes: 20 },
    })
    assert.equal(secondStart.statusCode, 201)
    // Postpone active timer by 15 minutes
    const postponed = actions.execute(req, {
      actionId: 'timer.postpone',
      idempotencyKey: 'pause-flow-postpone-01',
      input: { timerId: secondStart.payload.result.timer.id, minutes: 15 },
    })
    assert.equal(postponed.statusCode, 201)
    assert.equal(
      Date.parse(postponed.payload.result.timer.autoEndAt),
      fakeNowMs + 15 * 60_000,
    )

    fakeNowMs = Date.parse('2026-12-15T13:20:00.000Z')
    const secondFinish = actions.execute(req, {
      actionId: 'timer.finish',
      idempotencyKey: 'pause-flow-second-finish',
      input: { timerId: secondStart.payload.result.timer.id },
    })
    assert.equal(secondFinish.statusCode, 201)

    const prog = actions.execute(req, {
      actionId: 'habit.getProgress',
      input: { habitId: 'h-focus', timezone: 'Asia/Shanghai' },
    })
    assert.equal(prog.payload.result.habit.todayCount, 2)
    // completion-days still counts unique days (1 day satisfied)
    assert.equal(prog.payload.result.habit.periodProgress, 1)
    assert.equal(prog.payload.result.habit.canStartTimer, true)
    assert.equal(prog.payload.result.habit.buttonText, '再记录一次')
  } finally {
    db.close()
  }
})

test('Hub offline timer replay: habit.startTimer & event.startTimer preserve client startedAt and elapsed seconds on reconnect', () => {
  const db = openDatabase(':memory:')
  try {
    // Reconnect time: 16:15:00Z, offline start time: 16:00:00Z (15m = 900s ago)
    const fakeNowMs = Date.parse('2026-12-16T16:15:00.000Z')
    const offlineStartIso = '2026-12-16T16:00:00.000Z'
    const now = () => fakeNowMs
    createUser(db, { id: 'u-off', username: 'offline@example.com', passwordHash: 'x' })
    updateData(db, 'u-off', 0, {
      schemaVersion: 1,
      habitPlans: [
        {
          id: 'p1',
          name: 'P',
          schedule: { period: 'day', interval: 1 },
          habits: [
            {
              id: 'h-read',
              name: '专注阅读',
              schedule: { period: 'day', interval: 1 },
              target: { type: 'completion-days', count: 1 },
              karmaPoints: 5,
              allowMultipleCheckInsPerDay: false,
              timed: true,
              expectedDurationMinutes: 45,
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
    })
    const codeSecret = 'test-offline-secret-0123456789abcdef'
    const auth = createAuthService(db, { secureCookie: false, mailProvider: { enabled: false }, codeSecret })
    const devices = createDeviceService(db, { codeSecret, now })
    const habits = createHabitService(db, { now })
    const activities = createActivityService(db, { now })
    const actions = createActionService(db, { auth, devices, habits, activities, now })
    const pair = devices.issuePairCode('u-off', { deviceName: 'Hub 86' })
    const claim = devices.claimPairCode({ pairCode: pair.pairCode }, '127.0.0.1')
    const req = { headers: { authorization: `Bearer ${claim.deviceToken}` } }

    // 1. Offline habit.startTimer replayed 15m later
    const habitStart = actions.execute(req, {
      actionId: 'habit.startTimer',
      idempotencyKey: 'hub-offline-habit-start-01',
      input: { habitId: 'h-read', durationMinutes: 45, startedAt: offlineStartIso },
    })
    assert.equal(habitStart.statusCode, 201)
    assert.equal(habitStart.payload.result.timer.startedAt, offlineStartIso)
    assert.equal(habitStart.payload.result.timer.autoEndAt, '2026-12-16T16:45:00.000Z')
    assert.equal(habitStart.payload.result.timer.totalElapsedSeconds, 900)
    assert.equal(habitStart.payload.result.timer.activeSeconds, 900)

    // 2. Offline event.startTimer replayed 15m later
    const eventStart = actions.execute(req, {
      actionId: 'event.startTimer',
      idempotencyKey: 'hub-offline-event-start-01',
      input: { title: '离线专注', durationMinutes: 30, startedAt: offlineStartIso },
    })
    assert.equal(eventStart.statusCode, 201)
    assert.equal(eventStart.payload.result.timer.startedAt, offlineStartIso)
    assert.equal(eventStart.payload.result.timer.autoEndAt, '2026-12-16T16:30:00.000Z')
    assert.equal(eventStart.payload.result.timer.totalElapsedSeconds, 900)
    assert.equal(eventStart.payload.result.timer.activeSeconds, 900)
  } finally {
    db.close()
  }
})
