import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyPersistentData } from '../lib/storage'
import { selectKarmaTotal, usePrototypeStore } from './usePrototypeStore'

test('switching accounts clears records, tags, and prototype Karma', () => {
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { documentElement: { dataset: {} } } })
  try {
  const empty = emptyPersistentData()
  usePrototypeStore.getState().hydrateAccount({
    ...empty,
    eventRecords: [
      {
        id: 'event-a',
        title: 'A 的事件',
        occurredAt: '2026-11-04T00:00:00.000Z',
        tagIds: ['tag-a'],
      },
    ],
    tags: [{ id: 'tag-a', name: 'A 的标签', color: '#123456', karmaPoints: 2 }],
    weeklyReflections: { '2026-11-23': 'A 的感想' },
    karmaEntries: [
      {
        id: 'karma-a',
        points: 2,
        source: { type: 'event', recordId: 'event-a', label: 'A 的事件' },
        detail: 'A 的事件',
        occurredAt: '2026-11-04T00:00:00.000Z',
      },
    ],
  })
  assert.equal(usePrototypeStore.getState().eventRecords.length, 1)
  assert.equal(selectKarmaTotal(usePrototypeStore.getState()), 2)
  assert.equal(usePrototypeStore.getState().weeklyReflections['2026-11-23'], 'A 的感想')
  usePrototypeStore.getState().saveWeeklyReflection('2026-11-16', '修改历史周感想')
  assert.equal(usePrototypeStore.getState().weeklyReflections['2026-11-16'], '修改历史周感想')

  usePrototypeStore.getState().clearAccount()
  usePrototypeStore.getState().hydrateAccount(empty)
  const next = usePrototypeStore.getState()
  assert.deepEqual(next.eventRecords, [])
  assert.deepEqual(next.tags, [])
  assert.deepEqual(next.weeklyReflections, {})
  assert.equal(selectKarmaTotal(next), 0)
  } finally {
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument)
    else Reflect.deleteProperty(globalThis, 'document')
  }
})
