import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openDatabase, createUser, emptyData, getData, shopFactsUnchanged, updateData } from './db.mjs'
import { createDataService } from './data-service.mjs'

function setup() {
  const db = openDatabase(':memory:')
  for (const id of ['a', 'b']) createUser(db, { id, username: id, passwordHash: 'test' })
  const data = emptyData()
  data.karmaEntries = [{ id: 'earned', points: 10, source: { type: 'manual', label: '测试' }, detail: '', occurredAt: '2026-11-27T00:00:00.000Z' }]
  data.wishes = [{ id: 'wish-1', name: '一本书', cost: 10, createdAt: '2026-11-27T00:00:00.000Z' }]
  assert.equal(updateData(db, 'a', 0, data), 1)
  return { db, service: createDataService(db) }
}

test('server redeems once in one account snapshot and freezes history', () => {
  const { db, service } = setup()
  try {
    const result = service.shopAction('a', { revision: 1, type: 'wish', id: 'wish-1' })
    assert.equal(result.revision, 2)
    assert.ok(result.payload.wishes[0].redeemedAt)
    assert.equal(result.payload.karmaEntries.filter((item) => item.source.type === 'shop').length, 1)
    assert.equal(result.payload.karmaEntries[0].points, -10)
    assert.throws(() => service.shopAction('a', { revision: 2, type: 'wish', id: 'wish-1' }))
    assert.throws(() => service.write('a', { revision: 2, payload: { ...result.payload, wishes: [], karmaEntries: result.payload.karmaEntries.slice(1) } }))
    assert.equal(getData(db, 'a').revision, 2)
    assert.deepEqual(getData(db, 'b').data.wishes, [])
  } finally { db.close() }
})

test('fulfillment changes only the redeemed ticket and cannot be forged by ordinary sync', () => {
  const { db, service } = setup()
  try {
    const initial = getData(db, 'a')
    assert.throws(() => service.fulfillWish('a', { revision: 1, id: 'wish-1' }), /不存在或已兑现/)
    assert.throws(() => service.fulfillWish('b', { revision: 0, id: 'wish-1' }), /不存在或已兑现/)
    assert.deepEqual(getData(db, 'a'), initial)
    assert.throws(() => service.write('a', { revision: 1, payload: { ...initial.data, wishes: [{ ...initial.data.wishes[0], fulfilledAt: new Date().toISOString() }] } }), /不可通过普通同步修改/)

    const redeemed = service.shopAction('a', { revision: 1, type: 'wish', id: 'wish-1' })
    const originalEntry = redeemed.payload.karmaEntries[0]
    assert.throws(() => service.fulfillWish('a', { revision: 1, id: 'wish-1' }), /另一设备/)
    const fulfilled = service.fulfillWish('a', { revision: 2, id: 'wish-1' })
    assert.equal(fulfilled.revision, 3)
    assert.ok(fulfilled.payload.wishes[0].fulfilledAt >= fulfilled.payload.wishes[0].redeemedAt)
    assert.deepEqual(fulfilled.payload.karmaEntries[0], originalEntry)
    assert.throws(() => service.fulfillWish('a', { revision: 3, id: 'wish-1' }), /不存在或已兑现/)
    assert.throws(() => service.write('a', { revision: 3, payload: { ...fulfilled.payload, wishes: [{ ...fulfilled.payload.wishes[0], fulfilledAt: undefined }] } }), /不可通过普通同步修改/)
    assert.deepEqual(getData(db, 'b').data.wishes, [])
    assert.equal(getData(db, 'a').revision, 3)
  } finally { db.close() }
})

test('server rejects insufficient balance and stale parallel action', () => {
  const { db, service } = setup()
  try {
    const before = getData(db, 'a')
    assert.throws(() => service.shopAction('a', { revision: 1, type: 'asset', id: 'flower-tulip' }), /Karma 不足/)
    assert.deepEqual(getData(db, 'a'), before)
    service.shopAction('a', { revision: 1, type: 'asset', id: 'flower-rose' })
    assert.throws(() => service.shopAction('a', { revision: 1, type: 'wish', id: 'wish-1' }), /另一设备/)
    assert.equal(getData(db, 'a').data.floristryUnlocks[0].cost, 10)
    assert.equal(getData(db, 'a').data.wishes[0].redeemedAt, undefined)
  } finally { db.close() }
})

test('ordinary sync can edit pending wishes but cannot mint shop spending', () => {
  const { db, service } = setup()
  try {
    const current = getData(db, 'a')
    const edited = { ...current.data, wishes: [{ ...current.data.wishes[0], name: '新书', cost: 8 }] }
    assert.equal(service.write('a', { revision: 1, payload: edited }).revision, 2)
    const spent = { ...edited, karmaEntries: [{ id: 'fake', points: -8, source: { type: 'shop', recordId: 'wish:wish-1', label: '新书' }, detail: '', occurredAt: '2026-11-27T00:00:00.000Z' }, ...edited.karmaEntries] }
    assert.throws(() => service.write('a', { revision: 2, payload: spent }), /不可通过普通同步修改/)
    const redeemed = service.shopAction('a', { revision: 2, type: 'wish', id: 'wish-1' })
    assert.equal(redeemed.payload.wishes[0].name, '新书')
    assert.equal(redeemed.payload.karmaEntries[0].points, -8)
  } finally { db.close() }
})

test('shop fact protection ignores merge ordering and rejects malformed balance', () => {
  const { db, service } = setup()
  try {
    const before = getData(db, 'a').data
    const entries = [
      { id: 'one', points: -1, source: { type: 'shop', recordId: 'asset:one', label: 'one' }, detail: '', occurredAt: '2026-11-27' },
      { id: 'two', points: -1, source: { type: 'shop', recordId: 'asset:two', label: 'two' }, detail: '', occurredAt: '2026-11-27' },
    ]
    const left = { ...before, karmaEntries: [...entries, ...before.karmaEntries], floristryUnlocks: [
      { assetId: 'one', cost: 1, unlockedAt: '2026-11-27' },
      { assetId: 'two', cost: 1, unlockedAt: '2026-11-27' },
    ] }
    const right = { ...left, karmaEntries: [entries[1], entries[0], ...before.karmaEntries], floristryUnlocks: [...left.floristryUnlocks].reverse() }
    assert.equal(shopFactsUnchanged(left, right), true)
    const invalid = { ...before, karmaEntries: [{ ...before.karmaEntries[0], points: 'invalid' }] }
    assert.equal(updateData(db, 'a', 1, invalid), 2)
    assert.throws(() => service.shopAction('a', { revision: 2, type: 'wish', id: 'wish-1' }), /Karma 不足/)
    assert.equal(getData(db, 'a').revision, 2)
  } finally { db.close() }
})
