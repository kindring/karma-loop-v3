import { getLocalDateKey, isToday } from './date'
import { groupCheckIns, type CheckInDisplay } from './checkInGroups'
import { formatTransactionCategory } from './transactionSubcategories'
import type {
  CheckIn,
  EventRecord,
  Habit,
  KarmaEntry,
  Transaction,
  TimedActivity,
  Wish,
} from '../types/domain'
import type { TimelineItem } from '../features/dashboard/types'

export interface ExtendedTimelineItem extends TimelineItem {
  checkInGroup?: CheckInDisplay
  transactionId?: string
  eventRecordId?: string
  eventStartedAt?: string
  note?: string
  timedActivity?: TimedActivity
  timedGroupMembers?: Record<string, TimedActivity>
}

const timedClock = new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit', minute: '2-digit', hour12: false,
})

export function formatEventRange(startedAt: string, endedAt: string): string {
  const start = new Date(startedAt)
  const end = new Date(endedAt)
  const crossDay = getLocalDateKey(start) !== getLocalDateKey(end)
  const startLabel = `${crossDay ? `${getLocalDateKey(start)} ` : ''}${timedClock.format(start)}`
  const endLabel = `${crossDay ? `${getLocalDateKey(end)} ` : ''}${timedClock.format(end)}`
  return `${startLabel}–${endLabel}`
}

export function formatEventDuration(startedAt: string, endedAt: string): string {
  const minutes = Math.round((new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 60_000)
  return `${formatEventRange(startedAt, endedAt)} · 共 ${minutes} 分钟`
}

/** 主时间线展示完整计时，不按日裁剪时长。 */
export function formatTimedActivityDetail(activity: TimedActivity): string {
  if (!activity.endedAt) return ''
  const start = new Date(activity.startedAt)
  const end = new Date(activity.endedAt)
  const crossDay = getLocalDateKey(start) !== getLocalDateKey(end)
  const startLabel = `${crossDay ? `${getLocalDateKey(start)} ` : ''}${timedClock.format(start)}`
  const endLabel = `${crossDay ? `${getLocalDateKey(end)} ` : ''}${timedClock.format(end)}`
  const minutes = Math.round((end.getTime() - start.getTime()) / 60_000)
  return `${startLabel}–${endLabel} · 共 ${minutes} 分钟${activity.endReason === 'auto' ? ' · 自动结束' : ''}`
}

export interface RecordsSummaryData {
  totalExpense: number
  totalRecordCount: number
  totalKarmaFromRecords: number
  todayRecordCount: number
}

/**
 * 纯函数：计算记录页面的统计概览
 */
export function calculateRecordsSummary(
  transactions: Transaction[],
  eventRecords: EventRecord[],
  karmaEntries: KarmaEntry[],
  now?: Date,
): RecordsSummaryData
export function calculateRecordsSummary(
  transactions: Transaction[],
  eventRecords: EventRecord[],
  karmaEntries: KarmaEntry[],
  checkIns?: CheckIn[],
  now?: Date,
): RecordsSummaryData
export function calculateRecordsSummary(
  transactions: Transaction[],
  eventRecords: EventRecord[],
  karmaEntries: KarmaEntry[],
  checkInsOrNow?: CheckIn[] | Date,
  maybeNow?: Date,
): RecordsSummaryData {
  let checkIns: CheckIn[] = []
  let now = new Date()

  if (Array.isArray(checkInsOrNow)) {
    checkIns = checkInsOrNow
    if (maybeNow instanceof Date) {
      now = maybeNow
    }
  } else if (checkInsOrNow instanceof Date) {
    now = checkInsOrNow
  }

  const totalExpense = transactions.reduce((acc, curr) => {
    return curr.type === 'expense' ? acc + curr.amount : acc
  }, 0)

  const totalRecordCount =
    transactions.length + eventRecords.length + checkIns.length

  // 记录关联的 Karma，包括计时习惯在开始时发放的奖励。
  const totalKarmaFromEntries = karmaEntries
    .filter(
      (entry) =>
        entry.source.type === 'transaction' ||
        entry.source.type === 'event' ||
        (entry.source.type === 'check-in' && Boolean(entry.source.recordId)),
    )
    .reduce((acc, entry) => acc + entry.points, 0)

  // 加上来自习惯打卡的 Karma 积分
  const totalKarmaFromCheckIns = checkIns.reduce(
    (acc, ci) => acc + ci.karmaPoints,
    0,
  )

  const todayTransactions = transactions.filter((t) =>
    isToday(t.occurredAt, now),
  ).length
  const todayEvents = eventRecords.filter((e) =>
    isToday(e.occurredAt, now),
  ).length
  const todayCheckIns = checkIns.filter((ci) =>
    isToday(ci.occurredAt, now),
  ).length

  return {
    totalExpense: Math.round(totalExpense * 100) / 100,
    totalRecordCount,
    totalKarmaFromRecords: totalKarmaFromEntries + totalKarmaFromCheckIns,
    todayRecordCount: todayTransactions + todayEvents + todayCheckIns,
  }
}

/**
 * 纯函数：多源时间线合并与排序
 */
export function buildUnifiedTimeline(
  checkIns: CheckIn[],
  transactions: Transaction[],
  eventRecords: EventRecord[],
  karmaEntries: KarmaEntry[],
  habits: Habit[],
  dateKey?: string,
  timedActivities: TimedActivity[] = [],
  wishes: Wish[] = [],
): ExtendedTimelineItem[] {
  // 构建 Karma 快速查找 Map：`${source.type}:${source.recordId}` -> points
  const karmaMap = new Map<string, number>()
  for (const entry of karmaEntries) {
    if (entry.source.recordId) {
      karmaMap.set(
        `${entry.source.type}:${entry.source.recordId}`,
        entry.points,
      )
    }
  }

  const timerByCheckIn = new Map(timedActivities.filter((item) => item.endedAt && item.checkInId).map((item) => [item.checkInId!, item]))
  const timerByEvent = new Map(timedActivities.filter((item) => item.endedAt && item.eventRecordId).map((item) => [item.eventRecordId!, item]))

  // 1. 打卡项
  const checkInItems: ExtendedTimelineItem[] = groupCheckIns(checkIns).map(
    (group) => {
      const ci = group.members[0]!
      const habit = habits.find((h) => h.id === ci.habitId)
      return {
        id: group.id,
        type: 'check-in',
        title: group.groupId
          ? `合并打卡 · ${group.members.length} 次`
          : habit
            ? habit.name
            : '习惯打卡',
        occurredAt: group.occurredAt,
        karmaPoints: group.karmaPoints,
        checkInId: group.groupId ? undefined : ci.id,
        checkInGroup: group.groupId ? group : undefined,
        note: group.groupId ? undefined : ci.note,
        timedActivity: group.groupId ? undefined : timerByCheckIn.get(ci.id),
        timedGroupMembers: group.groupId
          ? Object.fromEntries(group.members.flatMap((member) => {
              const timer = timerByCheckIn.get(member.id)
              return timer ? [[member.id, timer]] : []
            }))
          : undefined,
      }
    },
  )

  // 2. 消费交易项
  const transactionItems: ExtendedTimelineItem[] = transactions.map((t) => {
    const points = karmaMap.get(`transaction:${t.id}`)
    return {
      id: t.id,
      type: 'transaction',
      title: formatTransactionCategory(t),
      occurredAt: t.occurredAt,
      amount: t.amount,
      currency: t.currency,
      karmaPoints: points,
      transactionId: t.id,
      note: t.note,
    }
  })

  // 3. 事件项
  const eventItems: ExtendedTimelineItem[] = eventRecords.map((e) => {
    const points = karmaMap.get(`event:${e.id}`)
    return {
      id: e.id,
      type: 'event',
      title: e.title,
      occurredAt: e.occurredAt,
      karmaPoints: points,
      eventRecordId: e.id,
      eventStartedAt: e.startedAt,
      note: e.note,
      timedActivity: timerByEvent.get(e.id),
    }
  })

  const wishEntries = new Map(karmaEntries.filter((entry) => entry.source.type === 'shop' && entry.source.recordId?.startsWith('wish:') && entry.points < 0).map((entry) => [entry.source.recordId, entry]))
  const wishItems: ExtendedTimelineItem[] = wishes.flatMap((wish) => {
    if (!wish.redeemedAt) return []
    const entry = wishEntries.get(`wish:${wish.id}`)
    if (!entry) return []
    return [{
      id: `wish:${wish.id}`,
      type: 'wish',
      title: `兑换愿望 · ${entry.source.label}`,
      occurredAt: wish.redeemedAt,
      karmaPoints: entry.points,
      note: wish.note,
    }]
  })
  const merged = [...checkInItems, ...transactionItems, ...eventItems, ...wishItems]

  // 按发生时间倒序排列（最新的在最前）
  merged.sort(
    (a, b) =>
      new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
  )

  if (!dateKey) {
    return merged
  }

  // 按指定 localDateKey 过滤
  return merged.filter((item) => {
    const localDate = new Date(item.occurredAt)
    const year = localDate.getFullYear()
    const month = String(localDate.getMonth() + 1).padStart(2, '0')
    const day = String(localDate.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}` === dateKey
  })
}
