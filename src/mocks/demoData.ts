import type {
  CheckIn,
  EventRecord,
  HabitPlan,
  KarmaEntry,
  Tag,
  Transaction,
} from '../types/domain'
import { getTodayAt } from '../lib/date'

export const demoTags: Tag[] = [
  { id: 'tag-health', name: '健康', color: '#5e7d68', karmaPoints: 2 },
  { id: 'tag-focus', name: '专注', color: '#59758f', karmaPoints: 3 },
  { id: 'tag-impulse', name: '冲动', color: '#b65d54', karmaPoints: -2 },
]

export const demoHabitPlans: HabitPlan[] = [
  {
    id: 'plan-healthy-life',
    name: '健康生活',
    description: '用温和、可持续的节奏照顾身体。',
    schedule: { period: 'week', interval: 1 },
    habits: [
      {
        id: 'habit-running',
        name: '跑步',
        schedule: { period: 'week', interval: 1 },
        target: { type: 'completion-days', count: 3 },
        karmaPoints: 5,
        allowMultipleCheckInsPerDay: false,
        tagIds: ['tag-health'],
      },
      {
        id: 'habit-sleep-early',
        name: '早睡',
        schedule: { period: 'week', interval: 1 },
        target: { type: 'completion-days', count: 5 },
        karmaPoints: 5,
        allowMultipleCheckInsPerDay: false,
        tagIds: ['tag-health'],
      },
      {
        id: 'habit-drink-water',
        name: '喝水',
        schedule: { period: 'week', interval: 1 },
        target: { type: 'check-in-count', count: 21 },
        karmaPoints: 1,
        allowMultipleCheckInsPerDay: true,
        tagIds: ['tag-health'],
      },
    ],
  },
]

export const demoPeriodProgress: Record<string, number> = {
  'habit-running': 2,
  'habit-sleep-early': 4,
  'habit-drink-water': 12,
}

export const demoTodayCounts: Record<string, number> = {
  'habit-running': 0,
  'habit-sleep-early': 0,
  'habit-drink-water': 0,
}

export const demoCheckIns: CheckIn[] = [
  {
    id: 'demo-water-morning',
    habitId: 'habit-drink-water',
    occurredAt: getTodayAt(9, 40),
    karmaPoints: 1,
    tagIds: ['tag-health'],
  },
  {
    id: 'demo-water-noon',
    habitId: 'habit-drink-water',
    occurredAt: getTodayAt(11, 5),
    karmaPoints: 1,
    tagIds: ['tag-health'],
  },
  {
    id: 'demo-water-afternoon',
    habitId: 'habit-drink-water',
    occurredAt: getTodayAt(14, 10),
    karmaPoints: 1,
    tagIds: ['tag-health'],
  },
]

export const demoTransactions: Transaction[] = [
  {
    id: 'demo-tx-1',
    type: 'expense',
    amount: 28.5,
    currency: 'CNY',
    category: '餐饮',
    occurredAt: getTodayAt(12, 15),
    note: '工作日轻食午餐',
    tagIds: ['tag-health'],
  },
  {
    id: 'demo-tx-2',
    type: 'expense',
    amount: 58.0,
    currency: 'CNY',
    category: '生活',
    occurredAt: getTodayAt(15, 30),
    note: '购买降噪耳塞与收纳盒',
    tagIds: ['tag-focus'],
  },
  {
    id: 'demo-tx-3',
    type: 'expense',
    amount: 35.0,
    currency: 'CNY',
    category: '餐饮',
    occurredAt: new Date(Date.now() - 86400000).toISOString(),
    note: '深夜冲动夜宵烧烤',
    tagIds: ['tag-impulse'],
  },
]

export const demoEventRecords: EventRecord[] = [
  {
    id: 'demo-ev-1',
    title: '晨间专注阅读 45 分钟',
    occurredAt: getTodayAt(8, 20),
    note: '精读《卡片笔记写作法》',
    tagIds: ['tag-focus'],
  },
  {
    id: 'demo-ev-2',
    title: '户外公园慢跑 5 公里',
    occurredAt: new Date(Date.now() - 86400000).toISOString(),
    note: '平均配速 6:10，心率良好',
    tagIds: ['tag-health'],
  },
]

export const demoKarmaEntries: KarmaEntry[] = [
  {
    id: 'demo-ke-tx-1',
    points: 2,
    source: { type: 'transaction', recordId: 'demo-tx-1', label: '餐饮' },
    detail: '快捷记账：餐饮',
    occurredAt: getTodayAt(12, 15),
  },
  {
    id: 'demo-ke-tx-2',
    points: 3,
    source: { type: 'transaction', recordId: 'demo-tx-2', label: '生活' },
    detail: '快捷记账：生活',
    occurredAt: getTodayAt(15, 30),
  },
  {
    id: 'demo-ke-tx-3',
    points: -2,
    source: { type: 'transaction', recordId: 'demo-tx-3', label: '餐饮' },
    detail: '快捷记账：餐饮',
    occurredAt: new Date(Date.now() - 86400000).toISOString(),
  },
  {
    id: 'demo-ke-ev-1',
    points: 3,
    source: {
      type: 'event',
      recordId: 'demo-ev-1',
      label: '晨间专注阅读 45 分钟',
    },
    detail: '生活事件：晨间专注阅读 45 分钟',
    occurredAt: getTodayAt(8, 20),
  },
  {
    id: 'demo-ke-ev-2',
    points: 2,
    source: {
      type: 'event',
      recordId: 'demo-ev-2',
      label: '户外公园慢跑 5 公里',
    },
    detail: '生活事件：户外公园慢跑 5 公里',
    occurredAt: new Date(Date.now() - 86400000).toISOString(),
  },
]

