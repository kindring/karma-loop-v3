export type HabitPeriod = 'day' | 'week' | 'month'

export interface HabitSchedule {
  period: HabitPeriod
  interval: number
}

export interface HabitTarget {
  type: 'completion-days' | 'check-in-count'
  count: number
}

export interface HabitTargetHistoryEntry {
  untilDateKey: string
  target: HabitTarget
}

export type HabitIconId =
  | 'flower-pink'
  | 'bear-yellow'
  | 'flower-blue'
  | 'flower-purple'
  | 'flower-orange'
  | 'star-gold'
  | 'bunny-lilac'
  | 'moon-blue'

/** Formal habit visual ID supporting both legacy 8 decorative IDs and life/decor semantic IDs. */
export type HabitVisualIconId = HabitIconId | `life.${string}` | `decor.${string}`

export interface Habit {
  id: string
  name: string
  description?: string
  schedule: HabitSchedule
  target: HabitTarget
  karmaPoints: number
  allowMultipleCheckInsPerDay: boolean
  tagIds: string[]
  iconId?: HabitVisualIconId
  timed?: boolean
  expectedDurationMinutes?: number
  rewardTiming?: 'start' | 'end'
  streakBonusPerPeriod?: number
  streakBonusCap?: number
  targetHistory?: HabitTargetHistoryEntry[]
  dayStartHour?: number
  sortOrder?: number
  archivedAt?: string
}

export interface HabitPlan {
  id: string
  name: string
  description?: string
  schedule?: HabitSchedule
  sortOrder?: number
  habits: Habit[]
}

export interface CheckIn {
  id: string
  groupId?: string
  habitId: string
  occurredAt: string
  karmaPoints: number
  note?: string
  tagIds: string[]
}

export interface Transaction {
  id: string
  type: 'income' | 'expense'
  amount: number
  currency: string
  category: string
  subcategory?: string
  categoryPaths?: Array<{ category: string; subcategory?: string }>
  categoryAllocation?: CategoryAllocation
  quickOptionId?: string
  occurredAt: string
  note?: string
  tagIds: string[]
}

export interface CategoryAllocation {
  mode: 'equal' | 'ratio' | 'manual'
  values?: Record<string, number>
}

export interface CategoryAllocationDefault {
  mode: 'equal' | 'ratio'
  weights?: Record<string, number>
}

export interface EventRecord {
  id: string
  title: string
  occurredAt: string
  startedAt?: string
  note?: string
  tagIds: string[]
  visionId?: string
}

export interface TimedActivityPause {
  pausedAt: string
  resumedAt?: string
}

export interface TimedActivity {
  id: string
  title: string
  habitId?: string
  startedAt: string
  autoEndAt?: string
  endedAt?: string
  endReason?: 'manual' | 'auto'
  pausedAt?: string
  pauses?: TimedActivityPause[]
  tagIds: string[]
  rewardTiming?: 'start' | 'end'
  rewardPoints?: number
  checkInId?: string
  eventRecordId?: string
  visionId?: string
}

export interface TagGroup {
  id: string
  name: string
  order: number
  isPreset?: boolean
}

export interface Tag {
  id: string
  name: string
  color: string
  karmaPoints: number
  note?: string
  searchTerms?: string[]
  groupId?: string
  pinned?: boolean
  archivedAt?: string
}

export interface KarmaEntry {
  id: string
  points: number
  source: {
    type: 'check-in' | 'transaction' | 'event' | 'manual' | 'shop'
    recordId?: string
    label: string
  }
  detail: string
  occurredAt: string
}

export interface Wish {
  id: string
  name: string
  cost: number
  createdAt: string
  note?: string
  iconId?: HabitVisualIconId
  redeemedAt?: string
  fulfilledAt?: string
}

export interface FloristryUnlock {
  assetId: string
  cost: number
  unlockedAt: string
}

export interface Bouquet {
  flowerIds: [string, string, string]
  ribbonId: string
  paperId: string
  wrapId: string
}

export type VisionHorizon = 'week' | 'month' | 'long-term'
export type VisionStatus = 'backlog' | 'active' | 'done'

export interface Vision {
  id: string
  title: string
  note?: string
  horizon: VisionHorizon
  status: VisionStatus
  tagIds: string[]
  createdAt: string
  updatedAt: string
  completedAt?: string
  progressCount?: number
  lastProgressedAt?: string
}
