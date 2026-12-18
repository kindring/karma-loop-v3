import assert from 'node:assert/strict'
import { test } from 'node:test'
import { usePrototypeStore, selectKarmaTotal } from './usePrototypeStore'
import type { Habit } from '../types/domain'
import { emptyPersistentData, type PersistentData } from '../lib/storage'
import { getAccountSyncSnapshot, startAccount, stopAccount, subscribeAccountSync } from '../lib/accountSync'

const habit: Habit = {
  id: 'timed-habit-test',
  name: '运动',
  schedule: { period: 'day', interval: 1 },
  target: { type: 'check-in-count', count: 1 },
  karmaPoints: 5,
  allowMultipleCheckInsPerDay: false,
  tagIds: [],
  timed: true,
  rewardTiming: 'start',
}

function reset() {
  usePrototypeStore.setState({
    habitPlans: [{ id: 'timed-plan-test', name: '测试', habits: [habit] }],
    checkIns: [],
    timedActivities: [],
    eventRecords: [],
    karmaEntries: [],
    tags: [{ id: 'event-tag-test', name: '专注', color: '#123456', karmaPoints: 3 }],
    baseTodayCounts: {},
    baseKarmaTotal: 0,
    baseTodayKarma: 0,
  })
}

test('start reward, postponement, completion, and undo settle once', () => {
  reset()
  const start = new Date('2026-11-11T10:00:00.000Z')
  assert.equal(usePrototypeStore.getState().startHabitTimer(habit.id, undefined, start), true)
  let state = usePrototypeStore.getState()
  const id = state.timedActivities[0]!.id
  assert.equal(state.checkIns.length, 0)
  assert.equal(selectKarmaTotal(state), 5)

  state.postponeTimedActivity(id, 30, new Date('2026-11-11T10:10:00.000Z'))
  state = usePrototypeStore.getState()
  assert.equal(state.timedActivities[0]?.autoEndAt, '2026-11-11T10:40:00.000Z')

  state.finishTimedActivity(id, new Date('2026-11-11T10:20:00.000Z'))
  state = usePrototypeStore.getState()
  assert.equal(state.checkIns.length, 1)
  assert.equal(state.checkIns[0]?.karmaPoints, 0)
  assert.equal(state.timedActivities[0]?.endReason, 'manual')
  assert.equal(selectKarmaTotal(state), 5)

  state.undoCheckIn(state.checkIns[0]!.id)
  state = usePrototypeStore.getState()
  assert.equal(state.timedActivities.length, 0)
  assert.equal(state.checkIns.length, 0)
  assert.equal(selectKarmaTotal(state), 0)
})

test('cancel removes a running start reward without completing the habit', () => {
  reset()
  const start = new Date('2026-11-11T10:00:00.000Z')
  assert.equal(usePrototypeStore.getState().startHabitTimer(habit.id, undefined, start), true)
  const id = usePrototypeStore.getState().timedActivities[0]!.id
  usePrototypeStore.getState().cancelTimedActivity(id, new Date('2026-11-11T10:05:00.000Z'))
  const state = usePrototypeStore.getState()
  assert.equal(state.timedActivities.length, 0)
  assert.equal(state.checkIns.length, 0)
  assert.equal(selectKarmaTotal(state), 0)
})

test('overdue independent timer ends at its deadline and preserves event tag karma', () => {
  reset()
  const start = new Date('2026-11-11T10:00:00.000Z')
  assert.equal(usePrototypeStore.getState().startEventTimer('阅读', ['event-tag-test'], undefined, start), true)
  usePrototypeStore.getState().reconcileTimedActivities(new Date('2026-11-11T11:00:00.000Z'))
  let state = usePrototypeStore.getState()
  assert.equal(state.timedActivities[0]?.endedAt, '2026-11-11T10:30:00.000Z')
  assert.equal(state.timedActivities[0]?.endReason, 'auto')
  assert.equal(state.eventRecords.length, 1)
  assert.equal(selectKarmaTotal(state), 3)
  state.reconcileTimedActivities(new Date('2026-11-11T11:01:00.000Z'))
  assert.equal(usePrototypeStore.getState().eventRecords.length, 1)

  state = usePrototypeStore.getState()
  state.deleteEventRecord(state.eventRecords[0]!.id)
  state = usePrototypeStore.getState()
  assert.equal(state.timedActivities.length, 0)
  assert.equal(state.eventRecords.length, 0)
  assert.equal(selectKarmaTotal(state), 0)
})

test('manual independent timer stays running until finished or cancelled', () => {
  reset()
  const start = new Date('2026-11-11T10:00:00.000Z')
  assert.equal(usePrototypeStore.getState().startEventTimer('阅读', ['event-tag-test'], null, start), true)
  let state = usePrototypeStore.getState()
  const id = state.timedActivities[0]!.id
  assert.equal(state.timedActivities[0]?.autoEndAt, undefined)
  state.reconcileTimedActivities(new Date('2026-11-11T12:00:00.000Z'))
  state = usePrototypeStore.getState()
  assert.equal(state.timedActivities[0]?.endedAt, undefined)
  state.finishTimedActivity(id, new Date('2026-11-11T12:10:00.000Z'))
  state = usePrototypeStore.getState()
  assert.equal(state.timedActivities[0]?.endedAt, '2026-11-11T12:10:00.000Z')
  assert.equal(state.timedActivities[0]?.endReason, 'manual')
  assert.equal(state.eventRecords.length, 1)
  assert.equal(selectKarmaTotal(state), 3)

  reset()
  assert.equal(usePrototypeStore.getState().startEventTimer('写作', [], null, start), true)
  const cancelId = usePrototypeStore.getState().timedActivities[0]!.id
  usePrototypeStore.getState().cancelTimedActivity(cancelId, new Date('2026-11-11T12:00:00.000Z'))
  state = usePrototypeStore.getState()
  assert.equal(state.timedActivities.length, 0)
  assert.equal(state.eventRecords.length, 0)
})

test('postponing manual timer assigns a deadline without ending it', () => {
  reset()
  const start = new Date('2026-11-11T10:00:00.000Z')
  assert.equal(usePrototypeStore.getState().startEventTimer('写作', [], null, start), true)
  const id = usePrototypeStore.getState().timedActivities[0]!.id
  usePrototypeStore.getState().postponeTimedActivity(id, 10, new Date('2026-11-11T10:05:00.000Z'))
  const state = usePrototypeStore.getState()
  assert.equal(state.timedActivities[0]?.autoEndAt, '2026-11-11T10:15:00.000Z')
  assert.equal(state.timedActivities[0]?.endedAt, undefined)
})

test('starting habit and event timers sends running timestamps and reloads them', async () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const originalFetch = globalThis.fetch
  const values = new Map<string, string>()
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value) },
      removeItem: (key: string) => { values.delete(key) },
    },
  } })
  let revision = 0
  let server: PersistentData = emptyPersistentData()
  const sent: PersistentData[] = []
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { payload: PersistentData }
    sent.push(body.payload)
    server = body.payload
    revision += 1
    return Response.json({ code: 0, msg: 'ok', data: { revision } })
  }
  const waitSaved = () => new Promise<void>((resolve, reject) => {
    if (getAccountSyncSnapshot().status === 'saved') return resolve()
    const timeout = setTimeout(() => { unsubscribe(); reject(new Error('未同步')) }, 2000)
    const unsubscribe = subscribeAccountSync(() => {
      if (getAccountSyncSnapshot().status === 'saved') {
        clearTimeout(timeout); unsubscribe(); resolve()
      }
    })
  })
  try {
    startAccount('timer-start-test', 0, server)
    reset()
    const startedAt = new Date('2026-11-11T10:00:00.000Z')
    assert.equal(usePrototypeStore.getState().startHabitTimer(habit.id, undefined, startedAt), true)
    await waitSaved()
    assert.equal(sent[0]?.timedActivities?.[0]?.startedAt, startedAt.toISOString())
    assert.equal(sent[0]?.timedActivities?.[0]?.endedAt, undefined)

    assert.equal(usePrototypeStore.getState().startEventTimer('阅读', [], undefined, startedAt), true)
    await waitSaved()
    assert.equal(sent[1]?.timedActivities?.length, 2)
    assert.equal(sent[1]?.timedActivities?.[0]?.startedAt, startedAt.toISOString())

    stopAccount()
    const restored = startAccount('timer-start-test', revision, server)
    assert.equal(restored.timedActivities?.length, 2)
    assert.equal(restored.timedActivities?.[1]?.startedAt, startedAt.toISOString())
  } finally {
    stopAccount()
    globalThis.fetch = originalFetch
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow)
    else Reflect.deleteProperty(globalThis, 'window')
  }
})

test('updateTimedActivity updates, preserves, and clears notes for timed events and timed habits', () => {
  reset()
  const start = new Date('2026-11-11T10:00:00.000Z')
  assert.equal(usePrototypeStore.getState().startEventTimer('阅读', ['event-tag-test'], undefined, start), true)
  const eventTimerId = usePrototypeStore.getState().timedActivities[0]!.id
  usePrototypeStore.getState().finishTimedActivity(eventTimerId, new Date('2026-11-11T10:25:00.000Z'))

  assert.equal(
    usePrototypeStore.getState().updateTimedActivity(
      eventTimerId,
      '2026-11-11T09:50:00.000Z',
      '2026-11-11T10:25:00.000Z',
      '深度阅读',
      '读完第三章\n整理笔记',
    ),
    true,
  )
  let state = usePrototypeStore.getState()
  assert.equal(state.eventRecords[0]?.title, '深度阅读')
  assert.equal(state.eventRecords[0]?.note, '读完第三章\n整理笔记')
  assert.equal(selectKarmaTotal(state), 3)

  // Omitting note preserves existing note
  assert.equal(
    usePrototypeStore.getState().updateTimedActivity(
      eventTimerId,
      '2026-11-11T09:55:00.000Z',
      '2026-11-11T10:25:00.000Z',
      '深度阅读',
    ),
    true,
  )
  assert.equal(usePrototypeStore.getState().eventRecords[0]?.note, '读完第三章\n整理笔记')

  // Invalid time range rejects without mutating note
  assert.equal(
    usePrototypeStore.getState().updateTimedActivity(
      eventTimerId,
      '2026-11-11T10:30:00.000Z',
      '2026-11-11T10:25:00.000Z',
      '深度阅读',
      '不应写入',
    ),
    false,
  )
  assert.equal(usePrototypeStore.getState().eventRecords[0]?.note, '读完第三章\n整理笔记')

  // Whitespace note clears note
  assert.equal(
    usePrototypeStore.getState().updateTimedActivity(
      eventTimerId,
      '2026-11-11T09:55:00.000Z',
      '2026-11-11T10:25:00.000Z',
      '深度阅读',
      '   ',
    ),
    true,
  )
  assert.equal(usePrototypeStore.getState().eventRecords[0]?.note, undefined)

  // Timed habit check-in note edit & clear
  assert.equal(usePrototypeStore.getState().startHabitTimer(habit.id, undefined, start), true)
  const habitTimerId = usePrototypeStore.getState().timedActivities.find((item) => item.habitId === habit.id)!.id
  usePrototypeStore.getState().finishTimedActivity(habitTimerId, new Date('2026-11-11T10:20:00.000Z'))
  assert.equal(
    usePrototypeStore.getState().updateTimedActivity(
      habitTimerId,
      '2026-11-11T10:00:00.000Z',
      '2026-11-11T10:20:00.000Z',
      '运动',
      '慢跑 3 公里',
    ),
    true,
  )
  state = usePrototypeStore.getState()
  assert.equal(state.checkIns[0]?.note, '慢跑 3 公里')
  assert.equal(selectKarmaTotal(state), 8)

  assert.equal(
    usePrototypeStore.getState().updateTimedActivity(
      habitTimerId,
      '2026-11-11T10:00:00.000Z',
      '2026-11-11T10:20:00.000Z',
      '运动',
      '',
    ),
    true,
  )
  assert.equal(usePrototypeStore.getState().checkIns[0]?.note, undefined)
})

test('habit streak bonus applies to addCheckIn, startHabitTimer, and backfillTimedActivity and reverses cleanly on undo', () => {
  const now = new Date()
  const prevWeekDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7, 9)
  const prev2WeekDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 14, 9)

  const normalHabit: Habit = {
    id: 'streak-normal',
    name: '早睡',
    schedule: { period: 'week', interval: 1 },
    target: { type: 'completion-days', count: 1 },
    karmaPoints: 5,
    allowMultipleCheckInsPerDay: false,
    tagIds: [],
    streakBonusPerPeriod: 1,
    streakBonusCap: 5,
  }
  const timedStartHabit: Habit = {
    ...habit,
    id: 'streak-timed-start',
    schedule: { period: 'day', interval: 1 },
    target: { type: 'check-in-count', count: 1 },
    karmaPoints: 4,
    rewardTiming: 'start',
    streakBonusPerPeriod: 2,
    streakBonusCap: 5,
  }

  usePrototypeStore.setState({
    habitPlans: [{
      id: 'streak-plan',
      name: '周计划',
      schedule: { period: 'week', interval: 1 },
      habits: [normalHabit],
    }],
    independentHabits: [timedStartHabit],
    checkIns: [
      { id: 'prev-1', habitId: normalHabit.id, occurredAt: prevWeekDay.toISOString(), karmaPoints: 5, tagIds: [] },
      { id: 'prev-2', habitId: normalHabit.id, occurredAt: prev2WeekDay.toISOString(), karmaPoints: 5, tagIds: [] },
      { id: 'day-prev-1', habitId: timedStartHabit.id, occurredAt: new Date(2026, 10, 10, 9).toISOString(), karmaPoints: 4, tagIds: [] },
    ],
    timedActivities: [],
    eventRecords: [],
    karmaEntries: [],
    tags: [],
    baseTodayCounts: {},
    baseKarmaTotal: 0,
    baseTodayKarma: 0,
  })

  // 1. Normal habit check-in snapshots base (5) + 2 weeks * 1 = 7 Karma
  usePrototypeStore.getState().addCheckIn(normalHabit.id)
  let state = usePrototypeStore.getState()
  const addedCheckIn = state.checkIns.find((item) => item.habitId === normalHabit.id && item.id.startsWith('runtime-check-in-'))
  assert.equal(addedCheckIn?.karmaPoints, 7)
  assert.equal(selectKarmaTotal(state), 21) // 5 + 5 + 4 + 7

  // Undo reverses exact 7 Karma (base + streak bonus)
  usePrototypeStore.getState().undoCheckIn(addedCheckIn!.id)
  state = usePrototypeStore.getState()
  assert.equal(selectKarmaTotal(state), 14)

  // 2. Timed habit with start reward snapshots base (4) + 1 day * 2 = 6 Karma
  const timerStart = new Date(2026, 10, 11, 10, 0)
  assert.equal(usePrototypeStore.getState().startHabitTimer(timedStartHabit.id, undefined, timerStart), true)
  state = usePrototypeStore.getState()
  assert.equal(state.timedActivities[0]?.rewardPoints, 6)
  assert.equal(selectKarmaTotal(state), 20) // 14 + 6

  // Cancelling timed habit reverses exact 6 Karma
  usePrototypeStore.getState().cancelTimedActivity(state.timedActivities[0]!.id, new Date(2026, 10, 11, 10, 5))
  assert.equal(selectKarmaTotal(usePrototypeStore.getState()), 14)
})

test('updateHabit records targetHistory so raising or lowering target does not alter prior week streak in store', () => {
  const now = new Date()
  const prevWeek1 = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7, 9)
  const prevWeek2 = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7, 15)

  const habitToRaise: Habit = {
    id: 'store-raise',
    name: '跑步',
    schedule: { period: 'week', interval: 1 },
    target: { type: 'check-in-count', count: 2 },
    karmaPoints: 5,
    allowMultipleCheckInsPerDay: true,
    tagIds: [],
  }
  const habitToLower: Habit = {
    id: 'store-lower',
    name: '背单词',
    schedule: { period: 'week', interval: 1 },
    target: { type: 'check-in-count', count: 3 },
    karmaPoints: 5,
    allowMultipleCheckInsPerDay: true,
    tagIds: [],
  }

  usePrototypeStore.setState({
    habitPlans: [{
      id: 'history-plan',
      name: '周计划',
      schedule: { period: 'week', interval: 1 },
      habits: [habitToRaise, habitToLower],
    }],
    independentHabits: [],
    checkIns: [
      { id: 'r1', habitId: habitToRaise.id, occurredAt: prevWeek1.toISOString(), karmaPoints: 5, tagIds: [] },
      { id: 'r2', habitId: habitToRaise.id, occurredAt: prevWeek2.toISOString(), karmaPoints: 5, tagIds: [] },
      { id: 'l1', habitId: habitToLower.id, occurredAt: prevWeek1.toISOString(), karmaPoints: 5, tagIds: [] },
      { id: 'l2', habitId: habitToLower.id, occurredAt: prevWeek2.toISOString(), karmaPoints: 5, tagIds: [] },
    ],
    timedActivities: [],
    eventRecords: [],
    karmaEntries: [],
    tags: [],
    baseTodayCounts: {},
    baseKarmaTotal: 0,
    baseTodayKarma: 0,
  })

  // Enable streak AND raise target 2 -> 3 in one updateHabit call
  usePrototypeStore.getState().updateHabit(habitToRaise.id, {
    target: { type: 'check-in-count', count: 3 },
    streakBonusPerPeriod: 1,
    streakBonusCap: 5,
  })
  // Edit again in same week (3 -> 4) must keep original cutoff of 2
  usePrototypeStore.getState().updateHabit(habitToRaise.id, {
    target: { type: 'check-in-count', count: 4 },
  })
  // Enable streak AND lower target 3 -> 2 for unachieved habit
  usePrototypeStore.getState().updateHabit(habitToLower.id, {
    target: { type: 'check-in-count', count: 2 },
    streakBonusPerPeriod: 1,
    streakBonusCap: 5,
  })

  usePrototypeStore.getState().addCheckIn(habitToRaise.id)
  usePrototypeStore.getState().addCheckIn(habitToLower.id)

  const state = usePrototypeStore.getState()
  const raisedCheckIn = state.checkIns.find((item) => item.habitId === habitToRaise.id && item.id.startsWith('runtime-check-in-'))
  const loweredCheckIn = state.checkIns.find((item) => item.habitId === habitToLower.id && item.id.startsWith('runtime-check-in-'))
  // Raised habit kept its prior week achievement (2/2) -> base 5 + 1 = 6
  assert.equal(raisedCheckIn?.karmaPoints, 6)
  // Lowered habit kept its prior week miss (2/3) -> base 5 + 0 = 5
  assert.equal(loweredCheckIn?.karmaPoints, 5)
})
