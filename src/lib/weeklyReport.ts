import type { CheckIn, Habit, Transaction } from '../types/domain'
import { periodRange, withinRange } from './expensePeriod'

export interface WeeklyReport {
  start: string
  end: string
  habits: Array<{ habitId: string; name: string; checkInCount: number }>
  expenseAmount: number
}

export function buildWeeklyReport(
  habits: Habit[],
  checkIns: CheckIn[],
  transactions: Transaction[],
  now: Date,
): WeeklyReport {
  const range = periodRange('week', now, { start: '', end: '' })
  const counts = new Map<string, number>()
  for (const checkIn of checkIns) {
    if (!withinRange(checkIn.occurredAt, range)) continue
    counts.set(checkIn.habitId, (counts.get(checkIn.habitId) ?? 0) + 1)
  }

  const expenseCents = transactions.reduce((total, transaction) => {
    if (transaction.type !== 'expense' || !withinRange(transaction.occurredAt, range)) return total
    return total + Math.round(transaction.amount * 100)
  }, 0)

  return {
    ...range,
    habits: habits.flatMap((habit) => {
      const checkInCount = counts.get(habit.id) ?? 0
      return checkInCount ? [{ habitId: habit.id, name: habit.name, checkInCount }] : []
    }),
    expenseAmount: expenseCents / 100,
  }
}
