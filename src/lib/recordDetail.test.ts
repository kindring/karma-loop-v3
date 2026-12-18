import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatRecordDuration, getRecordDetail, resolveRecordDetailSelection } from './recordDetail'
import { formatTimedActivityDetail } from './recordManagement'
import type { CheckIn, EventRecord, Habit, HabitPlan, Tag, TimedActivity, Transaction } from '../types/domain'

test('formats actual duration for a time ticket', () => {
  assert.equal(formatRecordDuration(30), '30分钟')
  assert.equal(formatRecordDuration(80), '1小时20分钟')
  assert.equal(formatRecordDuration(120), '2小时')
})

const transactions: Transaction[] = [{
  id: 'expense-1', type: 'expense', amount: 15.6, currency: 'CNY',
  category: '餐饮', subcategory: '咖啡', occurredAt: '2026-11-23T04:30:00.000Z',
  note: '完整备注', tagIds: ['tag-2', 'missing', 'tag-1'],
}]
const events: EventRecord[] = [{ id: 'event-1', title: '读书会', occurredAt: '2026-11-23T05:00:00.000Z', note: '事件说明', tagIds: [] }]
const tags: Tag[] = [
  { id: 'tag-1', name: '咖啡', color: '#123456', karmaPoints: 1 },
  { id: 'tag-2', name: '朋友', color: '#654321', karmaPoints: 2 },
]
const timer: TimedActivity = {
  id: 'timer-1', title: '读书会', eventRecordId: 'event-1',
  startedAt: '2026-11-22T15:30:00.000Z', endedAt: '2026-11-22T17:00:00.000Z',
  endReason: 'auto', tagIds: [],
}
const habits: Habit[] = [{ id: 'habit-1', name: '阅读', schedule: { period: 'day', interval: 1 }, target: { type: 'check-in-count', count: 3 }, karmaPoints: 2, allowMultipleCheckInsPerDay: true, tagIds: [] }]
const day = new Date(2026, 10, 23, 9).toISOString()
const previousDay = new Date(2026, 10, 22, 9).toISOString()
const checkIns: CheckIn[] = [
  { id: 'check-1', habitId: 'habit-1', occurredAt: day, karmaPoints: 2, tagIds: [] },
  { id: 'check-2', habitId: 'habit-1', occurredAt: day, karmaPoints: 2, tagIds: [], groupId: 'group-1' },
  { id: 'check-3', habitId: 'habit-1', occurredAt: day, karmaPoints: 2, tagIds: [] },
  { id: 'other', habitId: 'habit-2', occurredAt: day, karmaPoints: 2, tagIds: [] },
  { id: 'yesterday', habitId: 'habit-1', occurredAt: previousDay, karmaPoints: 2, tagIds: [] },
]
const detail = (kind: 'expense' | 'event' | 'habit' | 'timer', id: string, entries = checkIns, timers = [timer]) =>
  getRecordDetail({ kind, id }, transactions, events, entries, habits, tags, timers)

test('expense reads complete facts and tags in record order', () => {
  const value = detail('expense', 'expense-1')
  assert.equal(value?.kind, 'expense')
  if (value?.kind !== 'expense') return
  assert.equal(value.record.amount, 15.6)
  assert.equal(value.record.note, '完整备注')
  assert.equal(value.category, '餐饮／咖啡')
  assert.deepEqual(value.tags.map((tag) => tag.name), ['朋友', '咖啡'])
  assert.equal(detail('expense', 'missing'), null)
  assert.equal(getRecordDetail({ kind: 'expense', id: 'income' }, [{ ...transactions[0]!, id: 'income', type: 'income' }], events, [], habits, tags, []), null)
})

test('finished linked records resolve to one uncut timer card', () => {
  assert.deepEqual(resolveRecordDetailSelection({ kind: 'event', id: 'event-1' }, [timer]), { kind: 'timer', id: 'timer-1' })
  assert.deepEqual(resolveRecordDetailSelection({ kind: 'event', id: 'event-1' }, [{ ...timer, endedAt: undefined }]), { kind: 'event', id: 'event-1' })
  const value = detail('timer', 'timer-1')
  assert.equal(value?.kind, 'timer')
  if (value?.kind !== 'timer') return
  assert.equal(value.minutes, 90)
  assert.equal(value.note, '事件说明')
  assert.equal(value.record.startedAt, timer.startedAt)
  assert.match(formatTimedActivityDetail(value.record), /共 90 分钟 · 自动结束/)
  assert.equal(detail('timer', 'timer-1', checkIns, []), null)
  assert.equal(getRecordDetail({ kind: 'event', id: 'event-1' }, transactions, [], checkIns, habits, tags, [timer]), null)
})

test('timer detail reads linked habit check-in note and omits blank notes', () => {
  const habitTimer: TimedActivity = {
    ...timer,
    id: 'timer-habit-note',
    eventRecordId: undefined,
    checkInId: 'check-1',
  }
  const withNote = getRecordDetail(
    { kind: 'timer', id: 'timer-habit-note' },
    transactions,
    events,
    [{ ...checkIns[0]!, note: '晨间拉伸' }],
    habits,
    tags,
    [habitTimer],
  )
  assert.equal(withNote?.kind === 'timer' ? withNote.note : null, '晨间拉伸')

  const blankNote = getRecordDetail(
    { kind: 'timer', id: 'timer-1' },
    transactions,
    [{ ...events[0]!, note: '   ' }],
    checkIns,
    habits,
    tags,
    [timer],
  )
  assert.equal(blankNote?.kind === 'timer' ? blankNote.note : null, undefined)
})

test('habit card counts same habit on target local day including group members', () => {
  const value = detail('habit', 'check-2')
  assert.equal(value?.kind, 'habit')
  if (value?.kind !== 'habit') return
  assert.equal(value.habitName, '阅读')
  assert.equal(value.dayCount, 3)
  const afterUndo = detail('habit', 'check-2', checkIns.filter((item) => item.id !== 'check-1'))
  assert.equal(afterUndo?.kind === 'habit' ? afterUndo.dayCount : null, 2)
  const linked = { ...timer, id: 'habit-timer', eventRecordId: undefined, checkInId: 'check-2' }
  assert.deepEqual(resolveRecordDetailSelection({ kind: 'habit', id: 'check-2' }, [linked]), { kind: 'timer', id: 'habit-timer' })
})

test('habit ordinal follows its record time and only appears for configured repeat check-ins', () => {
  const reversed = [checkIns[2]!, checkIns[1]!, checkIns[0]!, ...checkIns.slice(3)]
  const read = (id: string, entries = reversed, configuredHabits = habits) =>
    getRecordDetail({ kind: 'habit', id }, transactions, events, entries, configuredHabits, tags, [])
  const ordinal = (id: string, entries = reversed, configuredHabits = habits) => {
    const value = read(id, entries, configuredHabits)
    return value?.kind === 'habit' ? value.ordinal : null
  }

  assert.equal(ordinal('check-1'), 1)
  assert.equal(ordinal('check-2'), 2)
  assert.equal(ordinal('check-3'), 3)
  assert.equal(ordinal('check-3', reversed.filter((item) => item.id !== 'check-2')), 2)
  assert.equal(ordinal('yesterday'), 1)
  assert.equal(ordinal('check-1', reversed, [{ ...habits[0]!, target: { type: 'completion-days', count: 1 } }]), null)
  assert.equal(ordinal('check-1', reversed, [{ ...habits[0]!, allowMultipleCheckInsPerDay: false }]), null)
  assert.equal(ordinal('check-1', reversed, []), null)

  const tied = [
    { ...checkIns[0]!, id: 'b' },
    { ...checkIns[0]!, id: 'a' },
  ]
  assert.equal(ordinal('b', tied), 2)
})

test('habit stamp marks only the check-in that reaches its period target', () => {
  const repeatHabit = { ...habits[0]!, target: { type: 'check-in-count' as const, count: 2 } }
  const entries = [checkIns[2]!, checkIns[1]!, checkIns[0]!, checkIns[4]!]
  const stamp = (id: string, records = entries) => {
    const value = getRecordDetail({ kind: 'habit', id }, transactions, events, records, [repeatHabit], tags, [])
    return value?.kind === 'habit' ? value.stamp : null
  }

  assert.equal(stamp('check-1'), 'postmark')
  assert.equal(stamp('check-2'), 'achievement')
  assert.equal(stamp('check-3'), 'postmark')
  assert.equal(stamp('check-2', entries.filter((item) => item.id !== 'check-1')), 'postmark')
  assert.equal(stamp('check-1', [checkIns[0]!]), 'postmark')

  const tied = [
    { ...checkIns[0]!, id: 'b' },
    { ...checkIns[0]!, id: 'a' },
    { ...checkIns[0]!, id: 'c' },
  ]
  assert.equal(stamp('a', tied), 'postmark')
  assert.equal(stamp('b', tied), 'achievement')
  assert.equal(stamp('c', tied), 'postmark')
})

test('habit stamp uses plan schedule and completion days, with a round fallback', () => {
  const completionHabit: Habit = {
    ...habits[0]!, target: { type: 'completion-days', count: 2 },
    allowMultipleCheckInsPerDay: false,
  }
  const plan: HabitPlan = { id: 'plan-1', name: '每日小事', schedule: { period: 'week', interval: 1 }, habits: [completionHabit] }
  const nextDay = { ...checkIns[0]!, id: 'next-day', occurredAt: new Date(2026, 10, 24, 9).toISOString() }
  const entries = [nextDay, checkIns[0]!, checkIns[1]!]
  const read = (id: string, configuredHabits = [completionHabit], plans: HabitPlan[] = []) =>
    getRecordDetail({ kind: 'habit', id }, transactions, events, entries, configuredHabits, tags, [], plans)
  const stamp = (id: string, configuredHabits = [completionHabit], plans: HabitPlan[] = []) => {
    const value = read(id, configuredHabits, plans)
    return value?.kind === 'habit' ? value.stamp : null
  }

  assert.equal(stamp('next-day'), 'complete')
  assert.equal(stamp('next-day', [completionHabit], [plan]), 'achievement')
  assert.equal(stamp('check-2', [completionHabit], [plan]), 'complete')
  assert.equal(stamp('next-day', []), 'complete')
})
