import assert from 'node:assert/strict'
import { test } from 'node:test'
import { timelineDaySummary } from './timelineDaySummary'
import type { ExtendedTimelineItem } from './recordManagement'
import type { CheckIn, EventRecord, KarmaEntry, TimedActivity, Transaction } from '../types/domain'

const at = (day: number, hour: number, minute = 0) => new Date(2026, 10, day, hour, minute).toISOString()
const transaction = (id: string, amount: number): Transaction => ({ id, type: 'expense', amount, currency: 'CNY', category: '餐饮', occurredAt: at(27, 10), tagIds: [] })
const entry = (id: string, points: number, type: KarmaEntry['source']['type'], recordId: string, occurredAt = at(27, 10)): KarmaEntry =>
  ({ id, points, source: { type, recordId, label: id }, detail: '', occurredAt })

test('daily summary clips overlapping timers and counts only positive earned rewards once', () => {
  const items: ExtendedTimelineItem[] = [{ id: 'group', type: 'check-in', title: '合并打卡', occurredAt: at(27, 10) }]
  const transactions = [transaction('a', 20), transaction('b', 35)]
  const events: EventRecord[] = [{ id: 'event', title: '读书', occurredAt: at(27, 12), tagIds: [] }]
  const checkIns: CheckIn[] = [
    { id: 'check-a', habitId: 'habit', occurredAt: at(27, 8), karmaPoints: 3, tagIds: [] },
    { id: 'check-b', habitId: 'habit', occurredAt: at(27, 9), karmaPoints: -2, tagIds: [] },
  ]
  const timers: TimedActivity[] = [
    { id: 'timer-start', title: '学习', habitId: 'habit', rewardTiming: 'start', startedAt: at(26, 23, 30), endedAt: at(27, 0, 30), tagIds: [] },
    { id: 'timer-two', title: '整理', startedAt: at(27, 0), endedAt: at(27, 1), tagIds: [] },
    { id: 'running', title: '未结束', startedAt: at(27, 2), tagIds: [] },
  ]
  const entries = [
    entry('expense-positive', 4, 'transaction', 'a'),
    entry('expense-negative', -5, 'transaction', 'b'),
    entry('event-positive', 2, 'event', 'event'),
    entry('start-reward', 7, 'check-in', 'timer-start', at(26, 23, 30)),
    entry('duplicate-start', 7, 'check-in', 'timer-start', at(26, 23, 30)),
    entry('check-in-entry', 3, 'check-in', 'check-a'),
  ]
  assert.deepEqual(timelineDaySummary('2026-11-27', items, transactions, events, checkIns, entries, timers), {
    count: 1, expense: 55, recordedMinutes: 90, earnedKarma: 9,
  })
  assert.equal(timelineDaySummary('2026-11-26', [], transactions, events, checkIns, entries, timers).earnedKarma, 7)
})
