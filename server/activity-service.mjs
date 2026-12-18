import { randomUUID } from 'node:crypto'
import { ApiError, ErrorCode } from './api.mjs'
import {
  getData,
  hasActiveTimerTombstone,
  listActiveTimerTombstoneIds,
  normalizeData,
  recordTimerTombstones,
  updateData,
} from './db.mjs'
import { resolveActionTimezone, resolveOccurredAt } from './habit-service.mjs'
import {
  calculateHabitProgress,
  computeKarmaSummary,
  DEFAULT_TIMEZONE,
  getDateKeyInTimeZone,
  getTimeZoneOffsetMinutes,
  listAllHabitsWithPlan,
  periodWindowKeys,
} from '../shared/habit-domain.mjs'
import {
  applyCancelTimer,
  applyCreateEvent,
  applyCreateTransaction,
  applyDeleteEvent,
  applyDeleteTransaction,
  applyFinishTimer,
  applyPauseTimer,
  applyPostponeTimer,
  applyResumeTimer,
  applyStartEventTimer,
  applyStartHabitTimer,
  computeTimerPauseStats,
  removeTimerInData,
  settleExpiredTimers,
  validateTimerTransitions,
} from './activity-domain.mjs'

function formatTimerView(timer, nowMs = Date.now()) {
  const stats = computeTimerPauseStats(timer, nowMs)
  return {
    id: timer.id,
    title: timer.title,
    habitId: timer.habitId ?? null,
    visionId: timer.visionId ?? null,
    startedAt: timer.startedAt,
    autoEndAt: timer.autoEndAt ?? null,
    endedAt: timer.endedAt ?? null,
    endReason: timer.endReason ?? null,
    isPaused: stats.isPaused,
    pausedAt: timer.pausedAt ?? null,
    pauses: Array.isArray(timer.pauses) ? timer.pauses : [],
    totalElapsedSeconds: stats.totalElapsedSeconds,
    pausedSeconds: stats.pausedSeconds,
    activeSeconds: stats.activeSeconds,
    tagIds: Array.isArray(timer.tagIds) ? timer.tagIds : [],
    rewardTiming: timer.rewardTiming ?? null,
    rewardPoints: timer.rewardPoints ?? null,
    checkInId: timer.checkInId ?? null,
    eventRecordId: timer.eventRecordId ?? null,
  }
}

export function createActivityService(db, { now = () => Date.now() } = {}) {
  function readSnapshot(userId) {
    const snapshot = getData(db, userId)
    if (!snapshot) {
      throw new ApiError(404, ErrorCode.NOT_FOUND, '账号数据不存在')
    }
    return {
      revision: snapshot.revision,
      data: normalizeData(snapshot.data) ?? snapshot.data,
    }
  }

  function listActiveTimers(userId, { timezone } = {}) {
    const nowMs = now()
    const nowDate = new Date(nowMs)
    const tz = resolveActionTimezone(timezone, DEFAULT_TIMEZONE)
    const { revision, data } = readSnapshot(userId)
    const settled = settleExpiredTimers(data, nowMs)
    const activeTimers = (
      Array.isArray(settled.nextData.timedActivities)
        ? settled.nextData.timedActivities
        : []
    )
      .filter((t) => t && !t.endedAt)
      .map((t) => formatTimerView(t, nowMs))

    return {
      revision,
      result: {
        serverTime: nowDate.toISOString(),
        dateKey: getDateKeyInTimeZone(nowDate, tz),
        timezone: tz,
        tzOffsetMinutes: getTimeZoneOffsetMinutes(nowDate, tz),
        revision,
        activeTimers,
        pendingAutoSettledCount: settled.settledCount,
        karma: computeKarmaSummary(settled.nextData, nowDate, tz),
      },
    }
  }

  function throwTimerDomainError(applied, { userId, timerId, revision, nowMs }) {
    if (
      applied.status === 404 &&
      timerId &&
      hasActiveTimerTombstone(db, userId, timerId, nowMs)
    ) {
      throw new ApiError(409, ErrorCode.CONFLICT, '该计时器已删除', {
        reason: 'timer_already_deleted',
        revision,
        currentTimer: null,
      })
    }
    if (applied.status === 409 && applied.reason) {
      throw new ApiError(applied.status, applied.code, applied.message, {
        reason: applied.reason,
        revision,
        currentTimer: applied.currentTimer
          ? formatTimerView(applied.currentTimer, nowMs)
          : null,
      })
    }
    throw new ApiError(applied.status, applied.code, applied.message)
  }

  function commitTimerTransition(
    userId,
    revision,
    beforeData,
    nextData,
    { nowDate, nowMs, deleteReason = 'delete' },
  ) {
    const deletedTimerIds = listActiveTimerTombstoneIds(db, userId, nowMs)
    const guard = validateTimerTransitions(beforeData, nextData, {
      deletedTimerIds,
    })
    if (!guard.ok) {
      throw new ApiError(guard.status, guard.code, guard.message, {
        reason: guard.reason,
        timerId: guard.timerId,
        revision,
        currentTimer: guard.currentTimer
          ? formatTimerView(guard.currentTimer, nowMs)
          : null,
      })
    }
    const nextRevision = updateData(db, userId, revision, nextData)
    if (nextRevision === null) {
      throw new ApiError(409, ErrorCode.REVISION_CONFLICT, '数据版本冲突，请重试')
    }
    if (guard.newlyDeletedTimerIds.length > 0) {
      recordTimerTombstones(db, userId, guard.newlyDeletedTimerIds, {
        deletedAt: nowDate.toISOString(),
        deletedRevision: nextRevision,
        reason: deleteReason,
        nowMs,
      })
    }
    return nextRevision
  }

  function startHabitTimerInTx(
    userId,
    { habitId, durationMinutes = null, startedAt = null, autoEndAt = null, timezone },
  ) {
    const nowMs = now()
    const nowDate = new Date(nowMs)
    const startedAtDate = startedAt
      ? new Date(resolveOccurredAt(startedAt, nowMs))
      : nowDate
    const tz = resolveActionTimezone(timezone, DEFAULT_TIMEZONE)
    const { revision, data } = readSnapshot(userId)
    const applied = applyStartHabitTimer(data, {
      habitId,
      timerId: `timed-${randomUUID()}`,
      nowDate,
      startedAtDate,
      durationMinutes,
      autoEndAt,
      timeZone: tz,
    })
    if (!applied.ok) {
      throwTimerDomainError(applied, { userId, timerId: null, revision, nowMs })
    }
    const nextRevision = commitTimerTransition(
      userId,
      revision,
      data,
      applied.nextData,
      { nowDate, nowMs },
    )
    return {
      revision: nextRevision,
      timer: formatTimerView(applied.timer, nowMs),
      habitName: applied.habit.name,
      karmaDelta: applied.karmaDelta,
      karma: computeKarmaSummary(applied.nextData, nowDate, tz),
    }
  }

  function startEventTimerInTx(
    userId,
    { title, tagIds = [], durationMinutes = 30, startedAt = null, autoEndAt = null, timezone },
  ) {
    const nowMs = now()
    const nowDate = new Date(nowMs)
    const startedAtDate = startedAt
      ? new Date(resolveOccurredAt(startedAt, nowMs))
      : nowDate
    const tz = resolveActionTimezone(timezone, DEFAULT_TIMEZONE)
    const { revision, data } = readSnapshot(userId)
    const applied = applyStartEventTimer(data, {
      timerId: `timed-${randomUUID()}`,
      title,
      tagIds,
      durationMinutes,
      autoEndAt,
      nowDate,
      startedAtDate,
    })
    if (!applied.ok) {
      throwTimerDomainError(applied, { userId, timerId: null, revision, nowMs })
    }
    const nextRevision = commitTimerTransition(
      userId,
      revision,
      data,
      applied.nextData,
      { nowDate, nowMs },
    )
    return {
      revision: nextRevision,
      timer: formatTimerView(applied.timer, nowMs),
      karma: computeKarmaSummary(applied.nextData, nowDate, tz),
    }
  }

  function finishTimerInTx(userId, { timerId, title = null, timezone }) {
    const nowMs = now()
    const nowDate = new Date(nowMs)
    const tz = resolveActionTimezone(timezone, DEFAULT_TIMEZONE)
    const { revision, data } = readSnapshot(userId)
    const applied = applyFinishTimer(data, { timerId, title, nowDate })
    if (!applied.ok) {
      throwTimerDomainError(applied, { userId, timerId, revision, nowMs })
    }
    const nextRevision = commitTimerTransition(
      userId,
      revision,
      data,
      applied.nextData,
      { nowDate, nowMs },
    )
    return {
      revision: nextRevision,
      timer: formatTimerView(applied.timer, nowMs),
      createdCheckIn: applied.createdCheckIn,
      createdEvent: applied.createdEvent,
      karmaDelta: applied.karmaDelta,
      karma: computeKarmaSummary(applied.nextData, nowDate, tz),
    }
  }

  function pauseTimerInTx(userId, { timerId, timezone }) {
    const nowMs = now()
    const nowDate = new Date(nowMs)
    const tz = resolveActionTimezone(timezone, DEFAULT_TIMEZONE)
    const { revision, data } = readSnapshot(userId)
    const applied = applyPauseTimer(data, { timerId, nowDate })
    if (!applied.ok) {
      throwTimerDomainError(applied, { userId, timerId, revision, nowMs })
    }
    const nextRevision = commitTimerTransition(
      userId,
      revision,
      data,
      applied.nextData,
      { nowDate, nowMs },
    )
    return {
      revision: nextRevision,
      timer: formatTimerView(applied.timer, nowMs),
      karma: computeKarmaSummary(applied.nextData, nowDate, tz),
    }
  }

  function resumeTimerInTx(userId, { timerId, timezone }) {
    const nowMs = now()
    const nowDate = new Date(nowMs)
    const tz = resolveActionTimezone(timezone, DEFAULT_TIMEZONE)
    const { revision, data } = readSnapshot(userId)
    const applied = applyResumeTimer(data, { timerId, nowDate })
    if (!applied.ok) {
      throwTimerDomainError(applied, { userId, timerId, revision, nowMs })
    }
    const nextRevision = commitTimerTransition(
      userId,
      revision,
      data,
      applied.nextData,
      { nowDate, nowMs },
    )
    return {
      revision: nextRevision,
      timer: formatTimerView(applied.timer, nowMs),
      resumedPauseSeconds: applied.resumedPauseSeconds,
      karma: computeKarmaSummary(applied.nextData, nowDate, tz),
    }
  }

  function postponeTimerInTx(userId, { timerId, minutes = 10, timezone }) {
    const nowMs = now()
    const nowDate = new Date(nowMs)
    const tz = resolveActionTimezone(timezone, DEFAULT_TIMEZONE)
    const { revision, data } = readSnapshot(userId)
    const applied = applyPostponeTimer(data, { timerId, minutes, nowDate })
    if (!applied.ok) {
      throwTimerDomainError(applied, { userId, timerId, revision, nowMs })
    }
    const nextRevision = commitTimerTransition(
      userId,
      revision,
      data,
      applied.nextData,
      { nowDate, nowMs },
    )
    return {
      revision: nextRevision,
      timer: formatTimerView(applied.timer, nowMs),
      minutes,
      karma: computeKarmaSummary(applied.nextData, nowDate, tz),
    }
  }

  function cancelTimerInTx(userId, { timerId, timezone }) {
    const nowMs = now()
    const nowDate = new Date(nowMs)
    const tz = resolveActionTimezone(timezone, DEFAULT_TIMEZONE)
    const { revision, data } = readSnapshot(userId)
    const applied = applyCancelTimer(data, { timerId, nowDate })
    if (!applied.ok) {
      throwTimerDomainError(applied, { userId, timerId, revision, nowMs })
    }
    const nextRevision = commitTimerTransition(
      userId,
      revision,
      data,
      applied.nextData,
      { nowDate, nowMs, deleteReason: 'cancel' },
    )
    return {
      revision: nextRevision,
      outcome: applied.outcome,
      timer: formatTimerView(applied.timer),
      karmaDelta: applied.karmaDelta,
      karma: computeKarmaSummary(applied.nextData, nowDate, tz),
    }
  }

  function undoTimerInTx(userId, { timerId, timezone }) {
    const nowMs = now()
    const nowDate = new Date(nowMs)
    const tz = resolveActionTimezone(timezone, DEFAULT_TIMEZONE)
    const { revision, data } = readSnapshot(userId)
    const timers = Array.isArray(data.timedActivities) ? data.timedActivities : []
    const target = timers.find((t) => t?.id === timerId)
    if (!target) {
      throw new ApiError(409, ErrorCode.CONFLICT, '目标计时记录已不存在，无可撤销内容', {
        reason: hasActiveTimerTombstone(db, userId, timerId, nowMs)
          ? 'timer_already_deleted'
          : 'timer_not_found',
        revision,
        currentTimer: null,
      })
    }
    const removed = removeTimerInData(data, target)
    const nextRevision = commitTimerTransition(
      userId,
      revision,
      data,
      removed.nextData,
      { nowDate, nowMs, deleteReason: 'undo' },
    )
    return {
      revision: nextRevision,
      deletedIds: [timerId],
      karmaDelta: -removed.removedKarmaPoints,
      karma: computeKarmaSummary(removed.nextData, nowDate, tz),
    }
  }

  function createEventInTx(
    userId,
    { title, occurredAt, startedAt, note, tagIds = [], timezone },
  ) {
    const nowMs = now()
    const nowDate = new Date(nowMs)
    const tz = resolveActionTimezone(timezone, DEFAULT_TIMEZONE)
    const occurredAtIso = resolveOccurredAt(occurredAt, nowMs)
    const startedAtIso = startedAt ? resolveOccurredAt(startedAt, nowMs) : undefined
    const { revision, data } = readSnapshot(userId)

    const applied = applyCreateEvent(data, {
      eventId: `act-ev-${randomUUID()}`,
      karmaEntryId: `act-ke-${randomUUID()}`,
      title,
      occurredAtIso,
      startedAtIso,
      note,
      tagIds,
    })
    if (!applied.ok) {
      throw new ApiError(applied.status, applied.code, applied.message)
    }
    const nextRevision = updateData(db, userId, revision, applied.nextData)
    if (nextRevision === null) {
      throw new ApiError(409, ErrorCode.REVISION_CONFLICT, '数据版本冲突，请重试')
    }
    return {
      revision: nextRevision,
      eventRecord: applied.eventRecord,
      karmaDelta: applied.karmaDelta,
      karma: computeKarmaSummary(applied.nextData, nowDate, tz),
    }
  }

  function listEventsToday(userId, { dateKey = null, timezone, limit = null, offset = 0 } = {}) {
    const nowMs = now()
    const nowDate = new Date(nowMs)
    const tz = resolveActionTimezone(timezone, DEFAULT_TIMEZONE)
    const { revision, data } = readSnapshot(userId)
    const targetDateKey = dateKey || getDateKeyInTimeZone(nowDate, tz)
    const allEvents = (Array.isArray(data.eventRecords) ? data.eventRecords : [])
      .filter((e) => e?.occurredAt && getDateKeyInTimeZone(e.occurredAt, tz) === targetDateKey)
      .sort((a, b) => String(b.occurredAt).localeCompare(String(a.occurredAt)))

    const total = allEvents.length
    const hasExplicitLimit = limit !== undefined && limit !== null && limit !== ''
    const safeOffset = Math.max(0, Math.floor(Number(offset) || 0))
    const safeLimit = hasExplicitLimit
      ? Math.max(1, Math.min(200, Math.floor(Number(limit) || 50)))
      : total || 1
    const sliced = hasExplicitLimit
      ? allEvents.slice(safeOffset, safeOffset + safeLimit)
      : allEvents.slice(safeOffset)
    const hasMore = safeOffset + sliced.length < total

    return {
      revision,
      result: {
        serverTime: nowDate.toISOString(),
        dateKey: targetDateKey,
        timezone: tz,
        tzOffsetMinutes: getTimeZoneOffsetMinutes(nowDate, tz),
        revision,
        events: sliced,
        paging: {
          total,
          offset: safeOffset,
          limit: hasExplicitLimit ? safeLimit : total,
          hasMore,
          nextOffset: hasMore ? safeOffset + sliced.length : null,
        },
        karma: computeKarmaSummary(data, nowDate, tz),
      },
    }
  }

  function deleteEventInTx(userId, { eventId, timezone }) {
    const nowMs = now()
    const nowDate = new Date(nowMs)
    const tz = resolveActionTimezone(timezone, DEFAULT_TIMEZONE)
    const { revision, data } = readSnapshot(userId)
    const applied = applyDeleteEvent(data, eventId)
    if (!applied.ok) {
      throw new ApiError(applied.status, applied.code, applied.message)
    }
    const nextRevision = updateData(db, userId, revision, applied.nextData)
    if (nextRevision === null) {
      throw new ApiError(409, ErrorCode.REVISION_CONFLICT, '数据版本冲突，请重试')
    }
    return {
      revision: nextRevision,
      deletedEventId: eventId,
      karmaDelta: -applied.removedKarmaPoints,
      karma: computeKarmaSummary(applied.nextData, nowDate, tz),
    }
  }

  function createTransactionInTx(
    userId,
    { amount, category, subcategory, occurredAt, note, tagIds = [], timezone },
  ) {
    const nowMs = now()
    const nowDate = new Date(nowMs)
    const tz = resolveActionTimezone(timezone, DEFAULT_TIMEZONE)
    const occurredAtIso = resolveOccurredAt(occurredAt, nowMs)
    const { revision, data } = readSnapshot(userId)

    const applied = applyCreateTransaction(data, {
      transactionId: `act-tx-${randomUUID()}`,
      karmaEntryId: `act-ke-${randomUUID()}`,
      amount,
      category,
      subcategory,
      occurredAtIso,
      note,
      tagIds,
    })
    if (!applied.ok) {
      throw new ApiError(applied.status, applied.code, applied.message)
    }
    const nextRevision = updateData(db, userId, revision, applied.nextData)
    if (nextRevision === null) {
      throw new ApiError(409, ErrorCode.REVISION_CONFLICT, '数据版本冲突，请重试')
    }
    return {
      revision: nextRevision,
      transaction: applied.transaction,
      karmaDelta: applied.karmaDelta,
      karma: computeKarmaSummary(applied.nextData, nowDate, tz),
    }
  }

  function listTransactionsToday(
    userId,
    { dateKey = null, timezone, limit = null, offset = 0 } = {},
  ) {
    const nowMs = now()
    const nowDate = new Date(nowMs)
    const tz = resolveActionTimezone(timezone, DEFAULT_TIMEZONE)
    const { revision, data } = readSnapshot(userId)
    const targetDateKey = dateKey || getDateKeyInTimeZone(nowDate, tz)
    const allTx = (Array.isArray(data.transactions) ? data.transactions : [])
      .filter((t) => t?.occurredAt && getDateKeyInTimeZone(t.occurredAt, tz) === targetDateKey)
      .sort((a, b) => String(b.occurredAt).localeCompare(String(a.occurredAt)))

    const expenseTotal =
      Math.round(
        allTx
          .filter((t) => t.type !== 'income')
          .reduce((sum, t) => sum + (Number(t.amount) || 0), 0) * 100,
      ) / 100

    const total = allTx.length
    const hasExplicitLimit = limit !== undefined && limit !== null && limit !== ''
    const safeOffset = Math.max(0, Math.floor(Number(offset) || 0))
    const safeLimit = hasExplicitLimit
      ? Math.max(1, Math.min(200, Math.floor(Number(limit) || 50)))
      : total || 1
    const sliced = hasExplicitLimit
      ? allTx.slice(safeOffset, safeOffset + safeLimit)
      : allTx.slice(safeOffset)
    const hasMore = safeOffset + sliced.length < total

    return {
      revision,
      result: {
        serverTime: nowDate.toISOString(),
        dateKey: targetDateKey,
        timezone: tz,
        tzOffsetMinutes: getTimeZoneOffsetMinutes(nowDate, tz),
        revision,
        expenseTotal,
        transactions: sliced,
        paging: {
          total,
          offset: safeOffset,
          limit: hasExplicitLimit ? safeLimit : total,
          hasMore,
          nextOffset: hasMore ? safeOffset + sliced.length : null,
        },
        karma: computeKarmaSummary(data, nowDate, tz),
      },
    }
  }

  function undoTransactionsInTx(userId, { transactionIds, timezone }) {
    const nowMs = now()
    const nowDate = new Date(nowMs)
    const tz = resolveActionTimezone(timezone, DEFAULT_TIMEZONE)
    const { revision, data } = readSnapshot(userId)
    let working = data
    const deletedIds = []
    let totalRemovedKarma = 0
    for (const id of transactionIds) {
      const res = applyDeleteTransaction(working, id)
      if (res.ok) {
        working = res.nextData
        deletedIds.push(id)
        totalRemovedKarma += res.removedKarmaPoints
      }
    }
    if (deletedIds.length === 0) {
      throw new ApiError(409, ErrorCode.CONFLICT, '目标记账记录已不存在，无可撤销内容')
    }
    const nextRevision = updateData(db, userId, revision, working)
    if (nextRevision === null) {
      throw new ApiError(409, ErrorCode.REVISION_CONFLICT, '数据版本冲突，请重试')
    }
    return {
      revision: nextRevision,
      deletedIds,
      karmaDelta: -totalRemovedKarma,
      karma: computeKarmaSummary(working, nowDate, tz),
    }
  }

  function undoEventsInTx(userId, { eventIds, timezone }) {
    const nowMs = now()
    const nowDate = new Date(nowMs)
    const tz = resolveActionTimezone(timezone, DEFAULT_TIMEZONE)
    const { revision, data } = readSnapshot(userId)
    let working = data
    const deletedIds = []
    let totalRemovedKarma = 0
    for (const id of eventIds) {
      const res = applyDeleteEvent(working, id)
      if (res.ok) {
        working = res.nextData
        deletedIds.push(id)
        totalRemovedKarma += res.removedKarmaPoints
      }
    }
    if (deletedIds.length === 0) {
      throw new ApiError(409, ErrorCode.CONFLICT, '目标事件记录已不存在，无可撤销内容')
    }
    const nextRevision = updateData(db, userId, revision, working)
    if (nextRevision === null) {
      throw new ApiError(409, ErrorCode.REVISION_CONFLICT, '数据版本冲突，请重试')
    }
    return {
      revision: nextRevision,
      deletedIds,
      karmaDelta: -totalRemovedKarma,
      karma: computeKarmaSummary(working, nowDate, tz),
    }
  }

  function listTags(userId, { includeArchived = false } = {}) {
    const { revision, data } = readSnapshot(userId)
    const rawTags = Array.isArray(data.tags) ? data.tags : []
    const filtered = includeArchived
      ? rawTags
      : rawTags.filter((t) => t?.id && !t.archivedAt)
    const tags = [...filtered]
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
      .map((t) => ({
        id: t.id,
        name: t.name,
        color: t.color ?? '#64748b',
        karmaPoints: Number(t.karmaPoints) || 0,
        groupId: t.groupId ?? null,
        pinned: Boolean(t.pinned),
        archivedAt: t.archivedAt ?? null,
      }))
    const tagGroups = (Array.isArray(data.tagGroups) ? data.tagGroups : []).map(
      (g) => ({
        id: g.id,
        name: g.name,
        order: Number(g.order) || 0,
      }),
    )
    return {
      revision,
      result: {
        revision,
        tags,
        tagGroups,
      },
    }
  }

  function getStatsSummary(userId, { timezone } = {}) {
    const nowMs = now()
    const nowDate = new Date(nowMs)
    const tz = resolveActionTimezone(timezone, DEFAULT_TIMEZONE)
    const { revision, data } = readSnapshot(userId)
    const settled = settleExpiredTimers(data, nowMs)
    const d = settled.nextData

    const dateKey = getDateKeyInTimeZone(nowDate, tz)
    const weekWindow = periodWindowKeys('week', nowDate, tz)
    const karmaBase = computeKarmaSummary(d, nowDate, tz)

    const checkIns = Array.isArray(d.checkIns) ? d.checkIns : []
    const events = Array.isArray(d.eventRecords) ? d.eventRecords : []
    const transactions = Array.isArray(d.transactions) ? d.transactions : []
    const karmaEntries = Array.isArray(d.karmaEntries) ? d.karmaEntries : []
    const activeTimers = (
      Array.isArray(d.timedActivities) ? d.timedActivities : []
    ).filter((t) => t && !t.endedAt)

    const inWeek = (iso) => {
      if (!iso) return false
      const dk = getDateKeyInTimeZone(iso, tz)
      return dk >= weekWindow.startKey && dk < weekWindow.endKeyExclusive
    }

    let weekKarma = 0
    for (const c of checkIns) {
      if (inWeek(c?.occurredAt)) weekKarma += Number(c.karmaPoints) || 0
    }
    for (const k of karmaEntries) {
      if (inWeek(k?.occurredAt)) weekKarma += Number(k.points) || 0
    }

    const allHabits = listAllHabitsWithPlan(d)
    const completedHabitsToday = allHabits.filter((entry) =>
      calculateHabitProgress(
        entry.habit,
        checkIns,
        nowDate,
        entry.effectiveSchedule,
        tz,
      ).isCompletedToday,
    ).length

    const todayCheckIns = checkIns.filter(
      (c) => c?.occurredAt && getDateKeyInTimeZone(c.occurredAt, tz) === dateKey,
    )
    const todayEvents = events.filter(
      (e) => e?.occurredAt && getDateKeyInTimeZone(e.occurredAt, tz) === dateKey,
    )
    const todayTx = transactions.filter(
      (t) => t?.occurredAt && getDateKeyInTimeZone(t.occurredAt, tz) === dateKey,
    )
    const todayExpenseTotal =
      Math.round(
        todayTx
          .filter((t) => t.type !== 'income')
          .reduce((s, t) => s + (Number(t.amount) || 0), 0) * 100,
      ) / 100

    const weekCheckIns = checkIns.filter((c) => inWeek(c?.occurredAt))
    const weekEvents = events.filter((e) => inWeek(e?.occurredAt))
    const weekTx = transactions.filter((t) => inWeek(t?.occurredAt))
    const weekExpenseTotal =
      Math.round(
        weekTx
          .filter((t) => t.type !== 'income')
          .reduce((s, t) => s + (Number(t.amount) || 0), 0) * 100,
      ) / 100
    const weekActiveDays = new Set(
      weekCheckIns.map((c) => getDateKeyInTimeZone(c.occurredAt, tz)),
    ).size

    return {
      revision,
      result: {
        serverTime: nowDate.toISOString(),
        dateKey,
        timezone: tz,
        tzOffsetMinutes: getTimeZoneOffsetMinutes(nowDate, tz),
        weekWindow,
        revision,
        karma: {
          total: karmaBase.total,
          today: karmaBase.today,
          week: weekKarma,
        },
        today: {
          checkInsCount: todayCheckIns.length,
          completedHabits: completedHabitsToday,
          totalHabits: allHabits.length,
          eventsCount: todayEvents.length,
          transactionsCount: todayTx.length,
          expenseTotal: todayExpenseTotal,
          activeTimersCount: activeTimers.length,
        },
        week: {
          checkInsCount: weekCheckIns.length,
          activeDays: weekActiveDays,
          eventsCount: weekEvents.length,
          transactionsCount: weekTx.length,
          expenseTotal: weekExpenseTotal,
        },
      },
    }
  }

  return {
    listActiveTimers,
    startHabitTimerInTx,
    startEventTimerInTx,
    finishTimerInTx,
    pauseTimerInTx,
    resumeTimerInTx,
    postponeTimerInTx,
    cancelTimerInTx,
    undoTimerInTx,
    createEventInTx,
    listEventsToday,
    deleteEventInTx,
    undoEventsInTx,
    createTransactionInTx,
    listTransactionsToday,
    undoTransactionsInTx,
    listTags,
    getStatsSummary,
  }
}
