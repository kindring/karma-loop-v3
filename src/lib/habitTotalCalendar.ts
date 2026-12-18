import { getLocalDateKey, periodWindow } from './date'
import { isLegacyFlowerIcon } from '../components/icons/habitIconCatalog'
import type { CheckIn, Habit, HabitPlan } from '../types/domain'

export interface TotalCalendarCompletion {
  habitId: string
  checkInCount: number
}

export interface TotalCalendarDay {
  dateKey: string
  day: number
  isCurrentMonth: boolean
  isFuture: boolean
  completedHabits: TotalCalendarCompletion[]
  completedHabitCount: number
}

export function getTotalHabitCalendarDays(
  habits: Habit[],
  year: number,
  month: number,
  checkIns: CheckIn[],
  now: Date = new Date(),
): TotalCalendarDay[] {
  const habitIds = [...new Set(habits.map((habit) => habit.id))]
  const validIds = new Set(habitIds)
  const counts = new Map<string, Map<string, number>>()
  for (const checkIn of checkIns) {
    if (!validIds.has(checkIn.habitId)) continue
    const dateKey = getLocalDateKey(checkIn.occurredAt)
    const dayCounts = counts.get(dateKey) ?? new Map<string, number>()
    dayCounts.set(checkIn.habitId, (dayCounts.get(checkIn.habitId) ?? 0) + 1)
    counts.set(dateKey, dayCounts)
  }

  const firstDay = new Date(year, month - 1, 1)
  const lastDay = new Date(year, month, 0).getDate()
  const leading = (firstDay.getDay() + 6) % 7
  const total = Math.ceil((leading + lastDay) / 7) * 7
  const todayKey = getLocalDateKey(now)

  return Array.from({ length: total }, (_, index) => {
    const day = index - leading + 1
    if (day < 1 || day > lastDay) {
      return { dateKey: '', day: 0, isCurrentMonth: false, isFuture: false, completedHabits: [], completedHabitCount: 0 }
    }
    const dateKey = getLocalDateKey(new Date(year, month - 1, day))
    const dayCounts = counts.get(dateKey)
    const completedHabits = habitIds.flatMap((habitId) => {
      const checkInCount = dayCounts?.get(habitId) ?? 0
      return checkInCount > 0 ? [{ habitId, checkInCount }] : []
    })
    return { dateKey, day, isCurrentMonth: true, isFuture: dateKey > todayKey, completedHabits, completedHabitCount: completedHabits.length }
  })
}

export function selectTotalCalendarPreview(completed: TotalCalendarCompletion[], habits: Habit[]): TotalCalendarCompletion[] {
  const habitById = new Map(habits.map((habit) => [habit.id, habit]))
  const flowers = completed.filter((item) => isLegacyFlowerIcon(habitById.get(item.habitId)?.iconId))
  if (flowers.length === completed.length) return completed.slice(0, 3)
  const nonFlowers = completed.filter((item) => !isLegacyFlowerIcon(habitById.get(item.habitId)?.iconId))
  return flowers.length > 0 ? [flowers[0]!, nonFlowers[0]!] : nonFlowers.slice(0, 2)
}

export interface HomeMonthCalendarDay extends Omit<TotalCalendarDay, 'isCurrentMonth'> {
  isDisplayedMonth: boolean
  isCurrentCycle: boolean
}

export function getHomeMonthCalendarDays(
  habits: Habit[],
  year: number,
  month: number,
  checkIns: CheckIn[],
  activePlan: HabitPlan | null,
  now: Date = new Date(),
): HomeMonthCalendarDay[] {
  const firstDay = new Date(year, month - 1, 1)
  const leading = (firstDay.getDay() + 6) % 7
  const lastDay = new Date(year, month, 0).getDate()
  const total = Math.ceil((leading + lastDay) / 7) * 7
  const cycle = activePlan ? periodWindow(activePlan.schedule?.period ?? 'week', now) : null
  const cycleStartKey = cycle ? getLocalDateKey(cycle.start) : ''
  const cycleEndKey = cycle ? getLocalDateKey(cycle.end) : ''
  const months = new Map<string, TotalCalendarDay[]>()
  return Array.from({ length: total }, (_, index) => {
    const date = new Date(year, month - 1, index - leading + 1)
    const monthKey = `${date.getFullYear()}-${date.getMonth()}`
    if (!months.has(monthKey)) {
      months.set(monthKey, getTotalHabitCalendarDays(habits, date.getFullYear(), date.getMonth() + 1, checkIns, now))
    }
    const dateKey = getLocalDateKey(date)
    const source = months.get(monthKey)!.find((day) => day.dateKey === dateKey)!
    return {
      dateKey, day: date.getDate(), isFuture: source.isFuture,
      completedHabits: source.completedHabits,
      completedHabitCount: source.completedHabitCount,
      isDisplayedMonth: date.getFullYear() === year && date.getMonth() === month - 1,
      isCurrentCycle: Boolean(cycle && dateKey >= cycleStartKey && dateKey < cycleEndKey),
    }
  })
}
