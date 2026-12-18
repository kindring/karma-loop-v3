import assert from 'node:assert/strict'
import { getHomeMonthCalendarDays, getTotalHabitCalendarDays, selectTotalCalendarPreview } from './habitTotalCalendar'
import type { CheckIn, Habit, HabitPlan, HabitVisualIconId } from '../types/domain'

const habit = (id: string, iconId: HabitVisualIconId): Habit => ({
  id, name: id, iconId, schedule: { period: 'week', interval: 1 },
  target: { type: 'completion-days', count: 3 }, karmaPoints: 1,
  allowMultipleCheckInsPerDay: true, tagIds: [],
})
const checkIn = (id: string, habitId: string, day: number): CheckIn => ({
  id, habitId, occurredAt: new Date(2026, 9, day, 12).toISOString(),
  karmaPoints: 1, tagIds: [],
})
const flowers = [habit('pink', 'flower-pink'), habit('blue', 'flower-blue'), habit('purple', 'flower-purple')]
const bear = habit('bear', 'bear-yellow')
const star = habit('star', 'star-gold')
const now = new Date(2026, 9, 30, 12)
const entries = [checkIn('1', 'pink', 12), checkIn('2', 'pink', 12), checkIn('3', 'blue', 12), checkIn('4', 'deleted', 12), checkIn('5', 'bear', 12), checkIn('6', 'star', 31)]
const days = getTotalHabitCalendarDays([...flowers, bear, star], 2026, 10, entries, now)
const day12 = days.find((day) => day.day === 12)!

assert.equal(days.length, 35)
assert.equal(days[3]?.day, 1)
assert.deepEqual(day12.completedHabits, [
  { habitId: 'pink', checkInCount: 2 },
  { habitId: 'blue', checkInCount: 1 },
  { habitId: 'bear', checkInCount: 1 },
])
assert.equal(day12.completedHabitCount, 3)
assert.equal(getTotalHabitCalendarDays([...flowers, bear], 2026, 10, entries.slice(1), now).find((day) => day.day === 12)?.completedHabits[0]?.checkInCount, 1)
assert.equal(days.find((day) => day.day === 31)?.isFuture, true)
assert.equal(days.find((day) => day.day === 11)?.completedHabitCount, 0)
assert.deepEqual(selectTotalCalendarPreview([{ habitId: 'pink', checkInCount: 2 }, { habitId: 'blue', checkInCount: 1 }, { habitId: 'purple', checkInCount: 1 }], flowers).map((item) => item.habitId), ['pink', 'blue', 'purple'])
assert.deepEqual(selectTotalCalendarPreview(day12.completedHabits, [...flowers, bear]).map((item) => item.habitId), ['pink', 'bear'])
assert.deepEqual(selectTotalCalendarPreview([{ habitId: 'bear', checkInCount: 1 }, { habitId: 'star', checkInCount: 1 }], [bear, star]).map((item) => item.habitId), ['bear', 'star'])
const book = habit('book', 'life.book_open')
const tea = habit('tea', 'life.tea_cup')
assert.deepEqual(selectTotalCalendarPreview([{ habitId: 'pink', checkInCount: 1 }, { habitId: 'book', checkInCount: 1 }], [...flowers, book]).map((item) => item.habitId), ['pink', 'book'])
assert.deepEqual(selectTotalCalendarPreview([{ habitId: 'book', checkInCount: 1 }, { habitId: 'tea', checkInCount: 1 }], [book, tea]).map((item) => item.habitId), ['book', 'tea'])

const november20 = new Date(2026, 10, 20, 12)
const plan = (period: 'day' | 'week' | 'month'): HabitPlan => ({
  id: 'plan', name: '计划', schedule: { period, interval: 1 }, habits: flowers,
})
const homeEntries = [checkIn('oct', 'pink', 31), { ...checkIn('nov', 'blue', 20), occurredAt: new Date(2026, 10, 20, 12).toISOString() }]
const home = getHomeMonthCalendarDays(flowers, 2026, 11, homeEntries, plan('week'), november20)
assert.equal(home.length, 42)
assert.equal(home[0]?.dateKey, '2026-10-26')
assert.equal(home[41]?.dateKey, '2026-12-06')
assert.equal(home.find((day) => day.dateKey === '2026-10-31')?.isDisplayedMonth, false)
assert.equal(home.find((day) => day.dateKey === '2026-10-31')?.completedHabitCount, 1)
assert.equal(home.find((day) => day.dateKey === '2026-11-16')?.isCurrentCycle, true)
assert.equal(home.find((day) => day.dateKey === '2026-11-22')?.isCurrentCycle, true)
assert.equal(home.find((day) => day.dateKey === '2026-11-22')?.isFuture, true)
assert.equal(home.find((day) => day.dateKey === '2026-11-23')?.isCurrentCycle, false)
assert.equal(getHomeMonthCalendarDays([], 2027, 2, [], null, november20).length, 28)
assert.equal(getHomeMonthCalendarDays([], 2026, 10, [], null, november20).length, 35)
assert.equal(getHomeMonthCalendarDays([], 2026, 11, [], plan('day'), november20).filter((day) => day.isCurrentCycle).length, 1)
assert.equal(getHomeMonthCalendarDays([], 2026, 11, [], plan('month'), november20).filter((day) => day.isCurrentCycle).length, 30)
assert.equal(getHomeMonthCalendarDays([], 2026, 11, [], null, november20).some((day) => day.isCurrentCycle), false)
assert.equal(getHomeMonthCalendarDays([], 2026, 10, [], plan('week'), november20).some((day) => day.isCurrentCycle), false)
const legacyWeek = getHomeMonthCalendarDays([], 2026, 11, [], { ...plan('week'), schedule: undefined }, new Date(2026, 10, 1, 12))
assert.equal(legacyWeek.find((day) => day.dateKey === '2026-10-31')?.isCurrentCycle, true)
assert.equal(legacyWeek.find((day) => day.dateKey === '2026-10-31')?.isDisplayedMonth, false)

console.log('habitTotalCalendar: 27 assertions passed')
