import { useEffect, useRef, useState } from 'react'
import { useVisualViewport } from '../../../lib/useVisualViewport'
import { useBackHandler } from '../../../lib/native/backButton'
import {
  CalendarIcon,
  CloseIcon,
  EditIcon,
  TagIcon,
} from '../../../components/icons'
import { TagMultiSelect } from '../../../components/TagMultiSelect'
import { TransactionSubcategorySelect } from '../../../components/TransactionSubcategorySelect'
import { ExpenseSplitFields } from '../../../components/ExpenseSplitFields'
import { QuickExpenseModal } from '../../../components/QuickExpenseModal'
import { QuickEventModal } from '../../../components/QuickEventModal'
import { isoToLocalInput } from '../../../lib/date'
import { getTransactionCategoryPaths } from '../../../lib/transactionSubcategories'
import type { CategoryPath } from '../../../lib/transactionSubcategories'
import {
  allocateCents,
  allocationKey,
  defaultSplitFor,
  fromDefault,
  topCategories,
} from '../../../lib/expensePeriod'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'
import type {
  CategoryAllocation,
  EventRecord,
  Transaction,
} from '../../../types/domain'

interface RecordEditModalProps {
  isOpen: boolean
  mode: 'edit' | 'create'
  kind: 'transaction' | 'event'
  record: Transaction | EventRecord | null
  onClose: () => void
}

export function RecordEditModal({
  isOpen,
  mode,
  kind,
  record,
  onClose,
}: RecordEditModalProps) {
  useBackHandler(isOpen, onClose)
  const tags = usePrototypeStore((state) => state.tags)
  const customSubcategories = usePrototypeStore(
    (state) => state.customSubcategories,
  )
  const customCategories = usePrototypeStore((state) => state.customCategories)
  const addOrReuseSubcategory = usePrototypeStore(
    (state) => state.addOrReuseSubcategory,
  )
  const addOrReuseCategory = usePrototypeStore(
    (state) => state.addOrReuseCategory,
  )
  const addOrReuseTag = usePrototypeStore((state) => state.addOrReuseTag)
  const addTransaction = usePrototypeStore((state) => state.addTransaction)
  const updateTransaction = usePrototypeStore(
    (state) => state.updateTransaction,
  )
  const categoryAllocationDefaults = usePrototypeStore(
    (state) => state.categoryAllocationDefaults,
  )
  const removeCategoryAllocationDefault = usePrototypeStore(
    (state) => state.removeCategoryAllocationDefault,
  )
  const addEventRecord = usePrototypeStore((state) => state.addEventRecord)
  const updateEventRecord = usePrototypeStore(
    (state) => state.updateEventRecord,
  )
  const timedActivities = usePrototypeStore((state) => state.timedActivities)

  // 消费记录字段
  const [amount, setAmount] = useState('')
  const [categoryPaths, setCategoryPaths] = useState<CategoryPath[]>([])
  const [categoryAllocation, setCategoryAllocation] =
    useState<CategoryAllocation | null>(null)
  const [appliedDefault, setAppliedDefault] = useState(false)
  const [allocationEdited, setAllocationEdited] = useState(false)
  const [suppressedKey, setSuppressedKey] = useState('')

  // 事件记录字段
  const [title, setTitle] = useState('')

  // 公共字段
  const [note, setNote] = useState('')
  const [occurredAtLocal, setOccurredAtLocal] = useState('')
  const [startedAtLocal, setStartedAtLocal] = useState('')
  const [tagIds, setTagIds] = useState<string[]>([])
  const [error, setError] = useState('')
  const [activeAux, setActiveAux] = useState<'note' | 'tags' | 'time' | null>(null)
  const timeInputRef = useRef<HTMLInputElement>(null)

  // 监听 record / kind / mode 变化同步表单状态
  useEffect(() => {
    if (!isOpen || mode === 'create') return

    setError('')
    setActiveAux(null)
    if (mode === 'edit' && record) {
      setNote(record.note || '')
      setOccurredAtLocal(isoToLocalInput(record.occurredAt))
      setTagIds(record.tagIds || [])

      if (kind === 'transaction') {
        const tx = record as Transaction
        setAmount(tx.amount.toString())
        setCategoryPaths(getTransactionCategoryPaths(tx))
        setCategoryAllocation(tx.categoryAllocation ?? null)
        setAppliedDefault(false)
        setAllocationEdited(false)
        setSuppressedKey('')
      } else {
        const ev = record as EventRecord
        setTitle(ev.title || '')
        setStartedAtLocal(ev.startedAt ? isoToLocalInput(ev.startedAt) : '')
      }
    } else {
      // 创建模式
      setAmount('')
      setCategoryPaths([])
      setCategoryAllocation(null)
      setAppliedDefault(false)
      setAllocationEdited(false)
      setSuppressedKey('')
      setTitle('')
      setNote('')
      setOccurredAtLocal('')
      setStartedAtLocal('')
      setTagIds([])
    }
  }, [isOpen, mode, kind, record])

  // ESC 快捷键关闭
  useEffect(() => {
    if (!isOpen || mode === 'create') return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, mode, onClose])

  const visibleViewport = useVisualViewport(isOpen)
  if (!isOpen) return null
  if (mode === 'create' && kind === 'transaction') {
    return <QuickExpenseModal isOpen={isOpen} onClose={onClose} />
  }
  if (mode === 'create' && kind === 'event') {
    return <QuickEventModal isOpen={isOpen} onClose={onClose} />
  }

  const changeCategories = (paths: CategoryPath[]) => {
    const oldKey = allocationKey(topCategories(categoryPaths))
    const key = allocationKey(topCategories(paths))
    setCategoryPaths(paths)
    if (oldKey === key) return
    const rule =
      key !== suppressedKey
        ? defaultSplitFor(paths, categoryAllocationDefaults)
        : undefined
    setCategoryAllocation(rule ? fromDefault(rule) : null)
    setAppliedDefault(Boolean(rule))
    setAllocationEdited(false)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    let succeeded = false

    if (kind === 'transaction') {
      const numAmount = Number(amount)
      if (!Number.isFinite(numAmount) || numAmount <= 0) {
        setError('请输入大于 0 的有效金额')
        return
      }
      const primaryCategory = categoryPaths[0]?.category ?? '未分类'
      if (
        categoryAllocation &&
        (!allocateCents(
          numAmount,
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

      if (mode === 'edit' && record) {
        succeeded = updateTransaction({
          id: record.id,
          amount: numAmount,
          category: primaryCategory,
          categoryPaths,
          categoryAllocation,
          saveAllocationDefault: allocationEdited,
          note,
          tagIds,
          occurredAtLocal,
        })
      } else {
        succeeded = addTransaction({
          amount: numAmount,
          category: primaryCategory,
          categoryPaths,
          categoryAllocation,
          saveAllocationDefault: allocationEdited,
          note,
          tagIds,
          occurredAtLocal,
        })
      }
    } else {
      if (!title.trim()) {
        setError('请输入事件标题')
        return
      }

      if (mode === 'edit' && record) {
        succeeded = updateEventRecord({
          id: record.id,
          title: title.trim(),
          note,
          tagIds,
          occurredAtLocal,
          startedAtLocal: hasLinkedTimer ? undefined : startedAtLocal,
        })
      } else {
        succeeded = addEventRecord({
          title: title.trim(),
          note,
          tagIds,
          occurredAtLocal,
        })
      }
    }

    if (succeeded) {
      onClose()
    }
  }

  const isTransaction = kind === 'transaction'
  const hasLinkedTimer = kind === 'event' && Boolean(record && timedActivities.some((item) => item.eventRecordId === record.id))
  const modalTitle =
    mode === 'edit'
      ? isTransaction
        ? '编辑消费'
        : '编辑事件'
      : isTransaction
        ? '记一笔消费'
        : '记录生活事件'

  const selectedTags = tagIds.flatMap((id) => {
    const tag = tags.find((item) => item.id === id)
    return tag ? [tag.name] : []
  })
  const visibleTime = occurredAtLocal ? new Date(occurredAtLocal) : new Date()
  const timeOfDay = visibleTime.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
  const today = new Date()
  const timeSummary =
    visibleTime.toDateString() === today.toDateString()
      ? timeOfDay
      : `${visibleTime.getFullYear() === today.getFullYear() ? '' : `${visibleTime.getFullYear()}/`}${visibleTime.getMonth() + 1}/${visibleTime.getDate()} ${timeOfDay}`
  const openTimePicker = () => {
    const input = timeInputRef.current
    if (!input) return
    try {
      input.showPicker()
    } catch {
      input.focus()
    }
  }
  const auxiliaryButton = (
    aux: 'note' | 'tags' | 'time',
    label: string,
    summary?: string,
  ) => (
    <button
      type="button"
      aria-expanded={activeAux === aux}
      aria-label={
        aux === 'time'
          ? `时间 ${timeSummary}`
          : summary
            ? `${label} · ${summary}`
            : undefined
      }
      onClick={() => setActiveAux((open) => (open === aux ? null : aux))}
      title={summary}
      className={`flex min-h-9 min-w-0 items-center gap-1 rounded-lg px-1.5 py-1.5 text-left text-xs transition-colors ${aux === 'time' ? 'ml-auto shrink-0' : 'max-w-[50%]'} ${activeAux === aux ? 'bg-accent-soft text-accent-strong' : 'text-secondary hover:bg-subtle'}`}
    >
      {aux === 'note' ? (
        <EditIcon className="size-3.5 shrink-0" />
      ) : aux === 'tags' ? (
        <TagIcon className="size-3.5 shrink-0" />
      ) : (
        <CalendarIcon className="size-3.5 shrink-0" />
      )}
      {aux === 'time' ? (
        <span className="whitespace-nowrap">{timeSummary}</span>
      ) : (
        <>
          <span className="shrink-0">{label}</span>
          {summary ? (
            <>
              <span className="hidden min-w-0 truncate min-[380px]:block">
                · {summary}
              </span>
              <span aria-hidden="true" className="min-[380px]:hidden">
                ·
              </span>
            </>
          ) : null}
        </>
      )}
    </button>
  )

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={modalTitle}
      className="fixed inset-x-0 top-0 z-50 flex h-[100dvh] items-end justify-center p-0 sm:items-center sm:p-4"
      style={
        visibleViewport
          ? { top: visibleViewport.top, height: visibleViewport.height }
          : undefined
      }
    >
      {/* 遮罩背景 */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-sm"
        onClick={kind === 'event' ? onClose : undefined}
        aria-hidden="true"
      />

      {/* 对话框主体 */}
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
            onClick={onClose}
            aria-label="取消"
            className="grid size-9 place-items-center rounded-lg text-secondary hover:bg-subtle"
          >
            <CloseIcon className="size-5" />
          </button>
          <h2 className="text-base font-semibold text-primary">{modalTitle}</h2>
          <span className="size-9" aria-hidden="true" />
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 pt-4 pb-2">
            {error ? (
              <div role="alert" className="text-xs text-negative">
                {error}
              </div>
            ) : null}

            {/* 消费类型：金额与分类 */}
            {isTransaction ? (
              <>
                <div className="flex items-center rounded-xl border border-soft bg-subtle/50 px-3 py-2.5 text-3xl font-semibold text-primary">
                  <span aria-hidden="true">¥</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    autoFocus
                    aria-label="金额"
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value)
                      setError('')
                    }}
                    className="ml-2 min-w-0 w-full bg-transparent text-3xl focus:outline-none"
                  />
                </div>

                <TransactionSubcategorySelect
                  paths={categoryPaths}
                  onChange={changeCategories}
                  customSubcategories={customSubcategories}
                  customCategories={customCategories}
                  onCreate={addOrReuseSubcategory}
                  onCreateCategory={addOrReuseCategory}
                />
                <ExpenseSplitFields
                  amount={Number(amount) || 0}
                  paths={categoryPaths}
                  value={categoryAllocation}
                  appliedDefault={appliedDefault}
                  edited={allocationEdited}
                  defaultRule={defaultSplitFor(
                    categoryPaths,
                    categoryAllocationDefaults,
                  )}
                  onChange={(value) => {
                    setCategoryAllocation(value)
                    setAppliedDefault(false)
                    setAllocationEdited(Boolean(value))
                    setError('')
                  }}
                  onCancel={() => {
                    setCategoryAllocation(null)
                    setAppliedDefault(false)
                    setAllocationEdited(false)
                    setSuppressedKey(
                      allocationKey(topCategories(categoryPaths)),
                    )
                  }}
                  onStopDefault={() => {
                    removeCategoryAllocationDefault(
                      allocationKey(topCategories(categoryPaths)),
                    )
                  }}
                />
              </>
            ) : (
              <div>
                <input
                  type="text"
                  required
                  autoFocus
                  aria-label="事件名称"
                  placeholder="写下这件事"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value)
                    setError('')
                  }}
                  className="w-full rounded-xl border border-soft bg-subtle/50 px-3 py-3 text-lg font-medium text-primary placeholder:text-secondary focus:outline-none"
                />
              </div>
            )}

            <div>
              <div
                className="relative flex min-w-0 items-center gap-1"
                aria-label="补充记录"
              >
                {auxiliaryButton('note', '备注', note.trim() || undefined)}
                {auxiliaryButton(
                  'tags',
                  '标签',
                  selectedTags.join('、') || undefined,
                )}
                {auxiliaryButton('time', '时间', timeSummary)}
              </div>
              {activeAux === 'time' ? (
                <div className="mt-2 space-y-2">
                  {kind === 'event' && !hasLinkedTimer ? <label className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-secondary">
                    <span className="w-10 shrink-0">开始</span>
                    <input
                      type="datetime-local"
                      aria-label="开始时间"
                      value={startedAtLocal}
                      onChange={(event) => setStartedAtLocal(event.target.value)}
                      className="min-w-40 flex-1 rounded-lg border border-soft bg-card px-2 py-2 text-sm text-primary"
                    />
                  </label> : null}
                  <div className="flex flex-wrap items-center gap-2">
                  {kind === 'event' && !hasLinkedTimer ? <span className="w-10 shrink-0 text-xs text-secondary">结束</span> : null}
                  <input
                    ref={timeInputRef}
                    type="datetime-local"
                    aria-label={kind === 'event' && !hasLinkedTimer ? '结束时间' : '记录时间'}
                    value={occurredAtLocal}
                    onChange={(event) => setOccurredAtLocal(event.target.value)}
                    className="min-w-40 flex-1 rounded-lg border border-soft bg-card px-2 py-2 text-sm text-primary"
                  />
                  <button
                    type="button"
                    onClick={openTimePicker}
                    className="shrink-0 rounded-lg border border-soft bg-card px-3 py-2 text-sm text-primary hover:bg-subtle"
                  >
                    选择时间
                  </button>
                  </div>
                </div>
              ) : null}
              <div
                className={`grid overflow-hidden transition-[grid-template-rows,opacity] duration-200 motion-reduce:transition-none ${activeAux === 'note' ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
                aria-hidden={activeAux !== 'note'}
                inert={activeAux !== 'note'}
              >
                <div className="min-h-0 overflow-hidden">
                  <textarea
                    aria-label="备注"
                    rows={2}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    className="mt-2 w-full resize-y rounded-lg border border-soft bg-subtle/50 px-3 py-2 text-sm text-primary focus:outline-none"
                  />
                </div>
              </div>
              <div
                className={`grid overflow-hidden transition-[grid-template-rows,opacity] duration-200 motion-reduce:transition-none ${activeAux === 'tags' ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
                aria-hidden={activeAux !== 'tags'}
                inert={activeAux !== 'tags'}
              >
                <div className="min-h-0 overflow-hidden pt-2 [&>div>label]:sr-only">
                  <TagMultiSelect
                    label="标签"
                    tags={tags}
                    selectedTagIds={tagIds}
                    onChange={setTagIds}
                    onCreate={addOrReuseTag}
                  />
                </div>
              </div>
            </div>
          </div>
          <div className="shrink-0 border-t border-soft/70 bg-card px-5 pt-2.5 pb-[max(0.875rem,var(--kl-safe-bottom))]">
            <button
              type="submit"
              className="h-11 w-full rounded-xl bg-accent-strong px-5 text-sm font-semibold text-white hover:bg-accent"
            >
              保存
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
