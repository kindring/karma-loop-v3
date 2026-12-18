import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { CheckIn, Habit, Transaction } from '../types/domain'
import { buildWeeklyReport } from './weeklyReport'

const occurredAt = (day: number, hour = 12) => new Date(2026, 10, day, hour).toISOString()
const habit = (id: string): Habit => ({
  id, name: id, schedule: { period: 'week', interval: 1 },
  target: { type: 'check-in-count', count: 3 }, karmaPoints: 0,
  allowMultipleCheckInsPerDay: true, tagIds: [],
})
const checkIn = (id: string, habitId: string, day: number, hour = 12): CheckIn => ({
  id, habitId, occurredAt: occurredAt(day, hour), karmaPoints: 0, tagIds: [],
})
const transaction = (id: string, type: Transaction['type'], amount: number, day: number): Transaction => ({
  id, type, amount, currency: 'CNY', category: '未分类', occurredAt: occurredAt(day), tagIds: [],
})

test('weekly report groups current-week check-ins and sums expenses only', () => {
  const report = buildWeeklyReport(
    [habit('A'), habit('B'), habit('C')],
    [checkIn('a1', 'A', 23), checkIn('a2', 'A', 24), checkIn('b1', 'B', 29, 23), checkIn('c1', 'C', 22)],
    [transaction('e1', 'expense', 20, 23), transaction('e2', 'expense', 15.6, 29),
      transaction('income', 'income', 100, 24), transaction('old', 'expense', 9, 22)],
    new Date(2026, 10, 27),
  )
  assert.deepEqual(report, {
    start: '2026-11-23', end: '2026-11-29',
    habits: [
      { habitId: 'A', name: 'A', checkInCount: 2 },
      { habitId: 'B', name: 'B', checkInCount: 1 },
    ],
    expenseAmount: 35.6,
  })
})

test('weekly report follows removed facts and the next local week', () => {
  const habits = [habit('A')]
  const checkIns = [checkIn('sunday', 'A', 29, 23), checkIn('monday', 'A', 30, 0)]
  const transactions = [transaction('e1', 'expense', 12, 29), transaction('e2', 'expense', 4, 30)]
  assert.deepEqual(buildWeeklyReport(habits, checkIns, transactions, new Date(2026, 10, 29)).habits,
    [{ habitId: 'A', name: 'A', checkInCount: 1 }])
  const afterRemoval = buildWeeklyReport(habits, checkIns.slice(1), [], new Date(2026, 10, 29))
  assert.deepEqual(afterRemoval.habits, [])
  assert.equal(afterRemoval.expenseAmount, 0)
  const nextWeek = buildWeeklyReport(habits, checkIns.slice(1), transactions.slice(1), new Date(2026, 10, 30))
  assert.equal(nextWeek.expenseAmount, 4)
  assert.equal(nextWeek.habits[0]?.checkInCount, 1)
  assert.deepEqual(buildWeeklyReport(habits, [], [], new Date(2026, 10, 30)).habits, [])
})
