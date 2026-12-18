import type {
  CheckIn,
  EventRecord,
  Habit,
  HabitPlan,
  Tag,
  TagGroup,
  TimedActivity,
  Transaction,
  Vision,
} from '../types/domain'
import { dedupeTagIds, filterTagsByFuzzyQuery, normalizeTagName } from './recordTags'

export const UNGROUPED_TAG_GROUP_ID = 'ungrouped'

export const DEFAULT_TAG_GROUPS: TagGroup[] = [
  { id: 'life-domain', name: '生活领域', order: 0, isPreset: true },
  { id: 'action-practice', name: '行动与实践', order: 1, isPreset: true },
  { id: 'feeling-awareness', name: '体验与觉察', order: 2, isPreset: true },
  { id: 'self-agreement', name: '自我约定', order: 3, isPreset: true },
]

export function normalizeTagGroups(raw?: TagGroup[]): TagGroup[] {
  if (!Array.isArray(raw)) {
    return DEFAULT_TAG_GROUPS.map((g) => ({ ...g }))
  }
  return raw
    .filter((g) => g && typeof g.id === 'string' && typeof g.name === 'string' && g.name.trim())
    .map((g, idx) => ({
      id: g.id,
      name: g.name.trim(),
      order: typeof g.order === 'number' && Number.isFinite(g.order) ? g.order : idx,
      ...(g.isPreset ? { isPreset: true } : {}),
    }))
    .sort((a, b) => a.order - b.order)
}

export function resolveTagGroupId(tag: Tag, groups: TagGroup[]): string {
  if (tag.groupId && groups.some((g) => g.id === tag.groupId)) {
    return tag.groupId
  }
  return UNGROUPED_TAG_GROUP_ID
}

export type TagSortMode = 'usage' | 'name' | 'group' | 'karma'

export function filterAndSortTags(
  tags: Tag[],
  groups: TagGroup[],
  usageMap: Map<string, TagUsageSummary>,
  options: {
    query?: string
    groupId?: string // 'all' | 'ungrouped' | group.id
    incentiveOnly?: boolean
    showArchived?: boolean
    sortMode?: TagSortMode
  } = {},
): Tag[] {
  const {
    query = '',
    groupId = 'all',
    incentiveOnly = false,
    showArchived = false,
    sortMode = 'usage',
  } = options

  const groupOrder = new Map<string, number>()
  groups.forEach((g, idx) => groupOrder.set(g.id, idx))
  groupOrder.set(UNGROUPED_TAG_GROUP_ID, groups.length + 1)

  let list = query.trim() ? filterTagsByFuzzyQuery(tags, query) : [...tags]
  list = list.filter((tag) => {
    if (!showArchived && tag.archivedAt) return false
    if (incentiveOnly && tag.karmaPoints === 0) return false
    if (groupId !== 'all') {
      const resolved = resolveTagGroupId(tag, groups)
      if (resolved !== groupId) return false
    }
    return true
  })

  list.sort((a, b) => {
    // Archived tags stay below active tags when both shown
    if (Boolean(a.archivedAt) !== Boolean(b.archivedAt)) {
      return a.archivedAt ? 1 : -1
    }
    // Pinned tags rise to top within active tags
    if (!a.archivedAt && Boolean(a.pinned) !== Boolean(b.pinned)) {
      return a.pinned ? -1 : 1
    }
    if (sortMode === 'usage') {
      const ua = usageMap.get(a.id)?.totalCount ?? 0
      const ub = usageMap.get(b.id)?.totalCount ?? 0
      if (ub !== ua) return ub - ua
      return a.name.localeCompare(b.name, 'zh-CN')
    }
    if (sortMode === 'name') {
      return a.name.localeCompare(b.name, 'zh-CN')
    }
    if (sortMode === 'karma') {
      if (b.karmaPoints !== a.karmaPoints) return b.karmaPoints - a.karmaPoints
      return a.name.localeCompare(b.name, 'zh-CN')
    }
    // sortMode === 'group'
    const ga = groupOrder.get(resolveTagGroupId(a, groups)) ?? 999
    const gb = groupOrder.get(resolveTagGroupId(b, groups)) ?? 999
    if (ga !== gb) return ga - gb
    return a.name.localeCompare(b.name, 'zh-CN')
  })

  return list
}

export interface TagRelatedItems {
  habits: Array<{ id: string; name: string; archived: boolean }>
  transactions: Array<{ id: string; category: string; amount: number; occurredAt: string }>
  events: Array<{ id: string; title: string; occurredAt: string }>
  checkInCount: number
  visionCount: number
}

export function getTagRelatedItems(
  tagId: string,
  habitPlans: HabitPlan[],
  independentHabits: Habit[],
  transactions: Transaction[],
  eventRecords: EventRecord[],
  checkIns: CheckIn[],
  visions: Vision[],
): TagRelatedItems {
  const habits: TagRelatedItems['habits'] = []
  for (const plan of habitPlans) {
    for (const h of plan.habits) {
      if (h.tagIds.includes(tagId)) {
        habits.push({ id: h.id, name: h.name, archived: Boolean(h.archivedAt) })
      }
    }
  }
  for (const h of independentHabits) {
    if (h.tagIds.includes(tagId)) {
      habits.push({ id: h.id, name: h.name, archived: Boolean(h.archivedAt) })
    }
  }
  const matchedTx = transactions
    .filter((t) => t.tagIds.includes(tagId))
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .map((t) => ({ id: t.id, category: t.category, amount: t.amount, occurredAt: t.occurredAt }))
  const matchedEv = eventRecords
    .filter((e) => e.tagIds.includes(tagId))
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .map((e) => ({ id: e.id, title: e.title, occurredAt: e.occurredAt }))
  const checkInCount = checkIns.filter((c) => c.tagIds.includes(tagId)).length
  const visionCount = visions.filter((v) => v.tagIds.includes(tagId)).length

  return {
    habits,
    transactions: matchedTx,
    events: matchedEv,
    checkInCount,
    visionCount,
  }
}

/**
 * TAG2-009: Safely merge sourceTagId into targetTagId across all domain collections
 * with dedupeTagIds, preserving historical KarmaEntry points and archiving sourceTag.
 */
export function mergeTagIntoTarget(
  sourceTagId: string,
  targetTagId: string,
  state: {
    tags: Tag[]
    habitPlans: HabitPlan[]
    independentHabits: Habit[]
    transactions: Transaction[]
    eventRecords: EventRecord[]
    checkIns: CheckIn[]
    timedActivities: TimedActivity[]
    visions: Vision[]
  },
  archivedAt = new Date().toISOString(),
) {
  if (sourceTagId === targetTagId) return null
  const replaceIds = (ids: string[]) =>
    ids.includes(sourceTagId)
      ? dedupeTagIds(ids.map((id) => (id === sourceTagId ? targetTagId : id)))
      : ids

  return {
    tags: state.tags.map((t) =>
      t.id === sourceTagId ? { ...t, archivedAt, pinned: false } : t,
    ),
    habitPlans: state.habitPlans.map((plan) => ({
      ...plan,
      habits: plan.habits.map((h) => ({ ...h, tagIds: replaceIds(h.tagIds) })),
    })),
    independentHabits: state.independentHabits.map((h) => ({
      ...h,
      tagIds: replaceIds(h.tagIds),
    })),
    transactions: state.transactions.map((tx) => ({
      ...tx,
      tagIds: replaceIds(tx.tagIds),
    })),
    eventRecords: state.eventRecords.map((ev) => ({
      ...ev,
      tagIds: replaceIds(ev.tagIds),
    })),
    checkIns: state.checkIns.map((ci) => ({
      ...ci,
      tagIds: replaceIds(ci.tagIds),
    })),
    timedActivities: state.timedActivities.map((ta) => ({
      ...ta,
      tagIds: replaceIds(ta.tagIds),
    })),
    visions: state.visions.map((v) => ({
      ...v,
      tagIds: replaceIds(v.tagIds),
    })),
  }
}

export const TAG_COLOR_PALETTE = [
  '#5e7d68', // 鼠尾绿 (健康/自然)
  '#59758f', // 钢灰蓝 (专注/工作)
  '#b65d54', // 赭石红 (冲动/警醒)
  '#7b6f91', // 烟熏紫 (冥想/灵感)
  '#d97706', // 琥珀橙 (能量/运动)
  '#2563eb', // 宝石蓝 (学习/理智)
  '#059669', // 翠绿 (生长/突破)
  '#e11d48', // 玫瑰粉 (人际/生活)
] as const

export const DEFAULT_TAG_COLOR = TAG_COLOR_PALETTE[0]

export interface TagUsageSummary {
  tagId: string
  habitCount: number
  recordCount: number
  totalCount: number
  referencedHabitNames: string[]
}

export type TagValidationResult =
  | {
    ok: true
    normalizedDraft: { name: string; color: string; karmaPoints: number }
  }
  | { ok: false; error: string }

/**
 * TM-005 / TM-007: 计算标签在当前所有习惯与各类记录中的引用统计
 */
export function calculateTagUsage(
  tagId: string,
  habitPlans: HabitPlan[],
  transactions: Transaction[],
  eventRecords: EventRecord[],
  checkIns: CheckIn[],
  independentHabits: Habit[] = [],
): TagUsageSummary {
  const referencedHabitNames: string[] = []
  let habitCount = 0

  for (const plan of habitPlans) {
    for (const habit of plan.habits) {
      if (habit.tagIds.includes(tagId)) {
        habitCount += 1
        referencedHabitNames.push(habit.name)
      }
    }
  }
  for (const habit of independentHabits) {
    if (habit.tagIds.includes(tagId)) {
      habitCount += 1
      referencedHabitNames.push(habit.name)
    }
  }

  const txCount = transactions.filter((t) => t.tagIds.includes(tagId)).length
  const evCount = eventRecords.filter((e) => e.tagIds.includes(tagId)).length
  const ciCount = checkIns.filter((c) => c.tagIds.includes(tagId)).length
  const recordCount = txCount + evCount + ciCount

  return {
    tagId,
    habitCount,
    recordCount,
    totalCount: habitCount + recordCount,
    referencedHabitNames,
  }
}

/**
 * TM-002 / TM-003: 校验标签草稿输入（名称去重、非空、长度以及整数 Karma）
 */
export function validateTagDraft(
  draft: { name: string; color?: string; karmaPoints: number },
  existingTags: Tag[],
  editingTagId?: string,
): TagValidationResult {
  const trimmedName = draft.name.trim()
  if (!trimmedName) {
    return { ok: false, error: '标签名称不能为空' }
  }
  if (trimmedName.length > 20) {
    return { ok: false, error: '标签名称长度不能超过 20 个字符' }
  }

  const normalized = normalizeTagName(trimmedName)
  const duplicate = existingTags.find(
    (t) => normalizeTagName(t.name) === normalized && t.id !== editingTagId,
  )
  if (duplicate) {
    return { ok: false, error: '已存在同名标签' }
  }

  if (
    !Number.isInteger(draft.karmaPoints) ||
    !Number.isSafeInteger(draft.karmaPoints)
  ) {
    return { ok: false, error: 'Karma 分值必须为合法安全整数' }
  }

  const color = draft.color?.trim() || DEFAULT_TAG_COLOR

  return {
    ok: true,
    normalizedDraft: {
      name: trimmedName,
      color,
      karmaPoints: draft.karmaPoints,
    },
  }
}

/**
 * TM-005: 级联安全删除标签，并从所有习惯与历史记录中剔除该 tagId
 * 历史已落地的 KarmaEntry 积分事实保持不变
 */
export function cascadeDeleteTag(
  tagId: string,
  tags: Tag[],
  habitPlans: HabitPlan[],
  transactions: Transaction[],
  eventRecords: EventRecord[],
  checkIns: CheckIn[],
  independentHabits: Habit[] = [],
  visions: Vision[] = [],
) {
  const nextTags = tags.filter((t) => t.id !== tagId)

  const nextHabitPlans = habitPlans.map((plan) => ({
    ...plan,
    habits: plan.habits.map((habit) => ({
      ...habit,
      tagIds: habit.tagIds.filter((id) => id !== tagId),
    })),
  }))
  const nextIndependentHabits = independentHabits.map((habit) => ({ ...habit, tagIds: habit.tagIds.filter((id) => id !== tagId) }))

  const nextTransactions = transactions.map((tx) => ({
    ...tx,
    tagIds: tx.tagIds.filter((id) => id !== tagId),
  }))

  const nextEventRecords = eventRecords.map((ev) => ({
    ...ev,
    tagIds: ev.tagIds.filter((id) => id !== tagId),
  }))

  const nextCheckIns = checkIns.map((ci) => ({
    ...ci,
    tagIds: ci.tagIds.filter((id) => id !== tagId),
  }))

  const nextVisions = visions.map((vision) => ({
    ...vision,
    tagIds: vision.tagIds.filter((id) => id !== tagId),
  }))

  return {
    tags: nextTags,
    habitPlans: nextHabitPlans,
    independentHabits: nextIndependentHabits,
    transactions: nextTransactions,
    eventRecords: nextEventRecords,
    checkIns: nextCheckIns,
    visions: nextVisions,
  }
}
