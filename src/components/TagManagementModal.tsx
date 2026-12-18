import { useEffect, useMemo, useState } from 'react'
import { useBackHandler } from '../lib/native/backButton'
import {
  CloseIcon,
  EditIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  TagIcon,
} from './icons'
import { formatSignedKarma } from '../lib/recordTags'
import {
  DEFAULT_TAG_COLOR,
  TAG_COLOR_PALETTE,
  UNGROUPED_TAG_GROUP_ID,
  calculateTagUsage,
  filterAndSortTags,
  getTagRelatedItems,
  resolveTagGroupId,
  validateTagDraft,
  type TagSortMode,
  type TagUsageSummary,
} from '../lib/tagManagement'
import { usePrototypeStore } from '../stores/usePrototypeStore'
import type { Tag } from '../types/domain'

interface TagManagementModalProps {
  isOpen: boolean
  onClose: () => void
}

type ModalView = 'list' | 'edit' | 'groups' | 'detail'

export function TagManagementModal({
  isOpen,
  onClose,
}: TagManagementModalProps) {
  const tags = usePrototypeStore((state) => state.tags)
  const tagGroups = usePrototypeStore((state) => state.tagGroups)
  const habitPlans = usePrototypeStore((state) => state.habitPlans)
  const independentHabits = usePrototypeStore((state) => state.independentHabits)
  const transactions = usePrototypeStore((state) => state.transactions)
  const eventRecords = usePrototypeStore((state) => state.eventRecords)
  const checkIns = usePrototypeStore((state) => state.checkIns)
  const visions = usePrototypeStore((state) => state.visions)

  const addTag = usePrototypeStore((state) => state.addTag)
  const updateTag = usePrototypeStore((state) => state.updateTag)
  const archiveTag = usePrototypeStore((state) => state.archiveTag)
  const restoreTag = usePrototypeStore((state) => state.restoreTag)
  const togglePinTag = usePrototypeStore((state) => state.togglePinTag)
  const mergeTag = usePrototypeStore((state) => state.mergeTag)
  const addTagGroup = usePrototypeStore((state) => state.addTagGroup)
  const renameTagGroup = usePrototypeStore((state) => state.renameTagGroup)
  const deleteTagGroup = usePrototypeStore((state) => state.deleteTagGroup)
  const reorderTagGroups = usePrototypeStore((state) => state.reorderTagGroups)

  const [view, setView] = useState<ModalView>('list')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedGroupId, setSelectedGroupId] = useState<string>('all')
  const [incentiveOnly, setIncentiveOnly] = useState(false)
  const [showArchived, setShowArchived] = useState(false)
  const [sortMode, setSortMode] = useState<TagSortMode>('usage')

  // Tag editor state
  const [editingTag, setEditingTag] = useState<Tag | null>(null)
  const [formName, setFormName] = useState('')
  const [formNote, setFormNote] = useState('')
  const [formColor, setFormColor] = useState<string>(DEFAULT_TAG_COLOR)
  const [formGroupId, setFormGroupId] = useState<string>('')
  const [formPinned, setFormPinned] = useState(false)
  const [incentiveEnabled, setIncentiveEnabled] = useState(false)
  const [incentiveSign, setIncentiveSign] = useState<1 | -1>(1)
  const [incentiveMagnitude, setIncentiveMagnitude] = useState<number>(2)
  const [formError, setFormError] = useState('')
  const [inlineNewGroupName, setInlineNewGroupName] = useState('')

  // Group manager state
  const [newGroupName, setNewGroupName] = useState('')
  const [renamingGroupId, setRenamingGroupId] = useState<string | null>(null)
  const [renamingGroupDraft, setRenamingGroupDraft] = useState('')

  // Tag detail & safe merge state
  const [detailTagId, setDetailTagId] = useState<string | null>(null)
  const [mergeTargetId, setMergeTargetId] = useState<string>('')
  const [confirmingMerge, setConfirmingMerge] = useState(false)

  useBackHandler(isOpen, () => {
    if (view !== 'list') setView('list')
    else onClose()
  })

  useEffect(() => {
    if (!isOpen) {
      setView('list')
      setEditingTag(null)
      setSearchQuery('')
      setSelectedGroupId('all')
      setIncentiveOnly(false)
      setShowArchived(false)
      setFormError('')
      setDetailTagId(null)
      setMergeTargetId('')
      setConfirmingMerge(false)
      setRenamingGroupId(null)
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (view !== 'list') setView('list')
        else onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, view, onClose])

  const usageMap = useMemo(() => {
    const map = new Map<string, TagUsageSummary>()
    for (const tag of tags) {
      map.set(
        tag.id,
        calculateTagUsage(
          tag.id,
          habitPlans,
          transactions,
          eventRecords,
          checkIns,
          independentHabits,
        ),
      )
    }
    return map
  }, [tags, habitPlans, transactions, eventRecords, checkIns, independentHabits])

  const visibleTags = useMemo(
    () =>
      filterAndSortTags(tags, tagGroups, usageMap, {
        query: searchQuery,
        groupId: selectedGroupId,
        incentiveOnly,
        showArchived,
        sortMode,
      }),
    [tags, tagGroups, usageMap, searchQuery, selectedGroupId, incentiveOnly, showArchived, sortMode],
  )

  const groupedVisibleTags = useMemo(() => {
    if (sortMode !== 'group' && selectedGroupId !== 'all') {
      return [{ id: selectedGroupId, name: '', items: visibleTags }]
    }
    const buckets = new Map<string, Tag[]>()
    for (const tag of visibleTags) {
      const gid = resolveTagGroupId(tag, tagGroups)
      const list = buckets.get(gid) ?? []
      list.push(tag)
      buckets.set(gid, list)
    }
    const sections: Array<{ id: string; name: string; items: Tag[] }> = []
    for (const group of tagGroups) {
      const items = buckets.get(group.id)
      if (items?.length) sections.push({ id: group.id, name: group.name, items })
    }
    const ungrouped = buckets.get(UNGROUPED_TAG_GROUP_ID)
    if (ungrouped?.length) {
      sections.push({ id: UNGROUPED_TAG_GROUP_ID, name: '未分组', items: ungrouped })
    }
    return sections
  }, [visibleTags, tagGroups, sortMode, selectedGroupId])

  const detailTag = detailTagId ? tags.find((t) => t.id === detailTagId) ?? null : null
  const detailRelated = useMemo(() => {
    if (!detailTag) return null
    return getTagRelatedItems(
      detailTag.id,
      habitPlans,
      independentHabits,
      transactions,
      eventRecords,
      checkIns,
      visions,
    )
  }, [detailTag, habitPlans, independentHabits, transactions, eventRecords, checkIns, visions])

  if (!isOpen) return null

  const activeCount = tags.filter((t) => !t.archivedAt).length
  const archivedCount = tags.length - activeCount
  const incentiveCount = tags.filter((t) => !t.archivedAt && t.karmaPoints !== 0).length

  const openNewTag = () => {
    setEditingTag(null)
    setFormName('')
    setFormNote('')
    setFormColor(DEFAULT_TAG_COLOR)
    setFormGroupId(
      selectedGroupId !== 'all' && selectedGroupId !== UNGROUPED_TAG_GROUP_ID
        ? selectedGroupId
        : '',
    )
    setFormPinned(false)
    setIncentiveEnabled(false)
    setIncentiveSign(1)
    setIncentiveMagnitude(2)
    setFormError('')
    setInlineNewGroupName('')
    setView('edit')
  }

  const openEditTag = (tag: Tag) => {
    setEditingTag(tag)
    setFormName(tag.name)
    setFormNote(tag.note ?? '')
    setFormColor(tag.color)
    setFormGroupId(tag.groupId ?? '')
    setFormPinned(Boolean(tag.pinned))
    setIncentiveEnabled(tag.karmaPoints !== 0)
    setIncentiveSign(tag.karmaPoints < 0 ? -1 : 1)
    setIncentiveMagnitude(tag.karmaPoints === 0 ? 2 : Math.abs(tag.karmaPoints))
    setFormError('')
    setInlineNewGroupName('')
    setView('edit')
  }

  const handleSaveTag = (e: React.FormEvent) => {
    e.preventDefault()
    const karmaPoints = incentiveEnabled
      ? incentiveSign * Math.max(1, Math.floor(Math.abs(incentiveMagnitude) || 1))
      : 0

    const validation = validateTagDraft(
      { name: formName, color: formColor, karmaPoints },
      tags,
      editingTag?.id,
    )
    if (!validation.ok) {
      setFormError(validation.error)
      return
    }

    if (editingTag) {
      const ok = updateTag(editingTag.id, {
        name: validation.normalizedDraft.name,
        color: validation.normalizedDraft.color,
        karmaPoints: validation.normalizedDraft.karmaPoints,
        note: formNote,
        groupId: formGroupId || '',
        pinned: formPinned,
      })
      if (!ok) return
    } else {
      addTag({
        name: validation.normalizedDraft.name,
        color: validation.normalizedDraft.color,
        karmaPoints: validation.normalizedDraft.karmaPoints,
        note: formNote,
        groupId: formGroupId || undefined,
        pinned: formPinned,
      })
    }
    setView('list')
  }

  const handleQuickAddGroupInEditor = () => {
    const created = addTagGroup(inlineNewGroupName)
    if (created) {
      setFormGroupId(created.id)
      setInlineNewGroupName('')
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="我的标签与领域管理"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-soft bg-card shadow-xl sm:max-h-[84vh] sm:rounded-3xl"
      >
        {/* 顶栏 */}
        <div className="flex items-center justify-between gap-2 border-b border-soft/75 px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            {view !== 'list' ? (
              <button
                type="button"
                onClick={() => {
                  setView('list')
                  setConfirmingMerge(false)
                }}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-accent-strong hover:bg-subtle"
              >
                ← 返回
              </button>
            ) : (
              <TagIcon className="size-4 shrink-0 text-accent-strong" />
            )}
            <h2 className="truncate text-base font-bold text-primary">
              {view === 'list'
                ? '我的标签'
                : view === 'edit'
                  ? editingTag
                    ? `编辑标签「${editingTag.name}」`
                    : '新建标签'
                  : view === 'groups'
                    ? '规划领域分组'
                    : `标签详情 · #${detailTag?.name ?? ''}`}
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {view === 'list' ? (
              <>
                <button
                  type="button"
                  onClick={() => setView('groups')}
                  className="rounded-xl border border-soft bg-subtle/70 px-2.5 py-1.5 text-xs font-medium text-secondary transition-colors hover:bg-subtle hover:text-primary"
                >
                  规划领域
                </button>
                <button
                  type="button"
                  onClick={openNewTag}
                  className="inline-flex items-center gap-1 rounded-xl bg-accent-strong px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-accent"
                >
                  <PlusIcon className="size-3.5" />
                  <span>新建</span>
                </button>
              </>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭"
              className="rounded-full p-1.5 text-secondary transition-colors hover:bg-subtle hover:text-primary"
            >
              <CloseIcon className="size-4" />
            </button>
          </div>
        </div>

        {/* 主内容区 */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 sm:px-5">
          {view === 'list' ? (
            <div className="space-y-3">
              {/* 搜索与排序 */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[160px] flex-1">
                  <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜索标签名称、备注或拼音…"
                    className="w-full rounded-xl border border-soft bg-subtle/60 py-1.5 pr-3 pl-8 text-xs text-primary outline-none focus:border-accent"
                  />
                </div>
                <select
                  aria-label="标签排序方式"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as TagSortMode)}
                  className="rounded-xl border border-soft bg-subtle/60 px-2.5 py-1.5 text-xs font-medium text-primary outline-none focus:border-accent"
                >
                  <option value="usage">按使用频率</option>
                  <option value="group">按领域分组</option>
                  <option value="name">按名称排序</option>
                  <option value="karma">按 Karma 排序</option>
                </select>
              </div>

              {/* 领域分组筛选条 */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
                {[
                  { id: 'all', name: `全部 (${activeCount})` },
                  ...tagGroups.map((g) => ({ id: g.id, name: g.name })),
                  { id: UNGROUPED_TAG_GROUP_ID, name: '未分组' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSelectedGroupId(tab.id)}
                    className={`shrink-0 rounded-full px-3 py-1 text-xs transition-colors ${
                      selectedGroupId === tab.id
                        ? 'bg-accent-soft font-semibold text-accent-strong'
                        : 'bg-subtle/60 font-medium text-secondary hover:bg-subtle hover:text-primary'
                    }`}
                  >
                    {tab.name}
                  </button>
                ))}
              </div>

              {/* 激励与归档轻量过滤 */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setIncentiveOnly((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors ${
                    incentiveOnly
                      ? 'bg-accent-strong font-semibold text-white'
                      : 'border border-soft bg-card text-secondary hover:text-primary'
                  }`}
                >
                  <SparklesIcon className="size-3" />
                  <span>仅看启用激励 ({incentiveCount})</span>
                </button>
                {archivedCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => setShowArchived((v) => !v)}
                    className={`rounded-full px-2.5 py-1 transition-colors ${
                      showArchived
                        ? 'bg-subtle font-semibold text-primary ring-1 ring-soft'
                        : 'border border-soft bg-card text-secondary hover:text-primary'
                    }`}
                  >
                    显示已归档 ({archivedCount})
                  </button>
                ) : null}
              </div>

              {/* 紧凑分组列表 */}
              {groupedVisibleTags.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-soft py-10 text-center text-xs text-muted">
                  暂无符合条件的标签
                </div>
              ) : (
                <div className="space-y-3">
                  {groupedVisibleTags.map((section) => (
                    <div key={section.id} className="space-y-1">
                      {section.name ? (
                        <div className="flex items-center justify-between px-1 text-[11px] font-semibold text-muted">
                          <span>
                            {section.name} ({section.items.length})
                          </span>
                        </div>
                      ) : null}
                      <div className="divide-y divide-soft/50 rounded-2xl border border-soft/70 bg-subtle/25">
                        {section.items.map((tag) => {
                          const usage = usageMap.get(tag.id)
                          const isArchived = Boolean(tag.archivedAt)
                          return (
                            <div
                              key={tag.id}
                              className={`flex items-center justify-between gap-2 px-3 py-2.5 ${
                                isArchived ? 'opacity-60' : ''
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setDetailTagId(tag.id)
                                  setMergeTargetId('')
                                  setConfirmingMerge(false)
                                  setView('detail')
                                }}
                                className="flex min-w-0 flex-1 items-center gap-2 text-left"
                              >
                                <span
                                  className="size-2.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: tag.color }}
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="truncate text-sm font-medium text-primary">
                                      #{tag.name}
                                    </span>
                                    {tag.pinned ? (
                                      <span className="shrink-0 rounded bg-amber-100/80 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                                        常用
                                      </span>
                                    ) : null}
                                    {tag.karmaPoints !== 0 ? (
                                      <span
                                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                          tag.karmaPoints > 0
                                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                                            : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400'
                                        }`}
                                      >
                                        {formatSignedKarma(tag.karmaPoints)}
                                      </span>
                                    ) : null}
                                    {isArchived ? (
                                      <span className="shrink-0 rounded bg-subtle px-1.5 py-0.5 text-[10px] text-muted">
                                        已归档
                                      </span>
                                    ) : null}
                                  </div>
                                  {tag.note ? (
                                    <p className="mt-0.5 truncate text-[11px] text-muted">
                                      {tag.note}
                                    </p>
                                  ) : null}
                                </div>
                              </button>

                              <div className="flex shrink-0 items-center gap-1 text-xs">
                                <span className="mr-1 hidden text-[11px] text-muted tabular-nums sm:inline">
                                  {usage?.totalCount ?? 0} 次
                                </span>
                                {!isArchived ? (
                                  <button
                                    type="button"
                                    onClick={() => togglePinTag(tag.id)}
                                    title={tag.pinned ? '取消置顶' : '置顶为常用'}
                                    className={`rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                                      tag.pinned
                                        ? 'bg-amber-100/80 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                                        : 'text-secondary hover:bg-subtle hover:text-primary'
                                    }`}
                                  >
                                    {tag.pinned ? '★' : '☆'}
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => openEditTag(tag)}
                                  aria-label={`编辑 ${tag.name}`}
                                  className="rounded-lg p-1.5 text-secondary hover:bg-subtle hover:text-primary"
                                >
                                  <EditIcon className="size-3.5" />
                                </button>
                                {isArchived ? (
                                  <button
                                    type="button"
                                    onClick={() => restoreTag(tag.id)}
                                    className="rounded-lg bg-accent-soft px-2 py-1 text-[11px] font-semibold text-accent-strong hover:bg-accent-strong hover:text-white"
                                  >
                                    恢复
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => archiveTag(tag.id)}
                                    className="rounded-lg px-2 py-1 text-[11px] font-medium text-secondary hover:bg-subtle hover:text-primary"
                                  >
                                    归档
                                  </button>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : view === 'edit' ? (
            <form onSubmit={handleSaveTag} className="space-y-4">
              <label className="block text-xs font-semibold text-secondary">
                标签名称
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => {
                    setFormName(e.target.value)
                    setFormError('')
                  }}
                  maxLength={20}
                  required
                  placeholder="例如：阅读、健康饮食、平静"
                  className="mt-1.5 w-full rounded-xl border border-soft bg-subtle px-3 py-2 text-sm text-primary outline-none focus:border-accent"
                />
              </label>

              <label className="block text-xs font-semibold text-secondary">
                简短备注
                <input
                  type="text"
                  value={formNote}
                  onChange={(e) => setFormNote(e.target.value)}
                  maxLength={80}
                  placeholder="写明适合的类型，例如：水果、轻食、无糖饮品"
                  className="mt-1.5 w-full rounded-xl border border-soft bg-subtle px-3 py-2 text-sm text-primary outline-none focus:border-accent"
                />
              </label>

              <div>
                <div className="text-xs font-semibold text-secondary">标签颜色</div>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {TAG_COLOR_PALETTE.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setFormColor(color)}
                      aria-label={`选择颜色 ${color}`}
                      className={`size-7 rounded-full transition-transform ${
                        formColor === color
                          ? 'scale-110 ring-2 ring-primary ring-offset-2 ring-offset-card'
                          : 'opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-secondary">
                  所属领域分组
                  <select
                    value={formGroupId}
                    onChange={(e) => setFormGroupId(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-soft bg-subtle px-3 py-2 text-sm text-primary outline-none focus:border-accent"
                  >
                    <option value="">未分组</option>
                    {tagGroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={inlineNewGroupName}
                    onChange={(e) => setInlineNewGroupName(e.target.value)}
                    placeholder="或快速新建领域分组…"
                    maxLength={20}
                    className="flex-1 rounded-xl border border-soft bg-subtle/60 px-3 py-1.5 text-xs text-primary outline-none focus:border-accent"
                  />
                  <button
                    type="button"
                    onClick={handleQuickAddGroupInEditor}
                    disabled={!inlineNewGroupName.trim()}
                    className="rounded-xl border border-soft bg-card px-3 py-1.5 text-xs font-semibold text-accent-strong hover:bg-subtle disabled:opacity-40"
                  >
                    + 新建领域
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-primary">
                <input
                  type="checkbox"
                  checked={formPinned}
                  onChange={(e) => setFormPinned(e.target.checked)}
                  className="size-4 accent-accent-strong"
                />
                <span>置顶为常用标签（在日常选择器中优先显示）</span>
              </label>

              {/* 可选 Karma 激励区 */}
              <div className="space-y-3 rounded-2xl border border-soft/80 bg-subtle/40 p-3.5">
                <div className="text-xs font-semibold text-primary">
                  Karma 激励规则（可选）
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setIncentiveEnabled(false)}
                    className={`rounded-xl border px-3 py-2 font-medium transition-colors ${
                      !incentiveEnabled
                        ? 'border-accent bg-accent-soft font-semibold text-accent-strong'
                        : 'border-soft bg-card text-secondary hover:text-primary'
                    }`}
                  >
                    普通分类（不影响 Karma）
                  </button>
                  <button
                    type="button"
                    onClick={() => setIncentiveEnabled(true)}
                    className={`rounded-xl border px-3 py-2 font-medium transition-colors ${
                      incentiveEnabled
                        ? 'border-accent bg-accent-soft font-semibold text-accent-strong'
                        : 'border-soft bg-card text-secondary hover:text-primary'
                    }`}
                  >
                    启用 Karma 激励
                  </button>
                </div>

                {incentiveEnabled ? (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <div className="inline-flex rounded-xl border border-soft bg-card p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setIncentiveSign(1)}
                        className={`rounded-lg px-3 py-1 font-semibold ${
                          incentiveSign === 1
                            ? 'bg-emerald-600 text-white'
                            : 'text-secondary'
                        }`}
                      >
                        正向 (+)
                      </button>
                      <button
                        type="button"
                        onClick={() => setIncentiveSign(-1)}
                        className={`rounded-lg px-3 py-1 font-semibold ${
                          incentiveSign === -1
                            ? 'bg-rose-600 text-white'
                            : 'text-secondary'
                        }`}
                      >
                        负向 (-)
                      </button>
                    </div>
                    <input
                      type="number"
                      min={1}
                      max={999}
                      value={incentiveMagnitude}
                      onChange={(e) =>
                        setIncentiveMagnitude(
                          Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                        )
                      }
                      className="w-20 rounded-xl border border-soft bg-card px-3 py-1.5 text-center text-sm font-semibold text-primary outline-none focus:border-accent"
                    />
                    <span className="text-xs text-secondary">Karma 点</span>
                  </div>
                ) : null}

                <p className="text-[11px] text-muted">
                  修改激励规则仅影响之后的新记录，不会改变历史已入账的 Karma。
                </p>
              </div>

              {formError ? (
                <p role="alert" className="text-xs font-medium text-negative">
                  {formError}
                </p>
              ) : null}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setView('list')}
                  className="rounded-xl border border-soft bg-subtle px-4 py-2 text-xs font-semibold text-secondary hover:text-primary"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-accent-strong px-5 py-2 text-xs font-semibold text-white hover:bg-accent"
                >
                  保存标签
                </button>
              </div>
            </form>
          ) : view === 'groups' ? (
            <div className="space-y-4">
              <p className="text-xs text-secondary">
                自定义规划你的生活领域与标签分组（支持新建、重命名、调整顺序与删除；删除分组后原属标签自动归入「未分组」，不会丢失任何记录）。
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (addTagGroup(newGroupName)) setNewGroupName('')
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  maxLength={20}
                  placeholder="输入新领域名称，例如：财务规划、育儿成长…"
                  className="flex-1 rounded-xl border border-soft bg-subtle px-3 py-2 text-sm text-primary outline-none focus:border-accent"
                />
                <button
                  type="submit"
                  disabled={!newGroupName.trim()}
                  className="rounded-xl bg-accent-strong px-4 py-2 text-xs font-semibold text-white hover:bg-accent disabled:opacity-40"
                >
                  添加领域
                </button>
              </form>

              <div className="divide-y divide-soft/60 rounded-2xl border border-soft/75 bg-subtle/25">
                {tagGroups.map((group, idx) => {
                  const memberCount = tags.filter(
                    (t) => !t.archivedAt && t.groupId === group.id,
                  ).length
                  const isRenaming = renamingGroupId === group.id
                  return (
                    <div
                      key={group.id}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5"
                    >
                      {isRenaming ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault()
                            if (renameTagGroup(group.id, renamingGroupDraft)) {
                              setRenamingGroupId(null)
                            }
                          }}
                          className="flex flex-1 items-center gap-2"
                        >
                          <input
                            type="text"
                            value={renamingGroupDraft}
                            onChange={(e) => setRenamingGroupDraft(e.target.value)}
                            maxLength={20}
                            autoFocus
                            className="flex-1 rounded-lg border border-accent bg-card px-2.5 py-1 text-sm text-primary outline-none"
                          />
                          <button
                            type="submit"
                            className="rounded-lg bg-accent-strong px-2.5 py-1 text-xs font-semibold text-white"
                          >
                            保存
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingGroupId(null)}
                            className="rounded-lg px-2 py-1 text-xs text-secondary"
                          >
                            取消
                          </button>
                        </form>
                      ) : (
                        <>
                          <div className="min-w-0">
                            <span className="text-sm font-medium text-primary">
                              {group.name}
                            </span>
                            <span className="ml-2 text-xs text-muted tabular-nums">
                              {memberCount} 个标签
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1 text-xs">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => {
                                const prev = tagGroups[idx - 1]
                                if (prev) reorderTagGroups(group.id, prev.id)
                              }}
                              className="rounded-lg px-2 py-1 text-secondary hover:bg-subtle disabled:opacity-30"
                              title="上移"
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              disabled={idx === tagGroups.length - 1}
                              onClick={() => {
                                const next = tagGroups[idx + 1]
                                if (next) reorderTagGroups(group.id, next.id)
                              }}
                              className="rounded-lg px-2 py-1 text-secondary hover:bg-subtle disabled:opacity-30"
                              title="下移"
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingGroupId(group.id)
                                setRenamingGroupDraft(group.name)
                              }}
                              className="rounded-lg px-2 py-1 text-secondary hover:bg-subtle hover:text-primary"
                            >
                              重命名
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteTagGroup(group.id)}
                              className="rounded-lg px-2 py-1 text-negative hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            >
                              删除
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          ) : detailTag && detailRelated ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-soft/75 bg-subtle/35 p-3.5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="size-3 shrink-0 rounded-full"
                      style={{ backgroundColor: detailTag.color }}
                    />
                    <span className="text-base font-bold text-primary">
                      #{detailTag.name}
                    </span>
                    {detailTag.karmaPoints !== 0 ? (
                      <span className="rounded bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent-strong">
                        {formatSignedKarma(detailTag.karmaPoints)} Karma
                      </span>
                    ) : (
                      <span className="text-xs text-muted">普通分类标签</span>
                    )}
                  </div>
                  {detailTag.note ? (
                    <p className="mt-1 text-xs text-secondary">{detailTag.note}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => openEditTag(detailTag)}
                  className="rounded-xl border border-soft bg-card px-3 py-1.5 text-xs font-semibold text-primary hover:bg-subtle"
                >
                  编辑标签
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
                <div className="rounded-xl border border-soft/60 bg-subtle/30 p-3">
                  <div className="text-muted">关联习惯</div>
                  <div className="mt-1 text-base font-bold text-primary tabular-nums">
                    {detailRelated.habits.length}
                  </div>
                </div>
                <div className="rounded-xl border border-soft/60 bg-subtle/30 p-3">
                  <div className="text-muted">关联记账</div>
                  <div className="mt-1 text-base font-bold text-primary tabular-nums">
                    {detailRelated.transactions.length}
                  </div>
                </div>
                <div className="rounded-xl border border-soft/60 bg-subtle/30 p-3">
                  <div className="text-muted">关联事件</div>
                  <div className="mt-1 text-base font-bold text-primary tabular-nums">
                    {detailRelated.events.length}
                  </div>
                </div>
                <div className="rounded-xl border border-soft/60 bg-subtle/30 p-3">
                  <div className="text-muted">打卡 / 愿景</div>
                  <div className="mt-1 text-base font-bold text-primary tabular-nums">
                    {detailRelated.checkInCount} / {detailRelated.visionCount}
                  </div>
                </div>
              </div>

              {detailRelated.habits.length > 0 ? (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-secondary">关联习惯</div>
                  <div className="flex flex-wrap gap-1.5">
                    {detailRelated.habits.map((h) => (
                      <span
                        key={h.id}
                        className="rounded-full border border-soft bg-subtle/50 px-2.5 py-1 text-xs text-primary"
                      >
                        {h.name}
                        {h.archived ? '（已归档）' : ''}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* 安全合并区 */}
              <div className="space-y-2.5 rounded-2xl border border-soft/80 bg-subtle/35 p-3.5">
                <div className="text-xs font-semibold text-primary">
                  安全合并到其他标签
                </div>
                <p className="text-[11px] leading-relaxed text-secondary">
                  将所有习惯、记账、事件与愿景中对「#{detailTag.name}」的引用合并并去重至目标标签，随后自动归档「#{detailTag.name}」。历史已入账的 Karma 流水保持完全不变。
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={mergeTargetId}
                    onChange={(e) => {
                      setMergeTargetId(e.target.value)
                      setConfirmingMerge(false)
                    }}
                    className="min-w-[160px] flex-1 rounded-xl border border-soft bg-card px-3 py-1.5 text-xs text-primary outline-none focus:border-accent"
                  >
                    <option value="">选择合并目标标签…</option>
                    {tags
                      .filter((t) => !t.archivedAt && t.id !== detailTag.id)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          #{t.name}
                        </option>
                      ))}
                  </select>
                  {!confirmingMerge ? (
                    <button
                      type="button"
                      disabled={!mergeTargetId}
                      onClick={() => setConfirmingMerge(true)}
                      className="rounded-xl border border-soft bg-card px-3 py-1.5 text-xs font-semibold text-primary hover:bg-subtle disabled:opacity-40"
                    >
                      准备合并
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (mergeTag(detailTag.id, mergeTargetId)) {
                          setView('list')
                        }
                      }}
                      className="rounded-xl bg-accent-strong px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-accent"
                    >
                      确认合并并归档
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
