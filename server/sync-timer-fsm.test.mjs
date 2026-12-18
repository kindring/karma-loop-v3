import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { createAppServer } from './index.mjs'
import {
  DEFAULT_TIMER_TOMBSTONE_RETENTION_DAYS,
  emptyData,
  getData,
  listActiveTimerTombstoneIds,
  openDatabase,
  resolveTimerTombstoneRetentionMs,
  updateData,
} from './db.mjs'
import {
  computeTimerPauseStats,
  normalizePauseIntervals,
} from './activity-domain.mjs'
import { computeDataPatch } from './data-diff.mjs'

async function createTestServer(extra = {}) {
  const root = mkdtempSync(join(tmpdir(), 'karma-sync-1a-'))
  const dbPath = join(root, 'data', 'karma.sqlite')
  const codes = new Map()
  const server = await createAppServer({
    dbPath,
    backupDir: join(root, 'backups'),
    releasesDir: join(root, 'releases'),
    programReleasesDir: join(root, 'program-releases'),
    backupIntervalMs: 0,
    logVerificationCode: (email, code) => codes.set(email, code),
    ...extra,
  })
  const baseUrl = await server.listen({ port: 0, host: '127.0.0.1' })
  const app = {
    async inject({ method = 'GET', url, headers = {}, payload } = {}) {
      const reqHeaders = { ...headers }
      let body
      if (payload !== undefined) {
        reqHeaders['content-type'] = 'application/json'
        body = JSON.stringify(payload)
      }
      const res = await fetch(`${baseUrl}${url}`, {
        method,
        headers: reqHeaders,
        body,
      })
      const text = await res.text()
      const resHeaders = {}
      res.headers.forEach((value, key) => {
        resHeaders[key.toLowerCase()] = value
      })
      return {
        statusCode: res.status,
        headers: resHeaders,
        body: text,
        json() {
          return JSON.parse(text)
        },
      }
    },
  }
  return {
    root,
    dbPath,
    app,
    db: server.db,
    codes,
    async close() {
      await server.close()
      rmSync(root, { recursive: true, force: true })
    },
  }
}

async function setupOwnerSession(ctx, email = 'owner@example.com') {
  const codeRes = await ctx.app.inject({
    method: 'POST',
    url: '/api/setup/code',
    payload: { email },
  })
  assert.equal(codeRes.statusCode, 200)
  const code = ctx.codes.get(email)
  assert.ok(code)
  const res = await ctx.app.inject({
    method: 'POST',
    url: '/api/setup',
    payload: { email, password: 'Password123!', code },
  })
  assert.equal(res.statusCode, 201)
  const cookie = res.headers['set-cookie'].split(';')[0]
  const body = res.json().data
  const userId = body?.user?.id ?? body?.id
  assert.ok(userId)
  return { cookie, userId }
}

async function createChildSession(ctx, ownerCookie, email = 'child@example.com') {
  const codeRes = await ctx.app.inject({
    method: 'POST',
    url: '/api/subaccounts/code',
    headers: { cookie: ownerCookie },
    payload: { email },
  })
  assert.equal(codeRes.statusCode, 200)
  const code = ctx.codes.get(email)
  assert.ok(code)
  const res = await ctx.app.inject({
    method: 'POST',
    url: '/api/subaccounts',
    headers: { cookie: ownerCookie },
    payload: { email, password: 'Password123!', code },
  })
  assert.equal(res.statusCode, 201)
  const login = await ctx.app.inject({
    method: 'POST',
    url: '/api/login',
    payload: { email, password: 'Password123!' },
  })
  assert.equal(login.statusCode, 200)
  const cookie = login.headers['set-cookie'].split(';')[0]
  const body = login.json().data
  const userId = body?.user?.id ?? body?.id
  assert.ok(userId)
  return { cookie, userId }
}

async function pairDevice(app, cookie, name = 'Hub-86') {
  const codeRes = await app.inject({
    method: 'POST',
    url: '/api/device/pair/code',
    headers: { cookie },
    payload: {
      deviceName: name,
      scopes: ['device:read', 'device:checkin', 'device:timer'],
    },
  })
  assert.equal(codeRes.statusCode, 201)
  const pairCode = codeRes.json().data.pairCode
  const claimRes = await app.inject({
    method: 'POST',
    url: '/api/device/pair/claim',
    payload: { pairCode, deviceName: name },
  })
  assert.equal(claimRes.statusCode, 201)
  return claimRes.json().data.deviceToken
}

async function execAction(app, authHeader, payload) {
  const headers = authHeader.startsWith('Bearer ')
    ? { authorization: authHeader }
    : { cookie: authHeader }
  return app.inject({
    method: 'POST',
    url: '/api/actions/execute',
    headers,
    payload,
  })
}

function seedTimedHabit(db, userId, { rewardTiming = 'end', rewardPoints = 15 } = {}) {
  const base = emptyData()
  base.tags = [{ id: 'tag-focus', name: '专注', color: '#4f7a65', karmaPoints: 5 }]
  base.independentHabits = [
    {
      id: 'h-timed-1',
      name: '深度阅读',
      frequency: 'daily',
      target: 1,
      karmaPoints: rewardPoints,
      timed: true,
      expectedDurationMinutes: 25,
      rewardTiming,
      tagIds: ['tag-focus'],
    },
  ]
  const rev = updateData(db, userId, 0, base)
  assert.equal(rev, 1)
  return { data: base, revision: rev }
}

test('Stage 1A-6: pause interval normalization handles overlaps, duplicates, illegal times, and open intervals', () => {
  const startIso = '2026-12-15T10:00:00.000Z'
  const endIso = '2026-12-15T11:00:00.000Z' // 3600s total
  const startMs = Date.parse(startIso)
  const endMs = Date.parse(endIso)

  const normalized = normalizePauseIntervals(
    [
      // Out of bounds before start + overlapping with next
      { pausedAt: '2026-12-15T09:55:00.000Z', resumedAt: '2026-12-15T10:10:00.000Z' },
      // Overlapping with previous (10:05..10:15 -> merges to 10:00..10:15 = 900s)
      { pausedAt: '2026-12-15T10:05:00.000Z', resumedAt: '2026-12-15T10:15:00.000Z' },
      // Exact duplicate
      { pausedAt: '2026-12-15T10:05:00.000Z', resumedAt: '2026-12-15T10:15:00.000Z' },
      // Illegal timestamps & inverted interval (must be ignored)
      { pausedAt: 'not-a-date', resumedAt: '2026-12-15T10:20:00.000Z' },
      { pausedAt: '2026-12-15T10:25:00.000Z', resumedAt: '2026-12-15T10:20:00.000Z' },
      // Open pause interval (10:50..end = 600s)
      { pausedAt: '2026-12-15T10:50:00.000Z' },
    ],
    startMs,
    endMs,
  )

  assert.equal(normalized.length, 2)
  assert.equal(normalized[0].pausedAt, '2026-12-15T10:00:00.000Z')
  assert.equal(normalized[0].resumedAt, '2026-12-15T10:15:00.000Z')
  assert.equal(normalized[1].pausedAt, '2026-12-15T10:50:00.000Z')
  assert.equal(normalized[1].resumedAt, '2026-12-15T11:00:00.000Z')

  const stats = computeTimerPauseStats(
    {
      startedAt: startIso,
      endedAt: endIso,
      pauses: [
        { pausedAt: '2026-12-15T10:00:00.000Z', resumedAt: '2026-12-15T10:10:00.000Z' },
        { pausedAt: '2026-12-15T10:05:00.000Z', resumedAt: '2026-12-15T10:15:00.000Z' },
        { pausedAt: '2026-12-15T10:50:00.000Z' },
      ],
    },
    endMs,
  )
  assert.equal(stats.totalElapsedSeconds, 3600)
  assert.equal(stats.pausedSeconds, 1500) // 900 + 600, NOT double-counted
  assert.equal(stats.activeSeconds, 2100)
  assert.equal(stats.pauseCount, 2)
  assert.equal(stats.isPaused, false)
})

test('Stage 1A-1, 3, 6, 9: ended timer blocks resurrection across Actions, PATCH, and PUT while allowing legitimate edits', async () => {
  const ctx = await createTestServer()
  try {
    const { cookie, userId } = await setupOwnerSession(ctx)
    const tokenA = await pairDevice(ctx.app, cookie, 'Device-A')
    const tokenB = await pairDevice(ctx.app, cookie, 'Device-B')
    seedTimedHabit(ctx.db, userId)

    // Start event timer on Device A
    const startRes = await execAction(ctx.app, `Bearer ${tokenA}`, {
      actionId: 'event.startTimer',
      idempotencyKey: 'idem-start-ev-1',
      input: { title: '专注写文档', durationMinutes: 30, tagIds: ['tag-focus'] },
    })
    assert.equal(startRes.statusCode, 201)
    const timerId = startRes.json().data.result.timer.id

    // Concurrent pause on Device A succeeds; second pause on Device B gets 409 + currentTimer
    const pauseA = await execAction(ctx.app, `Bearer ${tokenA}`, {
      actionId: 'timer.pause',
      idempotencyKey: 'idem-pause-a-1',
      input: { timerId },
    })
    assert.equal(pauseA.statusCode, 201)

    const pauseB = await execAction(ctx.app, `Bearer ${tokenB}`, {
      actionId: 'timer.pause',
      idempotencyKey: 'idem-pause-b-1',
      input: { timerId },
    })
    assert.equal(pauseB.statusCode, 409)
    assert.equal(pauseB.json().data.reason, 'timer_already_paused')
    assert.equal(pauseB.json().data.currentTimer.id, timerId)
    assert.equal(pauseB.json().data.currentTimer.isPaused, true)

    // Finish directly while paused on Device A -> closes open pause & clears pausedAt
    const finishA = await execAction(ctx.app, `Bearer ${tokenA}`, {
      actionId: 'timer.finish',
      idempotencyKey: 'idem-finish-a-1',
      input: { timerId },
    })
    assert.equal(finishA.statusCode, 201)
    const finishedTimer = finishA.json().data.result.timer
    assert.ok(finishedTimer.endedAt)
    assert.equal(finishedTimer.isPaused, false)
    assert.equal(finishedTimer.pausedAt, null)

    // Device B tries to resume/finish already-ended timer via Actions -> 409 + currentTimer + revision
    const resumeB = await execAction(ctx.app, `Bearer ${tokenB}`, {
      actionId: 'timer.resume',
      idempotencyKey: 'idem-resume-b-1',
      input: { timerId },
    })
    assert.equal(resumeB.statusCode, 409)
    assert.equal(resumeB.json().data.reason, 'timer_already_ended')
    assert.equal(resumeB.json().data.currentTimer.id, timerId)
    assert.equal(resumeB.json().data.currentTimer.endedAt, finishedTimer.endedAt)
    assert.equal(resumeB.json().data.revision, finishA.json().data.revision)

    // Stale client tries to revert ended timer back to running via PATCH /api/data/diff -> 409
    const currentSnap = getData(ctx.db, userId)
    const revertedTimer = { ...currentSnap.data.timedActivities[0] }
    delete revertedTimer.endedAt
    delete revertedTimer.endReason
    const badPatch = computeDataPatch(currentSnap.data, {
      ...currentSnap.data,
      timedActivities: [revertedTimer],
    })
    const patchRes = await ctx.app.inject({
      method: 'PATCH',
      url: '/api/data/diff',
      headers: { cookie },
      payload: { baseRevision: currentSnap.revision, patch: badPatch },
    })
    assert.equal(patchRes.statusCode, 409)
    assert.equal(patchRes.json().data.reason, 'timer_already_ended')

    // Stale client tries to mutate endedAt / pauses on ended timer via PUT /api/data -> 409
    const tamperedTimer = {
      ...currentSnap.data.timedActivities[0],
      endedAt: '2026-12-15T23:59:59.000Z',
    }
    const putTamperRes = await ctx.app.inject({
      method: 'PUT',
      url: '/api/data',
      headers: { cookie },
      payload: {
        revision: currentSnap.revision,
        payload: { ...currentSnap.data, timedActivities: [tamperedTimer] },
      },
    })
    assert.equal(putTamperRes.statusCode, 409)
    assert.equal(putTamperRes.json().data.reason, 'timer_terminal_immutable')

    // Legitimate edit of ended timer metadata (title, tagIds, visionId) via PATCH /api/data/diff -> 200
    const editedTimer = {
      ...currentSnap.data.timedActivities[0],
      title: '专注写完设计文档（已补充）',
      visionId: 'vis-1',
    }
    const goodPatch = computeDataPatch(currentSnap.data, {
      ...currentSnap.data,
      timedActivities: [editedTimer],
    })
    const goodPatchRes = await ctx.app.inject({
      method: 'PATCH',
      url: '/api/data/diff',
      headers: { cookie },
      payload: { baseRevision: currentSnap.revision, patch: goodPatch },
    })
    assert.equal(goodPatchRes.statusCode, 200)
    const afterEdit = getData(ctx.db, userId)
    assert.equal(afterEdit.data.timedActivities[0].title, '专注写完设计文档（已补充）')
    assert.equal(afterEdit.data.timedActivities[0].endedAt, finishedTimer.endedAt)
  } finally {
    await ctx.close()
  }
})

test('Stage 1A-2, 4, 7: delete writes tombstone, blocks resurrection even after >200 revisions prune diff history, and keeps CheckIn/Event/Karma consistent', async () => {
  const ctx = await createTestServer()
  try {
    const { cookie, userId } = await setupOwnerSession(ctx)
    const tokenA = await pairDevice(ctx.app, cookie, 'Device-A')
    seedTimedHabit(ctx.db, userId, { rewardTiming: 'start', rewardPoints: 20 })

    // Start timed habit (rewardTiming='start' creates KarmaEntry)
    const startRes = await execAction(ctx.app, `Bearer ${tokenA}`, {
      actionId: 'habit.startTimer',
      idempotencyKey: 'idem-start-h-1',
      input: { habitId: 'h-timed-1', durationMinutes: 25 },
    })
    assert.equal(startRes.statusCode, 201)
    const timer = startRes.json().data.result.timer
    assert.equal(getData(ctx.db, userId).data.karmaEntries.length, 1)

    // Cancel timer -> removes timer + start karma entry + records tombstone
    const cancelRes = await execAction(ctx.app, `Bearer ${tokenA}`, {
      actionId: 'timer.cancel',
      idempotencyKey: 'idem-cancel-h-1',
      input: { timerId: timer.id },
    })
    assert.equal(cancelRes.statusCode, 201)
    assert.equal(getData(ctx.db, userId).data.timedActivities.length, 0)
    assert.equal(getData(ctx.db, userId).data.karmaEntries.length, 0)
    assert.ok(listActiveTimerTombstoneIds(ctx.db, userId).has(timer.id))

    // Actions operating on deleted timer returns 409 timer_already_deleted
    const finishDeleted = await execAction(ctx.app, `Bearer ${tokenA}`, {
      actionId: 'timer.finish',
      idempotencyKey: 'idem-finish-del-1',
      input: { timerId: timer.id },
    })
    assert.equal(finishDeleted.statusCode, 409)
    assert.equal(finishDeleted.json().data.reason, 'timer_already_deleted')
    assert.equal(finishDeleted.json().data.currentTimer, null)

    // Advance >205 revisions so account_data_revisions prunes the delete diff
    let snap = getData(ctx.db, userId)
    for (let i = 0; i < 205; i++) {
      const next = {
        ...snap.data,
        weeklyReflections: { ...snap.data.weeklyReflections, [`w-${i}`]: `note-${i}` },
      }
      const nextRev = updateData(ctx.db, userId, snap.revision, next)
      assert.ok(nextRev > snap.revision)
      snap = { revision: nextRev, data: next }
    }
    const revRowCount = ctx.db
      .prepare('SELECT COUNT(*) AS c FROM account_data_revisions WHERE user_id = ?')
      .get(userId).c
    assert.ok(revRowCount <= 200, 'revision diff history should be pruned to <= 200')

    // Old device tries to re-insert deleted timer via PUT /api/data -> STILL blocked by tombstone!
    const resurrectPut = await ctx.app.inject({
      method: 'PUT',
      url: '/api/data',
      headers: { cookie },
      payload: {
        revision: snap.revision,
        payload: {
          ...snap.data,
          timedActivities: [
            {
              id: timer.id,
              title: '深度阅读',
              habitId: 'h-timed-1',
              startedAt: timer.startedAt,
              tagIds: ['tag-focus'],
            },
          ],
        },
      },
    })
    assert.equal(resurrectPut.statusCode, 409)
    assert.equal(resurrectPut.json().data.reason, 'timer_already_deleted')

    // Retention helper sanity: default 90d, 0 -> null (indefinite)
    assert.equal(
      resolveTimerTombstoneRetentionMs(undefined),
      DEFAULT_TIMER_TOMBSTONE_RETENTION_DAYS * 86_400_000,
    )
    assert.equal(resolveTimerTombstoneRetentionMs('0'), null)
  } finally {
    await ctx.close()
  }
})

test('Stage 1A-5: failed delete transaction rolls back business data, revision, diff, and tombstone atomically', async () => {
  const ctx = await createTestServer()
  try {
    const { cookie, userId } = await setupOwnerSession(ctx)
    const tokenA = await pairDevice(ctx.app, cookie, 'Device-A')
    seedTimedHabit(ctx.db, userId)

    const startRes = await execAction(ctx.app, `Bearer ${tokenA}`, {
      actionId: 'event.startTimer',
      idempotencyKey: 'idem-tx-ev-1',
      input: { title: '事务回滚测试', durationMinutes: 20 },
    })
    assert.equal(startRes.statusCode, 201)
    const timerId = startRes.json().data.result.timer.id
    const beforeSnap = getData(ctx.db, userId)

    // Inject trigger that aborts tombstone insert AFTER updateData has executed
    ctx.db.exec(`
      CREATE TRIGGER fail_tombstone_insert
      BEFORE INSERT ON timer_tombstones
      BEGIN
        SELECT RAISE(ABORT, 'simulated_tombstone_failure');
      END;
    `)

    const cancelRes = await execAction(ctx.app, `Bearer ${tokenA}`, {
      actionId: 'timer.cancel',
      idempotencyKey: 'idem-tx-cancel-1',
      input: { timerId },
    })
    assert.equal(cancelRes.statusCode, 500)

    const afterCancelSnap = getData(ctx.db, userId)
    assert.equal(afterCancelSnap.revision, beforeSnap.revision)
    assert.equal(afterCancelSnap.data.timedActivities.length, 1)
    assert.equal(afterCancelSnap.data.timedActivities[0].id, timerId)
    assert.equal(listActiveTimerTombstoneIds(ctx.db, userId).size, 0)

    // Also verify PATCH /api/data/diff rolls back atomically on tombstone failure
    const deletePatch = computeDataPatch(beforeSnap.data, {
      ...beforeSnap.data,
      timedActivities: [],
    })
    const patchRes = await ctx.app.inject({
      method: 'PATCH',
      url: '/api/data/diff',
      headers: { cookie },
      payload: { baseRevision: beforeSnap.revision, patch: deletePatch },
    })
    assert.equal(patchRes.statusCode, 500)

    const afterPatchSnap = getData(ctx.db, userId)
    assert.equal(afterPatchSnap.revision, beforeSnap.revision)
    assert.equal(afterPatchSnap.data.timedActivities.length, 1)
    assert.equal(listActiveTimerTombstoneIds(ctx.db, userId).size, 0)
  } finally {
    await ctx.close()
  }
})

test('Stage 1A-8: owner and child account tombstones are strictly isolated', async () => {
  const ctx = await createTestServer()
  try {
    const owner = await setupOwnerSession(ctx, 'parent@example.com')
    const child = await createChildSession(ctx, owner.cookie, 'child@example.com')

    const sharedTimerId = 'timed-shared-id-001'
    const ownerBase = emptyData()
    ownerBase.timedActivities = [
      { id: sharedTimerId, title: '主账号计时', startedAt: '2026-12-15T10:00:00.000Z', tagIds: [] },
    ]
    const ownerRev1 = updateData(ctx.db, owner.userId, 0, ownerBase)

    // Owner deletes sharedTimerId via PATCH -> creates tombstone for owner only
    const delPatch = computeDataPatch(ownerBase, { ...ownerBase, timedActivities: [] })
    const delRes = await ctx.app.inject({
      method: 'PATCH',
      url: '/api/data/diff',
      headers: { cookie: owner.cookie },
      payload: { baseRevision: ownerRev1, patch: delPatch },
    })
    assert.equal(delRes.statusCode, 200)
    assert.ok(listActiveTimerTombstoneIds(ctx.db, owner.userId).has(sharedTimerId))
    assert.equal(listActiveTimerTombstoneIds(ctx.db, child.userId).has(sharedTimerId), false)

    // Child can still create the exact same timer ID without being blocked by owner's tombstone
    const childBase = getData(ctx.db, child.userId)
    const childPut = await ctx.app.inject({
      method: 'PUT',
      url: '/api/data',
      headers: { cookie: child.cookie },
      payload: {
        revision: childBase.revision,
        payload: {
          ...childBase.data,
          timedActivities: [
            { id: sharedTimerId, title: '子账号计时', startedAt: '2026-12-15T10:05:00.000Z', tagIds: [] },
          ],
        },
      },
    })
    assert.equal(childPut.statusCode, 200)
  } finally {
    await ctx.close()
  }
})

test('Stage 1A-10: admin backup restore is isolated from normal sync tombstone guards', async () => {
  const ctx = await createTestServer({ backupAdminEmail: 'owner@example.com' })
  try {
    const { cookie, userId } = await setupOwnerSession(ctx, 'owner@example.com')
    const base = emptyData()
    base.timedActivities = [
      {
        id: 'timed-backup-1',
        title: '备份前计时',
        startedAt: '2026-12-15T09:00:00.000Z',
        endedAt: '2026-12-15T09:30:00.000Z',
        endReason: 'manual',
        tagIds: [],
      },
    ]
    const rev1 = updateData(ctx.db, userId, 0, base)

    // Admin creates backup while timer exists
    const backupRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/backups',
      headers: { cookie },
      payload: { mode: 'full', force: true },
    })
    assert.equal(backupRes.statusCode, 201)
    const backupId = backupRes.json().data.version.id

    // Delete timer via PATCH -> tombstone recorded
    const delPatch = computeDataPatch(base, { ...base, timedActivities: [] })
    const delRes = await ctx.app.inject({
      method: 'PATCH',
      url: '/api/data/diff',
      headers: { cookie },
      payload: { baseRevision: rev1, patch: delPatch },
    })
    assert.equal(delRes.statusCode, 200)
    assert.ok(listActiveTimerTombstoneIds(ctx.db, userId).has('timed-backup-1'))

    // Admin restores backup -> succeeds & clears stale tombstones
    const restoreRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/backups/${encodeURIComponent(backupId)}/restore`,
      headers: { cookie },
      payload: { confirm: true },
    })
    assert.equal(restoreRes.statusCode, 200)

    const restoredSnap = getData(ctx.db, userId)
    assert.equal(restoredSnap.data.timedActivities.length, 1)
    assert.equal(restoredSnap.data.timedActivities[0].id, 'timed-backup-1')
    assert.equal(listActiveTimerTombstoneIds(ctx.db, userId).size, 0)
  } finally {
    await ctx.close()
  }
})

test('Stage 1A-11: legacy SQLite database without timer_tombstones upgrades cleanly on openDatabase', () => {
  const root = mkdtempSync(join(tmpdir(), 'karma-legacy-db-'))
  const dbPath = join(root, 'legacy.sqlite')
  try {
    // Create a minimal legacy DB without timer_tombstones
    const legacy = new DatabaseSync(dbPath)
    legacy.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        parent_user_id TEXT REFERENCES users(id),
        enabled INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );
      CREATE TABLE account_data (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        revision INTEGER NOT NULL DEFAULT 0,
        payload TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `)
    legacy
      .prepare(
        'INSERT INTO users (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)',
      )
      .run('u-legacy', 'legacy@example.com', 'hash', '2026-01-01T00:00:00.000Z')
    legacy
      .prepare(
        'INSERT INTO account_data (user_id, revision, payload, updated_at) VALUES (?, ?, ?, ?)',
      )
      .run('u-legacy', 5, JSON.stringify(emptyData()), '2026-01-01T00:00:00.000Z')
    legacy.close()

    // Re-open via openDatabase -> migrates cleanly
    const migrated = openDatabase(dbPath)
    const table = migrated
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'timer_tombstones'",
      )
      .get()
    assert.equal(table?.name, 'timer_tombstones')
    const snap = getData(migrated, 'u-legacy')
    assert.equal(snap.revision, 5)
    assert.equal(listActiveTimerTombstoneIds(migrated, 'u-legacy').size, 0)
    migrated.close()
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
