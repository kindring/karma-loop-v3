import type {
  CheckIn,
  Habit,
  EventRecord,
  HabitPlan,
  KarmaEntry,
  Tag,
  TagGroup,
  Transaction,
  TimedActivity,
  CategoryAllocationDefault,
  Wish,
  Vision,
  FloristryUnlock,
  Bouquet,
} from '../types/domain'
import type { CustomSubcategories } from './transactionSubcategories'
import type { ExpenseShortcutRule } from './expenseShortcuts'
import { isAppThemeId, type AppThemeId } from './appTheme'
import { basicBouquet } from '../features/shop/shopCatalog'

export const STORAGE_KEY = 'karma_loop_storage_v1'
export const DATA_SCHEMA_VERSION = 1

export interface PersistentData {
  themeId?: AppThemeId
  habitPlans: HabitPlan[]
  independentHabits?: Habit[]
  activePlanId: string
  checkIns: CheckIn[]
  timedActivities?: TimedActivity[]
  transactions: Transaction[]
  eventRecords: EventRecord[]
  karmaEntries: KarmaEntry[]
  tags: Tag[]
  tagGroups?: TagGroup[]
  customSubcategories?: CustomSubcategories
  customCategories?: string[]
  expenseCategories?: string[]
  shortcutRules?: Record<string, ExpenseShortcutRule>
  categoryAllocationDefaults?: Record<string, CategoryAllocationDefault>
  wishes?: Wish[]
  visions?: Vision[]
  floristryUnlocks?: FloristryUnlock[]
  bouquet?: Bouquet
  weeklyReflections?: Record<string, string>
  transactionBaseKarma?: number
}

export function emptyPersistentData(): PersistentData {
  return {
    habitPlans: [],
    independentHabits: [],
    activePlanId: '',
    checkIns: [],
    timedActivities: [],
    transactions: [],
    eventRecords: [],
    karmaEntries: [],
    tags: [],
    tagGroups: undefined,
    customSubcategories: {},
    customCategories: [],
    expenseCategories: undefined,
    shortcutRules: {},
    categoryAllocationDefaults: {},
    wishes: [],
    visions: [],
    floristryUnlocks: [],
    bouquet: basicBouquet,
    weeklyReflections: {},
    transactionBaseKarma: 0,
  }
}

type StoredData = PersistentData & { schemaVersion: number }

function getSchemaVersion(value: unknown): number | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const stored = value as Record<string, unknown>
  if (!Object.hasOwn(stored, 'schemaVersion')) return 0
  const version = stored.schemaVersion
  return typeof version === 'number' &&
    Number.isInteger(version) &&
    version >= 0
    ? version
    : null
}

/** 将旧版数据逐版升级为当前业务数据；无法识别时不返回数据。 */
export function migratePersistentData(value: unknown): PersistentData | null {
  const sourceVersion = getSchemaVersion(value)
  if (sourceVersion === null || sourceVersion > DATA_SCHEMA_VERSION) return null

  let current = value as Record<string, unknown>
  for (let version = sourceVersion; version < DATA_SCHEMA_VERSION; version++) {
    if (version === 0) {
      current = { ...current, schemaVersion: 1 }
    } else {
      return null
    }
  }

  const parsed = current as Partial<PersistentData>
  if (
    !Array.isArray(parsed.habitPlans) ||
    (parsed.independentHabits !== undefined &&
      !Array.isArray(parsed.independentHabits)) ||
    !Array.isArray(parsed.checkIns) ||
    (parsed.timedActivities !== undefined &&
      !Array.isArray(parsed.timedActivities)) ||
    !Array.isArray(parsed.transactions) ||
    !Array.isArray(parsed.eventRecords) ||
    !Array.isArray(parsed.karmaEntries) ||
    !Array.isArray(parsed.tags) ||
    (parsed.wishes !== undefined && !Array.isArray(parsed.wishes)) ||
    (parsed.visions !== undefined && !Array.isArray(parsed.visions)) ||
    (parsed.floristryUnlocks !== undefined &&
      !Array.isArray(parsed.floristryUnlocks)) ||
    (parsed.weeklyReflections !== undefined &&
      (typeof parsed.weeklyReflections !== 'object' || parsed.weeklyReflections === null ||
        Array.isArray(parsed.weeklyReflections) ||
        Object.values(parsed.weeklyReflections).some((value) => typeof value !== 'string')))
  ) {
    return null
  }

  return {
    ...(isAppThemeId(parsed.themeId) ? { themeId: parsed.themeId } : {}),
    habitPlans: parsed.habitPlans.map((plan) => ({
      ...plan,
      schedule: plan.schedule ?? { period: 'week', interval: 1 },
    })),
    independentHabits: parsed.independentHabits ?? [],
    activePlanId: parsed.activePlanId ?? parsed.habitPlans[0]?.id ?? '',
    checkIns: parsed.checkIns,
    timedActivities: parsed.timedActivities ?? [],
    transactions: parsed.transactions,
    eventRecords: parsed.eventRecords,
    karmaEntries: parsed.karmaEntries,
    tags: parsed.tags,
    ...(Array.isArray(parsed.tagGroups) ? { tagGroups: parsed.tagGroups } : {}),
    customSubcategories: parsed.customSubcategories ?? {},
    customCategories: parsed.customCategories ?? [],
    ...(Array.isArray(parsed.expenseCategories)
      ? { expenseCategories: parsed.expenseCategories }
      : {}),
    shortcutRules: parsed.shortcutRules ?? {},
    categoryAllocationDefaults: parsed.categoryAllocationDefaults ?? {},
    wishes: parsed.wishes ?? [],
    visions: parsed.visions ?? [],
    floristryUnlocks: parsed.floristryUnlocks ?? [],
    bouquet: parsed.bouquet ?? basicBouquet,
    weeklyReflections: parsed.weeklyReflections ?? {},
    transactionBaseKarma:
      typeof parsed.transactionBaseKarma === 'number' &&
      Number.isInteger(parsed.transactionBaseKarma) &&
      parsed.transactionBaseKarma >= 0 &&
      parsed.transactionBaseKarma <= 100
        ? parsed.transactionBaseKarma
        : 0,
  }
}

/**
 * 从 LocalStorage 读取持久化数据，失败或不存在时返回 null
 */
export function loadPersistentData(): PersistentData | null {
  if (typeof window === 'undefined' || !window.localStorage) {
    return null
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null

    const parsed: unknown = JSON.parse(raw)
    const sourceVersion = getSchemaVersion(parsed)
    const data = migratePersistentData(parsed)
    if (!data) {
      console.warn('[Storage] 本地存储版本或结构不受支持，原始数据已保留')
      return null
    }

    if (sourceVersion !== null && sourceVersion < DATA_SCHEMA_VERSION) {
      try {
        window.localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ ...data, schemaVersion: DATA_SCHEMA_VERSION }),
        )
      } catch (error) {
        console.warn('[Storage] 旧数据升级后写回失败:', error)
      }
    }
    return data
  } catch (error) {
    console.warn('[Storage] 读取本地存储失败:', error)
    return null
  }
}

/**
 * 安全保存持久化数据到 LocalStorage
 */
export function savePersistentData(data: PersistentData): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw && !migratePersistentData(JSON.parse(raw))) {
      console.warn('[Storage] 原始数据版本或结构不受支持，已取消覆盖')
      return
    }
    const stored: StoredData = { ...data, schemaVersion: DATA_SCHEMA_VERSION }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stored))
  } catch (error) {
    console.warn('[Storage] 保存到本地存储失败:', error)
  }
}
