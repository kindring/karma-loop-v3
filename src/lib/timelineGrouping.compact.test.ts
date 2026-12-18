import assert from 'node:assert/strict'
import { test } from 'node:test'
import { projectCompactDayTimeline } from './timelineGrouping'
import type { ExtendedTimelineItem } from './recordManagement'

const local = (day: number, hour: number, minute: number) =>
  new Date(2026, 10, day, hour, minute).toISOString()
const point = (id: string, day: number, hour: number, minute: number): ExtendedTimelineItem => ({
  id, type: 'event', title: id, occurredAt: local(day, hour, minute),
})

test('day projection places newest points first and compresses long gaps', () => {
  const items = [point('evening', 11, 18, 0), point('near', 11, 9, 10), point('morning', 11, 9, 0)]
  const projected = projectCompactDayTimeline(items, '2026-11-11')
  assert.deepEqual(projected.map(({ item }) => item.id), ['evening', 'near', 'morning'])
  assert.deepEqual(projected.map(({ gapMinutes }) => gapMinutes), [0, 530, 10])
  assert.deepEqual(projected.map(({ axisAt }) => axisAt), [local(11, 18, 0), local(11, 9, 10), local(11, 9, 0)])
  assert.equal(projectCompactDayTimeline([items[0]!, items[2]!], '2026-11-11')[1]?.gapMinutes, 540)
})

test('newer timer end sorts above a point inside its interval without a false gap', () => {
  const timer: ExtendedTimelineItem = {
    id: 'timer', type: 'check-in', title: '运动', occurredAt: local(11, 11, 0),
    timedActivity: { id: 'timer-fact', title: '运动', startedAt: local(11, 10, 0),
      endedAt: local(11, 11, 0), endReason: 'manual', tagIds: [] },
  }
  const purchase: ExtendedTimelineItem = { ...point('purchase', 11, 10, 20), type: 'transaction' }
  const projected = projectCompactDayTimeline([purchase, timer], '2026-11-11')
  assert.deepEqual(projected.map(({ item }) => item.id), ['timer', 'purchase'])
  assert.deepEqual(projected.map(({ gapMinutes }) => gapMinutes), [0, 0])
  assert.equal(projected[0]?.axisAt, local(11, 11, 0))
  assert.equal(projectCompactDayTimeline([purchase], '2026-11-11')[0]?.gapMinutes, 0)
})

test('cross-day timer sorts by end and appears only on its end day', () => {
  const timer: ExtendedTimelineItem = {
    id: 'timer', type: 'check-in', title: '运动', occurredAt: local(11, 0, 30),
    timedActivity: { id: 'timer-fact', title: '运动', startedAt: local(10, 23, 30),
      endedAt: local(11, 0, 30), endReason: 'auto', tagIds: [] },
  }
  const inside = point('inside', 11, 0, 10)
  const later = point('later', 11, 0, 35)
  const projected = projectCompactDayTimeline([later, inside, timer], '2026-11-11')
  assert.deepEqual(projected.map(({ item }) => item.id), ['later', 'timer', 'inside'])
  assert.equal(projected[1]?.axisAt, local(11, 0, 30))
  assert.deepEqual(projected.map(({ gapMinutes }) => gapMinutes), [0, 5, 0])
  assert.equal(projectCompactDayTimeline([timer], '2026-11-10').length, 0)
})

test('equal end times put the later start above and otherwise keep input order', () => {
  const earlier: ExtendedTimelineItem = {
    ...point('earlier', 11, 11, 0),
    timedActivity: { id: 'earlier-timer', title: '早开始', startedAt: local(11, 9, 0),
      endedAt: local(11, 11, 0), tagIds: [] },
  }
  const later: ExtendedTimelineItem = {
    ...point('later', 11, 11, 0),
    timedActivity: { id: 'later-timer', title: '晚开始', startedAt: local(11, 10, 0),
      endedAt: local(11, 11, 0), tagIds: [] },
  }
  assert.deepEqual(projectCompactDayTimeline([earlier, later], '2026-11-11').map(({ item }) => item.id), ['later', 'earlier'])
  assert.deepEqual(projectCompactDayTimeline([earlier, { ...earlier, id: 'same' }], '2026-11-11').map(({ item }) => item.id), ['earlier', 'same'])
})
