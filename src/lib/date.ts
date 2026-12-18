import type { HabitPeriod } from '../types/domain'

export function normalizeDayStartHour(hour?: number): number {
  if (typeof hour !== 'number' || !Number.isFinite(hour)) return 0
  return Math.max(0, Math.min(23, Math.floor(hour)))
}

export function periodWindow(
  period: HabitPeriod,
  now: Date = new Date(),
  dayStartHour = 0,
): { start: Date; end: Date } {
  const shiftHours = normalizeDayStartHour(dayStartHour)
  const logical =
    shiftHours > 0
      ? new Date(now.getTime() - shiftHours * 3_600_000)
      : now
  const start = new Date(
    logical.getFullYear(),
    logical.getMonth(),
    logical.getDate(),
    shiftHours,
    0,
    0,
    0,
  )
  if (period === 'week') {
    const day = start.getDay()
    start.setDate(start.getDate() - (day === 0 ? 6 : day - 1))
  } else if (period === 'month') {
    start.setDate(1)
  }
  const end = new Date(start)
  if (period === 'day') end.setDate(end.getDate() + 1)
  else if (period === 'week') end.setDate(end.getDate() + 7)
  else end.setMonth(end.getMonth() + 1)
  return { start, end }
}

export function getLocalDateKey(value: Date | string = new Date()): string {
  const date = typeof value === 'string' ? new Date(value) : value
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

export function parseLocalDateKeyNoon(dateKey: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim())
  if (!match) return new Date()
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0, 0)
}

export function getHabitDateKey(
  value: Date | string = new Date(),
  dayStartHour = 0,
): string {
  const shiftHours = normalizeDayStartHour(dayStartHour)
  const date = typeof value === 'string' ? new Date(value) : value
  const shifted =
    shiftHours > 0 ? new Date(date.getTime() - shiftHours * 3_600_000) : date
  return getLocalDateKey(shifted)
}

export function isSameHabitDay(
  isoDate: string,
  referenceDate: Date = new Date(),
  dayStartHour = 0,
): boolean {
  return (
    getHabitDateKey(isoDate, dayStartHour) ===
    getHabitDateKey(referenceDate, dayStartHour)
  )
}

export function isToday(
  isoDate: string,
  referenceDate: Date = new Date(),
): boolean {
  return getLocalDateKey(isoDate) === getLocalDateKey(referenceDate)
}

export function getDaysRemainingInWeek(date = new Date()): number {
  const day = date.getDay()
  return day === 0 ? 0 : 7 - day
}

export function getTodayAt(hours: number, minutes: number): string {
  const date = new Date()
  date.setHours(hours, minutes, 0, 0)
  return date.toISOString()
}

export function isoToLocalInput(isoString?: string): string {
  if (!isoString) return ''
  const d = new Date(isoString)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  const year = d.getFullYear()
  const month = pad(d.getMonth() + 1)
  const day = pad(d.getDate())
  const hours = pad(d.getHours())
  const minutes = pad(d.getMinutes())
  return `${year}-${month}-${day}T${hours}:${minutes}`
}

export function formatDateTime(isoString: string): string {
  const d = new Date(isoString)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
