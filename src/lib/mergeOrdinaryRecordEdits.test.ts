import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mergeAccountData } from './mergeAccountData'
import { emptyPersistentData } from './storage'

const event = (id: string, title = id) => ({
  id,
  title,
  occurredAt: '2026-11-06T00:00:00.000Z',
  tagIds: [],
})

test('ordinary event title and note merge independently while diverging notes remain conflicts', () => {
  const record = { ...event('e'), note: 'base' }
  const base = { ...emptyPersistentData(), eventRecords: [record] }
  const local = { ...base, eventRecords: [{ ...record, title: 'New title' }] }
  const remote = { ...base, eventRecords: [{ ...record, note: 'Remote note' }] }
  assert.deepEqual(mergeAccountData(base, local, remote)?.eventRecords, [
    { ...record, title: 'New title', note: 'Remote note' },
  ])
  const merged = mergeAccountData(base, local, remote)
  assert.ok(merged)
  assert.deepEqual(mergeAccountData(remote, merged, remote)?.eventRecords, merged.eventRecords)
  assert.equal(
    mergeAccountData(base, { ...base, eventRecords: [{ ...record, note: 'Other note' }] }, remote),
    null,
  )
})

test('event title merges with the remote settlement group and updates linked display text', () => {
  const record = event('walk', 'Morning')
  const entry = {
    id: 'karma-walk', source: { type: 'event' as const, recordId: record.id, label: record.title },
    points: 1, detail: '生活事件：Morning', occurredAt: record.occurredAt,
  }
  const base = { ...emptyPersistentData(), eventRecords: [record], karmaEntries: [entry] }
  const local = {
    ...base,
    eventRecords: [{ ...record, title: 'Afternoon' }],
    karmaEntries: [{ ...entry, source: { ...entry.source, label: 'Afternoon' }, detail: '生活事件：Afternoon' }],
  }
  const occurredAt = '2026-11-06T02:00:00.000Z'
  const remote = {
    ...base,
    eventRecords: [{ ...record, occurredAt, tagIds: ['walk'] }],
    karmaEntries: [{ ...entry, occurredAt, points: 2 }],
  }
  const merged = mergeAccountData(base, local, remote)
  assert.ok(merged)
  assert.deepEqual(merged.eventRecords, [{ ...remote.eventRecords[0], title: 'Afternoon' }])
  assert.deepEqual(merged.karmaEntries, [{
    ...local.karmaEntries[0], occurredAt, points: 2,
  }])
})

test('ordinary expense note is independent but its amount and linked settlement share one group', () => {
  const record = {
    id: 'tx', type: 'expense' as const, amount: 10, currency: 'CNY',
    category: 'Food', occurredAt: event('tx').occurredAt, tagIds: [],
  }
  const entry = {
    id: 'karma-tx', source: { type: 'transaction' as const, recordId: record.id, label: 'Food' },
    points: 1, detail: '快捷记账：Food', occurredAt: record.occurredAt,
  }
  const base = { ...emptyPersistentData(), transactions: [record], karmaEntries: [entry] }
  const local = { ...base, transactions: [{ ...record, note: 'Receipt' }] }
  const remote = { ...base, transactions: [{ ...record, amount: 12 }], karmaEntries: [{ ...entry, points: 2 }] }
  const merged = mergeAccountData(base, local, remote)
  assert.ok(merged)
  assert.deepEqual(merged.transactions, [{ ...remote.transactions[0], note: 'Receipt' }])
  assert.deepEqual(merged.karmaEntries, remote.karmaEntries)
  assert.equal(mergeAccountData(base, { ...local, karmaEntries: [{ ...entry, points: 3 }] }, remote), null)
})
