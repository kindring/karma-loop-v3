import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  allocateCents,
  allocationDefault,
  allocationKey,
  fromDefault,
  normalizeSplitDraft,
  parseSplitDraftValue,
  periodRange,
  rebalanceSplitValues,
  shiftPeriod,
  summarizeExpenses,
  summarizeTrendSelection,
  trendSelectionRange,
  validRange,
  withinRange,
} from './expensePeriod'
import { emptyPersistentData } from './storage'
import { mergeAccountData } from './mergeAccountData'
import { formatFullBackupToJson } from './exportData'
import { usePrototypeStore } from '../stores/usePrototypeStore'
import type { Transaction } from '../types/domain'

const expense = (
  id: string,
  amount: number,
  occurredAt: string,
  categories: string[],
  categoryAllocation?: Transaction['categoryAllocation'],
): Transaction => ({
  id,
  type: 'expense',
  amount,
  currency: 'CNY',
  category: categories[0] ?? '未分类',
  categoryPaths: categories.map((category) => ({ category })),
  occurredAt,
  tagIds: [],
  categoryAllocation,
})

test('week, month, quarter and custom periods have inclusive local boundaries', () => {
  const anchor = new Date(2026, 0, 1)
  assert.deepEqual(periodRange('week', anchor, { start: '', end: '' }), {
    start: '2025-12-29',
    end: '2026-01-04',
  })
  assert.deepEqual(periodRange('month', anchor, { start: '', end: '' }), {
    start: '2026-01-01',
    end: '2026-01-31',
  })
  assert.deepEqual(periodRange('quarter', anchor, { start: '', end: '' }), {
    start: '2026-01-01',
    end: '2026-03-31',
  })
  assert.equal(
    periodRange('week', shiftPeriod(anchor, 'week', 1), { start: '', end: '' })
      .start,
    '2026-01-05',
  )
  assert.equal(validRange({ start: '2026-02-29', end: '2026-03-01' }), false)
})

test('confirmed trend buckets clip to the stage for day, week and month views', () => {
  const weekly = { start: '2026-11-09', end: '2026-11-15' }
  const dailyPoints = summarizeExpenses([], weekly, 'week').trend
  assert.deepEqual(trendSelectionRange(dailyPoints, 2, 2, weekly, 'week'), {
    start: '2026-11-11', end: '2026-11-11',
  })
  assert.deepEqual(trendSelectionRange(dailyPoints, 5, 2, weekly, 'week'), {
    start: '2026-11-11', end: '2026-11-14',
  })

  const quarter = { start: '2026-01-01', end: '2026-03-31' }
  const weeklyPoints = summarizeExpenses([], quarter, 'quarter').trend
  assert.equal(weeklyPoints.at(-1)?.key, '2026-03-30')
  assert.equal(weeklyPoints.at(-1)?.cents, 0)
  assert.deepEqual(trendSelectionRange(weeklyPoints, 0, 0, quarter, 'quarter'), {
    start: '2026-01-01', end: '2026-01-04',
  })
  assert.deepEqual(trendSelectionRange(weeklyPoints, weeklyPoints.length - 1, weeklyPoints.length - 1, quarter, 'quarter'), {
    start: '2026-03-30', end: '2026-03-31',
  })

  const shortCustom = { start: '2026-01-15', end: '2026-02-28' }
  const customWeeks = summarizeExpenses([], shortCustom, 'custom').trend
  assert.equal(customWeeks[0]?.key, '2026-01-12')
  assert.equal(customWeeks.at(-1)?.key, '2026-02-23')
  assert.deepEqual(trendSelectionRange(customWeeks, 0, customWeeks.length - 1, shortCustom, 'custom'), shortCustom)

  const custom = { start: '2026-01-15', end: '2026-06-01' }
  const monthlyPoints = summarizeExpenses([], custom, 'custom').trend
  assert.deepEqual(trendSelectionRange(monthlyPoints, 0, 0, custom, 'custom'), {
    start: '2026-01-15', end: '2026-01-31',
  })
  assert.deepEqual(trendSelectionRange(monthlyPoints, monthlyPoints.length - 1, monthlyPoints.length - 1, custom, 'custom'), {
    start: '2026-06-01', end: '2026-06-01',
  })
})

test('confirmed day range filters the same expense facts as the trend count', () => {
  const range = { start: '2026-11-09', end: '2026-11-15' }
  const records = [
    expense('first', 10, '2026-11-09T12:00:00', ['餐饮']),
    expense('second', 15, '2026-11-10T12:00:00', ['餐饮']),
    expense('third', 15, '2026-11-10T18:00:00', ['日用']),
  ]
  const trend = summarizeExpenses(records, range, 'week').trend
  const selected = trendSelectionRange(trend, 1, 1, range, 'week')!
  const visible = records.filter((item) => withinRange(item.occurredAt, selected))
  assert.deepEqual(visible.map((item) => item.id), ['second', 'third'])
  assert.deepEqual(summarizeTrendSelection(trend, 1, 1), { count: visible.length, cents: 3000 })
  const empty = trendSelectionRange(trend, 2, 2, range, 'week')!
  assert.equal(records.filter((item) => withinRange(item.occurredAt, empty)).length, 0)
})

test('one expense counts once, category allocations and trend conserve cents', () => {
  const range = { start: '2026-11-01', end: '2026-11-07' }
  const transactions = [
    expense('a', 100, '2026-11-01T12:00:00', ['餐饮', '日用']),
    expense('b', 0.01, '2026-11-07T12:00:00', ['餐饮', '日用'], {
      mode: 'equal',
    }),
    expense('out', 99, '2026-11-08T12:00:00', ['交通']),
  ]
  const result = summarizeExpenses(transactions, range, 'week')
  assert.equal(result.count, 2)
  assert.equal(result.cents, 10001)
  assert.equal(
    result.trend.reduce((sum, point) => sum + point.count, 0),
    result.count,
  )
  assert.deepEqual(
    result.trend.map((point) => point.count),
    [1, 0, 0, 0, 0, 0, 1],
  )
  assert.deepEqual(summarizeTrendSelection(result.trend, 1, 6), {
    count: 1,
    cents: 1,
  })
  assert.deepEqual(summarizeTrendSelection(result.trend, 6, 1), {
    count: 1,
    cents: 1,
  })
  assert.equal(
    result.trend.reduce((sum, point) => sum + point.cents, 0),
    result.cents,
  )
  assert.equal(
    result.categories.reduce((sum, item) => sum + item.cents, 0),
    result.cents,
  )
  assert.equal(
    result.categories.find((item) => item.category === '餐饮')?.count,
    2,
  )
  assert.equal(
    result.categories.find((item) => item.category === '日用'),
    undefined,
  )
})

test('equal, percentage and manual splits preserve total; manual default scales next amount', () => {
  const names = ['餐饮', '日用']
  assert.deepEqual(allocateCents(100, names), { 餐饮: 10000 })
  assert.deepEqual(allocateCents(0.01, names, { mode: 'equal' }), {
    餐饮: 1,
    日用: 0,
  })
  assert.deepEqual(
    allocateCents(100, names, {
      mode: 'ratio',
      values: { 餐饮: 30, 日用: 70 },
    }),
    { 餐饮: 3000, 日用: 7000 },
  )
  const manual = { mode: 'manual' as const, values: { 餐饮: 2500, 日用: 7500 } }
  assert.deepEqual(allocateCents(100, names, manual), manual.values)
  assert.equal(
    allocateCents(100, names, {
      ...manual,
      values: { 餐饮: 2500, 日用: 7400 },
    }),
    null,
  )
  assert.deepEqual(
    allocateCents(200, names, fromDefault(allocationDefault(manual))),
    { 餐饮: 5000, 日用: 15000 },
  )
  assert.equal(allocationKey(['日用', '餐饮']), allocationKey(names))
})

test('saved split is frozen while different default keys merge across clients', () => {
  const base = emptyPersistentData()
  const local = {
    ...base,
    categoryAllocationDefaults: {
      [allocationKey(['餐饮', '日用'])]: { mode: 'equal' as const },
    },
  }
  const remote = {
    ...base,
    categoryAllocationDefaults: {
      [allocationKey(['交通', '购物'])]: {
        mode: 'ratio' as const,
        weights: { 交通: 30, 购物: 70 },
      },
    },
  }
  assert.equal(
    Object.keys(
      mergeAccountData(base, local, remote)?.categoryAllocationDefaults ?? {},
    ).length,
    2,
  )
  usePrototypeStore.getState().hydrateAccount(base)
  const saved = usePrototypeStore.getState().addTransaction(
    {
      amount: 100,
      category: '餐饮',
      categoryPaths: [{ category: '餐饮' }, { category: '日用' }],
      categoryAllocation: { mode: 'equal' },
      saveAllocationDefault: true,
      tagIds: [],
      occurredAtLocal: '',
    },
    new Date('2026-11-09T10:00:00'),
  )
  assert.equal(saved, true)
  const state = usePrototypeStore.getState()
  assert.equal(state.transactions[0]?.categoryAllocation?.mode, 'equal')
  assert.equal(
    state.categoryAllocationDefaults[allocationKey(['日用', '餐饮'])]?.mode,
    'equal',
  )
  assert.deepEqual(
    JSON.parse(
      formatFullBackupToJson({
        ...base,
        categoryAllocationDefaults: state.categoryAllocationDefaults,
      }),
    ).data.categoryAllocationDefaults,
    state.categoryAllocationDefaults,
  )
})

test('AC-RPV-027: split draft normalization allows clearing and decimals, and rebalance adjusts counterpart automatically', () => {
  // Manual mode draft normalization (allows empty, trailing dot, full-width digits/dot, up to 2 decimals)
  assert.equal(normalizeSplitDraft('', 'manual'), '')
  assert.equal(normalizeSplitDraft('12.', 'manual'), '12.')
  assert.equal(normalizeSplitDraft('１２。５', 'manual'), '12.5')
  assert.equal(normalizeSplitDraft('.5', 'manual'), '.5')
  assert.equal(normalizeSplitDraft('12.345', 'manual'), null)
  assert.equal(normalizeSplitDraft('12.3.4', 'manual'), null)
  assert.equal(normalizeSplitDraft('abc', 'manual'), null)

  assert.equal(parseSplitDraftValue('', 'manual'), 0)
  assert.equal(parseSplitDraftValue('12.', 'manual'), 1200)
  assert.equal(parseSplitDraftValue('12.5', 'manual'), 1250)
  assert.equal(parseSplitDraftValue('.5', 'manual'), 50)

  // Ratio mode draft normalization (integers only)
  assert.equal(normalizeSplitDraft('', 'ratio'), '')
  assert.equal(normalizeSplitDraft('３０', 'ratio'), '30')
  assert.equal(normalizeSplitDraft('30.5', 'ratio'), null)
  assert.equal(parseSplitDraftValue('30', 'ratio'), 30)

  // 2-category manual rebalance: ¥100.00 -> edit 餐饮 to ¥30.50 => 日用 auto-becomes ¥69.50
  const twoManual = rebalanceSplitValues(
    ['餐饮', '日用'],
    { 餐饮: 5000, 日用: 5000 },
    '餐饮',
    3050,
    10000,
    [],
  )
  assert.equal(twoManual.targetCategory, '日用')
  assert.deepEqual(twoManual.values, { 餐饮: 3050, 日用: 6950 })

  // Exceeding total clamps counterpart to 0 (no negative values)
  const overflow = rebalanceSplitValues(
    ['餐饮', '日用'],
    { 餐饮: 5000, 日用: 5000 },
    '餐饮',
    12000,
    10000,
    [],
  )
  assert.deepEqual(overflow.values, { 餐饮: 12000, 日用: 0 })

  // 3-category rebalance prefers untouched last category, then oldest edited category
  const step1 = rebalanceSplitValues(
    ['餐饮', '日用', '交通'],
    { 餐饮: 3334, 日用: 3333, 交通: 3333 },
    '餐饮',
    2000,
    10000,
    [],
  )
  assert.equal(step1.targetCategory, '交通')
  assert.deepEqual(step1.values, { 餐饮: 2000, 日用: 3333, 交通: 4667 })

  const step2 = rebalanceSplitValues(
    ['餐饮', '日用', '交通'],
    step1.values,
    '日用',
    3000,
    10000,
    ['餐饮'],
  )
  assert.equal(step2.targetCategory, '交通')
  assert.deepEqual(step2.values, { 餐饮: 2000, 日用: 3000, 交通: 5000 })

  const step3 = rebalanceSplitValues(
    ['餐饮', '日用', '交通'],
    step2.values,
    '交通',
    4000,
    10000,
    ['餐饮', '日用'],
  )
  assert.equal(step3.targetCategory, '餐饮')
  assert.deepEqual(step3.values, { 餐饮: 3000, 日用: 3000, 交通: 4000 })

  // Ratio mode 2-category rebalance
  const ratioRes = rebalanceSplitValues(
    ['餐饮', '日用'],
    { 餐饮: 50, 日用: 50 },
    '餐饮',
    30,
    100,
    [],
  )
  assert.deepEqual(ratioRes.values, { 餐饮: 30, 日用: 70 })
})
