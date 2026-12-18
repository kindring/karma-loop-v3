import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ExpensePeriodPanel } from './ExpensePeriodPanel'
import type { Transaction } from '../../../types/domain'

const transaction = (
  id: string,
  amount: number,
  category: string,
): Transaction => ({
  id,
  type: 'expense',
  amount,
  currency: 'CNY',
  category,
  categoryPaths: [{ category }],
  occurredAt: '2026-11-09T12:00:00',
  tagIds: [],
})

const renderAt = (
  transactions: Transaction[],
  mode: 'week' | 'month' | 'quarter' | 'custom',
  anchor: Date,
  custom = { start: '2026-11-09', end: '2026-11-15' },
) =>
  renderToStaticMarkup(
    createElement(ExpensePeriodPanel, {
      transactions,
      mode,
      onMode: () => {},
      anchor,
      onAnchor: () => {},
      custom,
      onCustom: () => {},
      onConfirmedRange: () => {},
    }),
  )
const render = (transactions: Transaction[]) =>
  renderAt(transactions, 'week', new Date(2026, 10, 9))

test('report exposes stage amounts, pie categories and readable trend amounts', () => {
  const html = render([
    transaction('a', 30, '餐饮'),
    transaction('b', 70, '日用'),
  ])
  assert.match(html, /消费金额/)
  assert.match(html, /¥100\.00/)
  assert.match(html, /类目消费额度饼图/)
  assert.match(html, /餐饮 ¥30\.00 30%/)
  assert.match(html, /日用 ¥70\.00 70%/)
  assert.match(
    html,
    /class="outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" aria-label="餐饮 ¥30\.00 30%"/,
  )
  assert.doesNotMatch(html, /aria-label="餐饮 ¥30\.00"/)
  assert.match(html, /当日金额 ¥100\.00/)
  assert.match(html, /¥0\.00/)
})

test('empty report shows zero without invented pie sectors', () => {
  const html = render([])
  assert.match(html, /当日金额 ¥0\.00/)
  assert.doesNotMatch(html, /fill="#155e75"/)
  assert.doesNotMatch(html, /¥0\.01/)
  assert.match(html, /此阶段暂无消费/)
  assert.doesNotMatch(html, /类目消费额度饼图/)
})

test('quarter tooltip shows clipped week range inside the chart', () => {
  const html = renderAt([], 'quarter', new Date(2026, 10, 9))
  assert.match(html, /2026-12-28 至 2026-12-31/)
  assert.match(html, /当周金额 ¥0\.00/)
})

test('axis keeps all month days readable without horizontal scrolling', () => {
  const html = renderAt([], 'month', new Date(2026, 9, 1))
  for (let day = 1; day <= 31; day++) assert.ok(html.includes(`>10/${day}<`))
  assert.match(html, /role="button" tabindex="0" data-trend-index="0" aria-label="2026-10-01 当日金额/)
  assert.match(html, /周四/)
  assert.doesNotMatch(html, /min-w-|overflow-x-auto/)
})

test('cross-year days and clipped monthly buckets show precise dates', () => {
  const week = renderAt([], 'week', new Date(2026, 11, 31))
  assert.match(week, />2026\/12\/28</)
  assert.match(week, />2027\/1\/3</)
  const custom = renderAt([], 'custom', new Date(2026, 0, 15), {
    start: '2026-01-15',
    end: '2026-06-01',
  })
  assert.match(custom, />2026\/01</)
  assert.match(custom, /始 1\/15 周四/)
})
