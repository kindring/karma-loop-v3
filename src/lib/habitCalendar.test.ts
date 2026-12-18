import assert from 'node:assert/strict'
import { getHabitCalendarDays, shiftCalendarMonth } from './habitCalendar'
import type { CheckIn } from '../types/domain'

const checkIn = (id: string, habitId: string, day: number): CheckIn => ({
  id,
  habitId,
  occurredAt: new Date(2026, 9, day, 12).toISOString(),
  karmaPoints: 1,
  tagIds: [],
})

const now = new Date(2026, 9, 30, 12)
const checkIns = [checkIn('a', 'target', 12), checkIn('b', 'target', 12), checkIn('c', 'other', 12), checkIn('d', 'target', 31)]
const days = getHabitCalendarDays('target', 2026, 10, checkIns, now)

assert.equal(days.length, 35, 'October 2026 occupies five full Monday-first weeks')
assert.deepEqual(days.slice(0, 3).map((day) => day.isCurrentMonth), [false, false, false])
assert.equal(days[3]?.day, 1)
assert.equal(days[34]?.isCurrentMonth, false)
assert.equal(days.filter((day) => day.isCurrentMonth).length, 31)
assert.equal(days.find((day) => day.day === 12)?.checkInCount, 2)
assert.equal(getHabitCalendarDays('target', 2026, 10, checkIns.slice(1), now).find((day) => day.day === 12)?.checkInCount, 1)
assert.equal(days.find((day) => day.day === 31)?.isFuture, true)
assert.deepEqual(shiftCalendarMonth(2026, 12, 1), { year: 2027, month: 1 })
assert.deepEqual(shiftCalendarMonth(2026, 1, -1), { year: 2025, month: 12 })

console.log('habitCalendar: 10 assertions passed')
