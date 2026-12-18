import type { CheckIn, EventRecord, Habit, HabitPlan, Tag, TimedActivity, Transaction } from '../types/domain'
import { getLocalDateKey } from './date'
import { calculateHabitProgress } from './habitProgress'
import { formatTransactionCategory } from './transactionSubcategories'

export type RecordDetailSelection = { kind: 'expense' | 'event' | 'habit' | 'timer'; id: string }

const pauseClockFormatter = new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

function formatPauseSpan(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds))
  if (safe < 60) return `${safe} 秒`
  const mins = Math.floor(safe / 60)
  const rem = safe % 60
  return rem === 0 ? `${mins} 分钟` : `${mins} 分 ${rem} 秒`
}

export function getTimerPauseSummary(
  timer: Pick<TimedActivity, 'startedAt' | 'endedAt' | 'pausedAt' | 'pauses'>,
  referenceDate: Date = new Date(),
) {
  const startMs = new Date(timer.startedAt).getTime()
  const endMs = timer.endedAt
    ? new Date(timer.endedAt).getTime()
    : referenceDate.getTime()
  const totalSeconds =
    Number.isFinite(startMs) && Number.isFinite(endMs)
      ? Math.max(0, Math.round((endMs - startMs) / 1000))
      : 0
  const pauses = timer.pauses ?? []
  let pausedMs = 0
  const pauseLabels: string[] = []
  for (const p of pauses) {
    const pStart = new Date(p.pausedAt).getTime()
    if (!Number.isFinite(pStart)) continue
    const pEnd = p.resumedAt ? new Date(p.resumedAt).getTime() : endMs
    const spanMs = Number.isFinite(pEnd) && pEnd > pStart ? pEnd - pStart : 0
    pausedMs += spanMs
    const at = pauseClockFormatter.format(new Date(pStart))
    pauseLabels.push(`${at} 暂停 ${formatPauseSpan(spanMs / 1000)}`)
  }
  const pausedSeconds = Math.max(0, Math.round(pausedMs / 1000))
  const activeSeconds = Math.max(0, totalSeconds - pausedSeconds)
  return {
    totalSeconds,
    pausedSeconds,
    activeSeconds,
    pauseLabels,
  }
}

export function formatRecordDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const remaining = minutes % 60
  return `${hours ? `${hours}小时` : ''}${remaining || !hours ? `${remaining}分钟` : ''}`
}

export function resolveRecordDetailSelection(
  selection: RecordDetailSelection,
  timedActivities: TimedActivity[],
): RecordDetailSelection {
  if (selection.kind === 'event' || selection.kind === 'habit') {
    const timer = timedActivities.find((item) => item.endedAt && (
      selection.kind === 'event' ? item.eventRecordId === selection.id : item.checkInId === selection.id
    ))
    if (timer) return { kind: 'timer', id: timer.id }
  }
  return selection
}

export function getRecordDetail(
  selection: RecordDetailSelection,
  transactions: Transaction[],
  eventRecords: EventRecord[],
  checkIns: CheckIn[],
  habits: Habit[],
  tags: Tag[],
  timedActivities: TimedActivity[],
  habitPlans: HabitPlan[] = [],
) {
  const tagById = new Map(tags.map((tag) => [tag.id, tag]))
  const recordTags = (ids: string[]) => ids.flatMap((id) => {
    const tag = tagById.get(id)
    return tag ? [tag] : []
  })

  if (selection.kind === 'expense') {
    const record = transactions.find((item) => item.id === selection.id && item.type === 'expense')
    return record ? { kind: 'expense' as const, record, category: formatTransactionCategory(record), tags: recordTags(record.tagIds) } : null
  }
  if (selection.kind === 'event') {
    const record = eventRecords.find((item) => item.id === selection.id)
    return record ? { kind: 'event' as const, record, tags: recordTags(record.tagIds) } : null
  }
  if (selection.kind === 'habit') {
    const record = checkIns.find((item) => item.id === selection.id)
    if (!record) return null
    const day = getLocalDateKey(record.occurredAt)
    const dayEntries = checkIns.filter((item) => item.habitId === record.habitId && getLocalDateKey(item.occurredAt) === day)
    const habit = habits.find((item) => item.id === record.habitId)
    const orderedEntries = checkIns.filter((item) => item.habitId === record.habitId)
      .sort((a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime() || a.id.localeCompare(b.id))
    const recordIndex = orderedEntries.findIndex((item) => item.id === record.id)
    const ordinal = habit?.target.type === 'check-in-count' && habit.allowMultipleCheckInsPerDay
      ? orderedEntries.slice(0, recordIndex + 1).filter((item) => getLocalDateKey(item.occurredAt) === day).length
      : null
    let stamp: 'complete' | 'postmark' | 'achievement' = 'complete'
    if (habit) {
      const schedule = habitPlans.find((plan) => plan.habits.some((item) => item.id === habit.id))?.schedule ?? habit.schedule
      const before = calculateHabitProgress(habit, orderedEntries.slice(0, recordIndex), new Date(record.occurredAt), schedule).periodProgress
      const after = calculateHabitProgress(habit, orderedEntries.slice(0, recordIndex + 1), new Date(record.occurredAt), schedule).periodProgress
      if (habit.target.count > 0 && before < habit.target.count && after >= habit.target.count) stamp = 'achievement'
      else if (habit.target.type === 'check-in-count' && habit.allowMultipleCheckInsPerDay) stamp = 'postmark'
    }
    return { kind: 'habit' as const, record, habitName: habit?.name ?? '习惯打卡', dayCount: dayEntries.length, ordinal, stamp, tags: recordTags(record.tagIds) }
  }
  const record = timedActivities.find((item) => item.id === selection.id && item.endedAt)
  if (!record) return null
  const pauseSummary = getTimerPauseSummary(record)
  const minutes = Math.round(pauseSummary.totalSeconds / 60)
  const rawNote = record.eventRecordId
    ? eventRecords.find((item) => item.id === record.eventRecordId)?.note
    : record.checkInId
      ? checkIns.find((item) => item.id === record.checkInId)?.note
      : undefined
  const note = rawNote?.trim() ? rawNote : undefined
  return {
    kind: 'timer' as const,
    record,
    minutes,
    totalSeconds: pauseSummary.totalSeconds,
    pausedSeconds: pauseSummary.pausedSeconds,
    pauseLabels: pauseSummary.pauseLabels,
    note,
    tags: recordTags(record.tagIds),
  }
}
