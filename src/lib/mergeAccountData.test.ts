import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mergeAccountData } from './mergeAccountData'
import { emptyPersistentData } from './storage'
import type { Habit } from '../types/domain'

const event = (id: string, title = id) => ({
  id,
  title,
  occurredAt: '2026-11-06T00:00:00.000Z',
  tagIds: [],
})

test('weekly reflections merge by week and conflict only on the same changed week', () => {
  const base = emptyPersistentData()
  const local = { ...base, weeklyReflections: { '2026-11-23': '这一周的记忆' } }
  const remote = { ...base, weeklyReflections: { '2026-11-16': '上一周' } }
  assert.deepEqual(mergeAccountData(base, local, remote)?.weeklyReflections, {
    '2026-11-23': '这一周的记忆', '2026-11-16': '上一周',
  })
  assert.equal(mergeAccountData(base, local, { ...base, weeklyReflections: { '2026-11-23': '另一段文字' } }), null)
})

test('concurrent affordable shop redemptions conflict when combined balance is insufficient', () => {
  const earned = { id: 'earned', points: 10, source: { type: 'manual' as const, label: '测试' }, detail: '', occurredAt: '2026-11-20T00:00:00.000Z' }
  const base = { ...emptyPersistentData(), karmaEntries: [earned] }
  const spent = (id: string) => ({ id, points: -8, source: { type: 'shop' as const, recordId: id, label: id }, detail: '', occurredAt: '2026-11-20T01:00:00.000Z' })
  const local = { ...base, karmaEntries: [earned, spent('wish:local')] }
  const remote = { ...base, karmaEntries: [earned, spent('wish:remote')] }
  assert.equal(mergeAccountData(base, local, remote), null)
})

test('independent additions merge without duplicate IDs', () => {
  const base = emptyPersistentData()
  const local = { ...base, eventRecords: [event('local')] }
  const remote = { ...base, eventRecords: [event('remote')] }
  const merged = mergeAccountData(base, local, remote)
  assert.deepEqual(
    merged?.eventRecords.map((item) => item.id),
    ['local', 'remote'],
  )
})

test('deletion survives an unrelated edit', () => {
  const base = {
    ...emptyPersistentData(),
    eventRecords: [event('deleted'), event('edited')],
  }
  const local = { ...base, eventRecords: [event('edited')] }
  const remote = {
    ...base,
    eventRecords: [event('deleted'), event('edited', 'changed')],
  }
  assert.deepEqual(mergeAccountData(base, local, remote)?.eventRecords, [
    event('edited', 'changed'),
  ])
})

test('different edits and deletion versus edit stop automatic upload', () => {
  const base = { ...emptyPersistentData(), eventRecords: [event('same')] }
  assert.equal(
    mergeAccountData(
      base,
      { ...base, eventRecords: [event('same', 'local')] },
      { ...base, eventRecords: [event('same', 'remote')] },
    ),
    null,
  )
  assert.equal(
    mergeAccountData(
      base,
      { ...base, eventRecords: [] },
      { ...base, eventRecords: [event('same', 'remote')] },
    ),
    null,
  )
})

test('different current plans retain local preference without blocking sync', () => {
  const base = emptyPersistentData()
  const merged = mergeAccountData(
    base,
    { ...base, activePlanId: 'a' },
    { ...base, activePlanId: 'b' },
  )
  assert.equal(merged?.activePlanId, 'a')
})

test('theme merges with unrelated edits and retains local choice on two different choices', () => {
  const base = emptyPersistentData()
  const local = { ...base, themeId: 'sunset-pine' as const }
  const remote = { ...base, eventRecords: [event('remote')] }
  const merged = mergeAccountData(base, local, remote)
  assert.equal(merged?.themeId, 'sunset-pine')
  assert.deepEqual(merged?.eventRecords, [event('remote')])
  const bothChanged = mergeAccountData(base, local, { ...base, themeId: 'mist-blue' })
  assert.equal(bothChanged?.themeId, 'sunset-pine')
})

test('independent habit and plan cycle merge without losing either', () => {
  const habit: Habit = {
    id: 'habit-1', name: '喝水', schedule: { period: 'day', interval: 1 },
    target: { type: 'check-in-count', count: 8 }, karmaPoints: 1,
    allowMultipleCheckInsPerDay: true, tagIds: [],
  }
  const base = {
    ...emptyPersistentData(),
    habitPlans: [{ id: 'plan-1', name: '计划', schedule: { period: 'week' as const, interval: 1 }, habits: [] }],
    activePlanId: 'plan-1',
  }
  const local = { ...base, independentHabits: [habit] }
  const remote = { ...base, habitPlans: [{ ...base.habitPlans[0]!, schedule: { period: 'month' as const, interval: 1 } }] }
  const merged = mergeAccountData(base, local, remote)
  assert.deepEqual(merged?.independentHabits, [habit])
  assert.equal(merged?.habitPlans[0]?.schedule?.period, 'month')
})

test('moving a habit to independent conflicts with a concurrent edit inside its old plan', () => {
  const habit: Habit = {
    id: 'habit-1', name: '跑步', schedule: { period: 'week', interval: 1 },
    target: { type: 'completion-days', count: 3 }, karmaPoints: 5,
    allowMultipleCheckInsPerDay: false, tagIds: [],
  }
  const plan = { id: 'plan-1', name: '计划', schedule: { period: 'week' as const, interval: 1 }, habits: [habit] }
  const base = { ...emptyPersistentData(), habitPlans: [plan], activePlanId: plan.id }
  const local = { ...base, habitPlans: [{ ...plan, habits: [] }], independentHabits: [habit] }
  const remote = { ...base, habitPlans: [{ ...plan, habits: [{ ...habit, name: '晨跑' }] }] }
  assert.equal(mergeAccountData(base, local, remote), null)
})

test('same timed habit finished on both local and remote auto-merges with server settlement', () => {
  const activeTimer = {
    id: 'timer-read-1',
    title: '阅读',
    habitId: 'habit-read',
    startedAt: '2026-12-16T15:30:00.000Z',
    tagIds: ['tag-1'],
    rewardTiming: 'end' as const,
    rewardPoints: 5,
  }
  const base = {
    ...emptyPersistentData(),
    timedActivities: [activeTimer],
  }
  const local = {
    ...base,
    timedActivities: [
      {
        ...activeTimer,
        endedAt: '2026-12-16T16:00:00.120Z',
        endReason: 'manual' as const,
        checkInId: 'timed-check-in-timer-read-1',
      },
    ],
    checkIns: [
      {
        id: 'timed-check-in-timer-read-1',
        habitId: 'habit-read',
        occurredAt: '2026-12-16T16:00:00.120Z',
        karmaPoints: 5,
        tagIds: ['tag-1'],
      },
    ],
  }
  const remote = {
    ...base,
    timedActivities: [
      {
        ...activeTimer,
        endedAt: '2026-12-16T16:00:01.450Z',
        endReason: 'manual' as const,
        checkInId: 'timed-check-in-timer-read-1',
      },
    ],
    checkIns: [
      {
        id: 'timed-check-in-timer-read-1',
        habitId: 'habit-read',
        occurredAt: '2026-12-16T16:00:01.450Z',
        karmaPoints: 5,
        tagIds: ['tag-1'],
      },
    ],
  }

  const merged = mergeAccountData(base, local, remote)
  assert.ok(merged, 'same timed habit settlement should auto-merge without conflict')
  assert.equal(merged.timedActivities?.length, 1)
  assert.equal(merged.timedActivities?.[0]?.endedAt, '2026-12-16T16:00:01.450Z')
  assert.equal(merged.checkIns.length, 1)
  assert.equal(merged.checkIns[0]?.occurredAt, '2026-12-16T16:00:01.450Z')
})

test('same timed event finished on both local and remote auto-merges event and karma records', () => {
  const activeTimer = {
    id: 'timer-evt-1',
    title: '写代码',
    startedAt: '2026-12-16T14:00:00.000Z',
    tagIds: ['tag-work'],
  }
  const base = {
    ...emptyPersistentData(),
    timedActivities: [activeTimer],
  }
  const local = {
    ...base,
    timedActivities: [
      {
        ...activeTimer,
        endedAt: '2026-12-16T14:30:00.000Z',
        endReason: 'auto' as const,
        eventRecordId: 'timed-event-timer-evt-1',
      },
    ],
    eventRecords: [
      {
        id: 'timed-event-timer-evt-1',
        title: '写代码',
        occurredAt: '2026-12-16T14:30:00.000Z',
        tagIds: ['tag-work'],
      },
    ],
    karmaEntries: [
      {
        id: 'timed-karma-timer-evt-1',
        points: 3,
        source: { type: 'event' as const, recordId: 'timed-event-timer-evt-1', label: '写代码' },
        detail: '生活事件：写代码',
        occurredAt: '2026-12-16T14:30:00.000Z',
      },
    ],
  }
  const remote = {
    ...base,
    timedActivities: [
      {
        ...activeTimer,
        endedAt: '2026-12-16T14:30:02.000Z',
        endReason: 'manual' as const,
        eventRecordId: 'timed-event-timer-evt-1',
      },
    ],
    eventRecords: [
      {
        id: 'timed-event-timer-evt-1',
        title: '写代码',
        occurredAt: '2026-12-16T14:30:02.000Z',
        tagIds: ['tag-work'],
      },
    ],
    karmaEntries: [
      {
        id: 'timed-karma-timer-evt-1',
        points: 3,
        source: { type: 'event' as const, recordId: 'timed-event-timer-evt-1', label: '写代码' },
        detail: '生活事件：写代码',
        occurredAt: '2026-12-16T14:30:02.000Z',
      },
    ],
  }

  const merged = mergeAccountData(base, local, remote)
  assert.ok(merged, 'same timed event settlement should auto-merge without conflict')
  assert.equal(merged.eventRecords.length, 1)
  assert.equal(merged.eventRecords[0]?.occurredAt, '2026-12-16T14:30:02.000Z')
  assert.equal(merged.karmaEntries.length, 1)
  assert.equal(merged.karmaEntries[0]?.occurredAt, '2026-12-16T14:30:02.000Z')
})

test('mergeAccountData preserves transactionBaseKarma, tagGroups, and expenseCategories', () => {
  const base = {
    ...emptyPersistentData(),
    transactionBaseKarma: 2,
    tagGroups: [{ id: 'g-1', name: '生活', order: 0 }],
    expenseCategories: ['餐饮', '交通'],
  }
  const local = { ...base, eventRecords: [event('l1')] }
  const remote = { ...base, eventRecords: [event('r1')] }
  const merged = mergeAccountData(base, local, remote)
  assert.ok(merged)
  assert.equal(merged.transactionBaseKarma, 2)
  assert.deepEqual(merged.tagGroups, [{ id: 'g-1', name: '生活', order: 0 }])
  assert.deepEqual(merged.expenseCategories, ['餐饮', '交通'])
})
