import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { CheckIn, Habit, KarmaEntry, TimedActivity, Transaction } from '../types/domain'
import {
  buildLifeMonthlyReport,
  buildLifeWeeklyReport,
  isoWeekLabel,
  resolveLifeReportMonth,
  resolveLifeReportWeek,
  type LifeWeeklyFacts,
} from './lifeWeeklyReport'

const at = (day: number, hour = 12, minute = 0) => new Date(2026, 10, day, hour, minute).toISOString()
const base = (): LifeWeeklyFacts => ({ habitPlans: [], independentHabits: [], checkIns: [], timedActivities: [], transactions: [], eventRecords: [], karmaEntries: [], tags: [] })
const habit = (id: string): Habit => ({ id, name: id, schedule: { period: 'week', interval: 1 }, target: { type: 'check-in-count', count: 2 }, karmaPoints: 1, allowMultipleCheckInsPerDay: true, tagIds: [] })
const checkIn = (id: string, habitId: string, time: string, karmaPoints = 1): CheckIn => ({ id, habitId, occurredAt: time, karmaPoints, tagIds: [] })
const transaction = (id: string, amount: number, time: string, type: Transaction['type'] = 'expense'): Transaction => ({ id, type, amount, currency: 'CNY', category: 'A', occurredAt: time, tagIds: [] })

test('URL week is local Monday, ISO year follows the week, and future weeks fall back', () => {
  const now = new Date(2026, 10, 27, 12)
  assert.equal(resolveLifeReportWeek('2026-11-29', now), '2026-11-23')
  assert.equal(resolveLifeReportWeek('2026-11-30', now), '2026-11-23')
  assert.equal(resolveLifeReportWeek('bad', now), '2026-11-23')
  assert.deepEqual(isoWeekLabel('2025-12-29'), { year: 2026, week: 1 })
})

test('footprint, habit units, expense split, and Karma are derived once from current facts', () => {
  const facts = base()
  facts.independentHabits = [habit('A')]
  facts.checkIns = [checkIn('c1', 'A', at(23, 9), 0), checkIn('c2', 'A', at(24, 10), 1), checkIn('old', 'A', at(22), 5)]
  facts.transactions = [
    { ...transaction('split', 30, at(23)), categoryPaths: [{ category: 'A' }, { category: 'B' }], categoryAllocation: { mode: 'equal' } },
    transaction('a', 10, at(24)), transaction('income', 100, at(24), 'income'), transaction('future', 99, at(29)),
  ]
  facts.karmaEntries = [
    { id: 'start', points: 3, occurredAt: at(23), source: { type: 'check-in', recordId: 'timer', label: 'A' }, detail: '' },
    { id: 'shop', points: -2, occurredAt: at(24), source: { type: 'shop', recordId: 'wish:x', label: '小愿望' }, detail: '' },
  ] satisfies KarmaEntry[]
  const report = buildLifeWeeklyReport(facts, '2026-11-23', new Date(2026, 10, 27, 12))
  assert.equal(report.recordCount, 5)
  assert.equal(report.activeDays, 2)
  assert.equal(report.checkInCount, 2)
  assert.deepEqual(report.habits[0]?.goal, { progress: 2, target: 2, unit: '次' })
  assert.equal(report.expenseCents, 4000)
  assert.deepEqual(report.categories.map((item) => [item.category, item.cents]), [['A', 2500], ['B', 1500]])
  assert.deepEqual(report.karma, { earned: 4, spent: 2, net: 2, redemptions: [{ id: 'shop', label: '小愿望', points: 2 }] })
  assert.equal(buildLifeWeeklyReport(facts, '2026-11-16', new Date(2026, 10, 27)).habits[0]?.goal, undefined)
})

test('cross-week timer duration is split, linked check-in is not duplicated as a record', () => {
  const timer: TimedActivity = { id: 't', title: '夜读', habitId: 'A', startedAt: at(29, 23, 30), endedAt: at(30, 0, 30), checkInId: 'c', tagIds: [] }
  const facts = base()
  facts.independentHabits = [habit('A')]
  facts.checkIns = [checkIn('c', 'A', at(30, 0, 30))]
  facts.timedActivities = [timer, timer]
  const prior = buildLifeWeeklyReport(facts, '2026-11-23', new Date(2026, 11, 1))
  const next = buildLifeWeeklyReport(facts, '2026-11-30', new Date(2026, 11, 1))
  assert.equal(prior.timedMinutes, 30)
  assert.equal(next.timedMinutes, 30)
  assert.equal(prior.recordCount, 0)
  assert.equal(next.recordCount, 1)
  assert.equal(next.habits[0]?.timedMinutes, 30)
})

test('themes dedupe each fact and moments keep source text and stable chronology', () => {
  const facts = base()
  facts.tags = [
    { id: 'A', name: '阅读', color: '#123456', karmaPoints: 0 },
    { id: 'B', name: '散步', color: '#654321', karmaPoints: 0 },
  ]
  facts.eventRecords = [{ id: 'event', title: '看见晚霞', note: '河边的云', occurredAt: at(24), tagIds: ['A', 'A', 'B'] }]
  facts.transactions = [{ ...transaction('expense', 12, at(23)), note: '和朋友吃饭', tagIds: ['A'] }]
  facts.checkIns = [{ ...checkIn('check', 'habit', at(25)), note: '读完一章', tagIds: ['missing'] }]
  facts.timedActivities = [{ id: 'timer', title: '阅读', startedAt: at(24), endedAt: at(24, 13), eventRecordId: 'event', tagIds: ['A'] }]
  const report = buildLifeWeeklyReport(facts, '2026-11-23', new Date(2026, 10, 27))
  assert.deepEqual(report.themes.map(({ id, count }) => [id, count]), [['A', 2], ['B', 1]])
  assert.deepEqual(report.moments.map(({ kind, title, note, source }) => [kind, title, note, source]), [
    ['habit', '已删除习惯', '读完一章', '习惯'],
    ['event', '看见晚霞', '河边的云', '事件'],
    ['expense', '消费', '和朋友吃饭', '消费 · A'],
  ])
  assert.deepEqual(report.categoryRecords.A?.map(({ id, cents }) => [id, cents]), [['expense', 1200]])
})

test('moments cover eligible days before filling extra recent records', () => {
  const facts = base()
  facts.eventRecords = [
    { id: 'monday', title: '周一散步', occurredAt: at(23, 8), tagIds: [] },
    { id: 'thursday', title: '周四阅读', occurredAt: at(26, 9), tagIds: [] },
    ...Array.from({ length: 5 }, (_, index) => ({ id: `friday-${index}`, title: `周五事项 ${index}`, occurredAt: at(27, 8 + index), tagIds: [] })),
  ]
  const report = buildLifeWeeklyReport(facts, '2026-11-23', new Date(2026, 10, 27, 18))
  assert.deepEqual(report.moments.map((item) => item.id), ['friday-4', 'friday-3', 'friday-2', 'thursday', 'monday'])
  assert.equal(report.moments.length, 5)
})

test('V1.1 presentation uses actual daily check-ins, icon, and combined activity time', () => {
  const facts = base()
  facts.independentHabits = [{ ...habit('A'), iconId: 'star-gold' }]
  facts.checkIns = [checkIn('c1', 'A', at(24, 9)), checkIn('c2', 'A', at(24, 18)), checkIn('c3', 'A', at(26))]
  facts.timedActivities = [
    { id: 't1', title: '骑行', startedAt: at(23, 9), endedAt: at(23, 9, 20), tagIds: [] },
    { id: 't2', title: '骑行', startedAt: at(24, 9), endedAt: at(24, 9, 40), tagIds: [] },
    { id: 't3', title: '阅读', startedAt: at(25, 9), endedAt: at(25, 9, 40), tagIds: [] },
  ]
  const report = buildLifeWeeklyReport(facts, '2026-11-23', new Date(2026, 10, 27))
  assert.equal(report.habits[0]?.iconId, 'star-gold')
  assert.deepEqual(report.habits[0]?.dailyCounts, [0, 2, 0, 1, 0, 0, 0])
  assert.deepEqual(report.activityComposition.map(({ title, milliseconds }) => [title, milliseconds]), [
    ['骑行', 60 * 60_000], ['阅读', 40 * 60_000],
  ])
  assert.equal(report.timedMinutes, 100)
})

test('TV-RPE-001 & TV-RPE-002: monthly report resolves valid month, splits cross-month timers, shows monthly goal only for current month, and picks up to 8 cross-day moments', () => {
  const now = new Date(2024, 2, 15, 12) // 2024-03-15 (after leap Feb 2024)
  assert.equal(resolveLifeReportMonth('2024-02', now), '2024-02')
  assert.equal(resolveLifeReportMonth('2024-04', now), '2024-03')
  assert.equal(resolveLifeReportMonth('2024-13', now), '2024-03')
  assert.equal(resolveLifeReportMonth(null, now), '2024-03')

  const facts = base()
  facts.independentHabits = [
    { ...habit('M'), schedule: { period: 'month', interval: 1 }, target: { type: 'completion-days', count: 10 } },
  ]
  facts.checkIns = [
    checkIn('feb-c', 'M', new Date(2024, 1, 29, 10).toISOString()),
    checkIn('mar-c', 'M', new Date(2024, 2, 2, 10).toISOString()),
  ]
  facts.timedActivities = [
    {
      id: 'cross-month',
      title: '跨月阅读',
      habitId: 'M',
      startedAt: new Date(2024, 1, 29, 23, 30).toISOString(),
      endedAt: new Date(2024, 2, 1, 0, 30).toISOString(),
      checkInId: 'mar-c',
      tagIds: [],
    },
  ]
  // 10 different days of events in Feb 2024 -> monthly moments capped at 8 distinct days
  facts.eventRecords = Array.from({ length: 10 }, (_, index) => ({
    id: `feb-ev-${index + 1}`,
    title: `二月片段 ${index + 1}`,
    occurredAt: new Date(2024, 1, index + 1, 12).toISOString(),
    tagIds: [],
  }))

  const febReport = buildLifeMonthlyReport(facts, '2024-02', now)
  assert.equal(febReport.start, '2024-02-01')
  assert.equal(febReport.end, '2024-02-29')
  assert.equal(febReport.days.length, 29)
  assert.equal(febReport.timedMinutes, 30)
  assert.equal(febReport.habits[0]?.goal, undefined) // historical month hides goal
  assert.equal(febReport.moments.length, 8)

  const marReport = buildLifeMonthlyReport(facts, '2024-03', now)
  assert.equal(marReport.start, '2024-03-01')
  assert.equal(marReport.end, '2024-03-31')
  assert.equal(marReport.days.length, 31)
  assert.equal(marReport.timedMinutes, 30)
  assert.deepEqual(marReport.habits[0]?.goal, { progress: 1, target: 10, unit: '天' })
})
