import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  calculateHabitStreak,
  formatHabitStreakLabel,
  recordHabitTargetHistory,
} from './habitStreak'
import type { CheckIn, Habit } from '../types/domain'

function localIso(year: number, month: number, day: number, hour = 9): string {
  return new Date(year, month - 1, day, hour, 0, 0, 0).toISOString()
}

const weeklyHabit: Habit = {
  id: 'habit-weekly',
  name: '运动',
  schedule: { period: 'week', interval: 1 },
  target: { type: 'completion-days', count: 3 },
  karmaPoints: 5,
  allowMultipleCheckInsPerDay: false,
  tagIds: [],
  streakBonusPerPeriod: 1,
  streakBonusCap: 5,
}

function makeCheckIn(id: string, habitId: string, occurredAt: string): CheckIn {
  return { id, habitId, occurredAt, karmaPoints: 5, tagIds: [] }
}

test('TV-HS-001: achieving previous week grants +bonus in current week', () => {
  // Now: Monday 2026-11-30; previous week: 2026-11-23 ~ 2026-11-29
  const checkIns = [
    makeCheckIn('c1', weeklyHabit.id, localIso(2026, 11, 23)),
    makeCheckIn('c2', weeklyHabit.id, localIso(2026, 11, 25)),
    makeCheckIn('c3', weeklyHabit.id, localIso(2026, 11, 28)),
  ]
  const result = calculateHabitStreak(weeklyHabit, checkIns, new Date(2026, 10, 30, 10))
  assert.equal(result.enabled, true)
  assert.equal(result.completedStreak, 1)
  assert.equal(result.effectiveSteps, 1)
  assert.equal(result.bonusPoints, 1)
  assert.equal(result.effectiveKarmaPoints, 6)
  assert.equal(formatHabitStreakLabel(result), '连胜 1 周 +1')
})

test('TV-HS-002: consecutive achieved weeks cap at configured streakBonusCap (5 and 10)', () => {
  // 7 consecutive weeks before 2026-11-30: starting Mondays from 2026-10-12 through 2026-11-23
  const checkIns: CheckIn[] = []
  let seq = 0
  for (let weekOffset = 1; weekOffset <= 7; weekOffset += 1) {
    for (const dayOffset of [0, 2, 4]) {
      seq += 1
      const date = new Date(2026, 10, 30 - weekOffset * 7 + dayOffset, 9)
      checkIns.push(makeCheckIn(`w-${seq}`, weeklyHabit.id, date.toISOString()))
    }
  }
  const capped5 = calculateHabitStreak(weeklyHabit, checkIns, new Date(2026, 10, 30, 10))
  assert.equal(capped5.completedStreak, 7)
  assert.equal(capped5.effectiveSteps, 5)
  assert.equal(capped5.bonusPoints, 5)
  assert.equal(capped5.effectiveKarmaPoints, 10)
  assert.equal(formatHabitStreakLabel(capped5), '连胜 7 周 +5')

  const capped10 = calculateHabitStreak(
    { ...weeklyHabit, streakBonusPerPeriod: 2, streakBonusCap: 10 },
    checkIns,
    new Date(2026, 10, 30, 10),
  )
  assert.equal(capped10.completedStreak, 7)
  assert.equal(capped10.effectiveSteps, 7)
  assert.equal(capped10.bonusPoints, 14)
  assert.equal(capped10.effectiveKarmaPoints, 19)
})

test('TV-HS-003: breaking the streak resets bonus to 0 immediately in the next period', () => {
  // Week -3 and -2 achieved (3 days), Week -1 only 2 days -> broken
  const checkIns: CheckIn[] = [
    // Week -3 (2026-11-09)
    makeCheckIn('a1', weeklyHabit.id, localIso(2026, 11, 9)),
    makeCheckIn('a2', weeklyHabit.id, localIso(2026, 11, 10)),
    makeCheckIn('a3', weeklyHabit.id, localIso(2026, 11, 11)),
    // Week -2 (2026-11-16)
    makeCheckIn('b1', weeklyHabit.id, localIso(2026, 11, 16)),
    makeCheckIn('b2', weeklyHabit.id, localIso(2026, 11, 17)),
    makeCheckIn('b3', weeklyHabit.id, localIso(2026, 11, 18)),
    // Week -1 (2026-11-23): same day twice + one more day = only 2 completion-days
    makeCheckIn('c1', weeklyHabit.id, localIso(2026, 11, 23, 8)),
    makeCheckIn('c2', weeklyHabit.id, localIso(2026, 11, 23, 18)),
    makeCheckIn('c3', weeklyHabit.id, localIso(2026, 11, 24, 9)),
  ]
  const result = calculateHabitStreak(weeklyHabit, checkIns, new Date(2026, 10, 30, 10))
  assert.equal(result.completedStreak, 0)
  assert.equal(result.bonusPoints, 0)
  assert.equal(result.effectiveKarmaPoints, 5)
  assert.equal(formatHabitStreakLabel(result), '')
})

test('TV-HS-004: daily and monthly local calendar windows (including leap February)', () => {
  const dailyHabit: Habit = {
    ...weeklyHabit,
    id: 'habit-daily',
    schedule: { period: 'day', interval: 1 },
    target: { type: 'check-in-count', count: 1 },
  }
  const dailyCheckIns = [
    makeCheckIn('d1', dailyHabit.id, localIso(2026, 11, 27)),
    makeCheckIn('d2', dailyHabit.id, localIso(2026, 11, 28)),
    makeCheckIn('d3', dailyHabit.id, localIso(2026, 11, 29)),
  ]
  const dailyResult = calculateHabitStreak(dailyHabit, dailyCheckIns, new Date(2026, 10, 30, 10))
  assert.equal(dailyResult.completedStreak, 3)
  assert.equal(dailyResult.bonusPoints, 3)
  assert.equal(formatHabitStreakLabel(dailyResult), '连胜 3 天 +3')

  // Monthly across leap year Feb 2024 (29 days) and Mar 2024, checked on Apr 1, 2024
  const monthlyHabit: Habit = {
    ...weeklyHabit,
    id: 'habit-monthly',
    schedule: { period: 'month', interval: 1 },
    target: { type: 'check-in-count', count: 2 },
  }
  const monthlyCheckIns = [
    makeCheckIn('m1', monthlyHabit.id, localIso(2024, 2, 1)),
    makeCheckIn('m2', monthlyHabit.id, localIso(2024, 2, 29)),
    makeCheckIn('m3', monthlyHabit.id, localIso(2024, 3, 5)),
    makeCheckIn('m4', monthlyHabit.id, localIso(2024, 3, 31)),
  ]
  const monthlyResult = calculateHabitStreak(monthlyHabit, monthlyCheckIns, new Date(2024, 3, 1, 10))
  assert.equal(monthlyResult.completedStreak, 2)
  assert.equal(monthlyResult.bonusPoints, 2)
  assert.equal(formatHabitStreakLabel(monthlyResult), '连胜 2 月 +2')
})

test('TV-HS-005 & TV-HS-006: mid-period completion waits until next period and disabled habits keep base karma', () => {
  // Achieved within current week (2026-11-30 ~ 2026-12-06) with no prior week
  const currentWeekCheckIns = [
    makeCheckIn('cur1', weeklyHabit.id, localIso(2026, 11, 30)),
    makeCheckIn('cur2', weeklyHabit.id, localIso(2026, 12, 1)),
    makeCheckIn('cur3', weeklyHabit.id, localIso(2026, 12, 2)),
  ]
  const midWeek = calculateHabitStreak(weeklyHabit, currentWeekCheckIns, new Date(2026, 11, 3, 10))
  assert.equal(midWeek.completedStreak, 0)
  assert.equal(midWeek.bonusPoints, 0)
  assert.equal(midWeek.effectiveKarmaPoints, 5)

  // Next Monday (2026-12-07) picks up completedStreak = 1
  const nextWeek = calculateHabitStreak(weeklyHabit, currentWeekCheckIns, new Date(2026, 11, 7, 10))
  assert.equal(nextWeek.completedStreak, 1)
  assert.equal(nextWeek.bonusPoints, 1)
  assert.equal(nextWeek.effectiveKarmaPoints, 6)

  // Legacy/disabled habit without streak fields returns base karma
  const legacyHabit: Habit = {
    ...weeklyHabit,
    streakBonusPerPeriod: undefined,
    streakBonusCap: undefined,
  }
  const legacyResult = calculateHabitStreak(legacyHabit, currentWeekCheckIns, new Date(2026, 11, 7, 10))
  assert.equal(legacyResult.enabled, false)
  assert.equal(legacyResult.completedStreak, 1)
  assert.equal(legacyResult.bonusPoints, 0)
  assert.equal(legacyResult.effectiveKarmaPoints, 5)
  assert.equal(formatHabitStreakLabel(legacyResult), '')
})

test('TV-HS-007 & TV-HS-008: legacy habit enabling streak inherits history and raising target preserves past achieved weeks', () => {
  const oldHabit: Habit = {
    ...weeklyHabit,
    id: 'habit-legacy-raise',
    target: { type: 'check-in-count', count: 2 },
    streakBonusPerPeriod: undefined,
    streakBonusCap: undefined,
  }
  // Previous 2 weeks (2026-11-16 and 2026-11-23): 2 check-ins each
  const checkIns = [
    makeCheckIn('l1', oldHabit.id, localIso(2026, 11, 16)),
    makeCheckIn('l2', oldHabit.id, localIso(2026, 11, 18)),
    makeCheckIn('l3', oldHabit.id, localIso(2026, 11, 23)),
    makeCheckIn('l4', oldHabit.id, localIso(2026, 11, 26)),
  ]
  const thisWeekWed = new Date(2026, 11, 2, 10) // Week of 2026-11-30

  // TV-HS-007: Turn on streak bonus without changing target -> inherits 2 prior weeks immediately
  const enabledOldHabit: Habit = {
    ...oldHabit,
    streakBonusPerPeriod: 1,
    streakBonusCap: 5,
  }
  const inherited = calculateHabitStreak(enabledOldHabit, checkIns, thisWeekWed)
  assert.equal(inherited.completedStreak, 2)
  assert.equal(inherited.bonusPoints, 2)
  assert.equal(inherited.effectiveKarmaPoints, 7)

  // TV-HS-008: Raise target from 2 -> 3 in week of 2026-11-30 (even in same edit as enabling streak)
  const targetHistory = recordHabitTargetHistory(
    oldHabit,
    { type: 'check-in-count', count: 3 },
    oldHabit.schedule,
    thisWeekWed,
  )
  assert.deepEqual(targetHistory, [
    { untilDateKey: '2026-11-30', target: { type: 'check-in-count', count: 2 } },
  ])
  const raisedHabit: Habit = {
    ...enabledOldHabit,
    target: { type: 'check-in-count', count: 3 },
    targetHistory,
  }

  // Still in week of 2026-11-30: past 2 weeks evaluated at 2/week -> completedStreak stays 2
  const afterRaise = calculateHabitStreak(raisedHabit, checkIns, thisWeekWed)
  assert.equal(afterRaise.completedStreak, 2)
  assert.equal(afterRaise.bonusPoints, 2)
  assert.equal(afterRaise.effectiveKarmaPoints, 7)

  // In week of 2026-12-07: week 2026-11-30 had only 2 check-ins (< new target 3) -> broken
  const withTwoThisWeek = [
    ...checkIns,
    makeCheckIn('l5', oldHabit.id, localIso(2026, 11, 30)),
    makeCheckIn('l6', oldHabit.id, localIso(2026, 12, 2)),
  ]
  const nextWeekNotMet = calculateHabitStreak(raisedHabit, withTwoThisWeek, new Date(2026, 11, 7, 10))
  assert.equal(nextWeekNotMet.completedStreak, 0)

  // With 3rd check-in in week 2026-11-30 -> next week reaches completedStreak = 3
  const withThreeThisWeek = [
    ...withTwoThisWeek,
    makeCheckIn('l7', oldHabit.id, localIso(2026, 12, 5)),
  ]
  const nextWeekMet = calculateHabitStreak(raisedHabit, withThreeThisWeek, new Date(2026, 11, 7, 10))
  assert.equal(nextWeekMet.completedStreak, 3)
  assert.equal(nextWeekMet.bonusPoints, 3)
})

test('TV-HS-009: lowering target does not retroactively mark an unachieved prior week as achieved', () => {
  const originalHabit: Habit = {
    ...weeklyHabit,
    id: 'habit-lower',
    target: { type: 'check-in-count', count: 3 },
  }
  // Previous week (2026-11-23): only 2 check-ins (< 3, unachieved)
  const checkIns = [
    makeCheckIn('d1', originalHabit.id, localIso(2026, 11, 23)),
    makeCheckIn('d2', originalHabit.id, localIso(2026, 11, 25)),
  ]
  const thisWeek = new Date(2026, 11, 1, 10) // Week of 2026-11-30
  const targetHistory = recordHabitTargetHistory(
    originalHabit,
    { type: 'check-in-count', count: 2 },
    originalHabit.schedule,
    thisWeek,
  )
  const loweredHabit: Habit = {
    ...originalHabit,
    target: { type: 'check-in-count', count: 2 },
    targetHistory,
  }
  const result = calculateHabitStreak(loweredHabit, checkIns, thisWeek)
  assert.equal(result.completedStreak, 0)
  assert.equal(result.bonusPoints, 0)
  assert.equal(result.effectiveKarmaPoints, 5)
})

test('TV-HS-010: multiple edits in the same week keep original prior cutoff, and multi-week edits evaluate each segment independently', () => {
  const baseHabit: Habit = {
    ...weeklyHabit,
    id: 'habit-multi-edit',
    target: { type: 'check-in-count', count: 2 },
  }
  // Edit 1 on Tue 2026-12-01 (week 2026-11-30): 2 -> 3
  const history1 = recordHabitTargetHistory(
    baseHabit,
    { type: 'check-in-count', count: 3 },
    baseHabit.schedule,
    new Date(2026, 11, 1, 10),
  )
  const habitAfterEdit1: Habit = {
    ...baseHabit,
    target: { type: 'check-in-count', count: 3 },
    targetHistory: history1,
  }
  // Edit 2 on Thu 2026-12-03 (same week 2026-11-30): 3 -> 4 (must NOT overwrite 2026-11-30 cutoff of 2!)
  const history2 = recordHabitTargetHistory(
    habitAfterEdit1,
    { type: 'check-in-count', count: 4 },
    habitAfterEdit1.schedule,
    new Date(2026, 11, 3, 10),
  )
  assert.deepEqual(history2, [
    { untilDateKey: '2026-11-30', target: { type: 'check-in-count', count: 2 } },
  ])
  const habitAfterEdit2: Habit = {
    ...habitAfterEdit1,
    target: { type: 'check-in-count', count: 4 },
    targetHistory: history2,
  }

  // Edit 3 in next week on Tue 2026-12-08 (week 2026-12-07): 4 -> 1
  const history3 = recordHabitTargetHistory(
    habitAfterEdit2,
    { type: 'check-in-count', count: 1 },
    habitAfterEdit2.schedule,
    new Date(2026, 11, 8, 10),
  )
  assert.deepEqual(history3, [
    { untilDateKey: '2026-11-30', target: { type: 'check-in-count', count: 2 } },
    { untilDateKey: '2026-12-07', target: { type: 'check-in-count', count: 4 } },
  ])
  const finalHabit: Habit = {
    ...habitAfterEdit2,
    target: { type: 'check-in-count', count: 1 },
    targetHistory: history3,
  }

  // Week 2026-11-23 had 2 check-ins (meets 2), Week 2026-11-30 had 4 check-ins (meets 4) -> streak 2 on 2026-12-08
  const checkIns = [
    makeCheckIn('m1', baseHabit.id, localIso(2026, 11, 23)),
    makeCheckIn('m2', baseHabit.id, localIso(2026, 11, 24)),
    makeCheckIn('m3', baseHabit.id, localIso(2026, 11, 30)),
    makeCheckIn('m4', baseHabit.id, localIso(2026, 12, 1)),
    makeCheckIn('m5', baseHabit.id, localIso(2026, 12, 2)),
    makeCheckIn('m6', baseHabit.id, localIso(2026, 12, 3)),
  ]
  assert.equal(calculateHabitStreak(finalHabit, checkIns, new Date(2026, 11, 8, 10)).completedStreak, 2)

  // If 1 check-in from Week 2026-11-30 is removed (3 < 4), streak drops to 0 even though current target is 1
  assert.equal(
    calculateHabitStreak(finalHabit, checkIns.slice(0, 5), new Date(2026, 11, 8, 10)).completedStreak,
    0,
  )
})
