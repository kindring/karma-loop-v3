import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shiftTimelineDateKey, timelineVisibleDateKeys } from './timelineGrouping'

test('day view appends preceding local calendar dates', () => {
  assert.deepEqual(timelineVisibleDateKeys('2026-11-27', 'day', 1), [
    '2026-11-27', '2026-11-26',
  ])
  assert.deepEqual(timelineVisibleDateKeys('2027-01-01', 'day', 2), [
    '2027-01-01', '2026-12-31', '2026-12-30',
  ])
})

test('week view displays Monday through Sunday in reverse order', () => {
  assert.deepEqual(timelineVisibleDateKeys('2026-11-29', 'week'), [
    '2026-11-29', '2026-11-28', '2026-11-27', '2026-11-26',
    '2026-11-25', '2026-11-24', '2026-11-23',
  ])
  assert.deepEqual(timelineVisibleDateKeys('2027-01-01', 'week'), [
    '2027-01-03', '2027-01-02', '2027-01-01', '2026-12-31',
    '2026-12-30', '2026-12-29', '2026-12-28',
  ])
})

test('date navigation uses local calendar days across month and year', () => {
  assert.equal(shiftTimelineDateKey('2027-01-01', -1), '2026-12-31')
  assert.equal(shiftTimelineDateKey('2026-12-28', 7), '2027-01-04')
})
