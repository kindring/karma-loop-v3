import { useId, useMemo, useState } from 'react'
import {
  calculateTagKarmaPreview,
  filterTagsByFuzzyQuery,
  findSameNameTag,
  formatSignedKarma,
  getSelectedTags,
  recentUsedTags,
  selectTag,
  toggleTagSelection,
} from '../lib/recordTags'
import {
  resolveTagGroupId,
  UNGROUPED_TAG_GROUP_ID,
} from '../lib/tagManagement'
import { usePrototypeStore } from '../stores/usePrototypeStore'
import type { Tag } from '../types/domain'

export type TagSelectorScene = 'expense' | 'event' | 'habit' | 'timer' | 'vision'

const SCENE_PREFERRED_GROUPS: Record<TagSelectorScene, string[]> = {
  expense: ['self-agreement', 'life-domain'],
  event: ['feeling-awareness', 'action-practice', 'self-agreement'],
  habit: ['action-practice', 'life-domain', 'self-agreement'],
  timer: ['action-practice', 'feeling-awareness'],
  vision: ['life-domain', 'action-practice'],
}

interface Props {
  label: string
  tags: Tag[]
  selectedTagIds: string[]
  onChange: (tagIds: string[]) => void
  onCreate: (name: string, karmaPoints: number) => Tag
  scene?: TagSelectorScene
}

export function TagMultiSelect({
  label,
  tags,
  selectedTagIds,
  onChange,
  onCreate,
  scene,
}: Props) {
  const id = useId()
  const tagGroups = usePrototypeStore((state) => state.tagGroups)
  const transactions = usePrototypeStore((state) => state.transactions)
  const events = usePrototypeStore((state) => state.eventRecords)
  const checkIns = usePrototypeStore((state) => state.checkIns)
  const [query, setQuery] = useState('')
  const [showGrouped, setShowGrouped] = useState(false)
  const [quickKarmaMode, setQuickKarmaMode] = useState(false)
  const [quickKarmaValue, setQuickKarmaValue] = useState<string>('')
  const [error, setError] = useState('')

  const activeTags = useMemo(() => tags.filter((tag) => !tag.archivedAt), [tags])
  const selected = getSelectedTags(tags, selectedTagIds)

  // Pinned + Recent (across transactions, events, checkIns) + Scene-recommended fill
  const suggestedTags = useMemo(() => {
    const excluded = new Set(selectedTagIds)
    const picked: Tag[] = []
    const pushIfNew = (tag: Tag) => {
      if (excluded.has(tag.id) || picked.some((p) => p.id === tag.id)) return
      picked.push(tag)
    }

    // 1. Pinned tags first
    for (const tag of activeTags) {
      if (tag.pinned) pushIfNew(tag)
    }
    // 2. Recently used across transactions, events & checkIns
    const recent = recentUsedTags(
      activeTags,
      transactions,
      [...events, ...checkIns.map((c) => ({ occurredAt: c.occurredAt, tagIds: c.tagIds }))],
      8,
      selectedTagIds,
    )
    for (const tag of recent) pushIfNew(tag)

    // 3. Scene-preferred groups if still < 6 suggestions
    if (picked.length < 6 && scene) {
      const preferred = SCENE_PREFERRED_GROUPS[scene] ?? []
      for (const gid of preferred) {
        for (const tag of activeTags) {
          if (picked.length >= 6) break
          if (tag.groupId === gid) pushIfNew(tag)
        }
      }
    }
    return picked.slice(0, 6)
  }, [activeTags, transactions, events, checkIns, selectedTagIds, scene])

  const groupedActiveTags = useMemo(() => {
    const available = activeTags.filter((t) => !selectedTagIds.includes(t.id))
    const buckets = new Map<string, Tag[]>()
    for (const tag of available) {
      const gid = resolveTagGroupId(tag, tagGroups)
      const list = buckets.get(gid) ?? []
      list.push(tag)
      buckets.set(gid, list)
    }
    const sections: Array<{ id: string; name: string; items: Tag[] }> = []
    for (const g of tagGroups) {
      const items = buckets.get(g.id)
      if (items?.length) sections.push({ id: g.id, name: g.name, items })
    }
    const ungrouped = buckets.get(UNGROUPED_TAG_GROUP_ID)
    if (ungrouped?.length) {
      sections.push({ id: UNGROUPED_TAG_GROUP_ID, name: '未分组', items: ungrouped })
    }
    return sections
  }, [activeTags, selectedTagIds, tagGroups])

  const existing = findSameNameTag(activeTags, query)
  const matches = query.trim()
    ? filterTagsByFuzzyQuery(activeTags, query).filter(
        (tag) => !selectedTagIds.includes(tag.id),
      )
    : []
  const preview = calculateTagKarmaPreview(tags, selectedTagIds)
  const nonzeroContributions = preview.contributions.filter((c) => c.points !== 0)

  const toggle = (tagId: string) =>
    onChange(toggleTagSelection(selectedTagIds, tagId))

  const choose = (tagId: string) => {
    onChange(selectTag(selectedTagIds, tagId))
    setQuery('')
    setQuickKarmaMode(false)
    setQuickKarmaValue('')
    setError('')
  }

  const createQuickTag = () => {
    const clean = query.trim()
    if (!clean) return
    if (existing) {
      choose(existing.id)
      return
    }
    let points = 0
    if (quickKarmaMode && quickKarmaValue.trim() !== '') {
      const parsed = Number(quickKarmaValue)
      if (!Number.isInteger(parsed) || !Number.isSafeInteger(parsed)) {
        setError('Karma 必须为整数')
        return
      }
      points = parsed
    }
    const created = onCreate(clean, points)
    onChange(selectTag(selectedTagIds, created.id))
    setQuery('')
    setQuickKarmaMode(false)
    setQuickKarmaValue('')
    setError('')
  }

  const renderTagPill = (tag: Tag, isSelected = false, showNote = false) => (
    <button
      key={tag.id}
      type="button"
      title={tag.note ? `${tag.name}：${tag.note}` : undefined}
      aria-label={isSelected ? `移除标签${tag.name}` : `选择标签${tag.name}`}
      onClick={() => (isSelected ? toggle(tag.id) : choose(tag.id))}
      className={`inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-1 text-xs transition-colors ${
        isSelected
          ? 'bg-accent-soft font-medium text-primary'
          : 'border border-soft/70 bg-card text-secondary hover:border-accent hover:text-primary'
      }`}
    >
      <span
        className="size-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: tag.color }}
      />
      <span className="shrink-0">{tag.name}</span>
      {showNote && tag.note ? (
        <span className="max-w-28 truncate text-[10px] text-muted">
          · {tag.note}
        </span>
      ) : null}
      {tag.karmaPoints !== 0 ? (
        <span
          className={`shrink-0 text-[10px] font-semibold ${
            tag.karmaPoints > 0
              ? 'text-emerald-700 dark:text-emerald-400'
              : 'text-rose-700 dark:text-rose-400'
          }`}
        >
          {formatSignedKarma(tag.karmaPoints)}
        </span>
      ) : null}
      {isSelected ? <span className="ml-0.5 opacity-70">×</span> : null}
    </button>
  )

  return (
    <div>
      <label
        htmlFor={`${id}-search`}
        className="block text-xs font-semibold text-secondary"
      >
        {label}
      </label>
      <div className="mt-1.5 rounded-xl border border-soft bg-subtle p-2.5">
        <div className="flex min-h-6 flex-wrap items-center gap-1.5">
          {selected.map((tag) => renderTagPill(tag, true))}
          <input
            id={`${id}-search`}
            type="search"
            aria-label="搜索标签"
            placeholder="搜索或新建标签"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setQuickKarmaMode(false)
              setError('')
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                if (existing) choose(existing.id)
                else if (matches[0]) choose(matches[0].id)
                else if (query.trim()) createQuickTag()
              }
            }}
            className="min-w-24 flex-1 bg-transparent px-1 text-sm text-primary placeholder:text-secondary focus:outline-none"
          />
        </div>

        {/* 未输入搜索词：展示常用/最近 + 按分组展开开关 */}
        {!query.trim() ? (
          <div className="mt-2 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {suggestedTags.map((tag) => renderTagPill(tag, false))}
              {groupedActiveTags.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setShowGrouped((v) => !v)}
                  className="rounded-full px-2 py-1 text-[11px] font-medium text-accent-strong hover:bg-card"
                >
                  {showGrouped ? '收起分组 ▴' : '按分组浏览 ▾'}
                </button>
              ) : null}
            </div>

            {showGrouped && groupedActiveTags.length > 0 ? (
              <div className="max-h-40 space-y-2 overflow-y-auto border-t border-soft/70 pt-2">
                {groupedActiveTags.map((section) => (
                  <div key={section.id} className="space-y-1">
                    <div className="text-[10px] font-semibold text-muted">
                      {section.name}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {section.items.map((tag) => renderTagPill(tag, false, true))}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <div
            className="mt-2 space-y-2 border-t border-soft pt-2"
            aria-label="标签搜索结果"
          >
            {matches.length > 0 ? (
              <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                {matches.map((tag) => renderTagPill(tag, false, true))}
              </div>
            ) : null}

            {!existing ? (
              <div className="space-y-1.5 rounded-lg bg-card/80 p-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-secondary">
                    新建普通标签「<strong className="text-primary">#{query.trim()}</strong>」
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setQuickKarmaMode((v) => !v)}
                      className="text-[11px] font-medium text-secondary hover:text-accent-strong"
                    >
                      {quickKarmaMode ? '设为普通标签' : '+ 设 Karma'}
                    </button>
                    <button
                      type="button"
                      onClick={createQuickTag}
                      className="rounded-lg bg-accent-strong px-2.5 py-1 text-xs font-semibold text-white hover:bg-accent"
                    >
                      创建并选中
                    </button>
                  </div>
                </div>
                {quickKarmaMode ? (
                  <div className="flex items-center gap-2 pt-0.5">
                    <input
                      type="number"
                      step={1}
                      value={quickKarmaValue}
                      onChange={(e) => {
                        setQuickKarmaValue(e.target.value)
                        setError('')
                      }}
                      placeholder="输入整数，如 2 或 -5"
                      className="w-36 rounded-lg border border-soft bg-subtle px-2 py-1 text-xs text-primary outline-none focus:border-accent"
                    />
                    <span className="text-[11px] text-muted">留空则不影响 Karma</span>
                  </div>
                ) : null}
                {error ? <p className="text-[11px] text-negative">{error}</p> : null}
              </div>
            ) : null}
          </div>
        )}

        {/* 仅当选中标签合计 Karma 非 0 时展示明确预计变化提示 */}
        {preview.points !== 0 ? (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t border-soft/70 pt-1.5 text-[11px]">
            <span className="text-secondary">
              预计标签 Karma：
              <strong
                className={
                  preview.points > 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-700 dark:text-rose-400'
                }
              >
                {formatSignedKarma(preview.points)}
              </strong>
            </span>
            <span className="truncate text-muted">
              {nonzeroContributions
                .map((c) => `${c.tagName} ${formatSignedKarma(c.points)}`)
                .join('、')}
            </span>
          </div>
        ) : null}
      </div>
    </div>
  )
}
