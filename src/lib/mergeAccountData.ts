import type { EventRecord, HabitPlan, HabitSchedule, KarmaEntry, TimedActivity, Transaction } from '../types/domain'
import type { PersistentData } from './storage'
import { basicBouquet } from '../features/shop/shopCatalog'
import { normalizePauseIntervals } from '../../server/timer-pause.mjs'
import { stableStringify } from './dataDiff'

const same = (a: unknown, b: unknown) => stableStringify(a) === stableStringify(b)

type RecordKarmaKind = 'event' | 'transaction'

function indexRecordKarma(data: PersistentData): Map<string, KarmaEntry[]> {
  const groups = new Map<string, KarmaEntry[]>()
  for (const entry of data.karmaEntries) {
    const { type, recordId } = entry.source
    if ((type !== 'event' && type !== 'transaction') || !recordId) continue
    const key = `${type}:${recordId}`
    const group = groups.get(key)
    if (group) group.push(entry)
    else groups.set(key, [entry])
  }
  for (const group of groups.values()) group.sort((a, b) => a.id.localeCompare(b.id))
  return groups
}

function mergeOrdinaryRecordEdits(base: PersistentData, local: PersistentData, remote: PersistentData) {
  const indexes = [base, local, remote].map(indexRecordKarma)
  const resolvedKarma = new Map<string, KarmaEntry[]>()
  const timers = new Set(
    [base, local, remote].flatMap((snapshot) =>
      (snapshot.timedActivities ?? []).flatMap((timer) => timer.eventRecordId ? [timer.eventRecordId] : []),
    ),
  )
  const entries = (kind: RecordKarmaKind, id: string, side: number) =>
    indexes[side]?.get(`${kind}:${id}`) ?? []

  return {
    transaction(before: Transaction, left: Transaction, right: Transaction): Transaction | null {
      const group = ({ note: _note, ...record }: Transaction, side: number) => ({
        record, karma: entries('transaction', record.id, side),
      })
      const note = choose({ value: before.note }, { value: left.note }, { value: right.note })
      const value = choose(group(before, 0), group(left, 1), group(right, 2))
      if (!note || !value) return null
      resolvedKarma.set(`transaction:${before.id}`, value.karma)
      return { ...value.record, ...(note.value !== undefined ? { note: note.value } : {}) }
    },
    event(before: EventRecord, left: EventRecord, right: EventRecord): EventRecord | null {
      if (timers.has(before.id) || before.id.startsWith('timed-event-')) return choose(before, left, right)
      const group = ({ title, note: _note, ...record }: EventRecord, side: number) => ({
        record,
        karma: entries('event', record.id, side).map((entry) => {
          const derived = entry.source.label === title && entry.detail === `生活事件：${title}`
          return {
            derived,
            entry: derived ? { ...entry, source: { ...entry.source, label: '' }, detail: '' } : entry,
          }
        }),
      })
      const title = choose(before.title, left.title, right.title)
      const note = choose({ value: before.note }, { value: left.note }, { value: right.note })
      const value = choose(group(before, 0), group(left, 1), group(right, 2))
      if (title === null || !note || !value) return null
      const timingChanged = value.record.startedAt !== before.startedAt ||
        value.record.occurredAt !== before.occurredAt
      if (timingChanged && value.record.startedAt &&
          Date.parse(value.record.startedAt) > Date.parse(value.record.occurredAt)) return null
      resolvedKarma.set(`event:${before.id}`, value.karma.map(({ derived, entry }) =>
        derived ? { ...entry, source: { ...entry.source, label: title }, detail: `生活事件：${title}` } : entry,
      ))
      return { ...value.record, title, ...(note.value !== undefined ? { note: note.value } : {}) }
    },
    unresolvedKarma(entries: KarmaEntry[]) {
      return entries.filter(({ source }) => !resolvedKarma.has(`${source.type}:${source.recordId}`))
    },
    resolvedKarma() {
      return [...resolvedKarma.values()].flat()
    },
  }
}

function choose<T>(base: T, local: T, remote: T): T | null {
  if (same(local, remote)) return local
  if (same(local, base)) return remote
  if (same(remote, base)) return local
  return null
}

/** SYNC-PREF-001: Pure UI preferences retain local device choice on concurrent edits. */
function choosePreferLocal<T>(base: T, local: T, remote: T): T {
  if (same(local, remote)) return local
  if (same(local, base)) return remote
  return local
}

function mergeByKey<T>(
  base: T[],
  local: T[],
  remote: T[],
  key: (item: T) => string,
  merge?: (base: T, local: T, remote: T) => T | null,
  mergeBothAdded?: (local: T, remote: T) => T | null,
): T[] | null {
  const b = new Map(base.map((item) => [key(item), item]))
  const l = new Map(local.map((item) => [key(item), item]))
  const r = new Map(remote.map((item) => [key(item), item]))
  const result: T[] = []
  for (const id of new Set([...l.keys(), ...r.keys(), ...b.keys()])) {
    const before = b.get(id)
    const left = l.get(id)
    const right = r.get(id)
    if (before === undefined) {
      if (left !== undefined && right !== undefined && !same(left, right)) {
        if (mergeBothAdded) {
          const resolved = mergeBothAdded(left, right)
          if (resolved !== null) {
            result.push(resolved)
            continue
          }
        }
        return null
      }
      const added = left ?? right
      if (added !== undefined) result.push(added)
      continue
    }
    if (left === undefined && right === undefined) continue
    if (left === undefined) {
      if (!same(right, before)) return null
      continue
    }
    if (right === undefined) {
      if (!same(left, before)) return null
      continue
    }
    const value = merge
      ? merge(before, left, right)
      : choose(before, left, right)
    if (value === null) return null
    result.push(value)
  }
  return result
}

function mergePlan(base: HabitPlan, local: HabitPlan, remote: HabitPlan) {
  const name = choose(base.name, local.name, remote.name)
  const description = choose(
    base.description,
    local.description,
    remote.description,
  )
  const habits = mergeByKey(
    base.habits,
    local.habits,
    remote.habits,
    (h) => h.id,
  )
  const fallback: HabitSchedule = { period: 'week', interval: 1 }
  const schedule = choose(
    base.schedule ?? fallback,
    local.schedule ?? fallback,
    remote.schedule ?? fallback,
  )
  if (
    name === null ||
    description === null ||
    habits === null ||
    schedule === null
  )
    return null
  return { ...base, name, description, schedule, habits }
}

function mergeMap<T>(
  base: Record<string, T>,
  local: Record<string, T>,
  remote: Record<string, T>,
) {
  const result: Record<string, T> = {}
  for (const key of new Set([
    ...Object.keys(base),
    ...Object.keys(local),
    ...Object.keys(remote),
  ])) {
    const merged = mergeByKey(
      base[key] === undefined ? [] : [{ key, value: base[key] }],
      local[key] === undefined ? [] : [{ key, value: local[key] }],
      remote[key] === undefined ? [] : [{ key, value: remote[key] }],
      (item) => item.key,
    )
    if (merged === null) return null
    if (merged[0]) result[key] = merged[0].value
  }
  return result
}

/**
 * SYNC-FSM-001 / SYNC-PAUSE-001 client-side auxiliary timer merge.
 * Server state machine remains authoritative:
 * - Server deletion wins (deleted timers are never resurrected by client merge).
 * - Server-ended timer lifecycle/pauses/duration/karma are immutable (no union of settled pauses);
 *   only legitimate non-lifecycle metadata edits (title, tagIds, visionId) from local are merged.
 * - Local offline finish while server is still active preserves local pending finish for server adjudication.
 */
function mergeTimedActivity(
  before: TimedActivity,
  local: TimedActivity,
  remote: TimedActivity,
): TimedActivity | null {
  if (same(local, remote)) return local
  if (same(local, before)) return remote
  if (same(remote, before)) return local

  // Server already ended -> server lifecycle, pauses, duration & settlement are authoritative
  if (remote.endedAt) {
    const title = choose(before.title, local.title, remote.title)
    const tagIds = choose(before.tagIds, local.tagIds, remote.tagIds)
    const visionId = choose(before.visionId, local.visionId, remote.visionId)
    if (title === null || tagIds === null || visionId === null) {
      return null
    }
    const startMs = Date.parse(remote.startedAt)
    const endMs = Date.parse(remote.endedAt)
    const normalizedPauses =
      Array.isArray(remote.pauses) && remote.pauses.length > 0
        ? normalizePauseIntervals(remote.pauses, startMs, endMs).map((p) => ({
            pausedAt: p.pausedAt,
            resumedAt: p.resumedAt,
          }))
        : remote.pauses
    const result: TimedActivity = {
      ...remote,
      title,
      tagIds,
      ...(visionId !== undefined ? { visionId } : {}),
      ...(normalizedPauses ? { pauses: normalizedPauses } : {}),
    }
    delete result.pausedAt
    return result
  }

  // Local ended offline while server is still active -> preserve local pending finish for server adjudication
  if (local.endedAt && !remote.endedAt) {
    const startMs = Date.parse(local.startedAt)
    const endMs = Date.parse(local.endedAt)
    const rawPauses = Array.isArray(local.pauses) ? [...local.pauses] : []
    if (local.pausedAt && !rawPauses.some((p) => p && !p.resumedAt)) {
      rawPauses.push({ pausedAt: local.pausedAt })
    }
    const normalizedPauses =
      rawPauses.length > 0
        ? normalizePauseIntervals(rawPauses, startMs, endMs).map((p) => ({
            pausedAt: p.pausedAt,
            resumedAt: p.resumedAt,
          }))
        : undefined
    const result: TimedActivity = {
      ...local,
      ...(normalizedPauses ? { pauses: normalizedPauses } : {}),
    }
    delete result.pausedAt
    return result
  }

  // Both sides active with concurrent edits -> defer to remote (server authoritative)
  return remote
}

function mergeTimedActivities(
  base: TimedActivity[],
  local: TimedActivity[],
  remote: TimedActivity[],
): TimedActivity[] | null {
  const b = new Map(base.map((item) => [item.id, item]))
  const l = new Map(local.map((item) => [item.id, item]))
  const r = new Map(remote.map((item) => [item.id, item]))
  const result: TimedActivity[] = []
  for (const id of new Set([...l.keys(), ...r.keys(), ...b.keys()])) {
    const before = b.get(id)
    const left = l.get(id)
    const right = r.get(id)
    if (before === undefined) {
      if (left !== undefined && right !== undefined && !same(left, right)) {
        if (right.endedAt) {
          result.push(right)
          continue
        }
        return null
      }
      const added = left ?? right
      if (added !== undefined) result.push(added)
      continue
    }
    if (left === undefined && right === undefined) continue
    // Server deleted timer -> NEVER resurrect via client merge (tombstone-consistent)
    if (right === undefined) continue
    if (left === undefined) {
      if (!same(right, before)) return null
      continue
    }
    const merged = mergeTimedActivity(before, left, right)
    if (merged === null) return null
    result.push(merged)
  }
  return result
}

export function mergeAccountData(
  base: PersistentData,
  local: PersistentData,
  remote: PersistentData,
): PersistentData | null {
  const recordEdits = mergeOrdinaryRecordEdits(base, local, remote)
  const habitPlans = mergeByKey(
    base.habitPlans,
    local.habitPlans,
    remote.habitPlans,
    (item) => item.id,
    mergePlan,
  )
  const independentHabits = mergeByKey(
    base.independentHabits ?? [],
    local.independentHabits ?? [],
    remote.independentHabits ?? [],
    (item) => item.id,
  )
  const remoteEndedTimerIds = new Set(
    (remote.timedActivities ?? [])
      .filter((item) => Boolean(item?.id && item?.endedAt))
      .map((item) => item.id),
  )
  const checkIns = mergeByKey(
    base.checkIns,
    local.checkIns,
    remote.checkIns,
    (item) => item.id,
    undefined,
    (localItem, remoteItem) => {
      if (!localItem.id.startsWith('timed-check-in-')) return null
      const timerId = localItem.id.slice('timed-check-in-'.length)
      if (!remoteEndedTimerIds.has(timerId)) return null
      if (localItem.note && !remoteItem.note) {
        return { ...remoteItem, note: localItem.note }
      }
      return remoteItem
    },
  )
  const timedActivities = mergeTimedActivities(
    base.timedActivities ?? [],
    local.timedActivities ?? [],
    remote.timedActivities ?? [],
  )
  const transactions = mergeByKey(
    base.transactions,
    local.transactions,
    remote.transactions,
    (item) => item.id,
    recordEdits.transaction,
  )
  const eventRecords = mergeByKey(
    base.eventRecords,
    local.eventRecords,
    remote.eventRecords,
    (item) => item.id,
    recordEdits.event,
    (localItem, remoteItem) => {
      if (!localItem.id.startsWith('timed-event-')) return null
      const timerId = localItem.id.slice('timed-event-'.length)
      if (!remoteEndedTimerIds.has(timerId)) return null
      if (localItem.note && !remoteItem.note) {
        return { ...remoteItem, note: localItem.note }
      }
      return remoteItem
    },
  )
  const otherKarmaEntries = mergeByKey(
    recordEdits.unresolvedKarma(base.karmaEntries),
    recordEdits.unresolvedKarma(local.karmaEntries),
    recordEdits.unresolvedKarma(remote.karmaEntries),
    (item) => item.id,
    undefined,
    (localItem, remoteItem) => {
      if (!localItem.id.startsWith('timed-karma-')) return null
      const timerId = localItem.id.slice('timed-karma-'.length)
      if (!remoteEndedTimerIds.has(timerId)) return null
      return remoteItem
    },
  )
  if (!otherKarmaEntries) return null
  const mergedKarma = [...otherKarmaEntries, ...recordEdits.resolvedKarma()]
  const karmaById = new Map(mergedKarma.map((entry) => [entry.id, entry]))
  if (karmaById.size !== mergedKarma.length) return null
  const karmaEntries = Array.from(
    new Set([...local.karmaEntries, ...remote.karmaEntries, ...base.karmaEntries].map(({ id }) => id)),
    (id) => karmaById.get(id),
  ).filter((entry): entry is KarmaEntry => entry !== undefined)
  const tags = mergeByKey(base.tags, local.tags, remote.tags, (item) => item.id)
  const wishes = mergeByKey(
    base.wishes ?? [],
    local.wishes ?? [],
    remote.wishes ?? [],
    (item) => item.id,
  )
  const visions = mergeByKey(
    base.visions ?? [],
    local.visions ?? [],
    remote.visions ?? [],
    (item) => item.id,
  )
  const floristryUnlocks = mergeByKey(
    base.floristryUnlocks ?? [],
    local.floristryUnlocks ?? [],
    remote.floristryUnlocks ?? [],
    (item) => item.assetId,
  )
  const bouquet = choose(
    base.bouquet ?? basicBouquet,
    local.bouquet ?? basicBouquet,
    remote.bouquet ?? basicBouquet,
  )
  const customCategories = mergeByKey(
    base.customCategories ?? [],
    local.customCategories ?? [],
    remote.customCategories ?? [],
    (item) => item,
  )
  const customSubcategories: Record<string, string[]> = {}
  const bSub = base.customSubcategories ?? {}
  const lSub = local.customSubcategories ?? {}
  const rSub = remote.customSubcategories ?? {}
  for (const key of new Set([
    ...Object.keys(bSub),
    ...Object.keys(lSub),
    ...Object.keys(rSub),
  ])) {
    const merged = mergeByKey(
      bSub[key] ?? [],
      lSub[key] ?? [],
      rSub[key] ?? [],
      (item) => item,
    )
    if (merged === null) return null
    if (merged.length) customSubcategories[key] = merged
  }
  const shortcutRules = mergeMap(
    base.shortcutRules ?? {},
    local.shortcutRules ?? {},
    remote.shortcutRules ?? {},
  )
  const categoryAllocationDefaults = mergeMap(
    base.categoryAllocationDefaults ?? {},
    local.categoryAllocationDefaults ?? {},
    remote.categoryAllocationDefaults ?? {},
  )
  const weeklyReflections = mergeMap(
    base.weeklyReflections ?? {},
    local.weeklyReflections ?? {},
    remote.weeklyReflections ?? {},
  )
  const activePlanId = choosePreferLocal(
    base.activePlanId,
    local.activePlanId,
    remote.activePlanId,
  )
  const themeId = choosePreferLocal(base.themeId, local.themeId, remote.themeId)
  const transactionBaseKarma = choose(
    base.transactionBaseKarma ?? 0,
    local.transactionBaseKarma ?? 0,
    remote.transactionBaseKarma ?? 0,
  )
  const hasTagGroups =
    base.tagGroups !== undefined ||
    local.tagGroups !== undefined ||
    remote.tagGroups !== undefined
  const tagGroups = hasTagGroups
    ? mergeByKey(
        base.tagGroups ?? [],
        local.tagGroups ?? [],
        remote.tagGroups ?? [],
        (item) => item.id,
      )
    : undefined
  const hasExpenseCategories =
    base.expenseCategories !== undefined ||
    local.expenseCategories !== undefined ||
    remote.expenseCategories !== undefined
  const expenseCategories = hasExpenseCategories
    ? mergeByKey(
        base.expenseCategories ?? [],
        local.expenseCategories ?? [],
        remote.expenseCategories ?? [],
        (item) => item,
      )
    : undefined
  if (
    [
      habitPlans,
      independentHabits,
      checkIns,
      timedActivities,
      transactions,
      eventRecords,
      tags,
      wishes,
      visions,
      floristryUnlocks,
      bouquet,
      customCategories,
      shortcutRules,
      categoryAllocationDefaults,
      weeklyReflections,
      activePlanId,
      themeId,
      transactionBaseKarma,
      ...(hasTagGroups ? [tagGroups] : []),
      ...(hasExpenseCategories ? [expenseCategories] : []),
    ].some((value) => value === null)
  )
    return null
  const allIds = [
    ...habitPlans!.flatMap((plan) => plan.habits.map((habit) => habit.id)),
    ...independentHabits!.map((habit) => habit.id),
  ]
  if (new Set(allIds).size !== allIds.length) return null
  const localShopIds = new Set(
    local.karmaEntries
      .filter((entry) => entry.source.type === 'shop')
      .map((entry) => entry.source.recordId),
  )
  const remoteShopIds = new Set(
    remote.karmaEntries
      .filter((entry) => entry.source.type === 'shop')
      .map((entry) => entry.source.recordId),
  )
  const baseShopIds = new Set(
    base.karmaEntries
      .filter((entry) => entry.source.type === 'shop')
      .map((entry) => entry.source.recordId),
  )
  const bothSpent =
    [...localShopIds].some((id) => !baseShopIds.has(id)) &&
    [...remoteShopIds].some((id) => !baseShopIds.has(id))
  const mergedBalance =
    checkIns!.reduce((sum, item) => sum + item.karmaPoints, 0) +
    karmaEntries.reduce((sum, item) => sum + item.points, 0)
  if (bothSpent && mergedBalance < 0) return null
  const shopRecordIds = karmaEntries
    .filter((entry) => entry.source.type === 'shop')
    .map((entry) => entry.source.recordId)
  if (new Set(shopRecordIds).size !== shopRecordIds.length) return null
  return {
    ...(themeId == null ? {} : { themeId }),
    habitPlans: habitPlans!,
    independentHabits: independentHabits!,
    activePlanId: activePlanId!,
    checkIns: checkIns!,
    timedActivities: timedActivities!,
    transactions: transactions!,
    eventRecords: eventRecords!,
    karmaEntries,
    tags: tags!,
    wishes: wishes!,
    visions: visions!,
    floristryUnlocks: floristryUnlocks!,
    bouquet: bouquet!,
    customCategories: customCategories!,
    customSubcategories,
    shortcutRules: shortcutRules!,
    categoryAllocationDefaults: categoryAllocationDefaults!,
    weeklyReflections: weeklyReflections!,
    transactionBaseKarma: transactionBaseKarma!,
    ...(tagGroups != null ? { tagGroups } : {}),
    ...(expenseCategories != null ? { expenseCategories } : {}),
  }
}
