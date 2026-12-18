import { create } from 'zustand'
import { isSameHabitDay, isToday } from '../lib/date'
import {
  clampSortOrder,
  placeWithUniqueSortOrder,
  reindexSortOrder,
} from '../lib/sortOrder'
import {
  calculateHabitStreak,
  recordHabitTargetHistory,
} from '../lib/habitStreak'
import {
  formatVisionCompletionTitle,
  formatVisionCreatedTitle,
  formatVisionProgressTitle,
} from '../lib/visions'
import {
  demoCheckIns,
  demoEventRecords,
  demoHabitPlans,
  demoKarmaEntries,
  demoTags,
  demoTransactions,
} from '../mocks/demoData'
import {
  buildRecordTagPrototypeResult,
  findSameNameTag,
  formatSignedKarma,
  resolveOccurredAt,
} from '../lib/recordTags'
import {
  cascadeDeleteTag,
  mergeTagIntoTarget,
  normalizeTagGroups,
  validateTagDraft,
} from '../lib/tagManagement'
import { emptyPersistentData, loadPersistentData } from '../lib/storage'
import type { PersistentData } from '../lib/storage'
import { runShopAction, saveAccountData } from '../lib/accountSync'
import { basicBouquet, findShopAsset } from '../features/shop/shopCatalog'
import { applyAppTheme, type AppThemeId } from '../lib/appTheme'
import {
  allocateCents,
  allocationDefault,
  allocationKey,
  topCategories,
} from '../lib/expensePeriod'
import {
  findSubcategory,
  getCategoryOptions,
  getSubcategoryOptions,
  getTransactionCategoryPaths,
  isCategoryPathReferenced,
  normalizeCategoryName,
  normalizeCategoryPaths,
} from '../lib/transactionSubcategories'
import type {
  CategoryPath,
  CustomSubcategories,
} from '../lib/transactionSubcategories'
import type { ExpenseShortcutRule } from '../lib/expenseShortcuts'
import { normalizeStoredHabitIconId } from '../components/icons/habitIconCatalog'
import type {
  CheckIn,
  EventRecord,
  Habit,
  HabitPlan,
  HabitVisualIconId,
  KarmaEntry,
  Tag,
  TagGroup,
  Transaction,
  TimedActivity,
  CategoryAllocation,
  CategoryAllocationDefault,
  Wish,
  Vision,
  VisionHorizon,
  VisionStatus,
  FloristryUnlock,
  Bouquet,
} from '../types/domain'

export interface TransactionInput {
  amount: number
  category: string
  subcategory?: string
  categoryPaths?: CategoryPath[]
  categoryAllocation?: CategoryAllocation | null
  saveAllocationDefault?: boolean
  quickOptionId?: string
  note?: string
  tagIds: string[]
  occurredAtLocal: string
}

export interface UpdateTransactionInput extends TransactionInput {
  id: string
}

export interface EventRecordInput {
  title: string
  note?: string
  tagIds: string[]
  occurredAtLocal: string
}

export interface UpdateEventRecordInput extends EventRecordInput {
  id: string
  startedAtLocal?: string
}

interface KarmaNotification {
  id: number
  message: string
  tone: 'success' | 'info'
  undoTransactionId?: string
}

export interface PrototypeState {
  hydrateAccount: (
    data: PersistentData,
    options?: { serverKarmaBalance?: number | null },
  ) => void
  clearAccount: () => void
  themeId?: AppThemeId
  setThemeId: (themeId: AppThemeId) => void
  habitPlans: HabitPlan[]
  independentHabits: Habit[]
  activePlanId: string
  checkIns: CheckIn[]
  timedActivities: TimedActivity[]
  transactions: Transaction[]
  eventRecords: EventRecord[]
  karmaEntries: KarmaEntry[]
  tags: Tag[]
  tagGroups: TagGroup[]
  customSubcategories: CustomSubcategories
  customCategories: string[]
  expenseCategories?: string[]
  shortcutRules: Record<string, ExpenseShortcutRule>
  categoryAllocationDefaults: Record<string, CategoryAllocationDefault>
  wishes: Wish[]
  visions: Vision[]
  floristryUnlocks: FloristryUnlock[]
  bouquet: Bouquet
  weeklyReflections: Record<string, string>
  saveWeeklyReflection: (weekStart: string, value: string) => void
  transactionBaseKarma: number
  setTransactionBaseKarma: (points: number) => void
  addVision: (
    input: {
      title: string
      note?: string
      horizon?: VisionHorizon
      status?: VisionStatus
      tagIds?: string[]
    },
    now?: Date,
  ) => boolean
  updateVision: (
    id: string,
    updates: {
      title?: string
      note?: string
      horizon?: VisionHorizon
      status?: VisionStatus
      tagIds?: string[]
    },
    now?: Date,
  ) => boolean
  setVisionStatus: (
    id: string,
    status: VisionStatus,
    options?: { recordCompletionEvent?: boolean; completionNote?: string },
    now?: Date,
  ) => boolean
  recordVisionProgress: (id: string, progressNote?: string, now?: Date) => boolean
  startVisionTimer: (id: string, autoEndAt?: string | null, now?: Date) => boolean
  deleteVision: (id: string) => void
  addWish: (name: string, cost: number, note?: string, iconId?: HabitVisualIconId) => boolean
  updateWish: (id: string, name: string, cost: number, note?: string, iconId?: HabitVisualIconId | '') => boolean
  deleteWish: (id: string) => void
  redeemWish: (id: string) => Promise<boolean>
  fulfillWish: (id: string) => Promise<boolean>
  unlockFloristryAsset: (assetId: string) => Promise<boolean>
  selectBouquetAsset: (assetId: string, flowerIndex?: number) => boolean
  basePeriodProgress: Record<string, number>
  baseTodayCounts: Record<string, number>
  baseKarmaTotal: number
  baseTodayKarma: number
  notification: KarmaNotification | null
  setActivePlanId: (planId: string) => void
  addCheckIn: (habitId: string, now?: Date, note?: string) => void
  updateCheckIn: (
    checkInId: string,
    updates: { occurredAt?: string; note?: string },
  ) => boolean
  startHabitTimer: (habitId: string, autoEndAt?: string, now?: Date) => boolean
  startEventTimer: (
    title: string,
    tagIds: string[],
    autoEndAt?: string | null,
    now?: Date,
  ) => boolean
  finishTimedActivity: (id: string, now?: Date) => void
  pauseTimedActivity: (id: string, now?: Date) => void
  resumeTimedActivity: (id: string, now?: Date) => void
  cancelTimedActivity: (id: string, now?: Date) => void
  postponeTimedActivity: (id: string, minutes: 10 | 30, now?: Date) => void
  reconcileTimedActivities: (now?: Date) => void
  deleteTimedActivity: (id: string) => void
  updateTimedActivity: (
    id: string,
    startedAt: string,
    endedAt: string,
    title: string,
    note?: string,
  ) => boolean
  backfillTimedActivity: (
    title: string,
    startedAt: string,
    endedAt: string,
    tagIds: string[],
    habitId?: string,
    note?: string,
  ) => boolean
  undoCheckIn: (checkInId: string) => void
  mergeCheckIns: (ids: string[]) => boolean
  splitCheckInGroup: (groupId: string) => void
  addOrReuseTag: (name: string, karmaPoints: number) => Tag
  addTag: (draft: {
    name: string
    color?: string
    karmaPoints: number
    note?: string
    searchTerms?: string[]
    groupId?: string
    pinned?: boolean
  }) => Tag
  updateTag: (
    tagId: string,
    updates: {
      name: string
      color?: string
      karmaPoints: number
      note?: string
      searchTerms?: string[]
      groupId?: string
      pinned?: boolean
    },
  ) => boolean
  archiveTag: (tagId: string) => void
  restoreTag: (tagId: string) => void
  togglePinTag: (tagId: string) => void
  mergeTag: (sourceTagId: string, targetTagId: string) => boolean
  addTagGroup: (name: string) => TagGroup | null
  renameTagGroup: (groupId: string, name: string) => boolean
  deleteTagGroup: (groupId: string) => boolean
  reorderTagGroups: (activeGroupId: string, overGroupId: string) => void
  deleteTag: (tagId: string) => void
  addOrReuseSubcategory: (category: string, name: string) => string
  addOrReuseCategory: (name: string) => string
  renameCategory: (oldName: string, newName: string) => boolean
  deleteCategory: (name: string) => boolean
  reorderCategories: (activeName: string, overName: string) => void
  renameSubcategory: (
    category: string,
    oldName: string,
    newName: string,
  ) => boolean
  deleteSubcategory: (category: string, name: string) => boolean
  saveShortcutRule: (id: string, rule: ExpenseShortcutRule) => void
  removeCategoryAllocationDefault: (key: string) => void
  addTransaction: (input: TransactionInput, now?: Date) => boolean
  updateTransaction: (input: UpdateTransactionInput, now?: Date) => boolean
  deleteTransaction: (transactionId: string) => void
  addEventRecord: (input: EventRecordInput, now?: Date) => boolean
  updateEventRecord: (input: UpdateEventRecordInput, now?: Date) => boolean
  deleteEventRecord: (eventRecordId: string) => void
  addHabit: (planId: string, habitData: Omit<Habit, 'id'>) => void
  updateHabit: (
    habitId: string,
    updates: Partial<Omit<Habit, 'id'>>,
    targetPlanId?: string,
  ) => void
  deleteHabit: (habitId: string) => void
  restoreHabit: (habitId: string) => void
  reorderHabits: (
    scope: 'independent' | string,
    activeHabitId: string,
    overHabitId: string,
  ) => void
  reorderHabitPlans: (activePlanId: string, overPlanId: string) => void
  addHabitPlan: (
    name: string,
    description?: string,
    period?: Habit['schedule']['period'],
    sortOrder?: number,
  ) => string
  updateHabitPlan: (
    planId: string,
    updates: {
      name?: string
      description?: string
      schedule?: Habit['schedule']
      sortOrder?: number
    },
  ) => void
  deleteHabitPlan: (planId: string) => void
  notifyComingSoon: (label: string) => void
  clearNotification: (notificationId: number) => void
}

let checkInSequence = 0
let notificationSequence = 0
let tagSequence = 0
let recordSequence = 0

function effectiveScheduleForHabit(
  state: Pick<PrototypeState, 'habitPlans'>,
  habit: Habit,
) {
  const plan = state.habitPlans.find((item) =>
    item.habits.some((member) => member.id === habit.id),
  )
  return plan
    ? (plan.schedule ?? { period: 'week' as const, interval: 1 })
    : habit.schedule
}

function nextNotification(
  message: string,
  tone: KarmaNotification['tone'],
  undoTransactionId?: string,
) {
  notificationSequence += 1
  return { id: notificationSequence, message, tone, undoTransactionId }
}

const persistedData = loadPersistentData()

function syncStorage(state: PrototypeState) {
  saveAccountData({
    themeId: state.themeId,
    habitPlans: state.habitPlans,
    independentHabits: state.independentHabits,
    activePlanId: state.activePlanId,
    checkIns: state.checkIns,
    timedActivities: state.timedActivities,
    transactions: state.transactions,
    eventRecords: state.eventRecords,
    karmaEntries: state.karmaEntries,
    tags: state.tags,
    tagGroups: state.tagGroups,
    customSubcategories: state.customSubcategories,
    customCategories: state.customCategories,
    expenseCategories: state.expenseCategories,
    shortcutRules: state.shortcutRules,
    categoryAllocationDefaults: state.categoryAllocationDefaults,
    wishes: state.wishes,
    visions: state.visions,
    floristryUnlocks: state.floristryUnlocks,
    bouquet: state.bouquet,
    weeklyReflections: state.weeklyReflections,
    transactionBaseKarma: state.transactionBaseKarma,
  })
}

function renameCategoryReferences(
  state: PrototypeState,
  category: string,
  subcategory: string | undefined,
  newName: string,
) {
  const matches = (path: CategoryPath) =>
    normalizeCategoryName(path.category) === category &&
    (!subcategory || path.subcategory === subcategory)
  const renamePath = (path: CategoryPath): CategoryPath =>
    matches(path)
      ? subcategory
        ? { ...path, subcategory: newName }
        : { ...path, category: newName }
      : path
  const affected = new Map<string, Transaction>()
  const transactions = state.transactions.map((transaction) => {
    const paths = getTransactionCategoryPaths(transaction)
    if (!paths.some(matches)) return transaction
    const categoryPaths = paths.map(renamePath)
    const updated = {
      ...transaction,
      categoryPaths,
      category: categoryPaths[0]?.category ?? '未分类',
      subcategory: categoryPaths[0]?.subcategory,
      categoryAllocation:
        !subcategory && transaction.categoryAllocation?.values
          ? {
            ...transaction.categoryAllocation,
            values: Object.fromEntries(
              Object.entries(transaction.categoryAllocation.values).map(
                ([name, value]) => [
                  name === category ? newName : name,
                  value,
                ],
              ),
            ),
          }
          : transaction.categoryAllocation,
    }
    affected.set(transaction.id, updated)
    return updated
  })
  const karmaEntries = state.karmaEntries.map((entry) => {
    const transaction =
      entry.source.type === 'transaction'
        ? affected.get(entry.source.recordId ?? '')
        : undefined
    return transaction
      ? {
        ...entry,
        source: { ...entry.source, label: transaction.category },
        detail: `快捷记账：${transaction.category}`,
      }
      : entry
  })
  const shortcutRules = Object.fromEntries(
    Object.entries(state.shortcutRules).map(([id, rule]) => [
      id,
      { ...rule, categoryPaths: rule.categoryPaths.map(renamePath) },
    ]),
  ) as Record<string, ExpenseShortcutRule>
  const categoryAllocationDefaults = Object.fromEntries(
    Object.entries(state.categoryAllocationDefaults).map(([key, rule]) => {
      if (subcategory) return [key, rule]
      const names = JSON.parse(key) as string[]
      const renamed = names.map((name) => (name === category ? newName : name))
      return [
        allocationKey(renamed),
        rule.weights
          ? {
            ...rule,
            weights: Object.fromEntries(
              Object.entries(rule.weights).map(([name, value]) => [
                name === category ? newName : name,
                value,
              ]),
            ),
          }
          : rule,
      ]
    }),
  ) as Record<string, CategoryAllocationDefault>
  return {
    transactions,
    karmaEntries,
    shortcutRules,
    categoryAllocationDefaults,
  }
}

function customSubcategoryKey(
  category: string,
  name: string,
  customSubcategories: CustomSubcategories,
): string | null {
  if (customSubcategories[category]?.includes(name)) return category
  if (category === '日用' && customSubcategories['生活']?.includes(name))
    return '生活'
  return null
}

function finishTimerInState(
  state: PrototypeState,
  timer: TimedActivity,
  endedAt: string,
  reason: 'manual' | 'auto',
) {
  if (timer.endedAt) return state
  const closedPauses =
    timer.pausedAt && timer.pauses?.length
      ? timer.pauses.map((p, idx) =>
        idx === timer.pauses!.length - 1 && !p.resumedAt
          ? { ...p, resumedAt: endedAt }
          : p,
      )
      : timer.pauses
  const finished: TimedActivity = {
    ...timer,
    endedAt,
    endReason: reason,
    ...(closedPauses ? { pauses: closedPauses } : {}),
  }
  delete finished.pausedAt
  let checkIns = state.checkIns
  let eventRecords = state.eventRecords
  let karmaEntries = state.karmaEntries
  if (timer.habitId) {
    const checkInId = `timed-check-in-${timer.id}`
    finished.checkInId = checkInId
    if (!checkIns.some((item) => item.id === checkInId)) {
      checkIns = [
        {
          id: checkInId,
          habitId: timer.habitId,
          occurredAt: endedAt,
          karmaPoints:
            timer.rewardTiming === 'start' ? 0 : (timer.rewardPoints ?? 0),
          tagIds: timer.tagIds,
        },
        ...checkIns,
      ]
    }
  } else {
    const eventRecordId = `timed-event-${timer.id}`
    finished.eventRecordId = eventRecordId
    if (!eventRecords.some((item) => item.id === eventRecordId)) {
      eventRecords = [
        {
          id: eventRecordId,
          title: timer.title,
          occurredAt: endedAt,
          tagIds: timer.tagIds,
          ...(timer.visionId ? { visionId: timer.visionId } : {}),
        },
        ...eventRecords,
      ]
    }
    if (
      !karmaEntries.some(
        (item) =>
          item.source.type === 'event' &&
          item.source.recordId === eventRecordId,
      )
    ) {
      const tags = buildRecordTagPrototypeResult(state.tags, timer.tagIds)
      karmaEntries = [
        {
          id: `timed-karma-${timer.id}`,
          points: tags.karma.points,
          source: {
            type: 'event',
            recordId: eventRecordId,
            label: timer.title,
          },
          detail: `生活事件：${timer.title}`,
          occurredAt: endedAt,
        },
        ...karmaEntries,
      ]
    }
  }
  return {
    timedActivities: state.timedActivities.map((item) =>
      item.id === timer.id ? finished : item,
    ),
    checkIns,
    eventRecords,
    karmaEntries,
    notification: nextNotification(
      `${timer.title}${reason === 'auto' ? '已自动结束' : '已结束'}`,
      'success',
    ),
  }
}

function removeTimerInState(state: PrototypeState, timer: TimedActivity) {
  return {
    timedActivities: state.timedActivities.filter(
      (item) => item.id !== timer.id,
    ),
    checkIns: state.checkIns.filter((item) => item.id !== timer.checkInId),
    eventRecords: state.eventRecords.filter(
      (item) => item.id !== timer.eventRecordId,
    ),
    karmaEntries: state.karmaEntries.filter(
      (item) =>
        !(
          item.source.type === 'check-in' && item.source.recordId === timer.id
        ) &&
        !(
          item.source.type === 'event' &&
          item.source.recordId === timer.eventRecordId
        ),
    ),
  }
}

export const usePrototypeStore = create<PrototypeState>((set, get) => ({
  hydrateAccount: (data, options) => {
    applyAppTheme(data.themeId ?? 'classic-green')
    const loadedKarma =
      data.checkIns.reduce((sum, item) => sum + item.karmaPoints, 0) +
      data.karmaEntries.reduce((sum, item) => sum + item.points, 0)
    const baseKarmaTotal =
      typeof options?.serverKarmaBalance === 'number' &&
      Number.isFinite(options.serverKarmaBalance)
        ? options.serverKarmaBalance - loadedKarma
        : 0
    set({
      ...data,
      themeId: data.themeId,
      independentHabits: data.independentHabits ?? [],
      timedActivities: data.timedActivities ?? [],
      customSubcategories: data.customSubcategories ?? {},
      customCategories: data.customCategories ?? [],
      expenseCategories: data.expenseCategories,
      tagGroups: normalizeTagGroups(data.tagGroups),
      shortcutRules: data.shortcutRules ?? {},
      categoryAllocationDefaults: data.categoryAllocationDefaults ?? {},
      wishes: data.wishes ?? [],
      visions: data.visions ?? [],
      floristryUnlocks: data.floristryUnlocks ?? [],
      bouquet: data.bouquet ?? basicBouquet,
      weeklyReflections: data.weeklyReflections ?? {},
      transactionBaseKarma:
        typeof data.transactionBaseKarma === 'number' &&
        Number.isInteger(data.transactionBaseKarma) &&
        data.transactionBaseKarma >= 0 &&
        data.transactionBaseKarma <= 100
          ? data.transactionBaseKarma
          : 0,
      basePeriodProgress: {},
      baseTodayCounts: {},
      baseKarmaTotal,
      baseTodayKarma: 0,
      notification: null,
    })
  },
  clearAccount: () => {
    applyAppTheme('classic-green')
    set({
      ...emptyPersistentData(),
      themeId: undefined,
      tagGroups: normalizeTagGroups(undefined),
      expenseCategories: undefined,
      transactionBaseKarma: 0,
      basePeriodProgress: {},
      baseTodayCounts: {},
      baseKarmaTotal: 0,
      baseTodayKarma: 0,
      notification: null,
    })
  },
  themeId: persistedData?.themeId,
  setThemeId: (themeId) =>
    set((state) => {
      applyAppTheme(themeId)
      syncStorage({ ...state, themeId })
      return { themeId }
    }),
  habitPlans: persistedData?.habitPlans ?? demoHabitPlans,
  independentHabits: persistedData?.independentHabits ?? [],
  activePlanId: persistedData?.activePlanId ?? demoHabitPlans[0]?.id ?? '',
  checkIns: persistedData?.checkIns ?? demoCheckIns,
  timedActivities: persistedData?.timedActivities ?? [],
  transactions: persistedData?.transactions ?? demoTransactions,
  eventRecords: persistedData?.eventRecords ?? demoEventRecords,
  karmaEntries: persistedData?.karmaEntries ?? demoKarmaEntries,
  tags: persistedData?.tags ?? [...demoTags],
  tagGroups: normalizeTagGroups(persistedData?.tagGroups),
  customSubcategories: persistedData?.customSubcategories ?? {},
  customCategories: persistedData?.customCategories ?? [],
  expenseCategories: persistedData?.expenseCategories,
  shortcutRules: persistedData?.shortcutRules ?? {},
  categoryAllocationDefaults: persistedData?.categoryAllocationDefaults ?? {},
  wishes: persistedData?.wishes ?? [],
  visions: persistedData?.visions ?? [],
  floristryUnlocks: persistedData?.floristryUnlocks ?? [],
  bouquet: persistedData?.bouquet ?? basicBouquet,
  weeklyReflections: persistedData?.weeklyReflections ?? {},
  transactionBaseKarma:
    typeof persistedData?.transactionBaseKarma === 'number' &&
    Number.isInteger(persistedData.transactionBaseKarma) &&
    persistedData.transactionBaseKarma >= 0 &&
    persistedData.transactionBaseKarma <= 100
      ? persistedData.transactionBaseKarma
      : 0,
  setTransactionBaseKarma: (points) =>
    set((state) => {
      const clamped = Math.max(0, Math.min(100, Math.floor(Number(points) || 0)))
      const nextState = {
        transactionBaseKarma: clamped,
        notification: nextNotification(
          clamped > 0
            ? `已设置每笔记账基础奖励 +${clamped} Karma`
            : '已关闭记账基础 Karma 奖励',
          'success',
        ),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  saveWeeklyReflection: (weekStart, value) => set((state) => {
    const weeklyReflections = { ...state.weeklyReflections }
    if (value.trim()) weeklyReflections[weekStart] = value
    else delete weeklyReflections[weekStart]
    syncStorage({ ...state, weeklyReflections })
    return { weeklyReflections }
  }),
  basePeriodProgress: {},
  baseTodayCounts: {},
  baseKarmaTotal: 115,
  baseTodayKarma: 0,
  notification: null,
  setActivePlanId: (activePlanId) =>
    set((state) => {
      const nextState = { activePlanId }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  addCheckIn: (habitId, now = new Date(), note) =>
    set((state) => {
      const habit = [
        ...state.independentHabits,
        ...state.habitPlans.flatMap((plan) => plan.habits),
      ].find((item) => item.id === habitId)

      if (!habit) return state

      const runtimeTodayCount = state.checkIns.filter(
        (item) =>
          item.habitId === habitId &&
          isSameHabitDay(item.occurredAt, now, habit.dayStartHour),
      ).length
      const isBackfill = !isToday(now.toISOString())
      if (!habit.allowMultipleCheckInsPerDay && runtimeTodayCount > 0) {
        return {
          notification: nextNotification(
            `${habit.name}${isBackfill ? '当日' : '今日'}已完成`,
            'info',
          ),
        }
      }

      checkInSequence += 1
      const streak = calculateHabitStreak(
        habit,
        state.checkIns,
        now,
        effectiveScheduleForHabit(state, habit),
      )
      const normalizedNote = note?.trim() || undefined
      const checkIn: CheckIn = {
        id: `runtime-check-in-${Date.now()}-${checkInSequence}`,
        habitId,
        occurredAt: now.toISOString(),
        karmaPoints: streak.effectiveKarmaPoints,
        ...(normalizedNote ? { note: normalizedNote } : {}),
        tagIds: habit.tagIds,
      }

      const nextState = {
        checkIns: [checkIn, ...state.checkIns],
        notification: nextNotification(
          `${habit.name}${isBackfill ? '补录' : '记录'}成功，Karma ${formatSignedKarma(streak.effectiveKarmaPoints)}${streak.bonusPoints > 0 ? `（含连胜 +${streak.bonusPoints}）` : ''}`,
          'success',
        ),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  updateCheckIn: (checkInId, updates) => {
    let updated = false
    set((state) => {
      const existing = state.checkIns.find((item) => item.id === checkInId)
      if (!existing) return state
      let nextOccurredAt = existing.occurredAt
      if (updates.occurredAt !== undefined) {
        const parsed = new Date(updates.occurredAt)
        if (!Number.isFinite(parsed.getTime()) || parsed > new Date()) {
          return state
        }
        nextOccurredAt = parsed.toISOString()
      }
      const nextNote =
        updates.note !== undefined
          ? updates.note.trim() || undefined
          : existing.note
      const nextCheckIns = state.checkIns.map((item) =>
        item.id === checkInId
          ? {
              ...item,
              occurredAt: nextOccurredAt,
              note: nextNote,
            }
          : item,
      )
      updated = true
      const nextState = {
        checkIns: nextCheckIns,
        notification: nextNotification('打卡记录已更新', 'success'),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return updated
  },
  startHabitTimer: (habitId, autoEndAt, now = new Date()) => {
    let started = false
    set((state) => {
      const habit = [
        ...state.independentHabits,
        ...state.habitPlans.flatMap((plan) => plan.habits),
      ].find((item) => item.id === habitId)
      if (
        !habit?.timed ||
        state.timedActivities.some(
          (item) => item.habitId === habitId && !item.endedAt,
        )
      )
        return state
      const deadline = autoEndAt
        ? new Date(autoEndAt)
        : new Date(now.getTime() + 30 * 60_000)
      if (!Number.isFinite(deadline.getTime()) || deadline <= now) return state
      const id = `timed-${globalThis.crypto?.randomUUID?.() ?? `${now.getTime()}-${Math.random()}`}`
      const streak = calculateHabitStreak(
        habit,
        state.checkIns,
        now,
        effectiveScheduleForHabit(state, habit),
      )
      const timer: TimedActivity = {
        id,
        title: habit.name,
        habitId,
        startedAt: now.toISOString(),
        autoEndAt: deadline.toISOString(),
        tagIds: [...habit.tagIds],
        rewardTiming: habit.rewardTiming ?? 'end',
        rewardPoints: streak.effectiveKarmaPoints,
      }
      const reward: KarmaEntry[] =
        timer.rewardTiming === 'start'
          ? [
            {
              id: `timed-start-karma-${id}`,
              points: streak.effectiveKarmaPoints,
              source: { type: 'check-in', recordId: id, label: habit.name },
              detail: `计时习惯：${habit.name}`,
              occurredAt: timer.startedAt,
            },
          ]
          : []
      const nextState = {
        timedActivities: [timer, ...state.timedActivities],
        karmaEntries: [...reward, ...state.karmaEntries],
        notification: nextNotification(`${habit.name}计时已开始`, 'success'),
      }
      started = true
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return started
  },
  startEventTimer: (title, tagIds, autoEndAt, now = new Date()) => {
    let started = false
    set((state) => {
      const cleanTitle = title.trim()
      const deadline = autoEndAt === null
        ? null
        : autoEndAt
          ? new Date(autoEndAt)
          : new Date(now.getTime() + 30 * 60_000)
      if (
        !cleanTitle ||
        (deadline && (!Number.isFinite(deadline.getTime()) || deadline <= now))
      )
        return state
      const id = `timed-${globalThis.crypto?.randomUUID?.() ?? `${now.getTime()}-${Math.random()}`}`
      const selected = buildRecordTagPrototypeResult(
        state.tags,
        tagIds,
      ).selectedTags
      const timer: TimedActivity = {
        id,
        title: cleanTitle,
        startedAt: now.toISOString(),
        ...(deadline ? { autoEndAt: deadline.toISOString() } : {}),
        tagIds: selected.map((tag) => tag.id),
      }
      const nextState = {
        timedActivities: [timer, ...state.timedActivities],
        notification: nextNotification(`${cleanTitle}计时已开始`, 'success'),
      }
      started = true
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return started
  },
  finishTimedActivity: (id, now = new Date()) =>
    set((state) => {
      const timer = state.timedActivities.find(
        (item) => item.id === id && !item.endedAt,
      )
      if (!timer) return state
      const automatic = Boolean(
        !timer.pausedAt &&
        timer.autoEndAt &&
        now.getTime() >= new Date(timer.autoEndAt).getTime(),
      )
      const nextState = finishTimerInState(
        state,
        timer,
        automatic ? timer.autoEndAt! : now.toISOString(),
        automatic ? 'auto' : 'manual',
      )
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  pauseTimedActivity: (id, now = new Date()) =>
    set((state) => {
      const timer = state.timedActivities.find(
        (item) => item.id === id && !item.endedAt && !item.pausedAt,
      )
      if (!timer) return state
      const nowIso = now.toISOString()
      const nextState = {
        timedActivities: state.timedActivities.map((item) =>
          item.id === id
            ? {
              ...item,
              pausedAt: nowIso,
              pauses: [...(item.pauses ?? []), { pausedAt: nowIso }],
            }
            : item,
        ),
        notification: nextNotification(`${timer.title}已暂停`, 'info'),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  resumeTimedActivity: (id, now = new Date()) =>
    set((state) => {
      const timer = state.timedActivities.find(
        (item) => item.id === id && !item.endedAt && Boolean(item.pausedAt),
      )
      if (!timer || !timer.pausedAt) return state
      const nowIso = now.toISOString()
      const pausedMs = Math.max(0, now.getTime() - new Date(timer.pausedAt).getTime())
      const nextPauses =
        timer.pauses && timer.pauses.length > 0
          ? timer.pauses.map((p, idx) =>
            idx === timer.pauses!.length - 1 && !p.resumedAt
              ? { ...p, resumedAt: nowIso }
              : p,
          )
          : [{ pausedAt: timer.pausedAt, resumedAt: nowIso }]
      const nextAutoEndAt = timer.autoEndAt
        ? new Date(new Date(timer.autoEndAt).getTime() + pausedMs).toISOString()
        : undefined
      const nextState = {
        timedActivities: state.timedActivities.map((item) => {
          if (item.id !== id) return item
          const updated: TimedActivity = {
            ...item,
            ...(nextAutoEndAt ? { autoEndAt: nextAutoEndAt } : {}),
            pauses: nextPauses,
          }
          delete updated.pausedAt
          return updated
        }),
        notification: nextNotification(`${timer.title}已继续计时`, 'success'),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  cancelTimedActivity: (id, now = new Date()) =>
    set((state) => {
      const timer = state.timedActivities.find(
        (item) => item.id === id && !item.endedAt,
      )
      if (!timer) return state
      if (
        !timer.pausedAt &&
        timer.autoEndAt &&
        new Date(timer.autoEndAt).getTime() <= now.getTime()
      ) {
        const nextState = finishTimerInState(
          state,
          timer,
          timer.autoEndAt!,
          'auto',
        )
        syncStorage({ ...state, ...nextState })
        return nextState
      }
      const nextState = {
        ...removeTimerInState(state, timer),
        notification: nextNotification(`${timer.title}计时已取消`, 'info'),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  postponeTimedActivity: (id, minutes, now = new Date()) =>
    set((state) => {
      const timer = state.timedActivities.find(
        (item) => item.id === id && !item.endedAt,
      )
      if (!timer) return state
      if (timer.autoEndAt && new Date(timer.autoEndAt).getTime() <= now.getTime()) {
        const nextState = finishTimerInState(
          state,
          timer,
          timer.autoEndAt!,
          'auto',
        )
        syncStorage({ ...state, ...nextState })
        return nextState
      }
      const nextState = {
        timedActivities: state.timedActivities.map((item) =>
          item.id === id
            ? {
              ...item,
              autoEndAt: new Date(
                now.getTime() + minutes * 60_000,
              ).toISOString(),
            }
            : item,
        ),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  reconcileTimedActivities: (now = new Date()) =>
    set((state) => {
      let nextState: PrototypeState = state
      for (const timer of state.timedActivities) {
        if (
          !timer.endedAt &&
          !timer.pausedAt &&
          timer.autoEndAt &&
          new Date(timer.autoEndAt).getTime() <= now.getTime()
        )
          nextState = {
            ...nextState,
            ...finishTimerInState(nextState, timer, timer.autoEndAt, 'auto'),
          }
      }
      if (nextState !== state) syncStorage(nextState)
      return nextState
    }),
  deleteTimedActivity: (id) =>
    set((state) => {
      const timer = state.timedActivities.find((item) => item.id === id)
      if (!timer) return state
      const nextState = {
        ...removeTimerInState(state, timer),
        notification: nextNotification('计时记录已删除', 'info'),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  updateTimedActivity: (id, startedAt, endedAt, title, note) => {
    let updated = false
    set((state) => {
      const timer = state.timedActivities.find(
        (item) => item.id === id && item.endedAt,
      )
      const start = new Date(startedAt),
        end = new Date(endedAt)
      if (
        !timer ||
        !title.trim() ||
        !Number.isFinite(start.getTime()) ||
        !Number.isFinite(end.getTime()) ||
        start > end ||
        end > new Date()
      )
        return state
      const hasNote = note !== undefined
      const normalizedNote = hasNote ? note.trim() || undefined : undefined
      const nextState = {
        timedActivities: state.timedActivities.map((item) =>
          item.id === id
            ? {
              ...item,
              title: title.trim(),
              startedAt: start.toISOString(),
              endedAt: end.toISOString(),
            }
            : item,
        ),
        checkIns: state.checkIns.map((item) =>
          item.id === timer.checkInId
            ? {
              ...item,
              occurredAt: end.toISOString(),
              ...(hasNote ? { note: normalizedNote } : {}),
            }
            : item,
        ),
        eventRecords: state.eventRecords.map((item) =>
          item.id === timer.eventRecordId
            ? {
              ...item,
              title: title.trim(),
              occurredAt: end.toISOString(),
              ...(hasNote ? { note: normalizedNote } : {}),
            }
            : item,
        ),
        karmaEntries: state.karmaEntries.map((item) =>
          item.source.type === 'check-in' && item.source.recordId === id
            ? { ...item, occurredAt: start.toISOString() }
            : item.source.type === 'event' &&
              item.source.recordId === timer.eventRecordId
              ? {
                ...item,
                occurredAt: end.toISOString(),
                source: { ...item.source, label: title.trim() },
                detail: `生活事件：${title.trim()}`,
              }
              : item,
        ),
      }
      updated = true
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return updated
  },
  backfillTimedActivity: (title, startedAt, endedAt, tagIds, habitId, note) => {
    let saved = false
    set((state) => {
      const start = new Date(startedAt),
        end = new Date(endedAt)
      if (
        !title.trim() ||
        !Number.isFinite(start.getTime()) ||
        !Number.isFinite(end.getTime()) ||
        start > end ||
        end > new Date()
      )
        return state
      const habit = habitId
        ? [
          ...state.independentHabits,
          ...state.habitPlans.flatMap((plan) => plan.habits),
        ].find((item) => item.id === habitId)
        : undefined
      if (habitId && !habit) return state
      const id = `timed-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`}`
      const habitRewardPoints = habit
        ? calculateHabitStreak(
            habit,
            state.checkIns,
            habit.rewardTiming === 'start' ? start : end,
            effectiveScheduleForHabit(state, habit),
          ).effectiveKarmaPoints
        : undefined
      const timer: TimedActivity = {
        id,
        title: title.trim(),
        habitId,
        startedAt: start.toISOString(),
        endedAt: end.toISOString(),
        endReason: 'manual',
        tagIds: habit
          ? [...habit.tagIds]
          : buildRecordTagPrototypeResult(state.tags, tagIds).selectedTags.map(
            (tag) => tag.id,
          ),
        rewardTiming: habit?.rewardTiming ?? 'end',
        rewardPoints: habitRewardPoints,
      }
      const completed = finishTimerInState(
        { ...state, timedActivities: [timer] },
        { ...timer, endedAt: undefined },
        timer.endedAt!,
        'manual',
      )
      const finishedTimer = completed.timedActivities.find(
        (item) => item.id === id,
      )!
      const normalizedNote = note?.trim() || undefined
      const nextState = {
        ...completed,
        checkIns: normalizedNote && finishedTimer.checkInId
          ? completed.checkIns.map((item) =>
              item.id === finishedTimer.checkInId
                ? { ...item, note: normalizedNote }
                : item,
            )
          : completed.checkIns,
        eventRecords: normalizedNote && finishedTimer.eventRecordId
          ? completed.eventRecords.map((item) =>
              item.id === finishedTimer.eventRecordId
                ? { ...item, note: normalizedNote }
                : item,
            )
          : completed.eventRecords,
        timedActivities: [finishedTimer, ...state.timedActivities],
        karmaEntries:
          habit?.rewardTiming === 'start'
            ? [
              {
                id: `timed-start-karma-${id}`,
                points: habitRewardPoints ?? habit.karmaPoints,
                source: {
                  type: 'check-in' as const,
                  recordId: id,
                  label: habit.name,
                },
                detail: `计时习惯：${habit.name}`,
                occurredAt: timer.startedAt,
              },
              ...completed.karmaEntries,
            ]
            : completed.karmaEntries,
      }
      saved = true
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return saved
  },
  undoCheckIn: (checkInId) =>
    set((state) => {
      const checkIn = state.checkIns.find((item) => item.id === checkInId)
      if (!checkIn) return state
      const linkedTimer = state.timedActivities.find(
        (item) => item.checkInId === checkInId,
      )
      const facts = linkedTimer
        ? { ...state, ...removeTimerInState(state, linkedTimer) }
        : state

      const habit = [
        ...state.independentHabits,
        ...state.habitPlans.flatMap((plan) => plan.habits),
      ].find((item) => item.id === checkIn.habitId)

      const remaining = facts.checkIns.filter((item) => item.id !== checkInId)
      const groupMembers = remaining.filter(
        (item) => item.groupId === checkIn.groupId,
      )
      const nextState = {
        ...(linkedTimer ? removeTimerInState(state, linkedTimer) : {}),
        checkIns:
          checkIn.groupId && groupMembers.length === 1
            ? remaining.map((item) =>
              item.id === groupMembers[0]?.id
                ? { ...item, groupId: undefined }
                : item,
            )
            : remaining,
        notification: nextNotification(
          `${habit?.name ?? '习惯'}打卡已撤销`,
          'info',
        ),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  mergeCheckIns: (ids) => {
    const uniqueIds = new Set(ids)
    const current = get().checkIns
    const groupSizes = new Map<string, number>()
    for (const item of current) {
      if (item.groupId)
        groupSizes.set(item.groupId, (groupSizes.get(item.groupId) ?? 0) + 1)
    }
    if (
      uniqueIds.size < 2 ||
      current.filter(
        (item) =>
          uniqueIds.has(item.id) &&
          (!item.groupId || groupSizes.get(item.groupId) === 1),
      ).length !== uniqueIds.size
    )
      return false
    const groupId = `check-in-group-${globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`
    set((state) => {
      const nextState = {
        checkIns: state.checkIns.map((item) =>
          uniqueIds.has(item.id) ? { ...item, groupId } : item,
        ),
        notification: nextNotification('打卡已合并', 'success'),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return true
  },
  splitCheckInGroup: (groupId) =>
    set((state) => {
      if (!state.checkIns.some((item) => item.groupId === groupId)) return state
      const nextState = {
        checkIns: state.checkIns.map((item) =>
          item.groupId === groupId ? { ...item, groupId: undefined } : item,
        ),
        notification: nextNotification('已解除合并', 'info'),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  addOrReuseTag: (name, karmaPoints) => {
    let resolvedTag: Tag | undefined
    set((state) => {
      const existingTag = findSameNameTag(state.tags, name)
      if (existingTag) {
        resolvedTag = existingTag
        return state
      }

      tagSequence += 1
      const tag: Tag = {
        id: `runtime-tag-${Date.now()}-${tagSequence}`,
        name: name.trim(),
        color: '#7b6f91',
        karmaPoints,
      }
      resolvedTag = tag
      const nextState = { tags: [...state.tags, tag] }
      syncStorage({ ...state, ...nextState })
      return nextState
    })

    if (!resolvedTag) {
      throw new Error('标签创建失败')
    }
    return resolvedTag
  },
  addTag: (draft) => {
    let resolvedTag: Tag | undefined
    set((state) => {
      const validation = validateTagDraft(draft, state.tags)
      if (!validation.ok) {
        return { notification: nextNotification(validation.error, 'info') }
      }

      tagSequence += 1
      const normalizedNote = draft.note?.trim().slice(0, 80) || undefined
      const tag: Tag = {
        id: `runtime-tag-${Date.now()}-${tagSequence}`,
        name: validation.normalizedDraft.name,
        color: validation.normalizedDraft.color,
        karmaPoints: validation.normalizedDraft.karmaPoints,
        ...(normalizedNote ? { note: normalizedNote } : {}),
        searchTerms: draft.searchTerms,
        ...(draft.groupId ? { groupId: draft.groupId } : {}),
        ...(draft.pinned ? { pinned: true } : {}),
      }
      resolvedTag = tag
      const nextState = {
        tags: [...state.tags, tag],
        notification: nextNotification(`标签「${tag.name}」已创建`, 'success'),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    })

    if (!resolvedTag) {
      throw new Error('标签创建失败')
    }
    return resolvedTag
  },
  updateTag: (tagId, updates) => {
    let succeeded = false
    set((state) => {
      const existing = state.tags.find((t) => t.id === tagId)
      if (!existing) return state

      const validation = validateTagDraft(updates, state.tags, tagId)
      if (!validation.ok) {
        return { notification: nextNotification(validation.error, 'info') }
      }

      const nextTags = state.tags.map((t) =>
        t.id === tagId
          ? {
            ...t,
            name: validation.normalizedDraft.name,
            color: validation.normalizedDraft.color,
            karmaPoints: validation.normalizedDraft.karmaPoints,
            note:
              updates.note !== undefined
                ? updates.note.trim().slice(0, 80) || undefined
                : t.note,
            searchTerms: updates.searchTerms ?? t.searchTerms,
            groupId: updates.groupId !== undefined ? (updates.groupId || undefined) : t.groupId,
            pinned: updates.pinned !== undefined ? updates.pinned : t.pinned,
          }
          : t,
      )

      succeeded = true
      const nextState = {
        tags: nextTags,
        notification: nextNotification(
          `标签「${validation.normalizedDraft.name}」已更新`,
          'success',
        ),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return succeeded
  },
  deleteTag: (tagId) =>
    set((state) => {
      const targetTag = state.tags.find((t) => t.id === tagId)
      if (!targetTag) return state

      const cascaded = cascadeDeleteTag(
        tagId,
        state.tags,
        state.habitPlans,
        state.transactions,
        state.eventRecords,
        state.checkIns,
        state.independentHabits,
        state.visions,
      )

      const nextState = {
        ...cascaded,
        notification: nextNotification(
          `标签「${targetTag.name}」已删除`,
          'info',
        ),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  archiveTag: (tagId) =>
    set((state) => {
      const target = state.tags.find((t) => t.id === tagId)
      if (!target || target.archivedAt) return state
      const archivedAt = new Date().toISOString()
      const nextState = {
        tags: state.tags.map((t) =>
          t.id === tagId ? { ...t, archivedAt, pinned: false } : t,
        ),
        notification: nextNotification(`标签「${target.name}」已归档`, 'info'),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  restoreTag: (tagId) =>
    set((state) => {
      const target = state.tags.find((t) => t.id === tagId)
      if (!target || !target.archivedAt) return state
      const nextState = {
        tags: state.tags.map((t) => {
          if (t.id !== tagId) return t
          const rest = { ...t }
          delete rest.archivedAt
          return rest
        }),
        notification: nextNotification(`标签「${target.name}」已恢复`, 'success'),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  togglePinTag: (tagId) =>
    set((state) => {
      const target = state.tags.find((t) => t.id === tagId)
      if (!target || target.archivedAt) return state
      const nextPinned = !target.pinned
      const nextState = {
        tags: state.tags.map((t) =>
          t.id === tagId ? { ...t, pinned: nextPinned } : t,
        ),
        notification: nextNotification(
          nextPinned ? `已置顶「${target.name}」` : `已取消置顶「${target.name}」`,
          'info',
        ),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  mergeTag: (sourceTagId, targetTagId) => {
    let succeeded = false
    set((state) => {
      const source = state.tags.find((t) => t.id === sourceTagId)
      const target = state.tags.find((t) => t.id === targetTagId)
      if (!source || !target || sourceTagId === targetTagId) return state
      const merged = mergeTagIntoTarget(sourceTagId, targetTagId, state)
      if (!merged) return state
      succeeded = true
      const nextState = {
        ...merged,
        notification: nextNotification(
          `已将「${source.name}」合并至「${target.name}」（历史 Karma 保持不变）`,
          'success',
        ),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return succeeded
  },
  addTagGroup: (name) => {
    const clean = name.trim()
    if (!clean || clean.length > 20) return null
    let created: TagGroup | null = null
    set((state) => {
      if (
        state.tagGroups.some(
          (g) => g.name.toLocaleLowerCase() === clean.toLocaleLowerCase(),
        )
      ) {
        return { notification: nextNotification('已存在同名领域分组', 'info') }
      }
      const nextGroup: TagGroup = {
        id: `tag-group-${Date.now()}-${state.tagGroups.length + 1}`,
        name: clean,
        order: state.tagGroups.length,
      }
      created = nextGroup
      const nextState = {
        tagGroups: [...state.tagGroups, nextGroup],
        notification: nextNotification(`已新建领域「${clean}」`, 'success'),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return created
  },
  renameTagGroup: (groupId, name) => {
    const clean = name.trim()
    if (!clean || clean.length > 20) return false
    let succeeded = false
    set((state) => {
      if (!state.tagGroups.some((g) => g.id === groupId)) return state
      if (
        state.tagGroups.some(
          (g) =>
            g.id !== groupId &&
            g.name.toLocaleLowerCase() === clean.toLocaleLowerCase(),
        )
      ) {
        return { notification: nextNotification('已存在同名领域分组', 'info') }
      }
      succeeded = true
      const nextState = {
        tagGroups: state.tagGroups.map((g) =>
          g.id === groupId ? { ...g, name: clean } : g,
        ),
        notification: nextNotification(`领域已重命名为「${clean}」`, 'success'),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return succeeded
  },
  deleteTagGroup: (groupId) => {
    let succeeded = false
    set((state) => {
      const target = state.tagGroups.find((g) => g.id === groupId)
      if (!target) return state
      succeeded = true
      const nextGroups = state.tagGroups
        .filter((g) => g.id !== groupId)
        .map((g, idx) => ({ ...g, order: idx }))
      const nextTags = state.tags.map((t) => {
        if (t.groupId !== groupId) return t
        const rest = { ...t }
        delete rest.groupId
        return rest
      })
      const nextState = {
        tagGroups: nextGroups,
        tags: nextTags,
        notification: nextNotification(
          `已删除领域「${target.name}」，原有标签已移入未分组`,
          'info',
        ),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return succeeded
  },
  reorderTagGroups: (activeGroupId, overGroupId) =>
    set((state) => {
      if (activeGroupId === overGroupId) return state
      const fromIdx = state.tagGroups.findIndex((g) => g.id === activeGroupId)
      const toIdx = state.tagGroups.findIndex((g) => g.id === overGroupId)
      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return state
      const next = [...state.tagGroups]
      const [moved] = next.splice(fromIdx, 1)
      if (!moved) return state
      next.splice(toIdx, 0, moved)
      const nextGroups = next.map((g, idx) => ({ ...g, order: idx }))
      const nextState = { tagGroups: nextGroups }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  addOrReuseSubcategory: (category, name) => {
    const trimmed = name.trim()
    if (!trimmed) return ''
    let resolved = trimmed
    set((state) => {
      const existing = findSubcategory(
        category,
        trimmed,
        state.customSubcategories,
      )
      if (existing) {
        resolved = existing
        return state
      }
      const nextState = {
        customSubcategories: {
          ...state.customSubcategories,
          [category]: [...(state.customSubcategories[category] ?? []), trimmed],
        },
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return resolved
  },
  addOrReuseCategory: (name) => {
    const trimmed = normalizeCategoryName(name.trim())
    if (!trimmed) return ''
    let resolved = trimmed
    set((state) => {
      const currentOptions = getCategoryOptions(
        state.customCategories,
        state.expenseCategories,
      )
      const existing = currentOptions.find(
        (category) =>
          category.toLocaleLowerCase() === trimmed.toLocaleLowerCase(),
      )
      if (existing) {
        resolved = existing
        return state
      }
      const nextExpenseCategories = [...currentOptions, trimmed]
      const nextState = {
        customCategories: [...state.customCategories, trimmed],
        expenseCategories: nextExpenseCategories,
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return resolved
  },
  renameCategory: (oldName, newName) => {
    let succeeded = false
    set((state) => {
      const currentOptions = getCategoryOptions(
        state.customCategories,
        state.expenseCategories,
      )
      if (!currentOptions.includes(oldName)) return state
      const trimmed = normalizeCategoryName(newName.trim())
      if (!trimmed) return state
      if (trimmed === oldName) {
        succeeded = true
        return state
      }
      if (
        currentOptions.some(
          (item) =>
            item !== oldName &&
            item.toLocaleLowerCase() === trimmed.toLocaleLowerCase(),
        )
      )
        return state
      const customSubcategories = { ...state.customSubcategories }
      const children = customSubcategories[oldName]
      if (children) {
        customSubcategories[trimmed] = children
        delete customSubcategories[oldName]
      }
      const nextExpenseCategories = currentOptions.map((item) =>
        item === oldName ? trimmed : item,
      )
      const nextState = {
        ...renameCategoryReferences(state, oldName, undefined, trimmed),
        customCategories: state.customCategories.map((item) =>
          item === oldName ? trimmed : item,
        ),
        expenseCategories: nextExpenseCategories,
        customSubcategories,
      }
      succeeded = true
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return succeeded
  },
  deleteCategory: (name) => {
    let succeeded = false
    set((state) => {
      const currentOptions = getCategoryOptions(
        state.customCategories,
        state.expenseCategories,
      )
      if (
        !currentOptions.includes(name) ||
        currentOptions.length <= 1 ||
        isCategoryPathReferenced(
          name,
          undefined,
          state.transactions,
          state.shortcutRules,
        )
      )
        return state
      const customSubcategories = { ...state.customSubcategories }
      delete customSubcategories[name]
      const nextExpenseCategories = currentOptions.filter(
        (item) => item !== name,
      )
      const nextState = {
        customCategories: state.customCategories.filter(
          (item) => item !== name,
        ),
        expenseCategories: nextExpenseCategories,
        customSubcategories,
        categoryAllocationDefaults: Object.fromEntries(
          Object.entries(state.categoryAllocationDefaults).filter(
            ([key]) => !(JSON.parse(key) as string[]).includes(name),
          ),
        ) as Record<string, CategoryAllocationDefault>,
      }
      succeeded = true
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return succeeded
  },
  reorderCategories: (activeName, overName) =>
    set((state) => {
      if (activeName === overName) return state
      const currentOptions = getCategoryOptions(
        state.customCategories,
        state.expenseCategories,
      )
      const fromIdx = currentOptions.indexOf(activeName)
      const toIdx = currentOptions.indexOf(overName)
      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return state
      const next = [...currentOptions]
      const [moved] = next.splice(fromIdx, 1)
      if (!moved) return state
      next.splice(toIdx, 0, moved)
      const nextState = { expenseCategories: next }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  renameSubcategory: (category, oldName, newName) => {
    let succeeded = false
    set((state) => {
      const normalizedCategory = normalizeCategoryName(category)
      const key = customSubcategoryKey(
        normalizedCategory,
        oldName,
        state.customSubcategories,
      )
      const trimmed = newName.trim()
      if (!key || !trimmed) return state
      const children = state.customSubcategories[key]
      if (!children) return state
      if (trimmed === oldName) {
        succeeded = true
        return state
      }
      if (
        getSubcategoryOptions(
          normalizedCategory,
          state.customSubcategories,
        ).some(
          (item) =>
            item !== oldName &&
            item.toLocaleLowerCase() === trimmed.toLocaleLowerCase(),
        )
      )
        return state
      const nextState = {
        ...renameCategoryReferences(
          state,
          normalizedCategory,
          oldName,
          trimmed,
        ),
        customSubcategories: {
          ...state.customSubcategories,
          [key]: children.map((item) => (item === oldName ? trimmed : item)),
        },
      }
      succeeded = true
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return succeeded
  },
  deleteSubcategory: (category, name) => {
    let succeeded = false
    set((state) => {
      const normalizedCategory = normalizeCategoryName(category)
      const key = customSubcategoryKey(
        normalizedCategory,
        name,
        state.customSubcategories,
      )
      if (
        !key ||
        isCategoryPathReferenced(
          normalizedCategory,
          name,
          state.transactions,
          state.shortcutRules,
        )
      )
        return state
      const customSubcategories = { ...state.customSubcategories }
      const children = customSubcategories[key]
      if (!children) return state
      customSubcategories[key] = children.filter((item) => item !== name)
      if (customSubcategories[key].length === 0) delete customSubcategories[key]
      const nextState = { customSubcategories }
      succeeded = true
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return succeeded
  },
  saveShortcutRule: (id, rule) =>
    set((state) => {
      const nextState = {
        shortcutRules: { ...state.shortcutRules, [id]: rule },
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  removeCategoryAllocationDefault: (key) =>
    set((state) => {
      if (!state.categoryAllocationDefaults[key]) return state
      const categoryAllocationDefaults = { ...state.categoryAllocationDefaults }
      delete categoryAllocationDefaults[key]
      const nextState = { categoryAllocationDefaults }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  addTransaction: (input, now = new Date()) => {
    let succeeded = false
    set((state) => {
      if (!Number.isFinite(input.amount) || input.amount <= 0) return state
      const categoryPaths = normalizeCategoryPaths(
        input.categoryPaths ?? [
          { category: input.category, subcategory: input.subcategory },
        ],
        state.customSubcategories,
        state.customCategories,
        state.expenseCategories,
      )
      if (!categoryPaths) return state
      const primaryPath = categoryPaths[0]
      const categoryLabel = primaryPath?.category ?? '未分类'
      const categories = topCategories(categoryPaths)
      if (
        input.categoryAllocation &&
        (!allocateCents(input.amount, categories, input.categoryAllocation) ||
          categories.length < 2)
      )
        return state
      if (
        input.saveAllocationDefault &&
        input.categoryAllocation?.mode === 'ratio' &&
        Object.values(input.categoryAllocation.values ?? {}).reduce(
          (sum, value) => sum + value,
          0,
        ) !== 100
      )
        return state
      const occurredAt = resolveOccurredAt(input.occurredAtLocal, now)
      if (!occurredAt.ok) {
        return { notification: nextNotification(occurredAt.error, 'info') }
      }

      const tagResult = buildRecordTagPrototypeResult(state.tags, input.tagIds)
      const validTagIds = tagResult.selectedTags.map((tag) => tag.id)
      recordSequence += 1
      const recordId = `runtime-transaction-${now.getTime()}-${recordSequence}`
      const transaction: Transaction = {
        id: recordId,
        type: 'expense',
        amount: input.amount,
        currency: 'CNY',
        category: categoryLabel,
        subcategory: primaryPath?.subcategory,
        categoryPaths,
        categoryAllocation: input.categoryAllocation ?? undefined,
        quickOptionId: input.quickOptionId,
        occurredAt: occurredAt.value,
        note: input.note?.trim() || undefined,
        tagIds: validTagIds,
      }
      const baseKarma = Math.max(0, Math.floor(state.transactionBaseKarma ?? 0))
      const entry: KarmaEntry = {
        id: `runtime-karma-${now.getTime()}-${recordSequence}`,
        points: tagResult.karma.points + baseKarma,
        source: { type: 'transaction', recordId, label: categoryLabel },
        detail: `快捷记账：${categoryLabel}`,
        occurredAt: occurredAt.value,
      }
      succeeded = true
      const nextState = {
        transactions: [transaction, ...state.transactions],
        karmaEntries: [entry, ...state.karmaEntries],
        categoryAllocationDefaults:
          input.saveAllocationDefault && input.categoryAllocation
            ? {
              ...state.categoryAllocationDefaults,
              [allocationKey(categories)]: allocationDefault(
                input.categoryAllocation,
              ),
            }
            : state.categoryAllocationDefaults,
        notification: nextNotification(
          `记账 ¥${input.amount}，Karma ${formatSignedKarma(entry.points)}`,
          'success',
          recordId,
        ),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return succeeded
  },
  updateTransaction: (input, now = new Date()) => {
    let succeeded = false
    set((state) => {
      if (!Number.isFinite(input.amount) || input.amount <= 0) return state
      const categoryPaths = normalizeCategoryPaths(
        input.categoryPaths ?? [
          { category: input.category, subcategory: input.subcategory },
        ],
        state.customSubcategories,
        state.customCategories,
        state.expenseCategories,
      )
      if (!categoryPaths) return state
      const primaryPath = categoryPaths[0]
      const categoryLabel = primaryPath?.category ?? '未分类'
      const target = state.transactions.find((t) => t.id === input.id)
      if (!target) return state
      const categories = topCategories(categoryPaths)
      const categoryAllocation =
        input.categoryAllocation === undefined
          ? target.categoryAllocation
          : (input.categoryAllocation ?? undefined)
      if (
        categoryAllocation &&
        (!allocateCents(input.amount, categories, categoryAllocation) ||
          categories.length < 2)
      )
        return state
      if (
        input.saveAllocationDefault &&
        categoryAllocation?.mode === 'ratio' &&
        Object.values(categoryAllocation.values ?? {}).reduce(
          (sum, value) => sum + value,
          0,
        ) !== 100
      )
        return state

      let occurredAtStr = target.occurredAt
      if (input.occurredAtLocal) {
        const parsed = resolveOccurredAt(input.occurredAtLocal, now)
        if (!parsed.ok) {
          return { notification: nextNotification(parsed.error, 'info') }
        }
        occurredAtStr = parsed.value
      }

      const tagResult = buildRecordTagPrototypeResult(state.tags, input.tagIds)
      const validTagIds = tagResult.selectedTags.map((tag) => tag.id)

      const updatedTransaction: Transaction = {
        ...target,
        amount: input.amount,
        category: categoryLabel,
        subcategory: primaryPath?.subcategory,
        categoryPaths,
        categoryAllocation,
        quickOptionId: input.quickOptionId ?? target.quickOptionId,
        note: input.note?.trim() || undefined,
        tagIds: validTagIds,
        occurredAt: occurredAtStr,
      }

      const nextTransactions = state.transactions.map((t) =>
        t.id === input.id ? updatedTransaction : t,
      )

      const baseKarma = Math.max(0, Math.floor(state.transactionBaseKarma ?? 0))
      const totalTransactionPoints = tagResult.karma.points + baseKarma
      let foundEntry = false
      const nextKarmaEntries = state.karmaEntries.map((entry) => {
        if (
          entry.source.type === 'transaction' &&
          entry.source.recordId === input.id
        ) {
          foundEntry = true
          return {
            ...entry,
            points: totalTransactionPoints,
            source: { ...entry.source, label: categoryLabel },
            detail: `快捷记账：${categoryLabel}`,
            occurredAt: occurredAtStr,
          }
        }
        return entry
      })

      if (!foundEntry) {
        recordSequence += 1
        nextKarmaEntries.unshift({
          id: `runtime-karma-${now.getTime()}-${recordSequence}`,
          points: totalTransactionPoints,
          source: {
            type: 'transaction',
            recordId: input.id,
            label: categoryLabel,
          },
          detail: `快捷记账：${categoryLabel}`,
          occurredAt: occurredAtStr,
        })
      }

      succeeded = true
      const nextState = {
        transactions: nextTransactions,
        karmaEntries: nextKarmaEntries,
        categoryAllocationDefaults:
          input.saveAllocationDefault && categoryAllocation
            ? {
              ...state.categoryAllocationDefaults,
              [allocationKey(categories)]:
                allocationDefault(categoryAllocation),
            }
            : state.categoryAllocationDefaults,
        notification: nextNotification(
          `记账已更新 ¥${input.amount}，Karma ${formatSignedKarma(tagResult.karma.points)}`,
          'success',
        ),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return succeeded
  },
  deleteTransaction: (transactionId) =>
    set((state) => {
      const nextTransactions = state.transactions.filter(
        (t) => t.id !== transactionId,
      )
      const nextKarmaEntries = state.karmaEntries.filter(
        (entry) =>
          !(
            entry.source.type === 'transaction' &&
            entry.source.recordId === transactionId
          ),
      )
      const nextState = {
        transactions: nextTransactions,
        karmaEntries: nextKarmaEntries,
        notification: nextNotification('记账记录已删除', 'info'),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  addEventRecord: (input, now = new Date()) => {
    let succeeded = false
    set((state) => {
      const title = input.title.trim()
      if (!title) return state
      const occurredAt = resolveOccurredAt(input.occurredAtLocal, now)
      if (!occurredAt.ok) {
        return { notification: nextNotification(occurredAt.error, 'info') }
      }

      const tagResult = buildRecordTagPrototypeResult(state.tags, input.tagIds)
      const validTagIds = tagResult.selectedTags.map((tag) => tag.id)
      recordSequence += 1
      const recordId = `runtime-event-${now.getTime()}-${recordSequence}`
      const eventRecord: EventRecord = {
        id: recordId,
        title,
        occurredAt: occurredAt.value,
        note: input.note?.trim() || undefined,
        tagIds: validTagIds,
      }
      const entry: KarmaEntry = {
        id: `runtime-karma-${now.getTime()}-${recordSequence}`,
        points: tagResult.karma.points,
        source: { type: 'event', recordId, label: title },
        detail: `生活事件：${title}`,
        occurredAt: occurredAt.value,
      }
      succeeded = true
      const nextState = {
        eventRecords: [eventRecord, ...state.eventRecords],
        karmaEntries: [entry, ...state.karmaEntries],
        notification: nextNotification(
          `事件「${title}」已记录，Karma ${formatSignedKarma(entry.points)}`,
          'success',
        ),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return succeeded
  },
  updateEventRecord: (input, now = new Date()) => {
    let succeeded = false
    set((state) => {
      const title = input.title.trim()
      if (!title) return state
      const target = state.eventRecords.find((e) => e.id === input.id)
      if (!target) return state

      let occurredAtStr = target.occurredAt
      if (input.occurredAtLocal) {
        const parsed = resolveOccurredAt(input.occurredAtLocal, now)
        if (!parsed.ok) {
          return { notification: nextNotification(parsed.error, 'info') }
        }
        occurredAtStr = parsed.value
      }

      const linkedTimer = state.timedActivities.find(
        (item) => item.eventRecordId === input.id,
      )
      let startedAt = target.startedAt
      if (!linkedTimer && input.startedAtLocal !== undefined) {
        if (input.startedAtLocal) {
          const parsedStart = new Date(input.startedAtLocal)
          if (!Number.isFinite(parsedStart.getTime())) {
            return { notification: nextNotification('请输入有效的开始时间', 'info') }
          }
          startedAt = parsedStart.toISOString()
        } else {
          startedAt = undefined
        }
      }
      if (startedAt && (new Date(startedAt).getTime() > new Date(occurredAtStr).getTime() || new Date(startedAt).getTime() > now.getTime())) {
        return { notification: nextNotification('开始时间不能晚于结束时间或当前时间', 'info') }
      }

      const tagResult = buildRecordTagPrototypeResult(state.tags, input.tagIds)
      const validTagIds = tagResult.selectedTags.map((tag) => tag.id)

      const updatedEvent: EventRecord = {
        ...target,
        title,
        note: input.note?.trim() || undefined,
        tagIds: validTagIds,
        occurredAt: occurredAtStr,
        startedAt,
      }

      const nextEventRecords = state.eventRecords.map((e) =>
        e.id === input.id ? updatedEvent : e,
      )
      if (
        linkedTimer &&
        new Date(occurredAtStr) < new Date(linkedTimer.startedAt)
      )
        return {
          notification: nextNotification('结束时间不能早于开始时间', 'info'),
        }

      let foundEntry = false
      const nextKarmaEntries = state.karmaEntries.map((entry) => {
        if (
          entry.source.type === 'event' &&
          entry.source.recordId === input.id
        ) {
          foundEntry = true
          return {
            ...entry,
            points: tagResult.karma.points,
            source: { ...entry.source, label: title },
            detail: `生活事件：${title}`,
            occurredAt: occurredAtStr,
          }
        }
        return entry
      })

      if (!foundEntry) {
        recordSequence += 1
        nextKarmaEntries.unshift({
          id: `runtime-karma-${now.getTime()}-${recordSequence}`,
          points: tagResult.karma.points,
          source: { type: 'event', recordId: input.id, label: title },
          detail: `生活事件：${title}`,
          occurredAt: occurredAtStr,
        })
      }

      succeeded = true
      const nextState = {
        eventRecords: nextEventRecords,
        karmaEntries: nextKarmaEntries,
        timedActivities: linkedTimer
          ? state.timedActivities.map((item) =>
            item.id === linkedTimer.id
              ? {
                ...item,
                title,
                tagIds: validTagIds,
                endedAt: occurredAtStr,
              }
              : item,
          )
          : state.timedActivities,
        notification: nextNotification(
          `事件「${title}」已更新，Karma ${formatSignedKarma(tagResult.karma.points)}`,
          'success',
        ),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return succeeded
  },
  deleteEventRecord: (eventRecordId) =>
    set((state) => {
      const linkedTimer = state.timedActivities.find(
        (item) => item.eventRecordId === eventRecordId,
      )
      const removed = linkedTimer
        ? removeTimerInState(state, linkedTimer)
        : null
      const nextEventRecords = state.eventRecords.filter(
        (e) => e.id !== eventRecordId,
      )
      const nextKarmaEntries = state.karmaEntries.filter(
        (entry) =>
          !(
            entry.source.type === 'event' &&
            entry.source.recordId === eventRecordId
          ),
      )
      const nextState = {
        ...(removed ?? {}),
        eventRecords: nextEventRecords,
        karmaEntries: nextKarmaEntries,
        notification: nextNotification('事件记录已删除', 'info'),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),

  addHabit: (planId, habitData) =>
    set((state) => {
      if (planId && !state.habitPlans.some((plan) => plan.id === planId))
        return state
      const habitSequence = Date.now()
      const desiredOrder = clampSortOrder(habitData.sortOrder)
      const newHabit: Habit = {
        id: `runtime-habit-${habitSequence}`,
        ...habitData,
        ...(desiredOrder !== undefined ? { sortOrder: desiredOrder } : {}),
      }

      const insertIntoList = (list: Habit[]): Habit[] => {
        const active = list.filter((h) => !h.archivedAt)
        const archived = list.filter((h) => Boolean(h.archivedAt))
        const targetOrder =
          desiredOrder !== undefined ? desiredOrder : Math.min(99, active.length)
        const placed = placeWithUniqueSortOrder(
          [...active, newHabit],
          newHabit.id,
          targetOrder,
        )
        return [...placed, ...archived]
      }

      const updatedPlans = state.habitPlans.map((plan) =>
        plan.id === planId
          ? { ...plan, habits: insertIntoList(plan.habits) }
          : plan,
      )

      const nextState = {
        habitPlans: updatedPlans,
        independentHabits: planId
          ? state.independentHabits
          : insertIntoList(state.independentHabits),
        notification: nextNotification(
          `习惯「${newHabit.name}」已创建`,
          'success',
        ),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  updateHabit: (habitId, updates, targetPlanId) =>
    set((state) => {
      const sourcePlan = state.habitPlans.find((plan) =>
        plan.habits.some((habit) => habit.id === habitId),
      )
      const original =
        sourcePlan?.habits.find((habit) => habit.id === habitId) ??
        state.independentHabits.find((habit) => habit.id === habitId)
      if (!original) return state
      const destination =
        targetPlanId === undefined ? (sourcePlan?.id ?? '') : targetPlanId
      if (
        destination &&
        !state.habitPlans.some((plan) => plan.id === destination)
      )
        return state
      const originalSchedule = sourcePlan
        ? (sourcePlan.schedule ?? { period: 'week' as const, interval: 1 })
        : original.schedule
      const targetHistory = recordHabitTargetHistory(
        original,
        updates.target ?? original.target,
        originalSchedule,
      )
      const explicitOrder =
        updates.sortOrder !== undefined
          ? clampSortOrder(updates.sortOrder)
          : undefined
      const targetHabit: Habit = {
        ...original,
        ...updates,
        ...(explicitOrder !== undefined ? { sortOrder: explicitOrder } : {}),
        ...(targetHistory !== undefined ? { targetHistory } : {}),
        schedule:
          sourcePlan && !destination
            ? { ...(sourcePlan.schedule ?? { period: 'week', interval: 1 }) }
            : (updates.schedule ?? original.schedule),
      }

      const placeInGroup = (list: Habit[], sameGroup: boolean): Habit[] => {
        const activeAll = list.filter((h) => !h.archivedAt)
        const originalActiveIdx = sameGroup
          ? activeAll.findIndex((h) => h.id === habitId)
          : -1
        const previousOrder = sameGroup
          ? (clampSortOrder(original.sortOrder) ??
            (originalActiveIdx >= 0 ? Math.min(99, originalActiveIdx) : undefined))
          : undefined
        const withoutTarget = list.filter((habit) => habit.id !== habitId)
        const active = withoutTarget.filter((h) => !h.archivedAt)
        const archived = withoutTarget.filter((h) => Boolean(h.archivedAt))
        if (targetHabit.archivedAt) {
          return [...active, targetHabit, ...archived]
        }
        const fallbackOrder =
          clampSortOrder(targetHabit.sortOrder) ?? Math.min(99, active.length)
        // Preserve original array order when computing default indices for items without sortOrder
        const activeWithTarget = sameGroup
          ? activeAll.map((h) => (h.id === habitId ? targetHabit : h))
          : [...active, targetHabit]
        const placed = placeWithUniqueSortOrder(
          activeWithTarget,
          targetHabit.id,
          explicitOrder ?? fallbackOrder,
          previousOrder,
        )
        return [...placed, ...archived]
      }

      const sameGroup = (sourcePlan?.id ?? '') === destination
      const updatedPlans = state.habitPlans.map((plan) => ({
        ...plan,
        habits:
          plan.id === destination
            ? placeInGroup(plan.habits, sameGroup)
            : plan.habits.filter((habit) => habit.id !== habitId),
      }))
      const independentHabits = !destination
        ? placeInGroup(state.independentHabits, sameGroup)
        : state.independentHabits.filter((habit) => habit.id !== habitId)

      const nextState = {
        habitPlans: updatedPlans,
        independentHabits,
        notification: nextNotification(
          `习惯「${targetHabit.name}」已更新`,
          'success',
        ),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  deleteHabit: (habitId) =>
    set((state) => {
      let targetName = ''
      const archivedAt = new Date().toISOString()
      const updatedPlans = state.habitPlans.map((plan) => ({
        ...plan,
        habits: plan.habits.map((h) => {
          if (h.id === habitId) {
            targetName = h.name
            return { ...h, archivedAt }
          }
          return h
        }),
      }))

      const nextState = {
        habitPlans: updatedPlans,
        independentHabits: state.independentHabits.map((habit) => {
          if (habit.id === habitId) {
            targetName = habit.name
            return { ...habit, archivedAt }
          }
          return habit
        }),
        notification: nextNotification(
          `习惯「${targetName || '目标'}」已归档，历史记录已保留`,
          'info',
        ),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  restoreHabit: (habitId) =>
    set((state) => {
      let targetName = ''
      const clearArchive = (habit: Habit): Habit => {
        if (habit.id !== habitId) return habit
        targetName = habit.name
        const rest = { ...habit }
        delete rest.archivedAt
        return rest
      }
      const nextState = {
        habitPlans: state.habitPlans.map((plan) => ({
          ...plan,
          habits: plan.habits.map(clearArchive),
        })),
        independentHabits: state.independentHabits.map(clearArchive),
        notification: nextNotification(
          `习惯「${targetName || '目标'}」已复原`,
          'success',
        ),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  reorderHabits: (scope, activeHabitId, overHabitId) =>
    set((state) => {
      if (activeHabitId === overHabitId) return state
      const move = (list: Habit[]) => {
        const fromIdx = list.findIndex((item) => item.id === activeHabitId)
        const toIdx = list.findIndex((item) => item.id === overHabitId)
        if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return list
        const next = [...list]
        const [moved] = next.splice(fromIdx, 1)
        if (!moved) return list
        next.splice(toIdx, 0, moved)
        const active = reindexSortOrder(next.filter((h) => !h.archivedAt))
        const archived = next.filter((h) => Boolean(h.archivedAt))
        return [...active, ...archived]
      }
      if (scope === 'independent') {
        const nextIndependent = move(state.independentHabits)
        if (nextIndependent === state.independentHabits) return state
        const nextState = { independentHabits: nextIndependent }
        syncStorage({ ...state, ...nextState })
        return nextState
      }
      let changed = false
      const nextPlans = state.habitPlans.map((plan) => {
        if (plan.id !== scope) return plan
        const nextHabits = move(plan.habits)
        if (nextHabits !== plan.habits) changed = true
        return { ...plan, habits: nextHabits }
      })
      if (!changed) return state
      const nextState = { habitPlans: nextPlans }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  reorderHabitPlans: (activePlanId, overPlanId) =>
    set((state) => {
      if (activePlanId === overPlanId) return state
      const fromIdx = state.habitPlans.findIndex((p) => p.id === activePlanId)
      const toIdx = state.habitPlans.findIndex((p) => p.id === overPlanId)
      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return state
      const reordered = [...state.habitPlans]
      const [moved] = reordered.splice(fromIdx, 1)
      if (!moved) return state
      reordered.splice(toIdx, 0, moved)
      const nextPlans = reindexSortOrder(reordered)
      const nextState = { habitPlans: nextPlans }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  addHabitPlan: (name, description, period = 'week', sortOrder) => {
    const normalizedOrder = clampSortOrder(sortOrder)
    const newPlanId = `runtime-plan-${Date.now()}`
    const newPlan: HabitPlan = {
      id: newPlanId,
      name: name.trim(),
      description: description?.trim() || undefined,
      schedule: { period, interval: 1 },
      ...(normalizedOrder !== undefined ? { sortOrder: normalizedOrder } : {}),
      habits: [],
    }

    set((state) => {
      const targetOrder =
        normalizedOrder !== undefined
          ? normalizedOrder
          : Math.min(99, state.habitPlans.length)
      const sortedPlans = placeWithUniqueSortOrder(
        [...state.habitPlans, newPlan],
        newPlanId,
        targetOrder,
      )
      const nextState = {
        habitPlans: sortedPlans,
        activePlanId: newPlanId,
        notification: nextNotification(
          `计划「${newPlan.name}」已创建`,
          'success',
        ),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    })

    return newPlanId
  },
  updateHabitPlan: (planId, updates) =>
    set((state) => {
      const originalIndex = state.habitPlans.findIndex((p) => p.id === planId)
      const originalPlan = originalIndex >= 0 ? state.habitPlans[originalIndex] : undefined
      const previousOrder =
        originalPlan !== undefined
          ? (clampSortOrder(originalPlan.sortOrder) ?? Math.min(99, originalIndex))
          : undefined
      const nextSortOrder =
        updates.sortOrder !== undefined
          ? clampSortOrder(updates.sortOrder)
          : undefined
      const updatedPlans = state.habitPlans.map((plan) =>
        plan.id === planId
          ? {
            ...plan,
            name: updates.name?.trim() ?? plan.name,
            description:
              updates.description !== undefined
                ? updates.description.trim() || undefined
                : plan.description,
            schedule: updates.schedule ?? plan.schedule,
            ...(nextSortOrder !== undefined
              ? { sortOrder: nextSortOrder }
              : {}),
          }
          : plan,
      )
      const finalPlans =
        nextSortOrder !== undefined
          ? placeWithUniqueSortOrder(
              updatedPlans,
              planId,
              nextSortOrder,
              previousOrder,
            )
          : updatedPlans

      const nextState = {
        habitPlans: finalPlans,
        notification: nextNotification('计划已更新', 'success'),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  deleteHabitPlan: (planId) =>
    set((state) => {
      const remainingPlans = state.habitPlans.filter((p) => p.id !== planId)
      const nextActiveId =
        state.activePlanId === planId
          ? (remainingPlans[0]?.id ?? '')
          : state.activePlanId

      const nextState = {
        habitPlans: remainingPlans,
        activePlanId: nextActiveId,
        notification: nextNotification('计划已删除', 'info'),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),

  addWish: (name, cost, note = '', iconId) => {
    let added = false
    set((state) => {
      const cleanName = name.trim()
      const cleanNote = note.trim()
      const cleanIconId = iconId?.trim()
        ? normalizeStoredHabitIconId(iconId.trim())
        : undefined
      if (!cleanName || !Number.isSafeInteger(cost) || cost <= 0) return state
      const now = new Date().toISOString()
      const wish: Wish = {
        id: `wish-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`}`,
        name: cleanName,
        cost,
        createdAt: now,
        ...(cleanNote ? { note: cleanNote } : {}),
        ...(cleanIconId ? { iconId: cleanIconId } : {}),
      }
      const nextState = { wishes: [wish, ...state.wishes] }
      added = true
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return added
  },
  updateWish: (id, name, cost, note, iconId) => {
    let updated = false
    set((state) => {
      const cleanName = name.trim()
      const cleanNote = note?.trim()
      if (!cleanName || !Number.isSafeInteger(cost) || cost <= 0 ||
        !state.wishes.some((wish) => wish.id === id && !wish.redeemedAt)) return state
      const nextState = {
        wishes: state.wishes.map((wish) => {
          if (wish.id !== id) return wish
          const updated: Wish = { ...wish, name: cleanName, cost }
          if (note !== undefined) {
            if (cleanNote) updated.note = cleanNote
            else delete updated.note
          }
          if (iconId !== undefined) {
            const cleanIconId = iconId.trim()
            if (cleanIconId) updated.iconId = normalizeStoredHabitIconId(cleanIconId)
            else delete updated.iconId
          }
          return updated
        }),
      }
      updated = true
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return updated
  },
  deleteWish: (id) =>
    set((state) => {
      if (!state.wishes.some((wish) => wish.id === id && !wish.redeemedAt))
        return state
      const nextState = {
        wishes: state.wishes.filter((wish) => wish.id !== id),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  redeemWish: async (id) => {
    const wish = get().wishes.find((item) => item.id === id && !item.redeemedAt)
    if (!wish || !Number.isSafeInteger(wish.cost) || wish.cost <= 0) throw new Error('愿望已兑换或价格无效')
    await runShopAction('wish', id)
    return true
  },
  fulfillWish: async (id) => {
    const wish = get().wishes.find((item) => item.id === id && item.redeemedAt && !item.fulfilledAt)
    if (!wish) throw new Error('奖票不存在或已兑现')
    await runShopAction('fulfill', id)
    return true
  },
  unlockFloristryAsset: async (assetId) => {
    const asset = findShopAsset(assetId)
    if (!asset || asset.cost <= 0 || get().floristryUnlocks.some((item) => item.assetId === assetId)) throw new Error('素材已解锁或不存在')
    await runShopAction('asset', assetId)
    return true
  },
  selectBouquetAsset: (assetId, flowerIndex) => {
    let selected = false
    set((state) => {
      const asset = findShopAsset(assetId)
      if (
        !asset ||
        (asset.cost > 0 &&
          !state.floristryUnlocks.some((item) => item.assetId === assetId))
      )
        return state
      let bouquet: Bouquet
      if (asset.kind === 'flower') {
        if (
          flowerIndex === undefined ||
          !Number.isInteger(flowerIndex) ||
          flowerIndex < 0 ||
          flowerIndex > 2
        )
          return state
        const flowerIds: Bouquet['flowerIds'] = [...state.bouquet.flowerIds]
        flowerIds[flowerIndex] = assetId
        bouquet = { ...state.bouquet, flowerIds }
      } else if (asset.kind === 'ribbon')
        bouquet = { ...state.bouquet, ribbonId: assetId }
      else if (asset.kind === 'paper')
        bouquet = { ...state.bouquet, paperId: assetId }
      else bouquet = { ...state.bouquet, wrapId: assetId }
      const nextState = { bouquet }
      selected = true
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return selected
  },
  notifyComingSoon: (label) =>
    set({
      notification: nextNotification(`${label}将在后续阶段实现`, 'info'),
    }),
  addVision: (input, now = new Date()) => {
    let added = false
    set((state) => {
      const title = input.title.trim()
      if (!title) return state
      const status: VisionStatus = input.status ?? 'backlog'
      const horizon: VisionHorizon = input.horizon ?? 'week'
      const note = input.note?.trim() || undefined
      const validTagIds = buildRecordTagPrototypeResult(
        state.tags,
        input.tagIds ?? [],
      ).selectedTags.map((tag) => tag.id)
      const timestamp = now.toISOString()
      const vision: Vision = {
        id: `vision-${globalThis.crypto?.randomUUID?.() ?? `${now.getTime()}-${Math.random()}`}`,
        title,
        ...(note ? { note } : {}),
        horizon,
        status,
        tagIds: validTagIds,
        createdAt: timestamp,
        updatedAt: timestamp,
        ...(status === 'done' ? { completedAt: timestamp } : {}),
      }
      const eventTitle = formatVisionCreatedTitle(title)
      recordSequence += 1
      const eventRecord: EventRecord = {
        id: `runtime-event-${now.getTime()}-${recordSequence}`,
        title: eventTitle,
        occurredAt: timestamp,
        ...(note ? { note } : {}),
        tagIds: validTagIds,
        visionId: vision.id,
      }
      const nextState = {
        visions: [vision, ...state.visions],
        eventRecords: [eventRecord, ...state.eventRecords],
        notification: nextNotification(`已加入长期愿景「${title}」`, 'success'),
      }
      added = true
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return added
  },
  updateVision: (id, updates, now = new Date()) => {
    let updated = false
    set((state) => {
      const target = state.visions.find((item) => item.id === id)
      if (!target) return state
      const nextTitle =
        updates.title !== undefined ? updates.title.trim() : target.title
      if (!nextTitle) return state
      const nextStatus = updates.status ?? target.status
      const nextHorizon = updates.horizon ?? target.horizon
      const nextTagIds =
        updates.tagIds !== undefined
          ? buildRecordTagPrototypeResult(state.tags, updates.tagIds).selectedTags.map(
              (tag) => tag.id,
            )
          : target.tagIds
      const timestamp = now.toISOString()
      const nextVision: Vision = {
        ...target,
        title: nextTitle,
        horizon: nextHorizon,
        status: nextStatus,
        tagIds: nextTagIds,
        updatedAt: timestamp,
      }
      if (updates.note !== undefined) {
        const cleanNote = updates.note.trim()
        if (cleanNote) nextVision.note = cleanNote
        else delete nextVision.note
      }
      if (nextStatus === 'done') {
        nextVision.completedAt = target.completedAt ?? timestamp
      } else {
        delete nextVision.completedAt
      }
      const nextState = {
        visions: state.visions.map((item) =>
          item.id === id ? nextVision : item,
        ),
        notification: nextNotification(`愿景「${nextTitle}」已更新`, 'success'),
      }
      updated = true
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return updated
  },
  setVisionStatus: (id, status, options, now = new Date()) => {
    let changed = false
    set((state) => {
      const target = state.visions.find((item) => item.id === id)
      if (!target) return state
      const timestamp = now.toISOString()
      const nextVision: Vision = {
        ...target,
        status,
        updatedAt: timestamp,
      }
      if (status === 'done') {
        nextVision.completedAt = target.completedAt ?? timestamp
      } else {
        delete nextVision.completedAt
      }
      let nextEventRecords = state.eventRecords
      let nextKarmaEntries = state.karmaEntries
      let message =
        status === 'active'
          ? `已开始推进「${target.title}」`
          : status === 'done'
            ? `愿景「${target.title}」已完成`
            : `已将「${target.title}」放回待安排`

      if (status === 'done' && options?.recordCompletionEvent) {
        const tagResult = buildRecordTagPrototypeResult(state.tags, target.tagIds)
        const validTagIds = tagResult.selectedTags.map((tag) => tag.id)
        const completionNote = options.completionNote?.trim() || target.note
        const eventTitle = formatVisionCompletionTitle(target.title)
        recordSequence += 1
        const eventId = `runtime-event-${now.getTime()}-${recordSequence}`
        const eventRecord: EventRecord = {
          id: eventId,
          title: eventTitle,
          occurredAt: timestamp,
          ...(completionNote ? { note: completionNote } : {}),
          tagIds: validTagIds,
          visionId: target.id,
        }
        const karmaEntry: KarmaEntry = {
          id: `runtime-karma-${now.getTime()}-${recordSequence}`,
          points: tagResult.karma.points,
          source: { type: 'event', recordId: eventId, label: eventTitle },
          detail: `生活事件：${eventTitle}`,
          occurredAt: timestamp,
        }
        nextEventRecords = [eventRecord, ...state.eventRecords]
        nextKarmaEntries = [karmaEntry, ...state.karmaEntries]
        message = `愿景「${target.title}」已完成并记入时间线，Karma ${formatSignedKarma(tagResult.karma.points)}`
      }

      const nextState = {
        visions: state.visions.map((item) =>
          item.id === id ? nextVision : item,
        ),
        eventRecords: nextEventRecords,
        karmaEntries: nextKarmaEntries,
        notification: nextNotification(message, 'success'),
      }
      changed = true
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return changed
  },
  recordVisionProgress: (id, progressNote, now = new Date()) => {
    let recorded = false
    set((state) => {
      const target = state.visions.find((item) => item.id === id)
      if (!target) return state
      const timestamp = now.toISOString()
      const tagResult = buildRecordTagPrototypeResult(state.tags, target.tagIds)
      const validTagIds = tagResult.selectedTags.map((tag) => tag.id)
      const cleanNote = progressNote?.trim() || undefined
      const eventTitle = formatVisionProgressTitle(target.title)
      recordSequence += 1
      const eventId = `runtime-event-${now.getTime()}-${recordSequence}`
      const eventRecord: EventRecord = {
        id: eventId,
        title: eventTitle,
        occurredAt: timestamp,
        ...(cleanNote ? { note: cleanNote } : {}),
        tagIds: validTagIds,
        visionId: target.id,
      }
      const karmaEntry: KarmaEntry = {
        id: `runtime-karma-${now.getTime()}-${recordSequence}`,
        points: tagResult.karma.points,
        source: { type: 'event', recordId: eventId, label: eventTitle },
        detail: `生活事件：${eventTitle}`,
        occurredAt: timestamp,
      }
      const nextVision: Vision = {
        ...target,
        status: target.status === 'backlog' ? 'active' : target.status,
        progressCount: (target.progressCount ?? 0) + 1,
        lastProgressedAt: timestamp,
        updatedAt: timestamp,
      }
      const nextState = {
        visions: state.visions.map((item) =>
          item.id === id ? nextVision : item,
        ),
        eventRecords: [eventRecord, ...state.eventRecords],
        karmaEntries: [karmaEntry, ...state.karmaEntries],
        notification: nextNotification(
          `已记录「${eventTitle}」，Karma ${formatSignedKarma(tagResult.karma.points)}`,
          'success',
        ),
      }
      recorded = true
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return recorded
  },
  startVisionTimer: (id, autoEndAt, now = new Date()) => {
    let started = false
    set((state) => {
      const target = state.visions.find((item) => item.id === id)
      if (!target) return state
      const deadline =
        autoEndAt === null
          ? null
          : autoEndAt
            ? new Date(autoEndAt)
            : new Date(now.getTime() + 30 * 60_000)
      if (deadline && (!Number.isFinite(deadline.getTime()) || deadline <= now)) {
        return state
      }
      const timestamp = now.toISOString()
      const timerId = `timed-${globalThis.crypto?.randomUUID?.() ?? `${now.getTime()}-${Math.random()}`}`
      const validTagIds = buildRecordTagPrototypeResult(
        state.tags,
        target.tagIds,
      ).selectedTags.map((tag) => tag.id)
      const timerTitle = formatVisionProgressTitle(target.title)
      const timer: TimedActivity = {
        id: timerId,
        title: timerTitle,
        startedAt: timestamp,
        autoEndAt: deadline ? deadline.toISOString() : undefined,
        tagIds: validTagIds,
        visionId: target.id,
      }
      const nextVision: Vision = {
        ...target,
        status: target.status === 'backlog' ? 'active' : target.status,
        lastProgressedAt: timestamp,
        updatedAt: timestamp,
      }
      const nextState = {
        visions: state.visions.map((item) =>
          item.id === id ? nextVision : item,
        ),
        timedActivities: [timer, ...state.timedActivities],
        notification: nextNotification(`已开始「${timerTitle}」计时`, 'success'),
      }
      started = true
      syncStorage({ ...state, ...nextState })
      return nextState
    })
    return started
  },
  deleteVision: (id) =>
    set((state) => {
      const target = state.visions.find((item) => item.id === id)
      if (!target) return state
      const nextState = {
        visions: state.visions.filter((item) => item.id !== id),
        notification: nextNotification(`已删除愿景「${target.title}」`, 'info'),
      }
      syncStorage({ ...state, ...nextState })
      return nextState
    }),
  clearNotification: (notificationId) =>
    set((state) =>
      state.notification?.id === notificationId
        ? { notification: null }
        : state,
    ),
}))

export const selectActivePlan = (state: PrototypeState) =>
  state.habitPlans.find((plan) => plan.id === state.activePlanId)

export const selectKarmaTotal = (state: PrototypeState) =>
  state.baseKarmaTotal +
  state.checkIns.reduce((total, item) => total + item.karmaPoints, 0) +
  state.karmaEntries.reduce((total, item) => total + item.points, 0)

export const selectTodayKarma = (state: PrototypeState) =>
  state.baseTodayKarma +
  state.checkIns
    .filter((item) => isToday(item.occurredAt))
    .reduce((total, item) => total + item.karmaPoints, 0) +
  state.karmaEntries
    .filter((item) => isToday(item.occurredAt))
    .reduce((total, item) => total + item.points, 0)
