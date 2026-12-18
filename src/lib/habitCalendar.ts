import { getLocalDateKey } from './date'
import type { CheckIn } from '../types/domain'

export interface HabitCalendarDay {
  dateKey: string
  day: number
  isCurrentMonth: boolean
  isFuture: boolean
  checkInCount: number
}

export function shiftCalendarMonth(year: number, month: number, offset: number) {
  const date = new Date(year, month - 1 + offset, 1)
  return { year: date.getFullYear(), month: date.getMonth() + 1 }
}

export function getHabitCalendarDays(
  habitId: string,
  year: number,
  month: number,
  checkIns: CheckIn[],
  now: Date = new Date(),
): HabitCalendarDay[] {
  const firstDay = new Date(year, month - 1, 1)
  const lastDay = new Date(year, month, 0).getDate()
  const leading = (firstDay.getDay() + 6) % 7
  const total = Math.ceil((leading + lastDay) / 7) * 7
  const todayKey = getLocalDateKey(now)
  const counts = new Map<string, number>()

  for (const checkIn of checkIns) {
    if (checkIn.habitId !== habitId) continue
    const dateKey = getLocalDateKey(checkIn.occurredAt)
    counts.set(dateKey, (counts.get(dateKey) ?? 0) + 1)
  }

  return Array.from({ length: total }, (_, index) => {
    const day = index - leading + 1
    if (day < 1 || day > lastDay) {
      return { dateKey: '', day: 0, isCurrentMonth: false, isFuture: false, checkInCount: 0 }
    }
    const dateKey = getLocalDateKey(new Date(year, month - 1, day))
    return {
      dateKey,
      day,
      isCurrentMonth: true,
      isFuture: dateKey > todayKey,
      checkInCount: counts.get(dateKey) ?? 0,
    }
  })
}
