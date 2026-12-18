import { randomUUID } from 'node:crypto'
import { ApiError, ErrorCode } from './api.mjs'
import { getData, normalizeData, updateData } from './db.mjs'
import {
  applyCreateCheckIn,
  applyUndoCheckIn,
  calculateHabitProgress,
  calculateHabitStreak,
  calculatePlanProgress,
  classifyHabitType,
  computeKarmaSummary,
  DEFAULT_TIMEZONE,
  findHabitContext,
  getDateKeyInTimeZone,
  getTimeZoneOffsetMinutes,
  isValidTimeZone,
  listAllHabitsWithPlan,
  normalizeDayStartHour,
  normalizeTimeZone,
} from '../shared/habit-domain.mjs'

const OFFLINE_PAST_WINDOW_MS = 14 * 24 * 60 * 60 * 1000
const OFFLINE_FUTURE_SKEW_MS = 5 * 60 * 1000

export function resolveActionTimezone(explicitTz, fallbackTz = DEFAULT_TIMEZONE) {
  if (explicitTz !== undefined && explicitTz !== null && explicitTz !== '') {
    if (!isValidTimeZone(String(explicitTz))) {
      throw new ApiError(
        400,
        ErrorCode.INVALID_REQUEST,
        '时区格式无效，请使用标准 IANA 时区（如 Asia/Shanghai）',
      )
    }
    return String(explicitTz).trim()
  }
  return normalizeTimeZone(fallbackTz, DEFAULT_TIMEZONE)
}

export function resolveOccurredAt(rawOccurredAt, nowMs) {
  if (rawOccurredAt === undefined || rawOccurredAt === null || rawOccurredAt === '') {
    return new Date(nowMs).toISOString()
  }
  if (typeof rawOccurredAt !== 'string') {
    throw new ApiError(400, ErrorCode.INVALID_REQUEST, '打卡时间格式无效')
  }
  const parsed = Date.parse(rawOccurredAt)
  if (!Number.isFinite(parsed)) {
    throw new ApiError(400, ErrorCode.INVALID_REQUEST, '打卡时间格式无效')
  }
  if (parsed < nowMs - OFFLINE_PAST_WINDOW_MS) {
    throw new ApiError(
      400,
      ErrorCode.INVALID_REQUEST,
      '离线事件超出允许的 14 天有效期',
    )
  }
  if (parsed > nowMs + OFFLINE_FUTURE_SKEW_MS) {
    throw new ApiError(
      400,
      ErrorCode.INVALID_REQUEST,
      '时间异常（晚于服务端时间超过 5 分钟）',
    )
  }
  return new Date(parsed).toISOString()
}

export function buildTodayHabitItem(entry, data, nowDate, timeZone) {
  const { habit, planId, effectiveSchedule } = entry
  const checkIns = Array.isArray(data?.checkIns) ? data.checkIns : []
  const timedActivities = Array.isArray(data?.timedActivities)
    ? data.timedActivities
    : []
  const progress = calculateHabitProgress(
    habit,
    checkIns,
    nowDate,
    effectiveSchedule,
    timeZone,
  )
  const streak = calculateHabitStreak(
    habit,
    checkIns,
    nowDate,
    effectiveSchedule,
    timeZone,
  )
  const habitType = classifyHabitType(habit)
  const activeTimer =
    timedActivities.find((t) => t?.habitId === habit.id && !t.endedAt) ?? null
  const isPeriodSatisfied =
    progress.periodTarget > 0 && progress.periodProgress >= progress.periodTarget
  let buttonText = '完成打卡'
  if (habitType === 'timed') {
    buttonText = activeTimer
      ? activeTimer.pausedAt
        ? '已暂停'
        : '进行中'
      : progress.isCompletedToday
        ? '再记录一次'
        : '开始'
  } else if (habit.allowMultipleCheckInsPerDay) {
    buttonText =
      progress.isCompletedToday && isPeriodSatisfied ? '再记录一次' : '＋1'
  } else if (progress.isCompletedToday) {
    buttonText = '今日已完成'
  }
  return {
    id: habit.id,
    name: habit.name,
    planId,
    iconId: habit.iconId ?? null,
    habitType,
    allowMultipleCheckInsPerDay: Boolean(habit.allowMultipleCheckInsPerDay),
    dayStartHour: normalizeDayStartHour(habit.dayStartHour),
    schedule: {
      period: effectiveSchedule?.period ?? habit.schedule?.period ?? 'day',
      interval: effectiveSchedule?.interval ?? habit.schedule?.interval ?? 1,
    },
    todayCount: progress.todayCount,
    isCompletedToday: progress.isCompletedToday,
    periodProgress: progress.periodProgress,
    periodTarget: progress.periodTarget,
    progressPercent: Math.round(progress.progressPercent * 100) / 100,
    unit: progress.unit,
    // Timed habits use habit.startTimer rather than direct habit.checkIn/habit.increment.
    canCheckIn: habitType === 'timed' ? false : progress.canCheckIn,
    canStartTimer: habitType === 'timed' && !activeTimer,
    buttonText,
    streak: {
      completedStreak: streak.completedStreak,
      effectiveSteps: streak.effectiveSteps,
      bonusPoints: streak.bonusPoints,
      effectiveKarmaPoints: streak.effectiveKarmaPoints,
    },
    todayCheckInIds: progress.todayCheckInIds,
    activeTimer: activeTimer
      ? {
          id: activeTimer.id,
          title: activeTimer.title,
          habitId: activeTimer.habitId ?? null,
          visionId: activeTimer.visionId ?? null,
          startedAt: activeTimer.startedAt,
          autoEndAt: activeTimer.autoEndAt ?? null,
          isPaused: Boolean(activeTimer.pausedAt),
          pausedAt: activeTimer.pausedAt ?? null,
          pauses: Array.isArray(activeTimer.pauses) ? activeTimer.pauses : [],
          expectedDurationMinutes: habit.expectedDurationMinutes ?? null,
        }
      : null,
  }
}

function buildPlanSummaryForPlan(plan, data, nowDate, timeZone) {
  if (!plan) return null
  const activeHabits = (Array.isArray(plan.habits) ? plan.habits : []).filter(
    (h) => h?.id && !h.archivedAt,
  )
  const checkIns = Array.isArray(data?.checkIns) ? data.checkIns : []
  const progressResults = activeHabits.map((habit) =>
    calculateHabitProgress(
      habit,
      checkIns,
      nowDate,
      plan.schedule ?? habit.schedule,
      timeZone,
    ),
  )
  const summary = calculatePlanProgress(activeHabits, progressResults)
  return {
    planId: plan.id,
    name: plan.name,
    ...summary,
  }
}

export function createHabitService(db, { now = () => Date.now() } = {}) {
  function readNormalizedSnapshot(userId) {
    const snapshot = getData(db, userId)
    if (!snapshot) {
      throw new ApiError(404, ErrorCode.NOT_FOUND, '账号数据不存在')
    }
    return {
      revision: snapshot.revision,
      data: normalizeData(snapshot.data) ?? snapshot.data,
    }
  }

  function listToday(userId, { timezone, planId = null, limit = null, offset = 0 } = {}) {
    const nowMs = now()
    const nowDate = new Date(nowMs)
    const tz = resolveActionTimezone(timezone, DEFAULT_TIMEZONE)
    const { revision, data } = readNormalizedSnapshot(userId)

    const dateKey = getDateKeyInTimeZone(nowDate, tz)
    const tzOffsetMinutes = getTimeZoneOffsetMinutes(nowDate, tz)
    const karma = computeKarmaSummary(data, nowDate, tz)

    const filterPlanId =
      typeof planId === 'string' && planId.trim() ? planId.trim() : null
    const allEntries = listAllHabitsWithPlan(data)
    const filteredEntries = filterPlanId
      ? allEntries.filter((entry) => entry.planId === filterPlanId)
      : allEntries

    const total = filteredEntries.length
    const hasExplicitLimit = limit !== undefined && limit !== null && limit !== ''
    const safeOffset = Math.max(0, Math.floor(Number(offset) || 0))
    const safeLimit = hasExplicitLimit
      ? Math.max(1, Math.min(200, Math.floor(Number(limit) || 50)))
      : total || 1
    const slicedEntries = hasExplicitLimit
      ? filteredEntries.slice(safeOffset, safeOffset + safeLimit)
      : filteredEntries.slice(safeOffset)
    const hasMore = safeOffset + slicedEntries.length < total

    const habits = slicedEntries.map((entry) =>
      buildTodayHabitItem(entry, data, nowDate, tz),
    )

    const rawPlans = Array.isArray(data.habitPlans) ? data.habitPlans : []
    const plans = rawPlans.map((plan) => ({
      id: plan.id,
      name: plan.name,
      ...(plan.schedule ? { schedule: plan.schedule } : {}),
    }))

    const targetPlanId = filterPlanId ?? (data.activePlanId || rawPlans[0]?.id || null)
    const targetPlan = targetPlanId
      ? rawPlans.find((p) => p.id === targetPlanId) ?? null
      : null
    const planProgress = buildPlanSummaryForPlan(targetPlan, data, nowDate, tz)

    const timedActivities = Array.isArray(data.timedActivities)
      ? data.timedActivities
      : []
    const activeTimers = timedActivities
      .filter((t) => t && !t.endedAt)
      .map((t) => ({
        id: t.id,
        title: t.title,
        habitId: t.habitId ?? null,
        visionId: t.visionId ?? null,
        startedAt: t.startedAt,
        autoEndAt: t.autoEndAt ?? null,
        isPaused: Boolean(t.pausedAt),
        pausedAt: t.pausedAt ?? null,
        pauses: Array.isArray(t.pauses) ? t.pauses : [],
      }))

    return {
      revision,
      result: {
        serverTime: nowDate.toISOString(),
        dateKey,
        timezone: tz,
        tzOffsetMinutes,
        revision,
        karma,
        activePlanId: data.activePlanId ?? '',
        plans,
        planProgress,
        habits,
        paging: {
          total,
          offset: safeOffset,
          limit: hasExplicitLimit ? safeLimit : total,
          hasMore,
          nextOffset: hasMore ? safeOffset + slicedEntries.length : null,
        },
        activeTimers,
      },
    }
  }

  function getProgress(userId, { habitId, timezone } = {}) {
    const nowMs = now()
    const nowDate = new Date(nowMs)
    const tz = resolveActionTimezone(timezone, DEFAULT_TIMEZONE)
    const { revision, data } = readNormalizedSnapshot(userId)

    const entry = findHabitContext(data, habitId)
    if (!entry) {
      throw new ApiError(404, ErrorCode.NOT_FOUND, '习惯不存在')
    }
    const habitItem = buildTodayHabitItem(entry, data, nowDate, tz)
    const rawPlans = Array.isArray(data.habitPlans) ? data.habitPlans : []
    const plan = entry.planId
      ? rawPlans.find((p) => p.id === entry.planId) ?? null
      : null
    const planSummary = buildPlanSummaryForPlan(plan, data, nowDate, tz)
    const karma = computeKarmaSummary(data, nowDate, tz)

    return {
      revision,
      result: {
        serverTime: nowDate.toISOString(),
        dateKey: getDateKeyInTimeZone(nowDate, tz),
        timezone: tz,
        tzOffsetMinutes: getTimeZoneOffsetMinutes(nowDate, tz),
        revision,
        habit: habitItem,
        planSummary,
        karma,
      },
    }
  }

  /**
   * Must be called inside an active SQLite BEGIN IMMEDIATE transaction.
   */
  function checkInInTx(
    userId,
    {
      habitId,
      occurredAt,
      note,
      timezone,
      expectedHabitType = 'single',
      checkInIdPrefix = 'act-ci',
    },
  ) {
    const nowMs = now()
    const tz = resolveActionTimezone(timezone, DEFAULT_TIMEZONE)
    const occurredAtIso = resolveOccurredAt(occurredAt, nowMs)
    const { revision, data } = readNormalizedSnapshot(userId)

    // Check if habit exists in archived habits to return clear 409 instead of generic 404
    const ctx = findHabitContext(data, habitId)
    if (!ctx) {
      const archived = listAllHabitsWithPlan(data, { includeArchived: true }).find(
        (e) => e.habit.id === habitId,
      )
      if (archived) {
        throw new ApiError(409, ErrorCode.CONFLICT, '已归档习惯不可打卡')
      }
      throw new ApiError(404, ErrorCode.NOT_FOUND, '习惯不存在')
    }

    const checkInId = `${checkInIdPrefix}-${randomUUID()}`
    const applied = applyCreateCheckIn(data, {
      habitId,
      checkInId,
      occurredAt: occurredAtIso,
      note,
      timeZone: tz,
      expectedHabitType,
    })
    if (!applied.ok) {
      throw new ApiError(applied.status, applied.code, applied.message)
    }

    const nextRevision = updateData(db, userId, revision, applied.nextData)
    if (nextRevision === null) {
      throw new ApiError(409, ErrorCode.REVISION_CONFLICT, '数据版本冲突，请重试')
    }

    const nowDate = new Date(nowMs)
    const nextCtx = findHabitContext(applied.nextData, habitId)
    const habitProgress = nextCtx
      ? buildTodayHabitItem(nextCtx, applied.nextData, nowDate, tz)
      : null
    const karma = computeKarmaSummary(applied.nextData, nowDate, tz)

    return {
      revision: nextRevision,
      checkIn: applied.checkIn,
      streak: applied.streak,
      habit: ctx.habit,
      habitProgress,
      karma,
    }
  }

  /**
   * Must be called inside an active SQLite BEGIN IMMEDIATE transaction.
   */
  function incrementInTx(
    userId,
    {
      habitId,
      delta = 1,
      occurredAt,
      note,
      timezone,
      checkInIdPrefix = 'act-ci',
    },
  ) {
    const nowMs = now()
    const tz = resolveActionTimezone(timezone, DEFAULT_TIMEZONE)
    const occurredAtIso = resolveOccurredAt(occurredAt, nowMs)
    const { revision, data } = readNormalizedSnapshot(userId)

    const ctx = findHabitContext(data, habitId)
    if (!ctx) {
      const archived = listAllHabitsWithPlan(data, { includeArchived: true }).find(
        (e) => e.habit.id === habitId,
      )
      if (archived) {
        throw new ApiError(409, ErrorCode.CONFLICT, '已归档习惯不可增加计数')
      }
      throw new ApiError(404, ErrorCode.NOT_FOUND, '习惯不存在')
    }

    let workingData = data
    const createdCheckIns = []
    let lastStreak = null
    for (let i = 0; i < delta; i += 1) {
      const checkInId = `${checkInIdPrefix}-${randomUUID()}`
      const applied = applyCreateCheckIn(workingData, {
        habitId,
        checkInId,
        occurredAt: occurredAtIso,
        note,
        timeZone: tz,
        expectedHabitType: 'counter',
      })
      if (!applied.ok) {
        throw new ApiError(applied.status, applied.code, applied.message)
      }
      workingData = applied.nextData
      createdCheckIns.push(applied.checkIn)
      lastStreak = applied.streak
    }

    const nextRevision = updateData(db, userId, revision, workingData)
    if (nextRevision === null) {
      throw new ApiError(409, ErrorCode.REVISION_CONFLICT, '数据版本冲突，请重试')
    }

    const nowDate = new Date(nowMs)
    const nextCtx = findHabitContext(workingData, habitId)
    const habitProgress = nextCtx
      ? buildTodayHabitItem(nextCtx, workingData, nowDate, tz)
      : null
    const karma = computeKarmaSummary(workingData, nowDate, tz)
    const totalKarmaDelta = createdCheckIns.reduce(
      (sum, item) => sum + (Number(item.karmaPoints) || 0),
      0,
    )

    return {
      revision: nextRevision,
      delta,
      checkIns: createdCheckIns,
      streak: lastStreak,
      habit: ctx.habit,
      habitProgress,
      karma,
      karmaDelta: totalKarmaDelta,
    }
  }

  /**
   * Must be called inside an active SQLite BEGIN IMMEDIATE transaction.
   */
  function undoCheckInInTx(userId, { checkInId, timezone }) {
    const nowMs = now()
    const tz = resolveActionTimezone(timezone, DEFAULT_TIMEZONE)
    const { revision, data } = readNormalizedSnapshot(userId)

    const undone = applyUndoCheckIn(data, checkInId)
    if (!undone.ok) {
      throw new ApiError(undone.status, undone.code, undone.message)
    }

    const nextRevision = updateData(db, userId, revision, undone.nextData)
    if (nextRevision === null) {
      throw new ApiError(409, ErrorCode.REVISION_CONFLICT, '数据版本冲突，请重试')
    }

    const nowDate = new Date(nowMs)
    const habitId = undone.deletedCheckIn.habitId
    const nextCtx = findHabitContext(undone.nextData, habitId)
    const habitProgress = nextCtx
      ? buildTodayHabitItem(nextCtx, undone.nextData, nowDate, tz)
      : null
    const karma = computeKarmaSummary(undone.nextData, nowDate, tz)
    const karmaDelta = -(Number(undone.removedKarmaPoints) || 0)

    return {
      revision: nextRevision,
      deletedCheckInId: checkInId,
      habitId,
      karmaDelta,
      habitProgress,
      karma,
    }
  }

  /**
   * Remove a specific set of checkInIds atomically inside an active BEGIN IMMEDIATE transaction.
   */
  function undoCheckInsInTx(userId, { checkInIds, timezone }) {
    const nowMs = now()
    const tz = resolveActionTimezone(timezone, DEFAULT_TIMEZONE)
    const { revision, data } = readNormalizedSnapshot(userId)

    let workingData = data
    const deletedIds = []
    let totalRemovedKarma = 0
    for (const id of checkInIds) {
      const undone = applyUndoCheckIn(workingData, id)
      if (undone.ok) {
        workingData = undone.nextData
        deletedIds.push(id)
        totalRemovedKarma += Number(undone.removedKarmaPoints) || 0
      }
    }
    if (deletedIds.length === 0) {
      throw new ApiError(
        409,
        ErrorCode.CONFLICT,
        '目标打卡记录已不存在，无可撤销内容',
      )
    }

    const nextRevision = updateData(db, userId, revision, workingData)
    if (nextRevision === null) {
      throw new ApiError(409, ErrorCode.REVISION_CONFLICT, '数据版本冲突，请重试')
    }

    const karma = computeKarmaSummary(workingData, new Date(nowMs), tz)
    return {
      revision: nextRevision,
      deletedCheckInIds: deletedIds,
      karmaDelta: -totalRemovedKarma,
      karma,
    }
  }

  return {
    listToday,
    getProgress,
    checkInInTx,
    incrementInTx,
    undoCheckInInTx,
    undoCheckInsInTx,
  }
}
