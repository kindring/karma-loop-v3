import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatElapsedTime } from './elapsedTime'

test('elapsed time advances by seconds and crosses an hour', () => {
  const start = '2026-11-11T10:00:00.000Z'
  assert.equal(formatElapsedTime(start, new Date('2026-11-11T10:00:07.000Z')), '00:07')
  assert.equal(formatElapsedTime(start, new Date('2026-11-11T10:59:59.000Z')), '59:59')
  assert.equal(formatElapsedTime(start, new Date('2026-11-11T11:00:00.000Z')), '1:00:00')
  assert.equal(formatElapsedTime(start, new Date('2026-11-11T12:03:04.000Z')), '2:03:04')
})

test('elapsed time does not show a negative duration before start', () => {
  assert.equal(
    formatElapsedTime('2026-11-11T10:00:00.000Z', new Date('2026-11-11T09:59:59.000Z')),
    '00:00',
  )
})
