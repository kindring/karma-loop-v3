import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildUnifiedTimeline } from './recordManagement'
import { timelineDaySummary } from './timelineDaySummary'
import { getTimelineDisplayType } from '../features/timeline/timelineDisplayType'
import type { KarmaEntry, Wish } from '../types/domain'

const redeemedAt = new Date(2026, 10, 26, 14).toISOString()
const fulfilledAt = new Date(2026, 10, 27, 9).toISOString()
const wish: Wish = { id: 'w1', name: '原名', cost: 30, createdAt: redeemedAt, redeemedAt, fulfilledAt, note: '兑换时的备注' }
const entry: KarmaEntry = { id: 'shop-wish-w1', points: -30, source: { type: 'shop', recordId: 'wish:w1', label: '原名' }, detail: '兑换愿望：原名', occurredAt: redeemedAt }

test('redeemed wish appears once on redemption day with actual spent Karma', () => {
  const items = buildUnifiedTimeline([], [], [], [entry], [], undefined, [], [wish])
  assert.equal(items.length, 1)
  assert.equal(items[0]?.id, 'wish:w1')
  assert.equal(items[0]?.title, '兑换愿望 · 原名')
  assert.equal(items[0]?.karmaPoints, -30)
  assert.equal(getTimelineDisplayType(items[0]!), 'wish')
  assert.equal(timelineDaySummary('2026-11-26', items, [], [], [], [entry], []).count, 1)
  assert.equal(timelineDaySummary('2026-11-26', items, [], [], [], [entry], []).earnedKarma, 0)
  assert.equal(buildUnifiedTimeline([], [], [], [entry], [], '2026-11-27', [], [wish]).length, 0)
})

test('unredeemed or unmatched wishes do not create synthetic nodes', () => {
  const pending = { ...wish, id: 'w2', redeemedAt: undefined, fulfilledAt: undefined }
  assert.equal(buildUnifiedTimeline([], [], [], [entry], [], undefined, [], [pending]).length, 0)
  assert.equal(buildUnifiedTimeline([], [], [], [], [], undefined, [], [wish]).length, 0)
})
