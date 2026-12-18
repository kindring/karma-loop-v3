/**
 * Shared Habit Domain Pure Functions (KL-D01 / DEV-DOM-001)
 *
 * Single source of truth for habit scheduling, IANA timezone date boundaries,
 * period progress, streak bonuses (with targetHistory), and check-in create/undo.
 * Pure, side-effect-free ESM module usable by both Node.js server and browser/Vite.
 */

export const DEFAULT_TIMEZONE = 'Asia/Shanghai'

const dateFormatterCache = new Map()
const partsFormatterCache = new Map()

function getDateFormatter(timeZone) {
  let fmt = dateFormatterCache.get(timeZone)
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
    dateFormatterCache.set(timeZone, fmt)
  }
  return fmt
}

function getPartsFormatter(timeZone) {
  let fmt = partsFormatterCache.get(timeZone)
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
    partsFormatterCache.set(timeZone, fmt)
  }
  return fmt
}

/**
 * Validate an IANA timezone string (e.g. 'Asia/Shanghai', 'UTC', 'America/New_York').
 */
export function isValidTimeZone(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 64) {
    return false
  }
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value.trim() })
    return true
  } catch {
    return false
  }
}

export function normalizeTimeZone(value, fallback = DEFAULT_TIMEZONE) {
  if (typeof value === 'string' && isValidTimeZone(value.trim())) {
    return value.trim()
  }
  return fallback
}

/**
 * Compute UTC offset in minutes for a given instant in an IANA timezone
 * (e.g. Asia/Shanghai -> +480).
 */
export function getTimeZoneOffsetMinutes(date = new Date(), timeZone = DEFAULT_TIMEZONE) {
  const d = typeof date === 'string' ? new Date(date) : date
  if (!Number.isFinite(d.getTime())) return 480
  const tz = normalizeTimeZone(timeZone)
  const parts = getPartsFormatter(tz).formatToParts(d)
  const map = {}
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value)
  }
  const asUtcMs = Date.UTC(
    map.year,
    map.month - 1,
    map.day,
    map.hour === 24 ? 0 : map.hour,
    map.minute,
    map.second,
  )
  // Ignore sub-second drift by truncating d to whole seconds
  const wholeSecMs = Math.floor(d.getTime() / 1000) * 1000
  return Math.round((asUtcMs - wholeSecMs) / 60_000)
}

/**
 * Normalize habit.dayStartHour to an integer in 0..23 (mirrors src/lib/date.ts).
 */
export function normalizeDayStartHour(hour) {
  if (typeof hour !== 'number' || !Number.isFinite(hour)) return 0
  return Math.max(0, Math.min(23, Math.floor(hour)))
}

/**
 * Return 'YYYY-MM-DD' date key for `value` in the given IANA timezone,
 * optionally shifted backwards by `dayStartHour` (0..23).
 */
export function getDateKeyInTimeZone(
  value = new Date(),
  timeZone = DEFAULT_TIMEZONE,
  dayStartHour = 0,
) {
  const d = typeof value === 'string' ? new Date(value) : value
  if (!Number.isFinite(d.getTime())) return ''
  const shiftHours = normalizeDayStartHour(dayStartHour)
  const effectiveDate =
    shiftHours > 0 ? new Date(d.getTime() - shiftHours * 3_600_000) : d
  const tz = normalizeTimeZone(timeZone)
  return getDateFormatter(tz).format(effectiveDate)
}

function parseDateKey(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number)
  return { year: y, month: m, day: d }
}

function formatUtcDateParts(utcDate) {
  const y = utcDate.getUTCFullYear()
  const m = String(utcDate.getUTCMonth() + 1).padStart(2, '0')
  const d = String(utcDate.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDaysToDateKey(dateKey, deltaDays) {
  const { year, month, day } = parseDateKey(dateKey)
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays))
  return formatUtcDateParts(dt)
}

export function addMonthsToDateKey(dateKey, deltaMonths) {
  const { year, month, day } = parseDateKey(dateKey)
  const dt = new Date(Date.UTC(year, month - 1 + deltaMonths, day))
  return formatUtcDateParts(dt)
}

/**
 * Compute half-open period date-key window [startKey, endKeyExclusive)
 * for 'day' | 'week' (Monday-based) | 'month' in the target IANA timezone.
 */
export function periodWindowKeys(
  period,
  now = new Date(),
  timeZone = DEFAULT_TIMEZONE,
  dayStartHour = 0,
) {
  const todayKey = getDateKeyInTimeZone(now, timeZone, dayStartHour)
  const { year, month, day } = parseDateKey(todayKey)
  if (period === 'day') {
    return {
      startKey: todayKey,
      endKeyExclusive: addDaysToDateKey(todayKey, 1),
    }
  }
  if (period === 'week') {
    const dt = new Date(Date.UTC(year, month - 1, day))
    const dow = dt.getUTCDay() // 0=Sun..6=Sat
    const mondayOffset = dow === 0 ? -6 : 1 - dow
    const startKey = addDaysToDateKey(todayKey, mondayOffset)
    return {
      startKey,
      endKeyExclusive: addDaysToDateKey(startKey, 7),
    }
  }
  // month
  const startKey = `${year}-${String(month).padStart(2, '0')}-01`
  return {
    startKey,
    endKeyExclusive: addMonthsToDateKey(startKey, 1),
  }
}

function previousWindowStartKey(period, currentStartKey) {
  if (period === 'day') return addDaysToDateKey(currentStartKey, -1)
  if (period === 'week') return addDaysToDateKey(currentStartKey, -7)
  return addMonthsToDateKey(currentStartKey, -1)
}

export function getSafeTargetCount(count) {
  return count > 0 ? count : 1
}

function sortByOrderStable(items) {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const aHas = typeof a.item?.sortOrder === 'number' && Number.isFinite(a.item.sortOrder)
      const bHas = typeof b.item?.sortOrder === 'number' && Number.isFinite(b.item.sortOrder)
      if (aHas && bHas && a.item.sortOrder !== b.item.sortOrder) {
        return a.item.sortOrder - b.item.sortOrder
      }
      if (aHas !== bHas) return aHas ? -1 : 1
      if (a.index !== b.index) return a.index - b.index
      return String(a.item?.id ?? '').localeCompare(String(b.item?.id ?? ''))
    })
    .map((entry) => entry.item)
}

export function listAllHabitsWithPlan(data, { includeArchived = false } = {}) {
  const result = []
  const seen = new Set()
  const plans = sortByOrderStable(Array.isArray(data?.habitPlans) ? data.habitPlans : [])
  for (const plan of plans) {
    const habits = sortByOrderStable(Array.isArray(plan?.habits) ? plan.habits : [])
    for (const habit of habits) {
      if (!habit?.id || seen.has(habit.id)) continue
      if (!includeArchived && habit.archivedAt) continue
      seen.add(habit.id)
      result.push({
        habit,
        planId: plan.id,
        effectiveSchedule: plan.schedule ?? habit.schedule,
      })
    }
  }
  const independent = sortByOrderStable(
    Array.isArray(data?.independentHabits) ? data.independentHabits : [],
  )
  for (const habit of independent) {
    if (!habit?.id || seen.has(habit.id)) continue
    if (!includeArchived && habit.archivedAt) continue
    seen.add(habit.id)
    result.push({
      habit,
      planId: null,
      effectiveSchedule: habit.schedule,
    })
  }
  return result
}

export function findHabitContext(data, habitId) {
  return listAllHabitsWithPlan(data).find((entry) => entry.habit.id === habitId) ?? null
}

function isPositiveSafeInt(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1
}

function resolveHistoricalTarget(windowEndKey, sortedHistory, fallbackTarget) {
  for (const entry of sortedHistory) {
    if (windowEndKey <= entry.untilDateKey) {
      return entry.target
    }
  }
  return fallbackTarget
}

/**
 * Pure function computing completed consecutive achieved periods prior to the
 * current period window and the resulting per-check-in streak bonus.
 * Mirrors src/lib/habitStreak.ts (HS-001 ~ HS-009) with explicit IANA timezone.
 */
export function calculateHabitStreak(
  habit,
  checkIns,
  now = new Date(),
  effectiveSchedule = habit.schedule,
  timeZone = DEFAULT_TIMEZONE,
) {
  const period = effectiveSchedule?.period ?? habit.schedule?.period ?? 'day'
  const perPeriod = isPositiveSafeInt(habit.streakBonusPerPeriod)
    ? habit.streakBonusPerPeriod
    : 0
  const cap = isPositiveSafeInt(habit.streakBonusCap)
    ? habit.streakBonusCap
    : 0
  const enabled = perPeriod > 0 && cap > 0

  const dayStartHour = normalizeDayStartHour(habit?.dayStartHour)
  const { startKey: currentStartKey } = periodWindowKeys(
    period,
    now,
    timeZone,
    dayStartHour,
  )

  const priorCheckIns = (Array.isArray(checkIns) ? checkIns : [])
    .filter((item) => item?.habitId === habit.id && typeof item.occurredAt === 'string')
    .map((item) => ({
      item,
      dateKey: getDateKeyInTimeZone(item.occurredAt, timeZone, dayStartHour),
    }))
    .filter((entry) => entry.dateKey && entry.dateKey < currentStartKey)

  const sortedHistory = Array.isArray(habit.targetHistory) && habit.targetHistory.length
    ? [...habit.targetHistory].sort((a, b) =>
        String(a.untilDateKey).localeCompare(String(b.untilDateKey)),
      )
    : []

  let completedStreak = 0
  if (priorCheckIns.length > 0) {
    let earliestKey = priorCheckIns[0].dateKey
    for (const entry of priorCheckIns) {
      if (entry.dateKey < earliestKey) earliestKey = entry.dateKey
    }

    let windowEndKey = currentStartKey
    while (windowEndKey > earliestKey) {
      const windowStartKey = previousWindowStartKey(period, windowEndKey)
      const inWindow = priorCheckIns.filter(
        (entry) => entry.dateKey >= windowStartKey && entry.dateKey < windowEndKey,
      )
      const historicalTarget = resolveHistoricalTarget(
        windowEndKey,
        sortedHistory,
        habit.target,
      )
      const progress =
        historicalTarget.type === 'completion-days'
          ? new Set(inWindow.map((entry) => entry.dateKey)).size
          : inWindow.length
      if (progress >= getSafeTargetCount(historicalTarget.count)) {
        completedStreak += 1
        windowEndKey = windowStartKey
      } else {
        break
      }
    }
  }

  // HS-004: streakBonusCap is the maximum number of streak steps, not points.
  const effectiveSteps = enabled ? Math.min(completedStreak, cap) : 0
  const bonusPoints = effectiveSteps * perPeriod
  const effectiveKarmaPoints = (Number(habit.karmaPoints) || 0) + bonusPoints

  return {
    enabled,
    completedStreak,
    effectiveSteps,
    bonusPoints,
    effectiveKarmaPoints,
    period,
  }
}

/**
 * Pure function computing single-habit progress and check-in eligibility.
 * Mirrors src/lib/habitProgress.ts (HP-001 ~ HP-003) with explicit IANA timezone.
 */
export function calculateHabitProgress(
  habit,
  checkIns,
  now = new Date(),
  effectiveSchedule = habit.schedule,
  timeZone = DEFAULT_TIMEZONE,
) {
  const period = effectiveSchedule?.period ?? habit.schedule?.period ?? 'day'
  const dayStartHour = normalizeDayStartHour(habit?.dayStartHour)
  const todayKey = getDateKeyInTimeZone(now, timeZone, dayStartHour)
  const { startKey, endKeyExclusive } = periodWindowKeys(
    period,
    now,
    timeZone,
    dayStartHour,
  )

  const habitCheckIns = (Array.isArray(checkIns) ? checkIns : [])
    .filter((c) => c?.habitId === habit.id && typeof c.occurredAt === 'string')
    .map((c) => ({
      item: c,
      dateKey: getDateKeyInTimeZone(c.occurredAt, timeZone, dayStartHour),
    }))
    .filter((entry) => Boolean(entry.dateKey))

  const todayEntries = habitCheckIns.filter((entry) => entry.dateKey === todayKey)
  const todayCount = todayEntries.length
  const isCompletedToday = todayCount > 0

  const periodEntries = habitCheckIns.filter(
    (entry) => entry.dateKey >= startKey && entry.dateKey < endKeyExclusive,
  )
  const periodProgress =
    habit.target?.type === 'completion-days'
      ? new Set(periodEntries.map((entry) => entry.dateKey)).size
      : periodEntries.length
  const periodTarget = Number(habit.target?.count) || 0
  const safeTarget = getSafeTargetCount(periodTarget)
  const completionRatio = periodTarget > 0 ? periodProgress / safeTarget : 0
  const progressPercent =
    periodTarget > 0 ? Math.min(Math.max(completionRatio * 100, 0), 100) : 0

  const canCheckIn =
    Boolean(habit.timed || habit.allowMultipleCheckInsPerDay) || !isCompletedToday
  const isPeriodSatisfied = periodTarget > 0 && periodProgress >= periodTarget
  let buttonText = '完成打卡'
  if (habit.timed) {
    buttonText = isCompletedToday ? '再记录一次' : '开始'
  } else if (habit.allowMultipleCheckInsPerDay) {
    buttonText = isCompletedToday && isPeriodSatisfied ? '再记录一次' : '＋1'
  } else if (isCompletedToday) {
    buttonText = '今日已完成'
  }

  return {
    habitId: habit.id,
    todayCount,
    todayCheckInIds: todayEntries.map((e) => e.item.id),
    isCompletedToday,
    periodProgress,
    periodTarget,
    completionRatio,
    progressPercent,
    canCheckIn,
    buttonText,
    unit: habit.target?.type === 'completion-days' ? '天' : '次',
  }
}

/**
 * Pure function computing plan completion summary (mirrors src/lib/habitProgress.ts HP-004).
 */
export function calculatePlanProgress(habits, progressResults) {
  const totalHabits = Array.isArray(habits) ? habits.length : 0
  if (totalHabits === 0) {
    return {
      totalHabits: 0,
      completedHabits: 0,
      overallPercent: 0,
    }
  }
  const list = Array.isArray(progressResults) ? progressResults : []
  const sumPercent = list.reduce(
    (acc, curr) => acc + (Number(curr?.progressPercent) || 0),
    0,
  )
  const overallPercent = Math.round(sumPercent / totalHabits)
  const completedHabits = list.filter(
    (r) =>
      (Number(r?.periodTarget) || 0) > 0 &&
      (Number(r?.periodProgress) || 0) >= Number(r.periodTarget),
  ).length
  return {
    totalHabits,
    completedHabits,
    overallPercent,
  }
}

/**
 * Compute total Karma balance and today's Karma delta in the target IANA timezone.
 */
export function computeKarmaSummary(data, now = new Date(), timeZone = DEFAULT_TIMEZONE) {
  const todayKey = getDateKeyInTimeZone(now, timeZone)
  const checkIns = Array.isArray(data?.checkIns) ? data.checkIns : []
  const karmaEntries = Array.isArray(data?.karmaEntries) ? data.karmaEntries : []

  let total = 0
  let today = 0
  for (const item of checkIns) {
    const pts = Number(item?.karmaPoints) || 0
    total += pts
    if (item?.occurredAt && getDateKeyInTimeZone(item.occurredAt, timeZone) === todayKey) {
      today += pts
    }
  }
  for (const item of karmaEntries) {
    const pts = Number(item?.points) || 0
    total += pts
    if (item?.occurredAt && getDateKeyInTimeZone(item.occurredAt, timeZone) === todayKey) {
      today += pts
    }
  }
  return { total, today }
}

/**
 * Authoritative check-in creation pure function (never trusts client-supplied karmaPoints).
 */
export function applyCreateCheckIn(
  data,
  {
    habitId,
    checkInId,
    occurredAt,
    note,
    timeZone = DEFAULT_TIMEZONE,
    expectedHabitType = null,
  },
) {
  const ctx = findHabitContext(data, habitId)
  if (!ctx) {
    return { ok: false, status: 404, code: 40400, message: '习惯不存在' }
  }
  const { habit, effectiveSchedule } = ctx
  if (expectedHabitType) {
    const actualType = classifyHabitType(habit)
    if (actualType !== expectedHabitType) {
      let message = '该习惯类型不支持此操作'
      if (actualType === 'timed') {
        message =
          expectedHabitType === 'single'
            ? '计时习惯不支持直接打卡'
            : '计时习惯不支持计数增加'
      } else if (expectedHabitType === 'single' && actualType === 'counter') {
        message = '计数习惯请使用 habit.increment'
      } else if (expectedHabitType === 'counter' && actualType === 'single') {
        message = '普通习惯请使用 habit.checkIn'
      }
      return { ok: false, status: 409, code: 40900, message }
    }
  }
  const targetDate = new Date(occurredAt)
  if (!Number.isFinite(targetDate.getTime())) {
    return { ok: false, status: 400, code: 40000, message: '打卡时间格式无效' }
  }
  const dayStartHour = normalizeDayStartHour(habit.dayStartHour)
  const targetDayKey = getDateKeyInTimeZone(targetDate, timeZone, dayStartHour)
  const existingCheckIns = Array.isArray(data?.checkIns) ? data.checkIns : []
  const sameDayCount = existingCheckIns.filter(
    (item) =>
      item?.habitId === habitId &&
      typeof item.occurredAt === 'string' &&
      getDateKeyInTimeZone(item.occurredAt, timeZone, dayStartHour) === targetDayKey,
  ).length

  if (!habit.allowMultipleCheckInsPerDay && sameDayCount > 0) {
    return {
      ok: false,
      status: 409,
      code: 40900,
      message: '该习惯当日已完成打卡',
    }
  }

  const streak = calculateHabitStreak(
    habit,
    existingCheckIns,
    targetDate,
    effectiveSchedule,
    timeZone,
  )
  const cleanNote = typeof note === 'string' && note.trim() ? note.trim().slice(0, 200) : undefined
  const checkIn = {
    id: checkInId,
    habitId: habit.id,
    occurredAt: targetDate.toISOString(),
    karmaPoints: streak.effectiveKarmaPoints,
    ...(cleanNote ? { note: cleanNote } : {}),
    tagIds: Array.isArray(habit.tagIds) ? [...habit.tagIds] : [],
  }

  const nextData = {
    ...data,
    checkIns: [checkIn, ...existingCheckIns],
  }

  return {
    ok: true,
    checkIn,
    streak,
    nextData,
  }
}

/**
 * Authoritative check-in undo pure function.
 * Mirrors usePrototypeStore.ts undoCheckIn: removes linked timer and ungroups singleton groupId.
 */
export function applyUndoCheckIn(data, checkInId) {
  const existingCheckIns = Array.isArray(data?.checkIns) ? data.checkIns : []
  const target = existingCheckIns.find((item) => item?.id === checkInId)
  if (!target) {
    return { ok: false, status: 404, code: 40400, message: '打卡记录不存在' }
  }

  const existingTimers = Array.isArray(data?.timedActivities) ? data.timedActivities : []
  const linkedTimer = existingTimers.find((item) => item?.checkInId === checkInId)
  const nextTimedActivities = linkedTimer
    ? existingTimers.filter((item) => item.id !== linkedTimer.id)
    : existingTimers

  const existingKarmaEntries = Array.isArray(data?.karmaEntries) ? data.karmaEntries : []
  const removedStartKarmaEntries = linkedTimer
    ? existingKarmaEntries.filter(
        (item) =>
          item?.source?.type === 'check-in' &&
          item?.source?.recordId === linkedTimer.id,
      )
    : []
  const nextKarmaEntries = linkedTimer
    ? existingKarmaEntries.filter(
        (item) =>
          !(
            item?.source?.type === 'check-in' &&
            item?.source?.recordId === linkedTimer.id
          ),
      )
    : existingKarmaEntries

  const remaining = existingCheckIns.filter((item) => item.id !== checkInId)
  let nextCheckIns = remaining
  if (target.groupId) {
    const groupMembers = remaining.filter((item) => item.groupId === target.groupId)
    if (groupMembers.length === 1) {
      const soloId = groupMembers[0].id
      nextCheckIns = remaining.map((item) => {
        if (item.id !== soloId) return item
        const copy = { ...item }
        delete copy.groupId
        return copy
      })
    }
  }

  const nextData = {
    ...data,
    checkIns: nextCheckIns,
    timedActivities: nextTimedActivities,
    karmaEntries: nextKarmaEntries,
  }

  const removedStartKarmaPoints = removedStartKarmaEntries.reduce(
    (sum, item) => sum + (Number(item?.points) || 0),
    0,
  )

  return {
    ok: true,
    deletedCheckIn: target,
    removedKarmaPoints: (Number(target.karmaPoints) || 0) + removedStartKarmaPoints,
    nextData,
  }
}

export function classifyHabitType(habit) {
  if (habit?.timed) return 'timed'
  if (habit?.allowMultipleCheckInsPerDay) return 'counter'
  return 'single'
}
