import type { ExtendedTimelineItem } from './recordManagement'
import { formatDayGroupHeader, groupTimelineByDay } from './timelineGrouping'

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(`Assertion Failed: ${message}`)
}

export function runTimelineGroupingTestVectors() {
  let passed = 0
  let total = 0

  const fixedNow = new Date(2026, 9, 26, 15, 0, 0) // 2026-10-26

  // Test 1: Empty input returns empty array (AC-TLD-005)
  total += 1
  assert(
    groupTimelineByDay([], fixedNow).length === 0,
    'AC-TLD-005: returns empty array for empty items',
  )
  passed += 1

  // Test 2: Date header formatting (AC-TLD-003)
  total += 1
  const todayHeader = formatDayGroupHeader('2026-10-26', fixedNow)
  const yesterdayHeader = formatDayGroupHeader('2026-10-25', fixedNow)
  const pastHeader = formatDayGroupHeader('2026-10-20', fixedNow)

  assert(
    todayHeader.isToday &&
      todayHeader.displayDate.startsWith('今天 · 10月26日') &&
      yesterdayHeader.isYesterday &&
      yesterdayHeader.displayDate.startsWith('昨天 · 10月25日') &&
      !pastHeader.isToday &&
      !pastHeader.isYesterday &&
      pastHeader.displayDate.startsWith('10月20日'),
    'AC-TLD-003: correctly marks today, yesterday, and historical dates',
  )
  passed += 1

  // Test 3: Multi-day grouping and netKarma calculation (AC-TLD-001, AC-TLD-002, AC-TLD-004)
  total += 1
  const dummyItems: ExtendedTimelineItem[] = [
    {
      id: 'tx-yesterday',
      type: 'transaction',
      title: '深夜烧烤',
      occurredAt: new Date(2026, 9, 25, 20, 0, 0).toISOString(),
      karmaPoints: -2,
      amount: 45,
    },
    {
      id: 'ci-today-noon',
      type: 'check-in',
      title: '喝水',
      occurredAt: new Date(2026, 9, 26, 12, 0, 0).toISOString(),
      karmaPoints: 1,
    },
    {
      id: 'ev-today-morning',
      type: 'event',
      title: '晨读',
      occurredAt: new Date(2026, 9, 26, 8, 0, 0).toISOString(),
      karmaPoints: 3,
    },
    {
      id: 'ci-today-afternoon',
      type: 'check-in',
      title: '喝水',
      occurredAt: new Date(2026, 9, 26, 15, 0, 0).toISOString(),
      karmaPoints: 1,
    },
  ]

  const groups = groupTimelineByDay(dummyItems, fixedNow)

  assert(
    groups.length === 2 &&
      groups[0]?.dateKey === '2026-10-26' &&
      groups[1]?.dateKey === '2026-10-25',
    'AC-TLD-001: groups items by dateKey in descending order',
  )

  // Verify group 0 (Today: net Karma = 1 + 3 + 1 = 5)
  const todayGroup = groups[0]!
  assert(
    todayGroup.netKarma === 5 &&
      todayGroup.totalItemsCount === 3 &&
      todayGroup.items[0]?.id === 'ci-today-afternoon' &&
      todayGroup.items[1]?.id === 'ci-today-noon' &&
      todayGroup.items[2]?.id === 'ev-today-morning',
    'AC-TLD-002 & AC-TLD-004: sorts intra-day items descending and computes netKarma',
  )

  // Verify group 1 (Yesterday: net Karma = -2)
  const yesterdayGroup = groups[1]!
  assert(
    yesterdayGroup.netKarma === -2 &&
      yesterdayGroup.totalItemsCount === 1 &&
      yesterdayGroup.items[0]?.id === 'tx-yesterday',
    'AC-TLD-002: computes negative netKarma correctly',
  )
  passed += 1

  return { passed, total }
}

const result = runTimelineGroupingTestVectors()
console.log(`timelineGrouping test vectors: ${result.passed}/${result.total} passed`)
