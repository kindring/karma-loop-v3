import { getLocalDateKey } from './date'
import type { ExtendedTimelineItem } from './recordManagement'
import type { CheckIn, EventRecord, KarmaEntry, TimedActivity, Transaction } from '../types/domain'

export function timelineDaySummary(
  dateKey: string,
  items: ExtendedTimelineItem[],
  transactions: Transaction[],
  eventRecords: EventRecord[],
  checkIns: CheckIn[],
  karmaEntries: KarmaEntry[],
  timedActivities: TimedActivity[],
) {
  const dayStart = new Date(`${dateKey}T00:00:00`)
  const dayEnd = new Date(dayStart)
  dayEnd.setDate(dayEnd.getDate() + 1)
  const transactionIds = new Set(transactions.map((item) => item.id))
  const eventIds = new Set(eventRecords.map((item) => item.id))
  const startTimerIds = new Set(timedActivities.filter((item) => item.habitId && item.rewardTiming === 'start').map((item) => item.id))
  const countedStartTimers = new Set<string>()
  const expense = transactions.reduce((sum, item) => sum + (item.type === 'expense' && getLocalDateKey(item.occurredAt) === dateKey ? item.amount : 0), 0)
  const recordedMinutes = timedActivities.reduce((sum, item) => {
    if (!item.endedAt) return sum
    const overlap = Math.min(new Date(item.endedAt).getTime(), dayEnd.getTime()) -
      Math.max(new Date(item.startedAt).getTime(), dayStart.getTime())
    return sum + Math.max(0, overlap) / 60_000
  }, 0)
  const checkInPoints = checkIns.reduce((sum, item) => sum + (getLocalDateKey(item.occurredAt) === dateKey ? Math.max(0, item.karmaPoints) : 0), 0)
  const entryPoints = karmaEntries.reduce((sum, entry) => {
    if (entry.points <= 0 || getLocalDateKey(entry.occurredAt) !== dateKey) return sum
    const { type, recordId } = entry.source
    if (!recordId) return sum
    if (type === 'transaction' && transactionIds.has(recordId)) return sum + entry.points
    if (type === 'event' && eventIds.has(recordId)) return sum + entry.points
    if (type === 'check-in' && startTimerIds.has(recordId) && !countedStartTimers.has(recordId)) {
      countedStartTimers.add(recordId)
      return sum + entry.points
    }
    return sum
  }, 0)
  return { count: items.length, expense, recordedMinutes: Math.round(recordedMinutes), earnedKarma: checkInPoints + entryPoints }
}
