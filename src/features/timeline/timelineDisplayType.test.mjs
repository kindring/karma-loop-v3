import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getTimelineDisplayType } from './timelineDisplayType.ts'

const base = { id: 'one', type: 'event', title: '晒太阳', occurredAt: '2026-11-24T09:00:00.000Z' }
const timer = { id: 'timer', title: '计时', startedAt: '2026-11-24T08:00:00.000Z', endedAt: '2026-11-24T09:00:00.000Z', tagIds: [] }

test('completed timer has one exclusive display type', () => {
  assert.equal(getTimelineDisplayType({ ...base, timedActivity: timer }), 'timer')
  assert.equal(getTimelineDisplayType({ ...base, type: 'check-in', timedActivity: timer }), 'timer')
  assert.equal(getTimelineDisplayType({ ...base, type: 'transaction' }), 'transaction')
})

test('merged check-ins remain check-ins even with timed members', () => {
  const group = { id: 'group', groupId: 'group', occurredAt: base.occurredAt, karmaPoints: 2, members: [] }
  assert.equal(getTimelineDisplayType({ ...base, type: 'check-in', checkInGroup: group, timedActivity: timer }), 'check-in')
})
