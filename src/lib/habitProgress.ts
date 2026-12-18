import {
  getHabitDateKey,
  getLocalDateKey,
  isSameHabitDay,
  periodWindow,
} from './date'
import type { CheckIn, Habit, HabitSchedule } from '../types/domain'

export interface HabitProgressResult {
  habitId: string
  todayCount: number
  isCompletedToday: boolean
  periodProgress: number
  periodTarget: number
  completionRatio: number
  progressPercent: number
  canCheckIn: boolean
  buttonText: string
  unit: '天' | '次'
}

export interface PlanRingProgressResult {
  totalHabits: number
  completedHabits: number
  overallPercent: number
  ringStrokeDasharray: string
  ringStrokeDashoffset: number
  centerHeadline: string
  centerPercentText: string
}

export interface DayDotItem {
  index: number
  date: Date
  dateKey: string
  label: string
  cx: number
  cy: number
  isPast: boolean
  isToday: boolean
  isFuture: boolean
  isSelected: boolean
  checkInCount: number
  hasCheckIn: boolean
}

export interface DayDotRingResult {
  cycleDays: number
  dots: DayDotItem[]
  activeDaysCount: number
  selectedDateKey: string
  centerHeadline: string
  summaryText: string
}

/**
 * HP-001: Safe target calculation defending against division by zero
 */
export function getSafeTargetCount(count: number): number {
  return count > 0 ? count : 1
}

/**
 * HP-002 & HP-003: Pure function for calculating single habit progress and check-in eligibility
 */
export function calculateHabitProgress(
  habit: Habit,
  checkIns: CheckIn[],
  now: Date = new Date(),
  effectiveSchedule: HabitSchedule = habit.schedule,
): HabitProgressResult {
  // 1. Filter check-ins for the given habit
  const dayStartHour = habit.dayStartHour ?? 0
  const habitCheckIns = checkIns.filter((c) => c.habitId === habit.id)
  const runtimeTodayCount = habitCheckIns.filter((c) =>
    isSameHabitDay(c.occurredAt, now, dayStartHour),
  ).length

  // 2. Derive today count and today completion status
  const todayCount = runtimeTodayCount
  const isCompletedToday = todayCount > 0

  // 3. Compute period progress and percentage (HP-001, HP-002)
  const { start, end } = periodWindow(effectiveSchedule.period, now, dayStartHour)
  const periodCheckIns = habitCheckIns.filter((c) => {
    const time = new Date(c.occurredAt).getTime()
    return time >= start.getTime() && time < end.getTime()
  })
  const periodProgress = habit.target.type === 'completion-days'
    ? new Set(periodCheckIns.map((c) => getHabitDateKey(c.occurredAt, dayStartHour))).size
    : periodCheckIns.length
  const periodTarget = habit.target.count
  const safeTarget = getSafeTargetCount(periodTarget)
  const completionRatio = periodTarget > 0 ? periodProgress / safeTarget : 0
  const progressPercent =
    periodTarget > 0
      ? Math.min(Math.max(completionRatio * 100, 0), 100)
      : 0

  // 4. Determine check-in availability and button label (HP-003, DT-01 ~ DT-05)
  const canCheckIn =
    Boolean(habit.timed) || habit.allowMultipleCheckInsPerDay || !isCompletedToday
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
    isCompletedToday,
    periodProgress,
    periodTarget,
    completionRatio,
    progressPercent,
    canCheckIn,
    buttonText,
    unit: habit.target.type === 'completion-days' ? '天' : '次',
  }
}

/**
 * HP-004 & HP-005: Pure function for calculating overall plan radial ring progress
 */
export function calculatePlanRingProgress(
  habits: Habit[],
  progressResults: HabitProgressResult[],
  radius: number = 45,
): PlanRingProgressResult {
  const circumference = 2 * Math.PI * radius

  if (habits.length === 0) {
    return {
      totalHabits: 0,
      completedHabits: 0,
      overallPercent: 0,
      ringStrokeDasharray: circumference.toFixed(2),
      ringStrokeDashoffset: Number(circumference.toFixed(2)),
      centerHeadline: '我在稳步前进着',
      centerPercentText: '0%',
    }
  }

  // HP-004: Average completed percentage of all habits in the plan
  const sumPercent = progressResults.reduce(
    (acc, curr) => acc + curr.progressPercent,
    0,
  )
  const overallPercent = Math.round(sumPercent / habits.length)
  const completedHabits = progressResults.filter(
    (r) => r.periodTarget > 0 && r.periodProgress >= r.periodTarget,
  ).length

  // HP-005: SVG stroke offset calculation
  const offset = circumference * (1 - overallPercent / 100)

  return {
    totalHabits: habits.length,
    completedHabits,
    overallPercent,
    ringStrokeDasharray: circumference.toFixed(2),
    ringStrokeDashoffset: Number(offset.toFixed(2)),
    centerHeadline: '我在稳步前进着',
    centerPercentText: `${overallPercent}%`,
  }
}

/**
 * HP-006 & HP-007: Pure function for calculating semicircle arc day dots and status layers
 */
export function calculateDayDotRing(
  cycleDays: number = 7,
  checkIns: CheckIn[] = [],
  selectedDateKey: string = '',
  now: Date = new Date(),
  radius: number = 68,
  center: { cx: number; cy: number } = { cx: 80, cy: 80 },
): DayDotRingResult {
  const safeDays = cycleDays > 0 ? cycleDays : 7
  const dots: DayDotItem[] = []
  let activeDaysCount = 0

  // 1. Determine start date of current week (Monday)
  const dayOfWeek = now.getDay() === 0 ? 7 : now.getDay()
  const startOfWeek = new Date(now)
  startOfWeek.setDate(now.getDate() - (dayOfWeek - 1))
  startOfWeek.setHours(0, 0, 0, 0)

  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
  )
  const endOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999,
  )
  const todayKey = getLocalDateKey(now)
  const effectiveSelectedKey = selectedDateKey || todayKey

  const weekdays = ['日', '一', '二', '三', '四', '五', '六']
  const stepAngle = safeDays > 1 ? Math.PI / (safeDays - 1) : 0

  // 2. Iterate each day of the cycle to compute semicircle geometry & state
  for (let i = 0; i < safeDays; i++) {
    const d = new Date(startOfWeek)
    d.setDate(startOfWeek.getDate() + i)
    const dateKey = getLocalDateKey(d)

    // HP-006: Semicircle arc angle from left to right (0 to PI)
    const angle = i * stepAngle
    const cx = Number((center.cx - radius * Math.cos(angle)).toFixed(2))
    const cy = Number((center.cy - radius * Math.sin(angle)).toFixed(2))

    // HP-007: Strict status layer derivation
    const isTodayDate = dateKey === todayKey
    const isPast = d < startOfToday && !isTodayDate
    const isFuture = d > endOfToday && !isTodayDate
    const isSelected = dateKey === effectiveSelectedKey

    const dayCheckIns = checkIns.filter(
      (c) => getLocalDateKey(c.occurredAt) === dateKey,
    )
    const checkInCount = dayCheckIns.length
    const hasCheckIn = checkInCount > 0
    if (hasCheckIn) activeDaysCount++

    const label = isTodayDate ? '今' : weekdays[d.getDay()] ?? `${i + 1}`

    dots.push({
      index: i,
      date: d,
      dateKey,
      label,
      cx,
      cy,
      isPast,
      isToday: isTodayDate,
      isFuture,
      isSelected,
      checkInCount,
      hasCheckIn,
    })
  }

  return {
    cycleDays: safeDays,
    dots,
    activeDaysCount,
    selectedDateKey: effectiveSelectedKey,
    centerHeadline: '我在稳步前进着',
    summaryText: `本周已打卡 ${activeDaysCount} / ${safeDays} 天`,
  }
}
