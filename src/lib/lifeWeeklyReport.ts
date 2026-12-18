import type {
  CheckIn, EventRecord, Habit, HabitPlan, KarmaEntry, Tag, TimedActivity, Transaction,
} from '../types/domain'
import { getLocalDateKey } from './date'
import { allocateCents, periodRange, summarizeExpenses, topCategories, withinRange } from './expensePeriod'
import { formatTransactionCategory, getTransactionCategoryPaths } from './transactionSubcategories'

export interface LifeWeeklyFacts {
  habitPlans: HabitPlan[]
  independentHabits: Habit[]
  checkIns: CheckIn[]
  timedActivities: TimedActivity[]
  transactions: Transaction[]
  eventRecords: EventRecord[]
  karmaEntries: KarmaEntry[]
  tags: Tag[]
}

const localDate = (key: string) => {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1)
}
const addDays = (key: string, count: number) => {
  const date = localDate(key)
  date.setDate(date.getDate() + count)
  return getLocalDateKey(date)
}
const validDay = (key: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(key) && getLocalDateKey(localDate(key)) === key
const validMonth = (key: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(key)

export function resolveLifeReportWeek(value: string | null, now: Date): string {
  const current = periodRange('week', now, { start: '', end: '' }).start
  if (!value || !validDay(value)) return current
  const selected = periodRange('week', localDate(value), { start: '', end: '' }).start
  return selected > current ? current : selected
}

export function resolveLifeReportMonth(value: string | null, now: Date): string {
  const current = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  if (!value || !validMonth(value)) return current
  return value > current ? current : value
}

export function isoWeekLabel(start: string) {
  const date = new Date(`${start}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + 3)
  const year = date.getUTCFullYear()
  const firstThursday = new Date(Date.UTC(year, 0, 4, 12))
  firstThursday.setUTCDate(firstThursday.getUTCDate() + 3 - ((firstThursday.getUTCDay() + 6) % 7))
  const week = 1 + Math.round((date.getTime() - firstThursday.getTime()) / 604_800_000)
  return { year, week }
}

export interface LifeWeeklyReport {
  start: string
  end: string
  days: Array<{ date: string; records: number; timedMinutes: number }>
  activeDays: number
  recordCount: number
  habits: Array<{ id: string; name: string; hasDefinition: boolean; iconId?: Habit['iconId']; dailyCounts: number[]; count: number; activeDays: number; timedMinutes: number; goal?: { progress: number; target: number; unit: '天' | '次' } }>
  checkInCount: number
  timedMinutes: number
  activities: Array<{ id: string; title: string; minutes: number }>
  activityComposition: Array<{ title: string; milliseconds: number; minutes: number }>
  expenseCents: number
  expenseCount: number
  categories: Array<{ category: string; cents: number; percent: number }>
  categoryRecords: Record<string, Array<{ id: string; cents: number; occurredAt: string }>>
  themes: Array<{ id: string; name: string; color: string; count: number }>
  moments: Array<{ kind: 'expense' | 'event' | 'habit' | 'timer'; id: string; title: string; note?: string; occurredAt: string; source: string }>
  karma: { earned: number; spent: number; net: number; redemptions: Array<{ id: string; label: string; points: number }> }
}

export type LifePeriodReport = LifeWeeklyReport

interface PeriodBuildConfig {
  mode: 'week' | 'month'
  start: string
  end: string
  nextStart: string
  dayCount: number
  isCurrent: boolean
  momentLimit: number
}

function buildLifePeriodReport(facts: LifeWeeklyFacts, config: PeriodBuildConfig, now: Date): LifePeriodReport {
  const { mode, start, end, nextStart, dayCount, isCurrent, momentLimit } = config
  const cutoff = isCurrent ? now.getTime() : localDate(nextStart).getTime()
  const range = { start, end }
  const inPeriod = (time: string) => {
    const value = new Date(time).getTime()
    return Number.isFinite(value) && value < cutoff && withinRange(time, range)
  }
  const days = Array.from({ length: dayCount }, (_, index) => ({ date: addDays(start, index), records: 0, timedMinutes: 0 }))
  const dayMap = new Map(days.map((day) => [day.date, day]))
  const countRecord = (time: string) => {
    if (!inPeriod(time)) return
    const day = dayMap.get(getLocalDateKey(time))
    if (day) day.records += 1
  }
  const checkIns = facts.checkIns.filter((item) => inPeriod(item.occurredAt))
  const transactions = facts.transactions.filter((item) => inPeriod(item.occurredAt))
  const events = facts.eventRecords.filter((item) => inPeriod(item.occurredAt))
  checkIns.forEach((item) => countRecord(item.occurredAt))
  transactions.forEach((item) => countRecord(item.occurredAt))
  events.forEach((item) => countRecord(item.occurredAt))

  const timerMsByDay = new Map(days.map((day) => [day.date, 0]))
  const timerMsByHabit = new Map<string, number>()
  const activityMs = new Map<string, { title: string; ms: number }>()
  const seenTimers = new Set<string>()
  const periodStartMs = localDate(start).getTime()
  const periodEndMs = localDate(nextStart).getTime()
  for (const timer of facts.timedActivities) {
    if (seenTimers.has(timer.id) || !timer.endedAt) continue
    seenTimers.add(timer.id)
    const begun = new Date(timer.startedAt).getTime()
    const ended = new Date(timer.endedAt).getTime()
    if (!Number.isFinite(begun) || !Number.isFinite(ended) || ended <= begun) continue
    if (!timer.checkInId && !timer.eventRecordId) countRecord(timer.endedAt)
    const from = Math.max(begun, periodStartMs)
    const to = Math.min(ended, periodEndMs, cutoff)
    if (to <= from) continue
    const portion = to - from
    if (timer.habitId) timerMsByHabit.set(timer.habitId, (timerMsByHabit.get(timer.habitId) ?? 0) + portion)
    const activity = activityMs.get(timer.id)
    activityMs.set(timer.id, { title: timer.title, ms: (activity?.ms ?? 0) + portion })
    for (const day of days) {
      const dayStart = localDate(day.date).getTime()
      const dayEnd = localDate(addDays(day.date, 1)).getTime()
      const ms = Math.max(0, Math.min(to, dayEnd) - Math.max(from, dayStart))
      if (ms) timerMsByDay.set(day.date, (timerMsByDay.get(day.date) ?? 0) + ms)
    }
  }
  days.forEach((day) => { day.timedMinutes = Math.round((timerMsByDay.get(day.date) ?? 0) / 60_000) })
  const habitDefinitions = new Map<string, { habit: Habit; period: 'day' | 'week' | 'month' }>()
  for (const habit of facts.independentHabits) habitDefinitions.set(habit.id, { habit, period: habit.schedule.period })
  for (const plan of facts.habitPlans) for (const habit of plan.habits)
    habitDefinitions.set(habit.id, { habit, period: (plan.schedule ?? habit.schedule).period })
  const habitIds = [...new Set(checkIns.map((item) => item.habitId))]
  const habits = habitIds.map((id) => {
    const matching = checkIns.filter((item) => item.habitId === id)
    const activeDays = new Set(matching.map((item) => getLocalDateKey(item.occurredAt))).size
    const dailyCounts = days.map((day) => matching.filter((item) => getLocalDateKey(item.occurredAt) === day.date).length)
    const definition = habitDefinitions.get(id)
    const target = definition?.habit.target
    const goal = isCurrent && definition?.period === mode && target && target.count > 0
      ? { progress: target.type === 'completion-days' ? activeDays : matching.length,
          target: target.count, unit: (target.type === 'completion-days' ? '天' : '次') as '天' | '次' }
      : undefined
    return { id, name: definition?.habit.name ?? '已删除习惯', hasDefinition: Boolean(definition), iconId: definition?.habit.iconId, dailyCounts, count: matching.length, activeDays,
      timedMinutes: Math.round((timerMsByHabit.get(id) ?? 0) / 60_000), ...(goal ? { goal } : {}) }
  })
  const expenses = summarizeExpenses(transactions, range, mode)
  const categoryRecords: LifePeriodReport['categoryRecords'] = {}
  for (const tx of transactions) {
    if (tx.type !== 'expense') continue
    const names = topCategories(getTransactionCategoryPaths(tx), tx.category)
    const parts = allocateCents(tx.amount, names, tx.categoryAllocation) ?? allocateCents(tx.amount, names)
    for (const [category, cents] of Object.entries(parts ?? {})) {
      if (cents <= 0) continue
      ;(categoryRecords[category] ??= []).push({ id: tx.id, cents, occurredAt: tx.occurredAt })
    }
  }
  for (const records of Object.values(categoryRecords))
    records.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || a.id.localeCompare(b.id))
  const tagById = new Map(facts.tags.map((tag) => [tag.id, tag]))
  const themeCounts = new Map<string, number>()
  const countTags = (ids: string[]) => {
    for (const id of new Set(ids)) if (tagById.has(id))
      themeCounts.set(id, (themeCounts.get(id) ?? 0) + 1)
  }
  for (const item of [...checkIns, ...transactions, ...events]) countTags(item.tagIds)
  const independentTimers = facts.timedActivities.filter((timer) =>
    timer.endedAt && inPeriod(timer.endedAt) && !timer.checkInId && !timer.eventRecordId)
  const uniqueIndependentTimers = [...new Map(independentTimers.map((item) => [item.id, item])).values()]
  for (const timer of uniqueIndependentTimers) countTags(timer.tagIds)
  const themes = [...themeCounts].map(([id, count]) => {
    const tag = tagById.get(id)!
    return { id, name: tag.name, color: tag.color, count }
  }).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN') || a.id.localeCompare(b.id))
  const momentCandidates: LifePeriodReport['moments'] = [
    ...events.filter((item) => item.title.trim()).map((item) => ({ kind: 'event' as const, id: item.id, title: item.title, ...(item.note?.trim() ? { note: item.note } : {}), occurredAt: item.occurredAt, source: '事件' })),
    ...transactions.filter((item) => item.type === 'expense' && item.note?.trim()).map((item) => ({ kind: 'expense' as const, id: item.id, title: '消费', note: item.note!, occurredAt: item.occurredAt, source: `消费 · ${formatTransactionCategory(item)}` })),
    ...checkIns.filter((item) => item.note?.trim()).map((item) => ({ kind: 'habit' as const, id: item.id, title: habitDefinitions.get(item.habitId)?.habit.name ?? '已删除习惯', note: item.note!, occurredAt: item.occurredAt, source: '习惯' })),
    ...uniqueIndependentTimers.filter((item) => item.title.trim()).map((item) => ({ kind: 'timer' as const, id: item.id, title: item.title, occurredAt: item.endedAt!, source: '计时' })),
  ].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id))
  const selectedDays = new Set<string>()
  const moments = momentCandidates.filter((item) => {
    const day = getLocalDateKey(item.occurredAt)
    if (selectedDays.has(day) || selectedDays.size >= momentLimit) return false
    selectedDays.add(day)
    return true
  })
  if (moments.length < momentLimit) {
    const selectedIds = new Set(moments.map((item) => `${item.kind}:${item.id}`))
    for (const item of momentCandidates) {
      if (moments.length >= momentLimit) break
      if (!selectedIds.has(`${item.kind}:${item.id}`)) moments.push(item)
    }
  }
  moments.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id))
  const karmaPoints = [
    ...checkIns.map((item) => item.karmaPoints),
    ...facts.karmaEntries.filter((item) => inPeriod(item.occurredAt)).map((item) => item.points),
  ]
  const earned = karmaPoints.reduce((sum, points) => sum + Math.max(0, points), 0)
  const spent = karmaPoints.reduce((sum, points) => sum + Math.max(0, -points), 0)
  const composition = new Map<string, number>()
  for (const activity of activityMs.values())
    composition.set(activity.title, (composition.get(activity.title) ?? 0) + activity.ms)
  return {
    start, end, days,
    activeDays: days.filter((day) => day.records > 0).length,
    recordCount: days.reduce((sum, day) => sum + day.records, 0),
    habits, checkInCount: checkIns.length,
    timedMinutes: days.reduce((sum, day) => sum + day.timedMinutes, 0),
    activities: [...activityMs]
      .sort(([idA, a], [idB, b]) => b.ms - a.ms || a.title.localeCompare(b.title, 'zh-CN') || idA.localeCompare(idB))
      .map(([id, item]) => ({ id, title: item.title, minutes: Math.round(item.ms / 60_000) })),
    activityComposition: [...composition].sort(([nameA, msA], [nameB, msB]) => msB - msA || nameA.localeCompare(nameB, 'zh-CN'))
      .map(([title, milliseconds]) => ({ title, milliseconds, minutes: Math.round(milliseconds / 60_000) })),
    expenseCents: expenses.cents, expenseCount: expenses.count,
    categories: expenses.categories.map((item) => ({ category: item.category, cents: item.cents,
      percent: expenses.cents ? Math.round(item.cents * 1000 / expenses.cents) / 10 : 0 })),
    categoryRecords, themes, moments,
    karma: { earned, spent, net: earned - spent,
      redemptions: facts.karmaEntries.filter((item) => inPeriod(item.occurredAt) && item.source.type === 'shop')
        .map((item) => ({ id: item.id, label: item.source.label, points: Math.abs(item.points) })) },
  }
}

export function buildLifeWeeklyReport(facts: LifeWeeklyFacts, weekStart: string, now: Date): LifeWeeklyReport {
  const start = resolveLifeReportWeek(weekStart, now)
  const currentStart = periodRange('week', now, { start: '', end: '' }).start
  return buildLifePeriodReport(facts, {
    mode: 'week',
    start,
    end: addDays(start, 6),
    nextStart: addDays(start, 7),
    dayCount: 7,
    isCurrent: start === currentStart,
    momentLimit: 5,
  }, now)
}

export function buildLifeMonthlyReport(facts: LifeWeeklyFacts, monthKey: string, now: Date): LifePeriodReport {
  const resolved = resolveLifeReportMonth(monthKey, now)
  const currentMonth = resolveLifeReportMonth(null, now)
  const [year, month] = resolved.split('-').map(Number)
  const safeYear = year ?? now.getFullYear()
  const safeMonth = month ?? (now.getMonth() + 1)
  const dayCount = new Date(safeYear, safeMonth, 0).getDate()
  const start = `${resolved}-01`
  const end = `${resolved}-${String(dayCount).padStart(2, '0')}`
  const nextStart = getLocalDateKey(new Date(safeYear, safeMonth, 1))
  return buildLifePeriodReport(facts, {
    mode: 'month',
    start,
    end,
    nextStart,
    dayCount,
    isCurrent: resolved === currentMonth,
    momentLimit: 8,
  }, now)
}
