export type TimelinePeriodLabel =
  | '凌晨'
  | '清晨'
  | '上午'
  | '午后'
  | '傍晚'
  | '夜晚'

function formatLocalDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * 按修订规格将本地小时划分为 6 个自然时段：
 * 凌晨 00:00–04:59 | 清晨 05:00–08:59 | 上午 09:00–11:59
 * 午后 12:00–17:59 | 傍晚 18:00–20:59 | 夜晚 21:00–23:59
 */
export function getTimelinePeriodLabel(dateInput: Date | string): TimelinePeriodLabel {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput
  const hour = date.getHours()
  if (hour < 5) return '凌晨'
  if (hour < 9) return '清晨'
  if (hour < 12) return '上午'
  if (hour < 18) return '午后'
  if (hour < 21) return '傍晚'
  return '夜晚'
}

export interface WeekStripDay {
  dateKey: string
  dayNumber: number
  weekdayLabel: string
}

const WEEKDAY_SHORT = ['一', '二', '三', '四', '五', '六', '日'] as const

/**
 * 返回所选日期所在自然周（周一至周日）的 7 天数据与月份标题。
 */
export function getWeekStripModel(dateKey: string): {
  monthLabel: string
  days: WeekStripDay[]
} {
  const [year = 2026, month = 1, day = 1] = dateKey.split('-').map(Number)
  const anchor = new Date(year, month - 1, day, 12, 0, 0)
  const weekday = anchor.getDay() // 0=Sun, 1=Mon...
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday
  const monday = new Date(anchor)
  monday.setDate(anchor.getDate() + mondayOffset)

  const days: WeekStripDay[] = Array.from({ length: 7 }, (_, index) => {
    const current = new Date(monday)
    current.setDate(monday.getDate() + index)
    return {
      dateKey: formatLocalDateKey(current),
      dayNumber: current.getDate(),
      weekdayLabel: WEEKDAY_SHORT[index]!,
    }
  })

  return {
    monthLabel: `${year}年${month}月`,
    days,
  }
}
