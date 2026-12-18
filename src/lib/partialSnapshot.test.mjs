import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fillUnloadedRecordsFromRemote } from './partialSnapshot.ts'

function makeSnapshot(txIds) {
  return {
    themeId: 'classic-green',
    habitPlans: [],
    independentHabits: [],
    activePlanId: '',
    checkIns: [],
    timedActivities: [],
    transactions: txIds.map((id) => ({
      id,
      type: 'expense',
      amount: 12,
      currency: 'CNY',
      category: '餐饮',
      occurredAt: '2026-11-18T10:00:00.000Z',
      tagIds: [],
    })),
    eventRecords: [],
    karmaEntries: [],
    tags: [],
    wishes: [],
    visions: [],
    floristryUnlocks: [],
    weeklyReflections: {},
  }
}

test('partial-paging conflict hydration restores unloaded history while preserving genuine local deletions & additions', () => {
  const recentIds = Array.from({ length: 50 }, (_, i) => `tx-recent-${i}`)
  const oldIds = Array.from({ length: 600 }, (_, i) => `tx-old-${i}`)
  const base = makeSnapshot(recentIds)
  // User deleted tx-recent-0 locally and added tx-local-new
  const local = makeSnapshot([...recentIds.slice(1), 'tx-local-new'])
  const remote = makeSnapshot([...recentIds, ...oldIds])

  const hydratedLocal = fillUnloadedRecordsFromRemote(base, local, remote, false)
  const hydratedIds = new Set(hydratedLocal.transactions.map((t) => t.id))

  // All 600 unloaded historical records are restored (0 phantom diffs!)
  assert.equal(hydratedIds.has('tx-old-0'), true)
  assert.equal(hydratedIds.has('tx-old-599'), true)
  // Genuine local deletion is preserved
  assert.equal(hydratedIds.has('tx-recent-0'), false)
  // Genuine local addition is preserved
  assert.equal(hydratedIds.has('tx-local-new'), true)
  assert.equal(hydratedLocal.transactions.length, 49 + 1 + 600)
})

test('when pagingComplete is true, missing local records are kept as genuine deletions', () => {
  const base = makeSnapshot(['tx-1', 'tx-2'])
  const local = makeSnapshot(['tx-1'])
  const remote = makeSnapshot(['tx-1', 'tx-2'])

  const hydratedLocal = fillUnloadedRecordsFromRemote(base, local, remote, true)
  assert.deepEqual(
    hydratedLocal.transactions.map((t) => t.id),
    ['tx-1'],
  )
})
