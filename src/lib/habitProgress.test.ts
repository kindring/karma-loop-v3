import {
  calculateDayDotRing,
  calculateHabitProgress,
  calculatePlanRingProgress,
} from './habitProgress'
import { calculateKarmaSummary } from './karmaCalculation'
import type { CheckIn, Habit } from '../types/domain'

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion Failed: ${message}`)
  }
}

export function runAllTestVectors(): { passed: number; total: number } {
  let passed = 0
  let total = 0

  const now = new Date('2026-09-03T12:00:00Z')

  // TV-HP-001: Progress = 3, Target = 3 -> 100%
  total++
  const habit1: Habit = {
    id: 'h1',
    name: '跑步',
    schedule: { period: 'week', interval: 1 },
    target: { type: 'completion-days', count: 3 },
    karmaPoints: 5,
    allowMultipleCheckInsPerDay: false,
    tagIds: [],
  }
  const checkIns1: CheckIn[] = [
    {
      id: 'c1',
      habitId: 'h1',
      occurredAt: '2026-09-01T08:00:00Z',
      karmaPoints: 5,
      tagIds: [],
    },
    {
      id: 'c2',
      habitId: 'h1',
      occurredAt: '2026-09-02T08:00:00Z',
      karmaPoints: 5,
      tagIds: [],
    },
    {
      id: 'c3',
      habitId: 'h1',
      occurredAt: '2026-09-03T08:00:00Z',
      karmaPoints: 5,
      tagIds: [],
    },
  ]
  const res1 = calculateHabitProgress(habit1, checkIns1, now)
  assert(res1.periodProgress === 3, 'TV-HP-001 periodProgress')
  assert(res1.progressPercent === 100, 'TV-HP-001 progressPercent')
  assert(res1.completionRatio === 1.0, 'TV-HP-001 completionRatio')
  passed++

  // TV-HP-002: Two check-ins on one day count as one completion day.
  total++
  const checkIns2: CheckIn[] = [
    {
      id: 'c1',
      habitId: 'h1',
      occurredAt: '2026-09-01T08:00:00Z',
      karmaPoints: 5,
      tagIds: [],
    },
    {
      id: 'c2',
      habitId: 'h1',
      occurredAt: '2026-09-01T09:00:00Z',
      karmaPoints: 5,
      tagIds: [],
    },
  ]
  const res2 = calculateHabitProgress(habit1, checkIns2, now)
  assert(res2.periodProgress === 1, 'TV-HP-002 periodProgress')
  assert(Math.abs(res2.progressPercent - 100 / 3) < 0.001, 'TV-HP-002 progressPercent')
  assert(
    Math.abs(res2.completionRatio - 1 / 3) < 0.001,
    'TV-HP-002 completionRatio',
  )
  passed++

  // TV-HP-003: Single check-in completed today -> button disabled
  total++
  assert(res1.canCheckIn === false, 'TV-HP-003 canCheckIn false')
  assert(res1.buttonText === '今日已完成', 'TV-HP-003 buttonText')
  passed++

  // TV-HP-004: 3 habits with 100%, 50%, 0% -> overallPercent = 50%
  total++
  const dummyHabits: Habit[] = [
    { ...habit1, id: 'h1' },
    { ...habit1, id: 'h2' },
    { ...habit1, id: 'h3' },
  ]
  const dummyResults = [
    { ...res1, progressPercent: 100, periodProgress: 3, periodTarget: 3 },
    { ...res1, progressPercent: 50, periodProgress: 1, periodTarget: 2 },
    { ...res1, progressPercent: 0, periodProgress: 0, periodTarget: 3 },
  ]
  const ringRes = calculatePlanRingProgress(dummyHabits, dummyResults, 45)
  assert(ringRes.overallPercent === 50, 'TV-HP-004 overallPercent 50')
  assert(ringRes.centerHeadline === '我在稳步前进着', 'TV-HP-004 centerHeadline')
  assert(ringRes.centerPercentText === '50%', 'TV-HP-004 centerPercentText')
  assert(
    Math.abs(ringRes.ringStrokeDashoffset - 141.37) < 0.1,
    'TV-HP-004 strokeOffset',
  )
  passed++

  // TV-HP-005: Defense against zero target (target = 0)
  total++
  const habitZero: Habit = {
    ...habit1,
    target: { type: 'check-in-count', count: 0 },
  }
  const resZero = calculateHabitProgress(habitZero, checkIns1, now)
  assert(resZero.progressPercent === 0, 'TV-HP-005 zero target progressPercent')
  passed++

  // TV-HP-006: Semicircle arc 3-point geometry
  total++
  const dotRing3 = calculateDayDotRing(3, [], '', now, 60, { cx: 60, cy: 80 })
  assert(dotRing3.dots.length === 3, 'TV-HP-006 3 dots')
  assert(
    Math.abs(dotRing3.dots[0]!.cx - 0) < 0.1 &&
      Math.abs(dotRing3.dots[0]!.cy - 80) < 0.1,
    'TV-HP-006 dot 0 at leftmost',
  )
  assert(
    Math.abs(dotRing3.dots[1]!.cx - 60) < 0.1 &&
      Math.abs(dotRing3.dots[1]!.cy - 20) < 0.1,
    'TV-HP-006 dot 1 at top arch apex',
  )
  assert(
    Math.abs(dotRing3.dots[2]!.cx - 120) < 0.1 &&
      Math.abs(dotRing3.dots[2]!.cy - 80) < 0.1,
    'TV-HP-006 dot 2 at rightmost',
  )
  passed++

  // TV-HP-007: Day dot status layers (isPast, isToday, isFuture, hasCheckIn)
  total++
  const dotRing7 = calculateDayDotRing(7, checkIns1, '', now)
  assert(dotRing7.dots.length === 7, 'TV-HP-007 7 dots')
  const todayDot = dotRing7.dots.find((d) => d.isToday)
  assert(todayDot !== undefined, 'TV-HP-007 today dot found')
  assert(todayDot?.hasCheckIn === true, 'TV-HP-007 today dot has check-in')
  assert(todayDot?.isPast === false, 'TV-HP-007 today is not past')
  assert(todayDot?.isFuture === false, 'TV-HP-007 today is not future')
  passed++

  // TV-HP-008: Day dot selection interaction
  total++
  const mondayKey = dotRing7.dots[0]!.dateKey
  const dotRingSelected = calculateDayDotRing(7, checkIns1, mondayKey, now)
  assert(dotRingSelected.selectedDateKey === mondayKey, 'TV-HP-008 selected key')
  assert(
    dotRingSelected.dots[0]!.isSelected === true,
    'TV-HP-008 dot 0 is selected',
  )
  assert(
    dotRingSelected.dots[1]!.isSelected === false,
    'TV-HP-008 dot 1 is not selected',
  )
  passed++

  // TV-KC-001: Karma sum
  total++
  const karmaRes1 = calculateKarmaSummary(checkIns1, 100, 0, now)
  assert(karmaRes1.karmaTotal === 115, 'TV-KC-001 karmaTotal')
  assert(karmaRes1.todayKarma === 5, 'TV-KC-001 todayKarma')
  passed++

  // TV-KC-002: Undo check-in
  total++
  const karmaRes2 = calculateKarmaSummary([], 100, 0, now)
  assert(karmaRes2.karmaTotal === 100, 'TV-KC-002 undo karmaTotal')
  assert(karmaRes2.todayKarma === 0, 'TV-KC-002 undo todayKarma')
  passed++

  // TV-KC-003: Cross day check-in (yesterday)
  total++
  const checkInsYesterday: CheckIn[] = [
    {
      id: 'c_y',
      habitId: 'h1',
      occurredAt: '2026-08-31T12:00:00Z',
      karmaPoints: 5,
      tagIds: [],
    },
  ]
  const karmaRes3 = calculateKarmaSummary(checkInsYesterday, 100, 0, now)
  assert(karmaRes3.karmaTotal === 105, 'TV-KC-003 karmaTotal')
  assert(karmaRes3.todayKarma === 0, 'TV-KC-003 yesterday not in todayKarma')
  passed++

  // TV-KC-004: Undefined karmaPoints
  total++
  const checkInsUndef: CheckIn[] = [
    {
      id: 'c_u',
      habitId: 'h1',
      occurredAt: '2026-09-01T12:00:00Z',
      karmaPoints: undefined as unknown as number,
      tagIds: [],
    },
  ]
  const karmaRes4 = calculateKarmaSummary(checkInsUndef, 100, 0, now)
  assert(karmaRes4.karmaTotal === 100, 'TV-KC-004 undef points safe')
  passed++

  return { passed, total }
}

export function runCycleRotationVectors(): { passed: number; total: number } {
  let passed = 0
  const habit: Habit = {
    id: 'cycle-habit',
    name: '运动',
    schedule: { period: 'week', interval: 1 },
    target: { type: 'completion-days', count: 3 },
    karmaPoints: 5,
    allowMultipleCheckInsPerDay: true,
    tagIds: [],
  }
  const checkIn = (id: string, year: number, month: number, day: number, hour = 12): CheckIn => ({
    id,
    habitId: habit.id,
    occurredAt: new Date(year, month - 1, day, hour).toISOString(),
    karmaPoints: 5,
    tagIds: [],
  })

  const sunday = new Date(2026, 10, 1, 23, 59)
  const monday = new Date(2026, 10, 2, 0, 1)
  const boundaryFacts = [
    { ...checkIn('old', 2026, 11, 1, 23), occurredAt: sunday.toISOString() },
    { ...checkIn('new', 2026, 11, 2, 0), occurredAt: monday.toISOString() },
  ]
  assert(calculateHabitProgress(habit, boundaryFacts, sunday).periodProgress === 1,
    'AC-CR-001 old week remains one')
  assert(calculateHabitProgress(habit, boundaryFacts, monday).periodProgress === 1,
    'AC-CR-001 new week starts at one')
  passed++

  const monthFacts = [checkIn('oct', 2026, 10, 31), checkIn('nov', 2026, 11, 1)]
  const monthly = { period: 'month' as const, interval: 1 }
  assert(calculateHabitProgress(habit, monthFacts, new Date(2026, 10, 1), monthly).periodProgress === 1,
    'AC-CR-002 month boundary')
  passed++

  const sameDayFacts = [checkIn('one', 2026, 11, 3, 8), checkIn('two', 2026, 11, 3, 9), checkIn('three', 2026, 11, 4)]
  const weekNow = new Date(2026, 10, 4, 12)
  assert(calculateHabitProgress(habit, sameDayFacts, weekNow).periodProgress === 2,
    'AC-CR-003 completion days are unique')
  assert(calculateHabitProgress({ ...habit, target: { type: 'check-in-count', count: 3 } },
    sameDayFacts, weekNow).periodProgress === 3,
  'AC-CR-003 check-in count uses facts')
  passed++

  const oldWeekFacts = [checkIn('prior', 2026, 10, 28)]
  assert(calculateHabitProgress(habit, oldWeekFacts, weekNow).periodProgress === 0,
    'AC-CR-006 old facts do not carry into current week')
  assert(calculateHabitProgress(habit, oldWeekFacts, new Date(2026, 9, 28)).periodProgress === 1,
    'AC-CR-006 historical window can be recomputed')
  passed++

  const movedFacts = [checkIn('before', 2026, 11, 1), checkIn('after', 2026, 11, 4)]
  assert(calculateHabitProgress(habit, movedFacts, weekNow).periodProgress === 1,
    'AC-CR-007 weekly progress before change')
  assert(calculateHabitProgress(habit, movedFacts, weekNow, monthly).periodProgress === 2,
    'AC-CR-007 monthly progress after change')
  passed++

  return { passed, total: 5 }
}
