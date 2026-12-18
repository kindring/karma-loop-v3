import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  DATA_SCHEMA_VERSION,
  loadPersistentData,
  migratePersistentData,
  savePersistentData,
  STORAGE_KEY,
} from './storage'

const legacyData = {
  habitPlans: [{ id: 'plan-1', name: '计划', habits: [] }],
  checkIns: [],
  transactions: [
    {
      id: 'tx-1',
      amount: 20,
      category: '餐饮',
      occurredAt: '2026-11-04T04:00:00.000Z',
      tagIds: ['tag-1'],
    },
  ],
  eventRecords: [],
  karmaEntries: [],
  tags: [{ id: 'tag-1', name: '午餐', color: '#123456', karmaPoints: 2 }],
  customCategories: ['自定义'],
  shortcutRules: { lunch: { categoryPaths: [], tagIds: ['tag-1'], note: '' } },
}

function withStorage(
  initial: string | null,
  run: (read: () => string | null) => void,
) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window')
  let stored = initial
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: {
        getItem(key: string) {
          assert.equal(key, STORAGE_KEY)
          return stored
        },
        setItem(key: string, value: string) {
          assert.equal(key, STORAGE_KEY)
          stored = value
        },
      },
    },
  })
  try {
    run(() => stored)
  } finally {
    if (original) Object.defineProperty(globalThis, 'window', original)
    else Reflect.deleteProperty(globalThis, 'window')
  }
}

describe('persistent data version', () => {
  it('upgrades existing unversioned data once without changing records or links', () => {
    withStorage(JSON.stringify(legacyData), (read) => {
      const loaded = loadPersistentData()
      assert.ok(loaded)
      assert.deepEqual(loaded.transactions, legacyData.transactions)
      assert.deepEqual(loaded.tags, legacyData.tags)
      assert.deepEqual(loaded.customCategories, legacyData.customCategories)
      assert.deepEqual(loaded.shortcutRules, legacyData.shortcutRules)
      assert.equal(loaded.activePlanId, 'plan-1')
      assert.deepEqual(loaded.habitPlans[0]?.schedule, { period: 'week', interval: 1 })
      assert.deepEqual(loaded.independentHabits, [])
      assert.deepEqual(loaded.customSubcategories, {})
      assert.deepEqual(loaded.weeklyReflections, {})
      assert.equal(JSON.parse(read()!).schemaVersion, DATA_SCHEMA_VERSION)
      assert.deepEqual(loadPersistentData(), loaded)
    })
  })

  it('writes the current schema version on a new save', () => {
    withStorage(null, (read) => {
      const data = migratePersistentData(legacyData)
      assert.ok(data)
      savePersistentData(data)
      assert.equal(JSON.parse(read()!).schemaVersion, DATA_SCHEMA_VERSION)
    })
  })

  it('preserves weekly reflections in a full snapshot', () => {
    withStorage(null, (read) => {
      const data = migratePersistentData({ ...legacyData, weeklyReflections: { '2026-11-23': '记住这周' } })
      assert.deepEqual(data?.weeklyReflections, { '2026-11-23': '记住这周' })
      savePersistentData(data!)
      assert.deepEqual(JSON.parse(read()!).weeklyReflections, data?.weeklyReflections)
    })
  })

  it('keeps a selected habit icon after saving and loading', () => {
    withStorage(null, () => {
      const data = migratePersistentData(legacyData)
      assert.ok(data)
      data.habitPlans[0]!.habits.push({
        id: 'habit-1', name: '阅读', iconId: 'bunny-lilac',
        schedule: { period: 'week', interval: 1 },
        target: { type: 'completion-days', count: 3 },
        karmaPoints: 5, allowMultipleCheckInsPerDay: false, tagIds: [],
      })
      savePersistentData(data)
      assert.equal(loadPersistentData()?.habitPlans[0]?.habits[0]?.iconId, 'bunny-lilac')
    })
  })

  it('preserves valid account themes and ignores unknown values', () => {
    const valid = migratePersistentData({ ...legacyData, themeId: 'sunset-pine' })
    assert.equal(valid?.themeId, 'sunset-pine')
    assert.equal(migratePersistentData({ ...legacyData, themeId: 'unknown' })?.themeId, undefined)
    withStorage(null, () => {
      assert.ok(valid)
      savePersistentData(valid)
      assert.equal(loadPersistentData()?.themeId, 'sunset-pine')
    })
  })

  it('keeps unsupported or incomplete stored values untouched', () => {
    const data = migratePersistentData(legacyData)
    assert.ok(data)
    for (const original of [
      JSON.stringify({ ...legacyData, schemaVersion: 2 }),
      JSON.stringify({ ...legacyData, schemaVersion: '1' }),
      JSON.stringify({ schemaVersion: 1, habitPlans: [] }),
      '{invalid json',
    ]) {
      withStorage(original, (read) => {
        assert.equal(loadPersistentData(), null)
        savePersistentData(data)
        assert.equal(read(), original)
      })
    }
  })
})
