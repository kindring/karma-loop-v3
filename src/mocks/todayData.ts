import type { TimelineItem } from '../features/dashboard/types'
import { getTodayAt } from '../lib/date'

export const demoKarmaTotal = 126
export const demoTodayKarma = 8

export const demoTodayTimeline: TimelineItem[] = [
  {
    id: 'demo-morning-reading',
    type: 'event',
    title: '晨间阅读',
    occurredAt: getTodayAt(8, 30),
    karmaPoints: 5,
  },
  {
    id: 'demo-lunch-expense',
    type: 'transaction',
    title: '午餐支出',
    occurredAt: getTodayAt(12, 20),
    amount: -25,
    currency: 'CNY',
  },
  {
    id: 'demo-water-afternoon',
    type: 'check-in',
    title: '喝水',
    occurredAt: getTodayAt(14, 10),
    karmaPoints: 1,
  },
  {
    id: 'demo-water-noon',
    type: 'check-in',
    title: '喝水',
    occurredAt: getTodayAt(11, 5),
    karmaPoints: 1,
  },
  {
    id: 'demo-water-morning',
    type: 'check-in',
    title: '喝水',
    occurredAt: getTodayAt(9, 40),
    karmaPoints: 1,
  },
]
