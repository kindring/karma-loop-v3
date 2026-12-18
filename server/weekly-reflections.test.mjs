import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyData, normalizeData } from './db.mjs'

test('account snapshot keeps weekly reflections and old snapshots get an empty map', () => {
  const old = emptyData()
  delete old.weeklyReflections
  assert.deepEqual(normalizeData(old)?.weeklyReflections, {})
  const withReflection = { ...old, weeklyReflections: { '2026-11-23': '记住这周' } }
  assert.deepEqual(normalizeData(withReflection)?.weeklyReflections, withReflection.weeklyReflections)
  assert.equal(normalizeData({ ...old, weeklyReflections: { '2026-11-23': 1 } }), null)
})
