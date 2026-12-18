import { test } from 'node:test'
import assert from 'node:assert/strict'
import { groupCheckIns } from './checkInGroups'
import { buildUnifiedTimeline } from './recordManagement'
import { groupTimelineByDay } from './timelineGrouping'
import { emptyPersistentData } from './storage'
import { mergeAccountData } from './mergeAccountData'
import {
  buildExportRecords,
  formatFullBackupToJson,
  formatRecordsToCsv,
} from './exportData'
import {
  usePrototypeStore,
  selectKarmaTotal,
} from '../stores/usePrototypeStore'
import type { CheckIn } from '../types/domain'

const one: CheckIn = {
  id: 'a',
  habitId: 'water',
  occurredAt: '2026-11-05T09:00:00.000Z',
  karmaPoints: 2,
  tagIds: [],
}
const two: CheckIn = {
  id: 'b',
  habitId: 'sleep',
  occurredAt: '2026-11-06T10:00:00.000Z',
  karmaPoints: 3,
  tagIds: [],
  note: '早睡',
}

test('cross-date and cross-habit grouping keeps both facts and their total points', () => {
  const initial = { ...emptyPersistentData(), checkIns: [one, two] }
  usePrototypeStore.getState().hydrateAccount(initial)
  const before = selectKarmaTotal(usePrototypeStore.getState())
  assert.equal(usePrototypeStore.getState().mergeCheckIns(['a', 'b']), true)
  const grouped = usePrototypeStore.getState().checkIns
  assert.deepEqual(
    grouped.map((item) => item.id),
    ['a', 'b'],
  )
  assert.equal(selectKarmaTotal(usePrototypeStore.getState()), before)
  const display = groupCheckIns(grouped)
  assert.equal(display.length, 1)
  assert.equal(display[0]?.occurredAt, two.occurredAt)
  assert.equal(display[0]?.karmaPoints, 5)
  const timeline = buildUnifiedTimeline(grouped, [], [], [], [])
  assert.equal(timeline.length, 1)
  assert.equal(timeline[0]?.title, '合并打卡 · 2 次')
  assert.equal(groupTimelineByDay(timeline)[0]?.netKarma, 3)
  assert.equal(
    buildUnifiedTimeline(grouped, [], [], [], [], '2026-11-05').length,
    0,
  )
  assert.equal(
    buildUnifiedTimeline(grouped, [], [], [], [], '2026-11-06').length,
    1,
  )
})

test('splitting restores independent display; undoing one member restores the survivor', () => {
  const initial = { ...emptyPersistentData(), checkIns: [one, two] }
  usePrototypeStore.getState().hydrateAccount(initial)
  const store = usePrototypeStore.getState()
  store.mergeCheckIns(['a', 'b'])
  const groupId = usePrototypeStore.getState().checkIns[0]?.groupId
  assert.ok(groupId)
  store.splitCheckInGroup(groupId)
  assert.equal(groupCheckIns(usePrototypeStore.getState().checkIns).length, 2)
  assert.equal(selectKarmaTotal(usePrototypeStore.getState()), 5)
  store.mergeCheckIns(['a', 'b'])
  store.undoCheckIn('a')
  const remaining = usePrototypeStore.getState().checkIns
  assert.deepEqual(
    remaining.map((item) => item.id),
    ['b'],
  )
  assert.equal(remaining[0]?.groupId, undefined)
  assert.equal(selectKarmaTotal(usePrototypeStore.getState()), 3)
})

test('two clients assigning the same check-in to different groups do not overwrite', () => {
  const base = { ...emptyPersistentData(), checkIns: [one] }
  const local = { ...base, checkIns: [{ ...one, groupId: 'local' }] }
  const remote = { ...base, checkIns: [{ ...one, groupId: 'remote' }] }
  assert.equal(mergeAccountData(base, local, remote), null)
})

test('JSON and CSV exports retain each original check-in', () => {
  const grouped = [
    { ...one, groupId: 'group' },
    { ...two, groupId: 'group' },
  ]
  const backup = JSON.parse(
    formatFullBackupToJson({
      ...emptyPersistentData(),
      checkIns: grouped,
    }),
  ) as { data: { checkIns: CheckIn[] } }
  assert.deepEqual(
    backup.data.checkIns.map((item) => item.id),
    ['a', 'b'],
  )
  assert.deepEqual(
    backup.data.checkIns.map((item) => item.groupId),
    ['group', 'group'],
  )
  const records = buildExportRecords([], [], grouped, [], [])
  const csv = formatRecordsToCsv(records, [])
  assert.equal(records.length, 2)
  assert.ok(csv.includes('a'))
  assert.ok(csv.includes('b'))
})

test('a lone member from a concurrent group change can be grouped again', () => {
  usePrototypeStore.getState().hydrateAccount({
    ...emptyPersistentData(),
    checkIns: [{ ...one, groupId: 'orphan' }, two],
  })
  assert.equal(groupCheckIns(usePrototypeStore.getState().checkIns).length, 2)
  assert.equal(usePrototypeStore.getState().mergeCheckIns(['a', 'b']), true)
  assert.equal(groupCheckIns(usePrototypeStore.getState().checkIns).length, 1)
})

test('grouping works when randomUUID is unavailable', () => {
  const originalCrypto = Object.getOwnPropertyDescriptor(globalThis, 'crypto')
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: undefined,
  })
  try {
    usePrototypeStore.getState().hydrateAccount({
      ...emptyPersistentData(),
      checkIns: [one, two],
    })
    assert.equal(usePrototypeStore.getState().mergeCheckIns(['a', 'b']), true)
    assert.match(
      usePrototypeStore.getState().checkIns[0]?.groupId ?? '',
      /^check-in-group-/,
    )
  } finally {
    if (originalCrypto)
      Object.defineProperty(globalThis, 'crypto', originalCrypto)
    else Reflect.deleteProperty(globalThis, 'crypto')
  }
})
