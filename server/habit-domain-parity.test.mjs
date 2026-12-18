import test from 'node:test'
import assert from 'node:assert/strict'
import {
  applyCreateCheckIn,
  applyUndoCheckIn,
  calculateHabitProgress,
  calculateHabitStreak,
  calculatePlanProgress,
  computeKarmaSummary,
  getDateKeyInTimeZone,
  getTimeZoneOffsetMinutes,
  periodWindowKeys,
} from '../shared/habit-domain.mjs'

const baseData = () => ({
  habitPlans: [
    {
      id: 'plan-1',
      name: '日常节奏',
      schedule: { period: 'week', interval: 1 },
      habits: [
        {
          id: 'h-single',
          name: '阅读',
          schedule: { period: 'day', interval: 1 },
          target: { type: 'completion-days', count: 3 },
          karmaPoints: 5,
          allowMultipleCheckInsPerDay: false,
          tagIds: ['tag-1'],
          streakBonusPerPeriod: 2,
          streakBonusCap: 6,
        },
        {
          id: 'h-month',
          name: '月度总结',
          schedule: { period: 'month', interval: 1 },
          target: { type: 'check-in-count', count: 2 },
          karmaPoints: 10,
          allowMultipleCheckInsPerDay: true,
          tagIds: [],
        },
      ],
    },
  ],
  independentHabits: [
    {
      id: 'h-counter',
      name: '喝水',
      schedule: { period: 'day', interval: 1 },
      target: { type: 'check-in-count', count: 6 },
      karmaPoints: 2,
      allowMultipleCheckInsPerDay: true,
      tagIds: [],
      streakBonusPerPeriod: 1,
      streakBonusCap: 5,
    },
  ],
  activePlanId: 'plan-1',
  checkIns: [],
  timedActivities: [],
  transactions: [],
  eventRecords: [],
  karmaEntries: [],
  tags: [],
})

test('DEV-DOM-001: IANA timezone handles Asia/Shanghai midnight & cross-month boundaries deterministically', () => {
  // 2026-12-13T16:30:00.000Z === 2026-12-14 00:30:00 Asia/Shanghai (Monday!)
  const instant = new Date('2026-12-13T16:30:00.000Z')
  assert.equal(getDateKeyInTimeZone(instant, 'Asia/Shanghai'), '2026-12-14')
  assert.equal(getDateKeyInTimeZone(instant, 'UTC'), '2026-12-13')
  assert.equal(getTimeZoneOffsetMinutes(instant, 'Asia/Shanghai'), 480)

  // Monday in Shanghai -> week starts 2026-12-14, ends exclusive 2026-12-21
  assert.deepEqual(periodWindowKeys('week', instant, 'Asia/Shanghai'), {
    startKey: '2026-12-14',
    endKeyExclusive: '2026-12-21',
  })

  // Cross-month boundary: 2026-12-31T16:05:00.000Z === 2027-01-01 00:05:00 Asia/Shanghai
  const nyInstant = new Date('2026-12-31T16:05:00.000Z')
  assert.equal(getDateKeyInTimeZone(nyInstant, 'Asia/Shanghai'), '2027-01-01')
  assert.deepEqual(periodWindowKeys('month', nyInstant, 'Asia/Shanghai'), {
    startKey: '2027-01-01',
    endKeyExclusive: '2027-02-01',
  })
})

test('DEV-DOM-001: single check-in rejects same-day duplicate while counter allows multiple', () => {
  const data = baseData()
  const now = '2026-12-14T02:00:00.000Z' // 10:00 CST

  const first = applyCreateCheckIn(data, {
    habitId: 'h-single',
    checkInId: 'ci-1',
    occurredAt: now,
    timeZone: 'Asia/Shanghai',
  })
  assert.equal(first.ok, true)
  assert.equal(first.checkIn.karmaPoints, 5)

  // Second check-in same day for single habit -> 40900
  const second = applyCreateCheckIn(first.nextData, {
    habitId: 'h-single',
    checkInId: 'ci-2',
    occurredAt: '2026-12-14T08:00:00.000Z',
    timeZone: 'Asia/Shanghai',
  })
  assert.equal(second.ok, false)
  assert.equal(second.status, 409)
  assert.equal(second.code, 40900)

  // Counter habit allows multiple check-ins same day
  const c1 = applyCreateCheckIn(first.nextData, {
    habitId: 'h-counter',
    checkInId: 'ci-w1',
    occurredAt: now,
    timeZone: 'Asia/Shanghai',
  })
  assert.equal(c1.ok, true)
  const c2 = applyCreateCheckIn(c1.nextData, {
    habitId: 'h-counter',
    checkInId: 'ci-w2',
    occurredAt: '2026-12-14T03:00:00.000Z',
    timeZone: 'Asia/Shanghai',
  })
  assert.equal(c2.ok, true)

  const progress = calculateHabitProgress(
    data.independentHabits[0],
    c2.nextData.checkIns,
    new Date('2026-12-14T04:00:00.000Z'),
    data.independentHabits[0].schedule,
    'Asia/Shanghai',
  )
  assert.equal(progress.todayCount, 2)
  assert.equal(progress.periodProgress, 2)
  assert.equal(progress.canCheckIn, true)
  assert.equal(progress.unit, '次')
})

test('DEV-DOM-001: streak bonus with cap and targetHistory parity', () => {
  const habit = {
    id: 'h-hist',
    name: '运动',
    schedule: { period: 'week', interval: 1 },
    target: { type: 'completion-days', count: 5 }, // raised to 5 this week
    targetHistory: [
      // Prior weeks ending <= 2026-12-14 only needed 2 days
      { untilDateKey: '2026-12-14', target: { type: 'completion-days', count: 2 } },
    ],
    karmaPoints: 10,
    allowMultipleCheckInsPerDay: false,
    tagIds: [],
    streakBonusPerPeriod: 3,
    streakBonusCap: 5,
  }
  const checkIns = [
    // Week 2026-11-30..12-06: 2 days
    { id: 'c1', habitId: 'h-hist', occurredAt: '2026-12-01T04:00:00.000Z', karmaPoints: 10, tagIds: [] },
    { id: 'c2', habitId: 'h-hist', occurredAt: '2026-12-03T04:00:00.000Z', karmaPoints: 10, tagIds: [] },
    // Week 2026-12-07..12-13: 2 days
    { id: 'c3', habitId: 'h-hist', occurredAt: '2026-12-08T04:00:00.000Z', karmaPoints: 10, tagIds: [] },
    { id: 'c4', habitId: 'h-hist', occurredAt: '2026-12-10T04:00:00.000Z', karmaPoints: 10, tagIds: [] },
  ]
  const streak = calculateHabitStreak(
    habit,
    checkIns,
    new Date('2026-12-14T04:00:00.000Z'),
    habit.schedule,
    'Asia/Shanghai',
  )
  assert.equal(streak.completedStreak, 2)
  // HS-004: streakBonusCap is max steps (cap = 5), so 2 steps * 3 = 6
  assert.equal(streak.effectiveSteps, 2)
  assert.equal(streak.bonusPoints, 6)
  assert.equal(streak.effectiveKarmaPoints, 16)

  // Verify cap as max steps when completedStreak > streakBonusCap (cap = 1 -> 1 * 3 = 3)
  const cappedStreak = calculateHabitStreak(
    { ...habit, streakBonusCap: 1 },
    checkIns,
    new Date('2026-12-14T04:00:00.000Z'),
    habit.schedule,
    'Asia/Shanghai',
  )
  assert.equal(cappedStreak.completedStreak, 2)
  assert.equal(cappedStreak.effectiveSteps, 1)
  assert.equal(cappedStreak.bonusPoints, 3)
  assert.equal(cappedStreak.effectiveKarmaPoints, 13)
})

test('DEV-DOM-001: undo check-in deducts karma, removes linked timer, and ungroups singleton groupId', () => {
  const data = baseData()
  data.checkIns = [
    { id: 'ci-a', groupId: 'grp-1', habitId: 'h-counter', occurredAt: '2026-12-14T02:00:00.000Z', karmaPoints: 2, tagIds: [] },
    { id: 'ci-b', groupId: 'grp-1', habitId: 'h-counter', occurredAt: '2026-12-14T03:00:00.000Z', karmaPoints: 2, tagIds: [] },
  ]
  data.timedActivities = [
    { id: 't-1', title: '喝水', habitId: 'h-counter', startedAt: '2026-12-14T01:55:00.000Z', endedAt: '2026-12-14T02:00:00.000Z', tagIds: [], checkInId: 'ci-a' },
  ]

  const beforeKarma = computeKarmaSummary(data, new Date('2026-12-14T04:00:00.000Z'), 'Asia/Shanghai')
  assert.deepEqual(beforeKarma, { total: 4, today: 4 })

  const undone = applyUndoCheckIn(data, 'ci-a')
  assert.equal(undone.ok, true)
  assert.equal(undone.nextData.checkIns.length, 1)
  assert.equal(undone.nextData.checkIns[0].id, 'ci-b')
  assert.equal(undone.nextData.checkIns[0].groupId, undefined)
  assert.equal(undone.nextData.timedActivities.length, 0)

  const afterKarma = computeKarmaSummary(undone.nextData, new Date('2026-12-14T04:00:00.000Z'), 'Asia/Shanghai')
  assert.deepEqual(afterKarma, { total: 2, today: 2 })
})

test('ACT-DOM-001: dayStartHour shifts habit day and period boundaries consistently with Web', () => {
  // 2026-12-14T18:30:00.000Z === 2026-12-15 02:30:00 Asia/Shanghai
  // With dayStartHour = 4, 02:30 belongs to habit day 2026-12-14
  const lateNight = new Date('2026-12-14T18:30:00.000Z')
  assert.equal(getDateKeyInTimeZone(lateNight, 'Asia/Shanghai', 4), '2026-12-14')
  assert.equal(getDateKeyInTimeZone(lateNight, 'Asia/Shanghai', 0), '2026-12-15')

  // Monday 02:30 with dayStartHour=4 still belongs to previous week [2026-12-07, 2026-12-14)
  const monEarly = new Date('2026-12-13T18:30:00.000Z') // 2026-12-14 02:30 CST (Mon)
  assert.deepEqual(periodWindowKeys('week', monEarly, 'Asia/Shanghai', 4), {
    startKey: '2026-12-07',
    endKeyExclusive: '2026-12-14',
  })

  const data = baseData()
  data.habitPlans[0].habits[0].dayStartHour = 4
  const first = applyCreateCheckIn(data, {
    habitId: 'h-single',
    checkInId: 'ci-day1',
    occurredAt: '2026-12-14T14:00:00.000Z', // 2026-12-14 22:00 CST
    timeZone: 'Asia/Shanghai',
  })
  assert.equal(first.ok, true)

  // 2026-12-15 02:30 CST is still habit day 2026-12-14 -> 409 conflict
  const dup = applyCreateCheckIn(first.nextData, {
    habitId: 'h-single',
    checkInId: 'ci-day1-late',
    occurredAt: '2026-12-14T18:30:00.000Z',
    timeZone: 'Asia/Shanghai',
  })
  assert.equal(dup.ok, false)
  assert.equal(dup.status, 409)

  // 2026-12-15 04:05 CST is new habit day 2026-12-15 -> succeeds
  const nextDay = applyCreateCheckIn(first.nextData, {
    habitId: 'h-single',
    checkInId: 'ci-day2',
    occurredAt: '2026-12-14T20:05:00.000Z',
    timeZone: 'Asia/Shanghai',
  })
  assert.equal(nextDay.ok, true)
})

test('ACT-DOM-001: undo check-in also removes rewardTiming=start KarmaEntry for linked timer', () => {
  const data = baseData()
  data.checkIns = [
    { id: 'timed-check-in-t-start', habitId: 'h-single', occurredAt: '2026-12-14T03:00:00.000Z', karmaPoints: 0, tagIds: [] },
  ]
  data.timedActivities = [
    {
      id: 't-start',
      title: '阅读',
      habitId: 'h-single',
      startedAt: '2026-12-14T02:30:00.000Z',
      endedAt: '2026-12-14T03:00:00.000Z',
      tagIds: [],
      rewardTiming: 'start',
      rewardPoints: 5,
      checkInId: 'timed-check-in-t-start',
    },
  ]
  data.karmaEntries = [
    {
      id: 'timed-start-karma-t-start',
      points: 5,
      source: { type: 'check-in', recordId: 't-start', label: '阅读' },
      detail: '计时习惯：阅读',
      occurredAt: '2026-12-14T02:30:00.000Z',
    },
  ]

  const undone = applyUndoCheckIn(data, 'timed-check-in-t-start')
  assert.equal(undone.ok, true)
  assert.equal(undone.removedKarmaPoints, 5)
  assert.equal(undone.nextData.timedActivities.length, 0)
  assert.equal(undone.nextData.karmaEntries.length, 0)
  assert.deepEqual(
    computeKarmaSummary(undone.nextData, new Date('2026-12-14T04:00:00.000Z'), 'Asia/Shanghai'),
    { total: 0, today: 0 },
  )
})

test('ACT-DOM-001: calculatePlanProgress and expectedHabitType enforcement', () => {
  const data = baseData()
  data.independentHabits.push({
    id: 'h-timed',
    name: '冥想',
    schedule: { period: 'day', interval: 1 },
    target: { type: 'completion-days', count: 1 },
    karmaPoints: 4,
    allowMultipleCheckInsPerDay: false,
    timed: true,
    tagIds: [],
  })

  // Counter habit rejected by single check-in
  const r1 = applyCreateCheckIn(data, {
    habitId: 'h-counter',
    checkInId: 'ci-x1',
    occurredAt: '2026-12-14T04:00:00.000Z',
    timeZone: 'Asia/Shanghai',
    expectedHabitType: 'single',
  })
  assert.equal(r1.ok, false)
  assert.equal(r1.status, 409)

  // Single habit rejected by counter increment
  const r2 = applyCreateCheckIn(data, {
    habitId: 'h-single',
    checkInId: 'ci-x2',
    occurredAt: '2026-12-14T04:00:00.000Z',
    timeZone: 'Asia/Shanghai',
    expectedHabitType: 'counter',
  })
  assert.equal(r2.ok, false)
  assert.equal(r2.status, 409)

  // Timed habit rejected by both
  const r3 = applyCreateCheckIn(data, {
    habitId: 'h-timed',
    checkInId: 'ci-x3',
    occurredAt: '2026-12-14T04:00:00.000Z',
    timeZone: 'Asia/Shanghai',
    expectedHabitType: 'single',
  })
  assert.equal(r3.ok, false)
  assert.equal(r3.status, 409)

  // Plan progress calculation
  const summary = calculatePlanProgress(
    [{ id: 'a' }, { id: 'b' }],
    [
      { periodTarget: 2, periodProgress: 2, progressPercent: 100 },
      { periodTarget: 4, periodProgress: 1, progressPercent: 25 },
    ],
  )
  assert.deepEqual(summary, {
    totalHabits: 2,
    completedHabits: 1,
    overallPercent: 63,
  })
})
