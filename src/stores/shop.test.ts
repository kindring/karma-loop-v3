import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyPersistentData, migratePersistentData } from '../lib/storage'
import { formatFullBackupToJson } from '../lib/exportData'
import { usePrototypeStore } from './usePrototypeStore'

Object.defineProperty(globalThis, 'document', {
  configurable: true,
  value: { documentElement: { dataset: {} } },
})

test('pending wish can be edited while redeemed history stays immutable', () => {
  usePrototypeStore.getState().hydrateAccount({
    ...emptyPersistentData(),
    wishes: [{ id: 'old', name: '旧愿望', cost: 20, createdAt: '2026-11-20', redeemedAt: '2026-11-21' }],
  })
  assert.equal(usePrototypeStore.getState().addWish('一本书', 30), true)
  const wish = usePrototypeStore.getState().wishes[0]!
  assert.equal(usePrototypeStore.getState().updateWish(wish.id, '新书', 50), true)
  assert.equal(usePrototypeStore.getState().wishes[0]?.name, '新书')
  assert.equal(usePrototypeStore.getState().wishes[0]?.cost, 50)
  assert.equal(usePrototypeStore.getState().updateWish('old', '改名', 100), false)
  usePrototypeStore.getState().deleteWish('old')
  assert.deepEqual(usePrototypeStore.getState().wishes.find((item) => item.id === 'old'), {
    id: 'old', name: '旧愿望', cost: 20, createdAt: '2026-11-20', redeemedAt: '2026-11-21',
  })
  usePrototypeStore.getState().hydrateAccount(emptyPersistentData())
})

test('wish note is optional, editable, and preserved by account snapshots and backup', () => {
  usePrototypeStore.getState().hydrateAccount(emptyPersistentData())
  assert.equal(usePrototypeStore.getState().addWish('一本书', 30, '  米白色\n硬壳  '), true)
  const wish = usePrototypeStore.getState().wishes[0]!
  assert.equal(wish.note, '米白色\n硬壳')
  const snapshot = { ...emptyPersistentData(), wishes: [wish] }
  assert.equal(migratePersistentData(snapshot)?.wishes?.[0]?.note, '米白色\n硬壳')
  const backup = JSON.parse(formatFullBackupToJson(snapshot))
  assert.equal(backup.data.wishes[0].note, '米白色\n硬壳')
  assert.equal(usePrototypeStore.getState().updateWish(wish.id, '新书', 50, '  第二版  '), true)
  assert.equal(usePrototypeStore.getState().wishes[0]?.note, '第二版')
  assert.equal(usePrototypeStore.getState().updateWish(wish.id, '新书', 60), true)
  assert.equal(usePrototypeStore.getState().wishes[0]?.note, '第二版')
  assert.equal(usePrototypeStore.getState().updateWish(wish.id, '新书', 50, '   '), true)
  assert.equal('note' in usePrototypeStore.getState().wishes[0]!, false)
  assert.equal(usePrototypeStore.getState().addWish('无备注', 10), true)
  assert.equal('note' in usePrototypeStore.getState().wishes[0]!, false)
})

test('wish iconId is optional, editable, clearable back to auto-inference, and persisted', () => {
  usePrototypeStore.getState().hydrateAccount(emptyPersistentData())
  assert.equal(usePrototypeStore.getState().addWish('去海边拍照', 80, '', 'life.camera_film'), true)
  const wish = usePrototypeStore.getState().wishes[0]!
  assert.equal(wish.iconId, 'life.camera_film')
  const snapshot = { ...emptyPersistentData(), wishes: [wish] }
  assert.equal(migratePersistentData(snapshot)?.wishes?.[0]?.iconId, 'life.camera_film')
  const backup = JSON.parse(formatFullBackupToJson(snapshot))
  assert.equal(backup.data.wishes[0].iconId, 'life.camera_film')

  // Updating iconId changes it
  assert.equal(usePrototypeStore.getState().updateWish(wish.id, '去海边拍照', 80, '', 'life.tea_cup'), true)
  assert.equal(usePrototypeStore.getState().wishes[0]?.iconId, 'life.tea_cup')

  // Omitting iconId on update preserves existing iconId
  assert.equal(usePrototypeStore.getState().updateWish(wish.id, '海边下午茶', 90), true)
  assert.equal(usePrototypeStore.getState().wishes[0]?.iconId, 'life.tea_cup')

  // Empty string clears iconId back to automatic name inference
  assert.equal(usePrototypeStore.getState().updateWish(wish.id, '海边下午茶', 90, undefined, ''), true)
  assert.equal('iconId' in usePrototypeStore.getState().wishes[0]!, false)

  // Creating without iconId keeps iconId omitted
  assert.equal(usePrototypeStore.getState().addWish('买一杯拿铁', 25), true)
  assert.equal('iconId' in usePrototypeStore.getState().wishes[0]!, false)
})

test('owned flower can be selected repeatedly without changing Karma', () => {
  usePrototypeStore.getState().hydrateAccount({
    ...emptyPersistentData(),
    floristryUnlocks: [{ assetId: 'flower-rose', cost: 10, unlockedAt: '2026-11-20' }],
  })
  assert.equal(usePrototypeStore.getState().selectBouquetAsset('flower-rose', 1), true)
  assert.deepEqual(usePrototypeStore.getState().bouquet.flowerIds, ['flower-daisy', 'flower-rose', 'flower-daisy'])
  assert.equal(usePrototypeStore.getState().selectBouquetAsset('flower-daisy', 1), true)
  assert.deepEqual(usePrototypeStore.getState().karmaEntries, [])
})

test('invalid wish cost cannot start a redemption request', async () => {
  for (const cost of [null, -2, '7']) {
    usePrototypeStore.getState().hydrateAccount({
      ...emptyPersistentData(),
      wishes: [{ id: 'invalid', name: '错误价格', cost: cost as number, createdAt: '2026-11-20' }],
    })
    await assert.rejects(usePrototypeStore.getState().redeemWish('invalid'))
    assert.deepEqual(usePrototypeStore.getState().karmaEntries, [])
  }
})
