import { getLocalDateKey } from './date'
import type { ExtendedTimelineItem } from './recordManagement'

export interface TimelineDayGroup {
  dateKey: string // YYYY-MM-DD
  displayDate: string // 例如：今天 · 10月26日 星期一
  isToday: boolean
  isYesterday: boolean
  netKarma: number
  timedStartKarma?: number
  totalItemsCount: number
  items: ExtendedTimelineItem[]
}

export interface CompactDayItem {
  item: ExtendedTimelineItem
  gapMinutes: number
  axisAt: string
}

/** 按本地自然日给出日视图已展开的日期或所选日期所在周。 */
export function timelineVisibleDateKeys(dateKey: string, mode: 'day' | 'week', previousDays = 0): string[] {
  const [year = 0, month = 1, day = 1] = dateKey.split('-').map(Number)
  const anchor = new Date(year, month - 1, day, 12)
  if (mode === 'week') {
    const weekday = anchor.getDay()
    anchor.setDate(anchor.getDate() + (weekday === 0 ? 0 : 7 - weekday))
  }
  const count = mode === 'week' ? 7 : previousDays + 1
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(anchor)
    date.setDate(date.getDate() - index)
    return getLocalDateKey(date)
  })
}

export function shiftTimelineDateKey(dateKey: string, days: number): string {
  const [year = 0, month = 1, day = 1] = dateKey.split('-').map(Number)
  const date = new Date(year, month - 1, day, 12)
  date.setDate(date.getDate() + days)
  return getLocalDateKey(date)
}

/** 只排列选中日已有项目；空档用于有限的视觉留白。 */
export function projectCompactDayTimeline(
  items: ExtendedTimelineItem[],
  dateKey: string,
): CompactDayItem[] {
  const dayStart = new Date(`${dateKey}T00:00:00`).getTime()
  const positioned = items
    .filter((item) => getLocalDateKey(item.occurredAt) === dateKey)
    .map((item, index) => {
      const start = Math.max(dayStart, item.timedActivity?.endedAt
        ? new Date(item.timedActivity.startedAt).getTime()
        : new Date(item.occurredAt).getTime())
      const end = item.timedActivity?.endedAt
        ? new Date(item.timedActivity.endedAt).getTime()
        : new Date(item.occurredAt).getTime()
      return { item, index, start, end }
    })
    .sort((a, b) => b.end - a.end || b.start - a.start || a.index - b.index)

  let coveredFrom = Number.POSITIVE_INFINITY
  return positioned.map(({ item, start, end }, index) => {
    const gapMinutes = index === 0 ? 0 : Math.max(0, (coveredFrom - end) / 60_000)
    coveredFrom = Math.min(coveredFrom, start)
    return { item, gapMinutes, axisAt: new Date(end).toISOString() }
  })
}

const WEEKDAY_NAMES = [
  '星期日',
  '星期一',
  '星期二',
  '星期三',
  '星期四',
  '星期五',
  '星期六',
]

/**
 * 纯函数：根据日期键格式化友好人性化展示头
 */
export function formatDayGroupHeader(
  dateKey: string,
  now = new Date(),
): { displayDate: string; isToday: boolean; isYesterday: boolean } {
  // 解析 YYYY-MM-DD
  const [yearStr, monthStr, dayStr] = dateKey.split('-')
  const year = Number(yearStr)
  const month = Number(monthStr)
  const day = Number(dayStr)

  // 构造本地日期对象（以当地正午为准避免夏令时边缘溢出）
  const targetDate = new Date(year, month - 1, day, 12, 0, 0)
  const weekday = WEEKDAY_NAMES[targetDate.getDay()] ?? ''

  // 判断是否今天
  const todayKey = getLocalDateKey(now)
  const checkIsToday = dateKey === todayKey

  // 判断是否昨天
  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)
  const yesterdayKey = getLocalDateKey(yesterday)
  const checkIsYesterday = dateKey === yesterdayKey

  let prefix = ''
  if (checkIsToday) {
    prefix = '今天 · '
  } else if (checkIsYesterday) {
    prefix = '昨天 · '
  }

  const isCurrentYear = year === now.getFullYear()
  const dateText = isCurrentYear
    ? `${month}月${day}日 ${weekday}`
    : `${year}年${month}月${day}日 ${weekday}`

  return {
    displayDate: `${prefix}${dateText}`,
    isToday: checkIsToday,
    isYesterday: checkIsYesterday,
  }
}

/**
 * 纯函数：按自然日对多源时间线项进行分组与净 Karma 汇算
 */
export function groupTimelineByDay(
  items: ExtendedTimelineItem[],
  now = new Date(),
): TimelineDayGroup[] {
  if (!items || items.length === 0) {
    return []
  }

  // 1. 按 localDateKey 分组
  const groupMap = new Map<string, ExtendedTimelineItem[]>()
  for (const item of items) {
    const key = getLocalDateKey(item.occurredAt)
    const list = groupMap.get(key)
    if (list) {
      list.push(item)
    } else {
      groupMap.set(key, [item])
    }
  }

  // 2. 将分组键按时间倒序排列（最新的日期在前）
  const sortedDateKeys = Array.from(groupMap.keys()).sort((a, b) =>
    b.localeCompare(a),
  )

  // 3. 构建每个分组模型
  return sortedDateKeys.map((dateKey) => {
    const dayItems = groupMap.get(dateKey)!

    // 组内项按 occurredAt 倒序排列
    dayItems.sort(
      (a, b) =>
        new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
    )

    // 计算当日净 Karma
    const netKarma = dayItems.reduce(
      (sum, item) =>
        sum +
        (item.checkInGroup
          ? item.checkInGroup.members
              .filter(
                (member) => getLocalDateKey(member.occurredAt) === dateKey,
              )
              .reduce((points, member) => points + member.karmaPoints, 0)
          : (item.karmaPoints ?? 0)),
      0,
    )

    const header = formatDayGroupHeader(dateKey, now)

    return {
      dateKey,
      displayDate: header.displayDate,
      isToday: header.isToday,
      isYesterday: header.isYesterday,
      netKarma,
      totalItemsCount: dayItems.length,
      items: dayItems,
    }
  })
}
