import { useEffect, useRef, useState } from 'react'
import { useVisualViewport } from '../lib/useVisualViewport'
import { useBackHandler } from '../lib/native/backButton'
import { CalendarIcon, CloseIcon, EditIcon, TagIcon } from './icons'
import { TagMultiSelect } from './TagMultiSelect'
import { TransactionSubcategorySelect } from './TransactionSubcategorySelect'
import { ExpenseSplitFields } from './ExpenseSplitFields'
import { getTransactionCategoryPaths, type CategoryPath } from '../lib/transactionSubcategories'
import {
  allocateCents,
  allocationKey,
  defaultSplitFor,
  fromDefault,
  topCategories,
} from '../lib/expensePeriod'
import type { CategoryAllocation } from '../types/domain'
import { usePrototypeStore } from '../stores/usePrototypeStore'

interface QuickExpenseModalProps {
  isOpen: boolean
  onClose: () => void
}

export function QuickExpenseModal({ isOpen, onClose }: QuickExpenseModalProps) {
  const [amount, setAmount] = useState('')
  const [categoryPaths, setCategoryPaths] = useState<CategoryPath[]>([])
  const [categoryAllocation, setCategoryAllocation] =
    useState<CategoryAllocation | null>(null)
  const [appliedDefault, setAppliedDefault] = useState(false)
  const [allocationEdited, setAllocationEdited] = useState(false)
  const [suppressedKey, setSuppressedKey] = useState('')
  const [tagIds, setTagIds] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [occurredAtLocal, setOccurredAtLocal] = useState('')
  const [activeAux, setActiveAux] = useState<'note' | 'tags' | 'time' | null>(null)
  const [categorySelectorKey, setCategorySelectorKey] = useState(0)
  const [now, setNow] = useState(() => new Date())
  const [error, setError] = useState('')
  const timeInputRef = useRef<HTMLInputElement>(null)
  useBackHandler(isOpen, onClose)

  const transactions = usePrototypeStore((state) => state.transactions)
  const tags = usePrototypeStore((state) => state.tags)
  const customSubcategories = usePrototypeStore(
    (state) => state.customSubcategories,
  )
  const customCategories = usePrototypeStore((state) => state.customCategories)
  const categoryAllocationDefaults = usePrototypeStore(
    (state) => state.categoryAllocationDefaults,
  )
  const removeCategoryAllocationDefault = usePrototypeStore(
    (state) => state.removeCategoryAllocationDefault,
  )
  const addTransaction = usePrototypeStore((state) => state.addTransaction)
  const addOrReuseTag = usePrototypeStore((state) => state.addOrReuseTag)
  const addOrReuseSubcategory = usePrototypeStore(
    (state) => state.addOrReuseSubcategory,
  )
  const addOrReuseCategory = usePrototypeStore(
    (state) => state.addOrReuseCategory,
  )
  const reset = () => {
    setAmount('')
    setCategoryPaths([])
    setCategoryAllocation(null)
    setAppliedDefault(false)
    setAllocationEdited(false)
    setSuppressedKey('')
    setTagIds([])
    setNote('')
    setOccurredAtLocal('')
    setActiveAux(null)
    setCategorySelectorKey(0)
    setNow(new Date())
    setError('')
  }

  const close = () => {
    reset()
    onClose()
  }

  useEffect(() => {
    if (!isOpen) return
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  })

  useEffect(() => {
    if (!isOpen) return
    setNow(new Date())
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [isOpen])

  const visibleViewport = useVisualViewport(isOpen)
  if (!isOpen) return null

  const changeCategories = (paths: CategoryPath[]) => {
    const oldKey = allocationKey(topCategories(categoryPaths))
    setCategoryPaths(paths)
    const key = allocationKey(topCategories(paths))
    if (oldKey === key) return
    const rule =
      key !== suppressedKey
        ? defaultSplitFor(paths, categoryAllocationDefaults)
        : undefined
    setCategoryAllocation(rule ? fromDefault(rule) : null)
    setAppliedDefault(Boolean(rule))
    setAllocationEdited(false)
    setError('')
  }

  const recentPaths = transactions
    .filter((item) => item.type === 'expense')
    .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())
    .flatMap(getTransactionCategoryPaths)
    .filter((path, index, paths) => paths.findIndex((candidate) => candidate.category === path.category && candidate.subcategory === path.subcategory) === index)
    .slice(0, 5)
  const selectedTags = tagIds.flatMap((id) => {
    const tag = tags.find((item) => item.id === id)
    return tag ? [tag.name] : []
  })
  const visibleTime = occurredAtLocal ? new Date(occurredAtLocal) : now
  const timeOfDay = visibleTime.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
  const isToday = visibleTime.toDateString() === now.toDateString()
  const timeSummary = isToday ? timeOfDay : `${visibleTime.getMonth() + 1}/${visibleTime.getDate()} ${timeOfDay}`
  const openTimePicker = () => {
    const input = timeInputRef.current
    if (!input) return
    try {
      input.showPicker()
    } catch {
      input.focus()
    }
  }
  const auxiliaryButton = (kind: 'note' | 'tags' | 'time', label: string, summary?: string) => <button
    type="button"
    aria-expanded={activeAux === kind}
    aria-label={kind === 'time' ? `时间 ${timeSummary}` : summary ? `${label} · ${summary}` : undefined}
    onClick={() => setActiveAux((open) => open === kind ? null : kind)}
    title={summary}
    className={`flex min-h-9 min-w-0 items-center gap-1 rounded-lg px-1.5 py-1.5 text-left text-xs transition-colors ${kind === 'time' ? 'ml-auto shrink-0' : 'max-w-[50%]'} ${activeAux === kind ? 'bg-accent-soft text-accent-strong' : 'text-secondary hover:bg-subtle'}`}
  >{kind === 'note' ? <EditIcon className="size-3.5 shrink-0" /> : kind === 'tags' ? <TagIcon className="size-3.5 shrink-0" /> : <CalendarIcon className="size-3.5 shrink-0" />}
    {kind === 'time' ? <span className="whitespace-nowrap">{timeSummary}</span> : <><span className="shrink-0">{label}</span>{summary ? <><span className="hidden min-w-0 truncate min-[380px]:block">· {summary}</span><span aria-hidden="true" className="min-[380px]:hidden">·</span></> : null}</>}
  </button>

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    const numericAmount = Number(amount)
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('输入金额')
      return
    }
    const selectedCategory = categoryPaths[0]
    if (!selectedCategory) {
      setError('选择分类')
      return
    }
    if (
      categoryAllocation &&
      (!allocateCents(
        numericAmount,
        topCategories(categoryPaths),
        categoryAllocation,
      ) ||
        (allocationEdited &&
          categoryAllocation.mode === 'ratio' &&
          Object.values(categoryAllocation.values ?? {}).reduce(
            (sum, value) => sum + value,
            0,
          ) !== 100))
    ) {
      setError('请检查拆分金额或比例')
      return
    }
    const saved = addTransaction({
      amount: numericAmount,
      category: selectedCategory.category,
      categoryPaths,
      categoryAllocation,
      saveAllocationDefault: allocationEdited,
      note,
      tagIds,
      occurredAtLocal,
    })
    if (saved) close()
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="记一笔"
      className="fixed inset-x-0 top-0 z-50 flex h-[100dvh] items-end justify-center p-0 sm:items-center sm:p-4"
      style={
        visibleViewport
          ? { top: visibleViewport.top, height: visibleViewport.height }
          : undefined
      }
    >
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={close} aria-hidden="true" />
      <div
        className="relative flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-b-0 border-soft bg-card shadow-2xl sm:max-h-[calc(100dvh-2rem)] sm:rounded-2xl sm:border-b"
        style={
          visibleViewport
            ? { maxHeight: Math.min(visibleViewport.height, 720) }
            : undefined
        }
      >
        <div className="flex shrink-0 items-center justify-between border-b border-soft px-5 py-3">
          <button
            type="button"
            onClick={close}
            aria-label="取消"
            className="grid size-9 place-items-center rounded-lg text-secondary hover:bg-subtle"
          >
            <CloseIcon className="size-5" />
          </button>
          <h2 className="text-base font-semibold text-primary">记一笔</h2>
          <span className="size-9" aria-hidden="true" />
        </div>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 pt-4 pb-2">
            <div className="flex items-center rounded-xl border border-soft bg-subtle/50 px-3 py-2.5 text-3xl font-semibold text-primary">
              <span aria-hidden="true">¥</span>
              <input
                type="number" step="0.01" min="0.01" required autoFocus aria-label="金额"
                value={amount}
                onChange={(event) => { setAmount(event.target.value); setError('') }}
                placeholder="0.00"
                className="ml-2 min-w-0 w-full bg-transparent text-3xl focus:outline-none"
              />
            </div>
            {error ? <p role="alert" className="text-xs text-negative">{error}</p> : null}
            <div className="space-y-2">
              <TransactionSubcategorySelect
                key={categorySelectorKey}
                paths={categoryPaths}
                onChange={changeCategories}
                customSubcategories={customSubcategories}
                customCategories={customCategories}
                onCreate={addOrReuseSubcategory}
                onCreateCategory={addOrReuseCategory}
              />
              {recentPaths.length > 0 ? <div className="flex flex-wrap items-center gap-1.5" aria-label="最近分类">
                <span className="mr-1 text-[11px] text-secondary">最近</span>
                {recentPaths.map((path) => {
                  const label = `${path.category}${path.subcategory ? `／${path.subcategory}` : ''}`
                  return <button
                    key={label} type="button" aria-label={`选择最近分类${label}`}
                    aria-pressed={categoryPaths.length === 1 && categoryPaths[0]?.category === path.category && categoryPaths[0]?.subcategory === path.subcategory}
                    onClick={() => { changeCategories([path]); setCategorySelectorKey((key) => key + 1) }}
                    className="rounded-md bg-subtle/60 px-2 py-1 text-[11px] text-secondary hover:text-primary aria-pressed:bg-accent-soft aria-pressed:text-accent-strong"
                  >{label}</button>
                })}
              </div> : null}
              <ExpenseSplitFields
                amount={Number(amount) || 0} paths={categoryPaths} value={categoryAllocation}
                appliedDefault={appliedDefault} edited={allocationEdited}
                defaultRule={defaultSplitFor(categoryPaths, categoryAllocationDefaults)}
                onChange={(value) => { setCategoryAllocation(value); setAppliedDefault(false); setAllocationEdited(Boolean(value)); setError('') }}
                onCancel={() => { setCategoryAllocation(null); setAppliedDefault(false); setAllocationEdited(false); setSuppressedKey(allocationKey(topCategories(categoryPaths))) }}
                onStopDefault={() => { removeCategoryAllocationDefault(allocationKey(topCategories(categoryPaths))) }}
              />
            </div>
            <div>
              <div className="relative flex min-w-0 items-center gap-1" aria-label="补充记录">
                {auxiliaryButton('note', '备注', note.trim() || undefined)}
                {auxiliaryButton('tags', '标签', selectedTags.join('、') || undefined)}
                {auxiliaryButton('time', '时间', timeSummary)}
              </div>
              {activeAux === 'time' ? <div className="mt-2 flex flex-wrap items-center gap-2">
                <input ref={timeInputRef} type="datetime-local" aria-label="记录时间" value={occurredAtLocal || new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)} onChange={(event) => setOccurredAtLocal(event.target.value)} className="min-w-40 flex-1 rounded-lg border border-soft bg-card px-2 py-2 text-sm text-primary" />
                <button type="button" onClick={openTimePicker} className="shrink-0 rounded-lg border border-soft bg-card px-3 py-2 text-sm text-primary hover:bg-subtle">选择时间</button>
              </div> : null}
              <div className={`grid overflow-hidden transition-[grid-template-rows,opacity] duration-200 motion-reduce:transition-none ${activeAux === 'note' ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`} aria-hidden={activeAux !== 'note'} inert={activeAux !== 'note'}>
                <div className="min-h-0 overflow-hidden"><input aria-label="备注" type="text" value={note} onChange={(event) => setNote(event.target.value)} className="mt-2 w-full rounded-lg border border-soft bg-subtle/50 px-3 py-2 text-sm text-primary focus:outline-none" /></div>
              </div>
              <div className={`grid overflow-hidden transition-[grid-template-rows,opacity] duration-200 motion-reduce:transition-none ${activeAux === 'tags' ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`} aria-hidden={activeAux !== 'tags'} inert={activeAux !== 'tags'}>
                <div className="min-h-0 overflow-hidden pt-2 [&>div>label]:sr-only"><TagMultiSelect label="标签" scene="expense" tags={tags} selectedTagIds={tagIds} onChange={setTagIds} onCreate={addOrReuseTag} /></div>
              </div>
            </div>
          </div>
          <div className="shrink-0 border-t border-soft/70 bg-card px-5 pt-2.5 pb-[max(0.875rem,var(--kl-safe-bottom))]">
            <button type="submit" className="h-11 w-full rounded-xl bg-accent-strong px-5 text-sm font-semibold text-white hover:bg-accent">保存</button>
          </div>
        </form>
      </div>
    </div>
  )
}
