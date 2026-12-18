import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildUnifiedTimeline, formatEventDuration, formatTimedActivityDetail } from './recordManagement'
import type { CheckIn, EventRecord, TimedActivity } from '../types/domain'

const local = (day: number, hour: number, minute: number) =>
  new Date(2026, 10, day, hour, minute).toISOString()

test('completed habit and event timers attach full duration to one node each', () => {
  const checkIn: CheckIn = { id: 'check-1', habitId: 'habit-1', occurredAt: local(11, 10, 35), karmaPoints: 0, tagIds: [] }
  const event: EventRecord = { id: 'event-1', title: '阅读', occurredAt: local(11, 11, 0), tagIds: [] }
  const timers: TimedActivity[] = [
    { id: 'timer-1', title: '运动', habitId: 'habit-1', startedAt: local(11, 10, 0), endedAt: local(11, 10, 35), endReason: 'manual', checkInId: checkIn.id, tagIds: [] },
    { id: 'timer-2', title: '阅读', startedAt: local(11, 10, 30), endedAt: local(11, 11, 0), endReason: 'auto', eventRecordId: event.id, tagIds: [] },
  ]
  const items = buildUnifiedTimeline([checkIn], [], [event], [], [], undefined, timers)
  assert.equal(items.length, 2)
  assert.equal(items.find((item) => item.checkInId === checkIn.id)?.timedActivity?.id, 'timer-1')
  assert.equal(items.find((item) => item.eventRecordId === event.id)?.timedActivity?.id, 'timer-2')
  assert.equal(formatTimedActivityDetail(timers[0]!), '10:00–10:35 · 共 35 分钟')
  assert.equal(formatTimedActivityDetail(timers[1]!), '10:30–11:00 · 共 30 分钟 · 自动结束')
})

test('cross-day duration stays whole and the node belongs to end day', () => {
  const checkIn: CheckIn = { id: 'cross-check', habitId: 'habit-1', occurredAt: local(11, 0, 30), karmaPoints: 0, tagIds: [] }
  const timer: TimedActivity = { id: 'cross-timer', title: '运动', habitId: 'habit-1', startedAt: local(10, 23, 30), endedAt: local(11, 0, 30), endReason: 'auto', checkInId: checkIn.id, tagIds: [] }
  assert.equal(formatTimedActivityDetail(timer), '2026-11-10 23:30–2026-11-11 00:30 · 共 60 分钟 · 自动结束')
  assert.equal(buildUnifiedTimeline([checkIn], [], [], [], [], '2026-11-10', [timer]).length, 0)
  assert.equal(buildUnifiedTimeline([checkIn], [], [], [], [], '2026-11-11', [timer]).length, 1)
})

test('ordinary event interval remains one event on its end day', () => {
  const event: EventRecord = { id: 'interval-event', title: '整理资料', startedAt: local(10, 23, 30), occurredAt: local(11, 0, 30), note: '跨日', tagIds: [] }
  assert.equal(formatEventDuration(event.startedAt!, event.occurredAt), '2026-11-10 23:30–2026-11-11 00:30 · 共 60 分钟')
  assert.equal(buildUnifiedTimeline([], [], [event], [], [], '2026-11-10').length, 0)
  const items = buildUnifiedTimeline([], [], [event], [], [], '2026-11-11')
  assert.equal(items.length, 1)
  assert.equal(items[0]?.eventStartedAt, event.startedAt)
  assert.equal(items[0]?.note, '跨日')
  assert.equal(items[0]?.timedActivity, undefined)
})

test('merged check-ins retain timed details on the matching member', () => {
  const timed: CheckIn = { id: 'timed-check', groupId: 'merged', habitId: 'habit-1', occurredAt: local(11, 10, 35), karmaPoints: 0, tagIds: [] }
  const ordinary: CheckIn = { id: 'ordinary-check', groupId: 'merged', habitId: 'habit-2', occurredAt: local(11, 9, 0), karmaPoints: 2, tagIds: [] }
  const timer: TimedActivity = { id: 'merged-timer', title: '运动', habitId: 'habit-1', startedAt: local(11, 10, 0), endedAt: local(11, 10, 35), endReason: 'manual', checkInId: timed.id, tagIds: [] }
  const items = buildUnifiedTimeline([timed, ordinary], [], [], [], [], undefined, [timer])
  assert.equal(items.length, 1)
  assert.equal(items[0]?.checkInGroup?.members.length, 2)
  assert.equal(items[0]?.timedGroupMembers?.[timed.id]?.id, timer.id)
  assert.equal(items[0]?.timedGroupMembers?.[ordinary.id], undefined)
})
