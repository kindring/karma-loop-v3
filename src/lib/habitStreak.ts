import { getHabitDateKey, getLocalDateKey, periodWindow } from './date'
import type {
  CheckIn,
  Habit,
  HabitPeriod,
  HabitSchedule,
  HabitTarget,
  HabitTargetHistoryEntry,
} from '../types/domain'

export interface HabitStreakResult {
  enabled: boolean
  completedStreak: number
  effectiveSteps: number
  bonusPoints: number
  effectiveKarmaPoints: number
  period: HabitPeriod
}

function isPositiveSafeInt(value: number | undefined): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1
}

function previousWindowStart(period: HabitPeriod, currentStart: Date): Date {
  const hours = currentStart.getHours()
  if (period === 'day') {
    return new Date(
      currentStart.getFullYear(),
      currentStart.getMonth(),
      currentStart.getDate() - 1,
      hours,
      0,
      0,
      0,
    )
  }
  if (period === 'week') {
    return new Date(
      currentStart.getFullYear(),
      currentStart.getMonth(),
      currentStart.getDate() - 7,
      hours,
      0,
      0,
      0,
    )
  }
  return new Date(
    currentStart.getFullYear(),
    currentStart.getMonth() - 1,
    1,
    hours,
    0,
    0,
    0,
  )
}

/**
 * HS-008: When a habit's target changes, lock the prior target for all periods
 * ending on or before the current period start without overwriting an existing cutoff
 * for the same period.
 */
export function recordHabitTargetHistory(
  original: Pick<Habit, 'target' | 'targetHistory'>,
  nextTarget: HabitTarget,
  originalEffectiveSchedule: HabitSchedule,
  now: Date = new Date(),
): HabitTargetHistoryEntry[] | undefined {
  const existing = original.targetHistory
  if (
    nextTarget.type === original.target.type &&
    nextTarget.count === original.target.count
  ) {
    return existing
  }
  const cutoffKey = getLocalDateKey(
    periodWindow(originalEffectiveSchedule.period, now).start,
  )
  const list = existing ? [...existing] : []
  if (list.some((entry) => entry.untilDateKey === cutoffKey)) {
    return list
  }
  list.push({
    untilDateKey: cutoffKey,
    target: { type: original.target.type, count: original.target.count },
  })
  list.sort((a, b) => a.untilDateKey.localeCompare(b.untilDateKey))
  return list
}

function resolveHistoricalTarget(
  windowEndKey: string,
  sortedHistory: HabitTargetHistoryEntry[],
  fallbackTarget: HabitTarget,
): HabitTarget {
  for (const entry of sortedHistory) {
    if (windowEndKey <= entry.untilDateKey) {
      return entry.target
    }
  }
  return fallbackTarget
}

/**
 * HS-001 ~ HS-004, HS-009: Pure function computing completed consecutive achieved periods
 * prior to the current period window and the resulting per-check-in streak bonus.
 */
export function calculateHabitStreak(
  habit: Habit,
  checkIns: CheckIn[],
  now: Date = new Date(),
  effectiveSchedule: HabitSchedule = habit.schedule,
): HabitStreakResult {
  const period = effectiveSchedule.period
  const perPeriod = isPositiveSafeInt(habit.streakBonusPerPeriod)
    ? habit.streakBonusPerPeriod
    : 0
  const cap = isPositiveSafeInt(habit.streakBonusCap)
    ? habit.streakBonusCap
    : 0
  const enabled = perPeriod > 0 && cap > 0

  const dayStartHour = habit.dayStartHour ?? 0
  const { start: currentStart } = periodWindow(period, now, dayStartHour)
  const currentStartMs = currentStart.getTime()

  const priorCheckIns = checkIns
    .filter((item) => item.habitId === habit.id)
    .map((item) => ({ item, ms: new Date(item.occurredAt).getTime() }))
    .filter((entry) => Number.isFinite(entry.ms) && entry.ms < currentStartMs)

  const sortedHistory = habit.targetHistory?.length
    ? [...habit.targetHistory].sort((a, b) =>
        a.untilDateKey.localeCompare(b.untilDateKey),
      )
    : []

  let completedStreak = 0
  if (priorCheckIns.length > 0) {
    let earliestMs = priorCheckIns[0]!.ms
    for (const entry of priorCheckIns) {
      if (entry.ms < earliestMs) earliestMs = entry.ms
    }

    let windowEnd = currentStart
    while (windowEnd.getTime() > earliestMs) {
      const windowStart = previousWindowStart(period, windowEnd)
      const windowTarget = resolveHistoricalTarget(
        getLocalDateKey(windowEnd),
        sortedHistory,
        habit.target,
      )
      if (windowTarget.count <= 0) break
      const startMs = windowStart.getTime()
      const endMs = windowEnd.getTime()
      const inWindow = priorCheckIns.filter(
        (entry) => entry.ms >= startMs && entry.ms < endMs,
      )
      const progress =
        windowTarget.type === 'completion-days'
          ? new Set(
              inWindow.map((entry) =>
                getHabitDateKey(entry.item.occurredAt, dayStartHour),
              ),
            ).size
          : inWindow.length
      if (progress < windowTarget.count) break
      completedStreak += 1
      windowEnd = windowStart
    }
  }

  const effectiveSteps = enabled ? Math.min(completedStreak, cap) : 0
  const bonusPoints = effectiveSteps * perPeriod

  return {
    enabled,
    completedStreak,
    effectiveSteps,
    bonusPoints,
    effectiveKarmaPoints: habit.karmaPoints + bonusPoints,
    period,
  }
}

const streakPeriodUnit: Record<HabitPeriod, string> = {
  day: '天',
  week: '周',
  month: '月',
}

export function formatHabitStreakLabel(result: HabitStreakResult): string {
  if (result.bonusPoints <= 0) return ''
  return `连胜 ${result.completedStreak} ${streakPeriodUnit[result.period]} +${result.bonusPoints}`
}
