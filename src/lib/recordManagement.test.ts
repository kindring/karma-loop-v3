import {
  buildUnifiedTimeline,
  calculateRecordsSummary,
} from './recordManagement'
import type {
  CheckIn,
  EventRecord,
  Habit,
  KarmaEntry,
  Transaction,
} from '../types/domain'

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(`Assertion Failed: ${message}`)
}

export function runRecordManagementTestVectors() {
  let passed = 0
  let total = 0

  const dummyTransactions: Transaction[] = [
    {
      id: 'tx-1',
      type: 'expense',
      amount: 45.5,
      currency: 'CNY',
      category: '餐饮',
      occurredAt: '2026-10-20T12:00:00.000Z',
      tagIds: ['tag-1'],
    },
    {
      id: 'tx-2',
      type: 'expense',
      amount: 12.0,
      currency: 'CNY',
      category: '交通',
      occurredAt: '2026-10-19T10:00:00.000Z',
      tagIds: [],
    },
  ]

  const dummyEvents: EventRecord[] = [
    {
      id: 'ev-1',
      title: '阅读 30 分钟',
      occurredAt: '2026-10-20T14:00:00.000Z',
      tagIds: ['tag-1'],
    },
  ]

  const dummyKarmaEntries: KarmaEntry[] = [
    {
      id: 'ke-1',
      points: 2,
      source: { type: 'transaction', recordId: 'tx-1', label: '餐饮' },
      detail: '快捷记账',
      occurredAt: '2026-10-20T12:00:00.000Z',
    },
    {
      id: 'ke-2',
      points: 0,
      source: { type: 'transaction', recordId: 'tx-2', label: '交通' },
      detail: '快捷记账',
      occurredAt: '2026-10-19T10:00:00.000Z',
    },
    {
      id: 'ke-3',
      points: 3,
      source: { type: 'event', recordId: 'ev-1', label: '阅读' },
      detail: '生活事件',
      occurredAt: '2026-10-20T14:00:00.000Z',
    },
    {
      id: 'ke-4',
      points: 5,
      source: { type: 'check-in', label: '习惯打卡' },
      detail: '习惯打卡',
      occurredAt: '2026-10-20T08:00:00.000Z',
    },
  ]

  // Test 1: calculateRecordsSummary
  total += 1
  const fixedNow = new Date('2026-10-20T15:00:00.000Z')
  const summary = calculateRecordsSummary(
    dummyTransactions,
    dummyEvents,
    dummyKarmaEntries,
    fixedNow,
  )

  assert(
    summary.totalExpense === 57.5 &&
      summary.totalRecordCount === 3 &&
      summary.totalKarmaFromRecords === 5,
    'AC-REC-002: accurately calculates total expense, count, and Karma points',
  )
  passed += 1

  // Test 2: buildUnifiedTimeline
  total += 1
  const dummyCheckIns: CheckIn[] = [
    {
      id: 'ci-1',
      habitId: 'habit-1',
      occurredAt: '2026-10-20T09:00:00.000Z',
      karmaPoints: 5,
      tagIds: [],
    },
  ]

  const dummyHabits: Habit[] = [
    {
      id: 'habit-1',
      name: '晨跑',
      schedule: { period: 'day', interval: 1 },
      target: { type: 'completion-days', count: 1 },
      karmaPoints: 5,
      allowMultipleCheckInsPerDay: false,
      tagIds: [],
    },
  ]

  const timeline = buildUnifiedTimeline(
    dummyCheckIns,
    dummyTransactions,
    dummyEvents,
    dummyKarmaEntries,
    dummyHabits,
  )

  assert(
    timeline.length === 4 &&
      timeline[0]?.id === 'ev-1' &&
      timeline[0]?.type === 'event' &&
      timeline[0]?.karmaPoints === 3 &&
      timeline[1]?.id === 'tx-1' &&
      timeline[1]?.type === 'transaction' &&
      timeline[1]?.amount === 45.5 &&
      timeline[1]?.karmaPoints === 2 &&
      timeline[2]?.id === 'ci-1' &&
      timeline[2]?.type === 'check-in' &&
      timeline[2]?.title === '晨跑' &&
      timeline[3]?.id === 'tx-2',
    'AC-REC-006: merges multi-source timeline in descending order',
  )
  passed += 1

  // Test 3: calculateRecordsSummary with checkIns
  total += 1
  const summaryWithCheckIns = calculateRecordsSummary(
    dummyTransactions,
    dummyEvents,
    dummyKarmaEntries,
    dummyCheckIns,
    fixedNow,
  )

  assert(
    summaryWithCheckIns.totalRecordCount === 4 &&
      summaryWithCheckIns.todayRecordCount === 3 &&
      summaryWithCheckIns.totalKarmaFromRecords === 10,
    'AC-RM-008: accurately calculates summary with checkIns included',
  )
  passed += 1

  return { passed, total }
}

const result = runRecordManagementTestVectors()
console.log(`recordManagement test vectors: ${result.passed}/${result.total} passed`)

