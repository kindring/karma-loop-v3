import type { EventRecord, Tag, Transaction } from '../types/domain'
import PinyinMatch from 'pinyin-match'

export function recentUsedTags(
  tags: Tag[],
  transactions: Pick<Transaction, 'occurredAt' | 'tagIds'>[],
  events: Pick<EventRecord, 'occurredAt' | 'tagIds'>[],
  limit = 5,
  excludedTagIds: string[] = [],
): Tag[] {
  const byId = new Map(tags.map((tag) => [tag.id, tag]))
  const records = [...transactions, ...events].sort((a, b) =>
    b.occurredAt.localeCompare(a.occurredAt),
  )
  const seen = new Set<string>()
  return records
    .flatMap((record) => record.tagIds)
    .flatMap((id) => {
      if (seen.has(id)) return []
      seen.add(id)
      const tag = byId.get(id)
      return tag ? [tag] : []
    })
    .filter((tag) => !excludedTagIds.includes(tag.id))
    .slice(0, limit)
}

export interface TagKarmaContribution {
  tagId: string
  tagName: string
  points: number
}

export interface TagKarmaPreview {
  points: number
  contributions: TagKarmaContribution[]
}

export interface RecordTagPrototypeResult {
  tagIds: string[]
  selectedTags: Tag[]
  karma: TagKarmaPreview
}

export type KarmaInputResult =
  { ok: true; value: number } | { ok: false; error: string }

export type OccurredAtResult =
  { ok: true; value: string } | { ok: false; error: string }

// RT-015: tag identity ignores surrounding whitespace and case.
export function normalizeTagName(value: string): string {
  return value.trim().toLowerCase()
}

export function findSameNameTag(tags: Tag[], name: string): Tag | undefined {
  const normalizedName = normalizeTagName(name)
  if (!normalizedName) return undefined
  return tags.find((tag) => normalizeTagName(tag.name) === normalizedName)
}

// RT-016: ordered characters may be non-contiguous.
export function fuzzyMatchTagName(name: string, query: string): boolean {
  const source = normalizeTagName(name)
  const target = normalizeTagName(query)
  if (!target) return true

  let targetIndex = 0
  for (const character of source) {
    if (character === target[targetIndex]) targetIndex += 1
    if (targetIndex === target.length) return true
  }
  return false
}

// RT-017: filtering stays outside UI components.
export function filterTagsByFuzzyQuery(tags: Tag[], query: string): Tag[] {
  const normalizedQuery = normalizeTagName(query)
  if (!normalizedQuery) return tags
  return tags.filter((tag) =>
    [tag.name, ...(tag.note ? [tag.note] : []), ...(tag.searchTerms ?? [])].some(
      (term) =>
        fuzzyMatchTagName(term, normalizedQuery) ||
        PinyinMatch.match(term, normalizedQuery) !== false,
    ),
  )
}

// RT-003/RT-004/RT-005: toggle without duplicates or mutation.
export function toggleTagSelection(
  selectedTagIds: string[],
  toggledTagId: string,
): string[] {
  if (selectedTagIds.includes(toggledTagId)) {
    return selectedTagIds.filter((tagId) => tagId !== toggledTagId)
  }
  return [...new Set([...selectedTagIds, toggledTagId])]
}

export function dedupeTagIds(tagIds: string[]): string[] {
  return [...new Set(tagIds)]
}

export function selectTag(
  selectedTagIds: string[],
  selectedTagId: string,
): string[] {
  return dedupeTagIds([...selectedTagIds, selectedTagId])
}

export function getSelectedTags(tags: Tag[], selectedTagIds: string[]): Tag[] {
  const selectedIds = new Set(selectedTagIds)
  return tags.filter((tag) => selectedIds.has(tag.id))
}

// TK-006/TK-008: accept finite safe integers, including zero and negatives.
export function parseKarmaInput(value: string): KarmaInputResult {
  if (!value.trim()) {
    return { ok: false, error: '请输入 Karma 值' }
  }

  const parsed = Number(value)
  if (!Number.isInteger(parsed)) {
    return { ok: false, error: 'Karma 必须为整数' }
  }
  if (!Number.isSafeInteger(parsed)) {
    return { ok: false, error: 'Karma 超出安全整数范围' }
  }
  return { ok: true, value: parsed }
}

// TK-001–TK-004/TK-009: all Karma arithmetic is isolated here.
export function calculateTagKarmaPreview(
  tags: Tag[],
  selectedTagIds: string[],
): TagKarmaPreview {
  const uniqueTagIds = dedupeTagIds(selectedTagIds)
  const contributions = uniqueTagIds.flatMap((tagId) => {
    const tag = tags.find((item) => item.id === tagId)
    return tag
      ? [{ tagId: tag.id, tagName: tag.name, points: tag.karmaPoints }]
      : []
  })

  return {
    points: contributions.reduce((total, item) => total + item.points, 0),
    contributions,
  }
}

// RT-006/RT-010: construct the complete non-persistent prototype payload.
export function buildRecordTagPrototypeResult(
  tags: Tag[],
  selectedTagIds: string[],
): RecordTagPrototypeResult {
  const tagIds = dedupeTagIds(selectedTagIds)
  return {
    tagIds,
    selectedTags: getSelectedTags(tags, tagIds),
    karma: calculateTagKarmaPreview(tags, tagIds),
  }
}

// RF-003/RF-013/RF-014: an empty value means now; datetime-local values are
// parsed by Date as device-local time and must not be in the future.
export function resolveOccurredAt(
  occurredAtLocal: string,
  now: Date = new Date(),
): OccurredAtResult {
  if (!occurredAtLocal) return { ok: true, value: now.toISOString() }

  const selected = new Date(occurredAtLocal)
  if (Number.isNaN(selected.getTime()) || selected.getTime() > now.getTime()) {
    return { ok: false, error: '发生时间无效或晚于当前时间' }
  }

  return { ok: true, value: selected.toISOString() }
}

export function formatSignedKarma(points: number): string {
  return points > 0 ? `+${points}` : String(points)
}
