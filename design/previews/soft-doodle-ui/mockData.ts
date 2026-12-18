import type { MetaphorId } from './metaphorCatalog'

export interface MockHabit {
  id: string
  name: string
  metaphor: MetaphorId
  libraryIconId: string
  karma: number
  streakText?: string
  allowMultiple?: boolean
  todayCount: number
  completedToday: boolean
  periodProgress: number
  periodTarget: number
  unit: string
}

export interface MockVision {
  id: string
  title: string
  horizon: string
  progressCount: number
  note: string
}

export interface MockTimelineEntry {
  id: string
  time: string
  kind: 'check-in' | 'expense' | 'event' | 'wish'
  title: string
  note?: string
  amount?: number
  karma?: number
  category?: string
  tags?: string[]
  duration?: string
  dateKey: string
}

export interface MockCalendarCell {
  dateKey: string
  day: number
  inMonth: boolean
  isToday?: boolean
  isFuture?: boolean
  inCurrentCycle?: boolean
  completedIcons: string[]
}

export interface MockWish {
  id: string
  name: string
  cost: number
  iconKey: 'book' | 'travel' | 'drink' | 'gift' | 'film'
  metaphor: MetaphorId
  note: string
  createdAt: string
  redeemedAt?: string
  fulfilledAt?: string
}

export const INITIAL_MOCK_HABITS: MockHabit[] = [
  {
    id: 'h-read',
    name: '晨间阅读 20 分钟',
    metaphor: 'book',
    libraryIconId: 'flower-pink',
    karma: 15,
    streakText: '连胜 6 天',
    todayCount: 1,
    completedToday: true,
    periodProgress: 5,
    periodTarget: 5,
    unit: '天',
  },
  {
    id: 'h-water',
    name: '喝够温水',
    metaphor: 'plant',
    libraryIconId: 'flower-blue',
    karma: 5,
    allowMultiple: true,
    todayCount: 2,
    completedToday: true,
    periodProgress: 4,
    periodTarget: 7,
    unit: '天',
  },
  {
    id: 'h-walk',
    name: '傍晚出门散步',
    metaphor: 'seed',
    libraryIconId: 'flower-orange',
    karma: 10,
    streakText: '连胜 3 天',
    todayCount: 0,
    completedToday: false,
    periodProgress: 3,
    periodTarget: 5,
    unit: '天',
  },
  {
    id: 'h-sleep',
    name: '23:00 前放下手机',
    metaphor: 'stamp',
    libraryIconId: 'moon-blue',
    karma: 12,
    todayCount: 0,
    completedToday: false,
    periodProgress: 2,
    periodTarget: 5,
    unit: '天',
  },
]

export const MOCK_VISIONS: MockVision[] = [
  {
    id: 'v-1',
    title: '整理一本属于自己的植物观察手账',
    horizon: '本季度',
    progressCount: 4,
    note: '每周拍两张路边树叶，配一段短记录',
  },
  {
    id: 'v-2',
    title: '学会做三道不看菜谱的清爽家常菜',
    horizon: '今年内',
    progressCount: 2,
    note: '已完成番茄炖牛腩、蒜蓉西兰花',
  },
]

export const MOCK_TIMELINE_BY_DATE: Record<string, MockTimelineEntry[]> = {
  '2026-12-03': [
    {
      id: 'tl-1',
      time: '12:18',
      kind: 'expense',
      title: '餐饮／午餐',
      category: '餐饮／午餐',
      amount: 26.5,
      note: '街角热乎乎的番茄蛋面，加了一颗荷包蛋',
      tags: ['好好吃饭'],
      karma: 5,
      dateKey: '2026-12-03',
    },
    {
      id: 'tl-2',
      time: '09:40',
      kind: 'event',
      title: '给阳台的迷迭香换盆松土',
      duration: '25 分钟',
      note: '新芽冒出来两厘米了，阳光刚好照在窗台。',
      tags: ['生活秩序', '植物'],
      karma: 8,
      dateKey: '2026-12-03',
    },
    {
      id: 'tl-3',
      time: '08:15',
      kind: 'check-in',
      title: '晨间阅读 20 分钟',
      note: '读完《瓦尔登湖》第三章',
      tags: ['阅读'],
      karma: 15,
      dateKey: '2026-12-03',
    },
    {
      id: 'tl-4',
      time: '07:50',
      kind: 'check-in',
      title: '喝够温水（第 2 次）',
      karma: 5,
      dateKey: '2026-12-03',
    },
  ],
  '2026-12-02': [
    {
      id: 'tl-5',
      time: '19:20',
      kind: 'check-in',
      title: '傍晚出门散步',
      note: '绕河边走了 35 分钟，风很柔和。',
      karma: 10,
      dateKey: '2026-12-02',
    },
    {
      id: 'tl-6',
      time: '14:05',
      kind: 'expense',
      title: '餐饮／咖啡',
      category: '餐饮／咖啡',
      amount: 18,
      note: '燕麦拿铁半糖',
      tags: ['咖啡'],
      dateKey: '2026-12-02',
    },
  ],
}

export const MOCK_CALENDAR_DAYS: MockCalendarCell[] = [
  { dateKey: '2026-11-30', day: 30, inMonth: false, inCurrentCycle: true, completedIcons: ['flower-pink'] },
  { dateKey: '2026-12-01', day: 1, inMonth: true, inCurrentCycle: true, completedIcons: ['flower-pink', 'flower-blue'] },
  { dateKey: '2026-12-02', day: 2, inMonth: true, inCurrentCycle: true, completedIcons: ['flower-pink', 'flower-orange', 'flower-blue'] },
  { dateKey: '2026-12-03', day: 3, inMonth: true, isToday: true, inCurrentCycle: true, completedIcons: ['flower-pink', 'flower-blue'] },
  { dateKey: '2026-12-04', day: 4, inMonth: true, isFuture: true, inCurrentCycle: true, completedIcons: [] },
  { dateKey: '2026-12-05', day: 5, inMonth: true, isFuture: true, inCurrentCycle: true, completedIcons: [] },
  { dateKey: '2026-12-06', day: 6, inMonth: true, isFuture: true, inCurrentCycle: true, completedIcons: [] },
  { dateKey: '2026-12-07', day: 7, inMonth: true, isFuture: true, completedIcons: [] },
  { dateKey: '2026-12-08', day: 8, inMonth: true, isFuture: true, completedIcons: [] },
  { dateKey: '2026-12-09', day: 9, inMonth: true, isFuture: true, completedIcons: [] },
  { dateKey: '2026-12-10', day: 10, inMonth: true, isFuture: true, completedIcons: [] },
  { dateKey: '2026-12-11', day: 11, inMonth: true, isFuture: true, completedIcons: [] },
  { dateKey: '2026-12-12', day: 12, inMonth: true, isFuture: true, completedIcons: [] },
  { dateKey: '2026-12-13', day: 13, inMonth: true, isFuture: true, completedIcons: [] },
]

export const MOCK_WEEKLY_REPORT = {
  periodTitle: '2026 年 · 第 49 周（示例）',
  rangeText: '11 月 30 日 — 12 月 6 日 · 截至今日',
  recordCount: 28,
  activeDays: 4,
  checkInCount: 16,
  timedMinutes: 260,
  karmaEarned: 145,
  karmaSpent: 50,
  karmaNet: 95,
  days: [
    { date: '11-30', label: '一', records: 7, future: false },
    { date: '12-01', label: '二', records: 6, future: false },
    { date: '12-02', label: '三', records: 9, future: false },
    { date: '12-03', label: '四', records: 6, future: false },
    { date: '12-04', label: '五', records: 0, future: true },
    { date: '12-05', label: '六', records: 0, future: true },
    { date: '12-06', label: '日', records: 0, future: true },
  ],
  habits: [
    {
      id: 'wr-1',
      name: '晨间阅读',
      iconId: 'flower-pink',
      daily: [1, 1, 1, 1, -1, -1, -1],
      count: 4,
      target: 5,
      timedMinutes: 95,
    },
    {
      id: 'wr-2',
      name: '喝够温水',
      iconId: 'flower-blue',
      daily: [3, 2, 3, 2, -1, -1, -1],
      count: 10,
      target: 7,
      timedMinutes: 0,
    },
    {
      id: 'wr-3',
      name: '傍晚散步',
      iconId: 'flower-orange',
      daily: [1, 0, 1, 0, -1, -1, -1],
      count: 2,
      target: 4,
      timedMinutes: 75,
    },
  ],
  expenseTotalCents: 24850,
  expenseCount: 9,
  categories: [
    { category: '餐饮', cents: 14200, percent: 57, color: '#638d79' },
    { category: '日用', cents: 5450, percent: 22, color: '#d2bd93' },
    { category: '交通', cents: 2800, percent: 11, color: '#93aeb4' },
    { category: '书与文具', cents: 2400, percent: 10, color: '#cfaa9b' },
  ],
  themes: [
    { name: '好好吃饭', count: 6, color: '#5b826c' },
    { name: '晨读', count: 4, color: '#8f6b56' },
    { name: '植物与窗台', count: 3, color: '#648394' },
    { name: '散步放空', count: 2, color: '#877099' },
  ],
  moments: [
    {
      id: 'm-1',
      date: '12 月 3 日',
      source: '事件',
      title: '给阳台的迷迭香换盆松土',
      note: '新芽冒出来两厘米了，阳光刚好照在窗台。',
    },
    {
      id: 'm-2',
      date: '12 月 2 日',
      source: '打卡',
      title: '傍晚出门散步',
      note: '绕河边走了 35 分钟，风很柔和，顺路买了一束洋甘菊。',
    },
    {
      id: 'm-3',
      date: '11 月 30 日',
      source: '消费',
      title: '餐饮／早餐 · ¥14.00',
      note: '热豆浆配菜包，早起十分钟的感觉真好。',
    },
  ],
  defaultReflection: '这周节奏慢了一点，但每天早上翻开书的 20 分钟都很踏实。下周继续给傍晚留一点散步的空隙。',
}

export const INITIAL_MOCK_WISHES: MockWish[] = [
  {
    id: 'w-1',
    name: '去街角手冲店喝一杯瑰夏配巴斯克',
    cost: 60,
    iconKey: 'drink',
    metaphor: 'gift',
    note: '挑一个不下雨的周六下午，带一本书坐窗边。',
    createdAt: '2026-11-18',
  },
  {
    id: 'w-2',
    name: '买一本精装《植物图鉴》',
    cost: 160,
    iconKey: 'book',
    metaphor: 'book',
    note: '放在书桌边，作为今年坚持阅读的小奖励。',
    createdAt: '2026-11-21',
  },
  {
    id: 'w-3',
    name: '去近郊山谷住一晚看星星',
    cost: 320,
    iconKey: 'travel',
    metaphor: 'plant',
    note: '不排满行程，只在露台泡茶听风。',
    createdAt: '2026-11-25',
  },
  {
    id: 'w-4',
    name: '选一支喜欢的钢笔替换尖',
    cost: 50,
    iconKey: 'gift',
    metaphor: 'ticket',
    note: '已经兑换成奖票，这周末去文具店试写。',
    createdAt: '2026-11-10',
    redeemedAt: '2026-12-01',
  },
  {
    id: 'w-5',
    name: '买一束新鲜小雏菊放在书桌',
    cost: 30,
    iconKey: 'gift',
    metaphor: 'plant',
    note: '花期比想象中长，每次抬头都很开心。',
    createdAt: '2026-11-02',
    redeemedAt: '2026-11-09',
    fulfilledAt: '2026-11-11',
  },
]
