import { EventIcon, MoneyIcon } from '../../../components/icons'
import { C2LifeObject } from '../../../components/soft-doodle/C2ArtAssets'
import { useState } from 'react'
import { getLocalDateKey } from '../../../lib/date'
import { formatDayGroupHeader } from '../../../lib/timelineGrouping'
import { withinRange, type DateRange } from '../../../lib/expensePeriod'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'
import type {
  CheckIn,
  EventRecord,
  Habit,
  KarmaEntry,
  Tag,
  Transaction,
} from '../../../types/domain'
import { projectVisibleRecords } from '../recordListProjection'
import { RecordCard, type UnifiedRecord } from './RecordCard'
import type { RecordTypeFilter } from './RecordsFilterBar'
import type { RecordDetailTarget } from './RecordDetailDialog'

interface RecordsListProps {
  transactions: Transaction[]
  eventRecords: EventRecord[]
  checkIns: CheckIn[]
  habits: Habit[]
  karmaEntries: KarmaEntry[]
  tags: Tag[]
  typeFilter: RecordTypeFilter
  selectedTagId: string
  searchQuery: string
  range?: DateRange
  selecting?: boolean
  onSelectingChange?: (next: boolean) => void
  onEdit: (item: UnifiedRecord) => void
  onDelete: (item: UnifiedRecord) => void
  onOpenDetail: (target: RecordDetailTarget) => void
  onClearFilters: () => void
  onAddTransaction: () => void
  onAddEvent: () => void
}

export function RecordsList({
  transactions,
  eventRecords,
  checkIns,
  habits,
  karmaEntries,
  tags,
  typeFilter,
  selectedTagId,
  searchQuery,
  range,
  selecting: controlledSelecting,
  onSelectingChange,
  onEdit,
  onDelete,
  onOpenDetail,
  onClearFilters,
  onAddTransaction,
  onAddEvent,
}: RecordsListProps) {
  const mergeCheckIns = usePrototypeStore((state) => state.mergeCheckIns)
  const splitCheckInGroup = usePrototypeStore(
    (state) => state.splitCheckInGroup,
  )
  const [internalSelecting, setInternalSelecting] = useState(false)
  const selecting = controlledSelecting ?? internalSelecting
  const setSelecting = (next: boolean) => {
    setInternalSelecting(next)
    onSelectingChange?.(next)
  }
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const toggleSelect = (id: string) =>
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    )
  const mergeSelected = () => {
    const eligibleIds = new Set(
      checkIns
        .filter(
          (item) =>
            !item.groupId && (!range || withinRange(item.occurredAt, range)),
        )
        .map((item) => item.id),
    )
    if (mergeCheckIns(selectedIds.filter((id) => eligibleIds.has(id)))) {
      setSelectedIds([])
      setSelecting(false)
    }
  }
  const filteredList = projectVisibleRecords({
    transactions,
    eventRecords,
    checkIns,
    habits,
    karmaEntries,
    typeFilter,
    selectedTagId,
    searchQuery,
    range,
  })
  const dayGroups: { dateKey: string; items: UnifiedRecord[] }[] = []
  for (const item of filteredList) {
    const dateKey = getLocalDateKey(item.data.occurredAt)
    const last = dayGroups[dayGroups.length - 1]
    if (last?.dateKey === dateKey) last.items.push(item)
    else dayGroups.push({ dateKey, items: [item] })
  }

  const hasAnyRecords =
    transactions.length > 0 || eventRecords.length > 0 || checkIns.length > 0
  const canMergeCheckIns =
    checkIns.filter(
      (item) =>
        !item.groupId && (!range || withinRange(item.occurredAt, range)),
    ).length >= 2

  if (!hasAnyRecords) {
    return (
      <div className="sd-card-bright flex flex-col items-center justify-center p-10 text-center">
        <C2LifeObject asset="book" size={60} />
        <h3 className="mt-4 text-base font-semibold text-primary">暂无记录</h3>
        <p className="mt-1 max-w-sm text-xs text-secondary">
          从一笔日常消费或生活事件开始，记录每一步对生活秩序的塑造。
        </p>
        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={onAddTransaction}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:bg-accent-strong active:scale-95"
          >
            <MoneyIcon className="size-4" />
            <span>记一笔消费</span>
          </button>
          <button
            type="button"
            onClick={onAddEvent}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-soft bg-card px-4 py-2 text-xs font-semibold text-primary shadow-xs transition-all hover:bg-subtle active:scale-95"
          >
            <EventIcon className="size-4" />
            <span>记录生活事件</span>
          </button>
        </div>
      </div>
    )
  }

  if (filteredList.length === 0) {
    return (
      <div className="sd-card-quiet flex flex-col items-center justify-center p-10 text-center">
        <p className="text-sm font-medium text-secondary">
          未找到符合当前筛选条件的记录
        </p>
        <button
          type="button"
          onClick={onClearFilters}
          className="mt-3 cursor-pointer rounded-xl bg-subtle px-3.5 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent-soft hover:text-accent-strong"
        >
          清空所有筛选
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {selecting ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-soft bg-card px-3.5 py-2.5 text-xs">
          <span className="text-secondary">
            已选择 <strong className="text-primary">{selectedIds.length}</strong> 条打卡
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSelecting(false)
                setSelectedIds([])
              }}
              className="text-secondary hover:text-primary"
            >
              取消
            </button>
            <button
              type="button"
              disabled={selectedIds.length < 2}
              onClick={mergeSelected}
              className="rounded-lg bg-accent-strong px-3 py-1.5 font-semibold text-white disabled:opacity-50"
            >
              合并 {selectedIds.length} 项打卡
            </button>
          </div>
        </div>
      ) : canMergeCheckIns ? (
        <div className="hidden items-center justify-end gap-3 text-xs lg:flex">
          <button
            type="button"
            onClick={() => setSelecting(true)}
            className="font-semibold text-accent hover:text-accent-strong"
          >
            选择打卡合并
          </button>
        </div>
      ) : null}

      <div className="sd-card-bright divide-y divide-soft/70 overflow-hidden px-3.5 py-1 sm:px-5">
        {dayGroups.map(({ dateKey, items }) => (
          <section
            key={dateKey}
            aria-label={formatDayGroupHeader(dateKey).displayDate}
            className="py-3 first:pt-3.5"
          >
            <div className="mx-auto flex w-full max-w-[680px] items-baseline justify-between pb-1.5">
              <h2 className="text-[13.5px] font-semibold text-primary">
                {formatDayGroupHeader(dateKey).displayDate}
              </h2>
              <span className="text-[11.5px] text-muted tabular-nums">
                {items.length} 条
              </span>
            </div>
            <div className="divide-y divide-soft/45">
              {items.map((item) => (
                <RecordCard
                  key={`${item.kind}-${item.data.id}`}
                  item={item}
                  tags={tags}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  onOpenDetail={onOpenDetail}
                  habits={habits}
                  selecting={
                    selecting && item.kind === 'check-in' && !item.data.groupId
                  }
                  selected={
                    item.kind === 'check-in' &&
                    selectedIds.includes(item.data.id)
                  }
                  onToggleSelect={toggleSelect}
                  onSplit={splitCheckInGroup}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
