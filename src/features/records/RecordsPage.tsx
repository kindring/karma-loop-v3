import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import {
  getAccountPagingSnapshot,
  loadAccountRange,
  loadNextAccountPage,
  setAccountPageSize,
  subscribeAccountPaging,
} from '../../lib/accountSync'
import { SearchIcon } from '../../components/icons'
import { calculateRecordsSummary } from '../../lib/recordManagement'
import { buildWeeklyReport } from '../../lib/weeklyReport'
import { buildExportRecords } from '../../lib/exportData'
import { projectVisibleRecords } from './recordListProjection'
import {
  periodRange,
  withinRange,
  type DateRange,
  type PeriodMode,
} from '../../lib/expensePeriod'
import { usePrototypeStore } from '../../stores/usePrototypeStore'
import type { CheckIn, EventRecord, TimedActivity, Transaction } from '../../types/domain'
import type { UnifiedRecord } from './components/RecordCard'
import { RecordDeleteDialog } from './components/RecordDeleteDialog'
import { RecordEditModal } from './components/RecordEditModal'
import { RecordExportModal } from './components/RecordExportModal'
import {
  RecordsFilterBar,
  type RecordTypeFilter,
} from './components/RecordsFilterBar'
import { RecordsHeader } from './components/RecordsHeader'
import { RecordsList } from './components/RecordsList'
import { RecordsSummaryCards } from './components/RecordsSummaryCards'
import { WeeklyReportCard } from './components/WeeklyReportCard'
import { ExpensePeriodPanel } from './components/ExpensePeriodPanel'
import { EventStatsPanel } from './components/EventStatsPanel'
import { RecordDetailDialog, type RecordDetailTarget } from './components/RecordDetailDialog'
import { TimedActivityEditDialog } from '../timeline/components/TimedActivityEditDialog'
import { CheckInEditDialog } from '../timeline/components/CheckInEditDialog'

export function RecordsPage() {
  const [detailTarget, setDetailTarget] = useState<RecordDetailTarget | null>(null)
  const closeDetail = useCallback(() => setDetailTarget(null), [])
  const transactions = usePrototypeStore((state) => state.transactions)
  const eventRecords = usePrototypeStore((state) => state.eventRecords)
  const checkIns = usePrototypeStore((state) => state.checkIns)
  const timedActivities = usePrototypeStore((state) => state.timedActivities)
  const habitPlans = usePrototypeStore((state) => state.habitPlans)
  const independentHabits = usePrototypeStore((state) => state.independentHabits)
  const karmaEntries = usePrototypeStore((state) => state.karmaEntries)
  const tags = usePrototypeStore((state) => state.tags)
  const deleteTransaction = usePrototypeStore(
    (state) => state.deleteTransaction,
  )
  const deleteEventRecord = usePrototypeStore(
    (state) => state.deleteEventRecord,
  )
  const undoCheckIn = usePrototypeStore((state) => state.undoCheckIn)
  const deleteTimedActivity = usePrototypeStore((state) => state.deleteTimedActivity)
  const paging = useSyncExternalStore(
    subscribeAccountPaging,
    getAccountPagingSnapshot,
  )
  const [editingTimer, setEditingTimer] = useState<TimedActivity | null>(null)
  const [editingCheckIn, setEditingCheckIn] = useState<{
    checkIn: CheckIn
    habitName: string
  } | null>(null)

  const allHabits = useMemo(
    () => [...independentHabits, ...habitPlans.flatMap((p) => p.habits)],
    [habitPlans, independentHabits],
  )
  const [weekNow, setWeekNow] = useState(() => new Date())
  useEffect(() => {
    const nextMidnight = new Date()
    nextMidnight.setHours(24, 0, 0, 0)
    const timer = window.setTimeout(() => setWeekNow(new Date()), nextMidnight.getTime() - Date.now())
    return () => window.clearTimeout(timer)
  }, [weekNow])
  const weeklyReport = useMemo(
    () => buildWeeklyReport(allHabits, checkIns, transactions, weekNow),
    [allHabits, checkIns, transactions, weekNow],
  )

  // 筛选与搜索状态
  const [typeFilter, setTypeFilter] = useState<RecordTypeFilter>('all')
  const reportRef = useRef<HTMLDivElement>(null)
  const [selectedTagId, setSelectedTagId] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [periodMode, setPeriodMode] = useState<PeriodMode>('week')
  const [periodAnchor, setPeriodAnchor] = useState(() => new Date())
  const [customRange, setCustomRange] = useState<DateRange>(() =>
    periodRange('week', new Date(), { start: '', end: '' }),
  )
  const activeRange = useMemo(
    () => periodRange(periodMode, periodAnchor, customRange),
    [periodMode, periodAnchor, customRange],
  )
  const [confirmedTrendRange, setConfirmedTrendRange] = useState<{
    scope: string
    range: DateRange
  } | null>(null)

  // 导出与移动端筛选/批量合并状态
  const [isExportModalOpen, setIsExportModalOpen] = useState(false)
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false)
  const [batchSelecting, setBatchSelecting] = useState(false)

  // 编辑 / 创建弹窗状态
  const [editModal, setEditModal] = useState<{
    isOpen: boolean
    mode: 'edit' | 'create'
    kind: 'transaction' | 'event'
    record: Transaction | EventRecord | null
  }>({
    isOpen: false,
    mode: 'create',
    kind: 'transaction',
    record: null,
  })

  // 删除确认对话框状态
  const [deleteDialog, setDeleteDialog] = useState<{
    isOpen: boolean
    item: UnifiedRecord | null
  }>({
    isOpen: false,
    item: null,
  })

  // 概览统计数据
  const summary = useMemo(
    () =>
      calculateRecordsSummary(
        transactions,
        eventRecords,
        karmaEntries,
        checkIns,
      ),
    [transactions, eventRecords, karmaEntries, checkIns],
  )

  // 构建全量导出记录
  const allExportRecords = useMemo(
    () =>
      buildExportRecords(
        transactions,
        eventRecords,
        checkIns,
        allHabits,
        karmaEntries,
        timedActivities,
      ),
    [transactions, eventRecords, checkIns, allHabits, karmaEntries, timedActivities],
  )

  const isFiltered =
    typeFilter !== 'all' ||
    Boolean(selectedTagId) ||
    Boolean(searchQuery.trim())
  const expenseView = typeFilter === 'expense'
  const eventView = typeFilter === 'event'
  const expenseScope = `${periodMode}|${activeRange.start}|${activeRange.end}`
  const expenseRange =
    confirmedTrendRange?.scope === expenseScope
      ? confirmedTrendRange.range
      : activeRange
  const currentWeekRange = useMemo(
    () => periodRange('week', weekNow, { start: '', end: '' }),
    [weekNow],
  )
  const autoLoadRange = expenseView
    ? expenseRange
    : eventView
      ? activeRange
      : currentWeekRange
  const autoLoadStart = autoLoadRange.start
  const autoLoadEnd = autoLoadRange.end
  useEffect(() => {
    if (!paging.hasMore) return
    if (!autoLoadStart || !autoLoadEnd) return
    void loadAccountRange(
      { start: autoLoadStart, end: autoLoadEnd },
      {
        pageSize: paging.pageSize,
        maxConcurrency: 3,
      },
    )
  }, [autoLoadStart, autoLoadEnd, paging.hasMore, paging.pageSize])
  const changeTypeFilter = (next: RecordTypeFilter) => {
    if (next !== 'expense') setConfirmedTrendRange(null)
    setTypeFilter(next)
  }
  const openExpenseReport = () => {
    setTypeFilter('expense')
    window.requestAnimationFrame(() => {
      reportRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      reportRef.current?.focus({ preventScroll: true })
    })
  }

  // 筛选后的导出记录
  const filteredExportRecords = useMemo(() => {
    if (!isFiltered) return allExportRecords

    const normalizedQuery = searchQuery.trim().toLowerCase()
    const expenseIds = new Set(
      transactions
        .filter((item) => item.type === 'expense')
        .map((item) => item.id),
    )
    return allExportRecords.filter((record) => {
      if (expenseView && !withinRange(record.occurredAt, expenseRange))
        return false
      if (
        typeFilter === 'expense' &&
        (record.type !== 'transaction' || !expenseIds.has(record.id))
      )
        return false
      if (typeFilter === 'event' && record.type !== 'event') return false
      if (typeFilter === 'checkin' && record.type !== 'check-in') return false

      if (selectedTagId && !record.tagIds.includes(selectedTagId)) {
        return false
      }

      if (normalizedQuery) {
        const matchName = record.name.toLowerCase().includes(normalizedQuery)
        const matchNote =
          record.note?.toLowerCase().includes(normalizedQuery) ?? false
        const matchAmount =
          record.amount?.toString().includes(normalizedQuery) ?? false
        if (!matchName && !matchNote && !matchAmount) return false
      }

      return true
    })
  }, [
    allExportRecords,
    transactions,
    isFiltered,
    typeFilter,
    selectedTagId,
    searchQuery,
    expenseRange,
    expenseView,
  ])

  // 筛选栏数量、筛选摘要与日期分组使用同一条可见记录投影。
  const visibleRecords = useMemo(
    () =>
      projectVisibleRecords({
        transactions,
        eventRecords,
        checkIns,
        habits: allHabits,
        karmaEntries,
        typeFilter,
        selectedTagId,
        searchQuery,
        range: expenseView ? expenseRange : undefined,
      }),
    [
      transactions,
      eventRecords,
      checkIns,
      allHabits,
      karmaEntries,
      typeFilter,
      selectedTagId,
      searchQuery,
      expenseView,
      expenseRange,
    ],
  )
  const totalFilteredCount = visibleRecords.length
  const filteredSummary = useMemo(() => {
    let expense = 0
    let karma = 0
    for (const item of visibleRecords) {
      if (item.kind === 'transaction' && item.data.type === 'expense') {
        expense += item.data.amount
      }
      karma += item.karmaPoints
    }
    return {
      count: visibleRecords.length,
      expense: Math.round(expense * 100) / 100,
      karma,
    }
  }, [visibleRecords])
  // 打开新建弹窗
  const handleOpenAddTransaction = () => {
    setEditModal({
      isOpen: true,
      mode: 'create',
      kind: 'transaction',
      record: null,
    })
  }

  const handleOpenAddEvent = () => {
    setEditModal({
      isOpen: true,
      mode: 'create',
      kind: 'event',
      record: null,
    })
  }

  // 打开编辑弹窗
  const handleOpenEdit = (item: UnifiedRecord) => {
    const timer = timedActivities.find((activity) => activity.checkInId === item.data.id || activity.eventRecordId === item.data.id)
    if (timer?.endedAt) {
      setEditingTimer(timer)
      return
    }
    if (item.kind === 'check-in') {
      setEditingCheckIn({ checkIn: item.data, habitName: item.habitName })
      return
    }
    if (item.kind === 'check-in-group') return
    setEditModal({
      isOpen: true,
      mode: 'edit',
      kind: item.kind,
      record: item.data,
    })
  }

  // 打开删除确认对话框
  const handleOpenDelete = (item: UnifiedRecord) => {
    setDeleteDialog({
      isOpen: true,
      item,
    })
  }

  // 确认删除/撤销逻辑
  const handleConfirmDelete = () => {
    if (!deleteDialog.item) return

    const timer = timedActivities.find((activity) => activity.checkInId === deleteDialog.item?.data.id || activity.eventRecordId === deleteDialog.item?.data.id)
    if (timer) {
      deleteTimedActivity(timer.id)
      setDeleteDialog({ isOpen: false, item: null })
      return
    }

    if (deleteDialog.item.kind === 'transaction') {
      deleteTransaction(deleteDialog.item.data.id)
    } else if (deleteDialog.item.kind === 'event') {
      deleteEventRecord(deleteDialog.item.data.id)
    } else {
      undoCheckIn(deleteDialog.item.data.id)
    }

    setDeleteDialog({ isOpen: false, item: null })
  }

  // 清除全部筛选
  const handleClearFilters = () => {
    changeTypeFilter('all')
    setSelectedTagId('')
    setSearchQuery('')
  }

  const canBatchMerge = useMemo(
    () =>
      checkIns.filter(
        (item) =>
          !item.groupId && (!expenseView || withinRange(item.occurredAt, expenseRange)),
      ).length >= 2,
    [checkIns, expenseView, expenseRange],
  )

  return (
    <div className="space-y-3.5 lg:space-y-4">
      {/* 头部标题、轻量回顾入口与次级菜单 */}
      <RecordsHeader
        onAddTransaction={handleOpenAddTransaction}
        onAddEvent={handleOpenAddEvent}
        onExport={() => setIsExportModalOpen(true)}
        canBatchMerge={canBatchMerge}
        onStartBatchMerge={() => setBatchSelecting(true)}
      />

      {/* 列表 / 时间线细线切换 + 移动端按需筛选触发 */}
      <div className="flex items-center justify-between border-b border-soft/80">
        <nav aria-label="记录视图" className="flex gap-6">
          <Link
            to="/records"
            aria-current="page"
            className="relative pb-2.5 text-sm font-semibold text-primary after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-accent-strong"
          >
            列表
          </Link>
          <Link
            to="/records?view=timeline"
            className="pb-2.5 text-sm font-medium text-secondary transition-colors hover:text-primary"
          >
            时间线
          </Link>
        </nav>

        <button
          type="button"
          aria-expanded={mobileFilterOpen || isFiltered}
          onClick={() => setMobileFilterOpen((open) => !open)}
          className={`mb-1.5 inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs transition-colors lg:hidden ${mobileFilterOpen || isFiltered
            ? 'bg-accent-soft font-semibold text-accent-strong'
            : 'font-medium text-secondary hover:bg-subtle hover:text-primary'
            }`}
        >
          <SearchIcon className="size-3.5" />
          <span>{isFiltered ? '已筛选' : '筛选'}</span>
        </button>
      </div>

      {/* 顶部紧凑摘要条（明确区分今日 / 当前筛选 / 全量累计统计范围） */}
      <RecordsSummaryCards
        summary={summary}
        filteredSummary={filteredSummary}
        isFiltered={isFiltered}
        onExpenseClick={openExpenseReport}
      />

      {/* 桌面端保留完整周报预览卡；移动端已整合进顶栏「回顾」避免重复占屏 */}
      <div className="hidden lg:block">
        <WeeklyReportCard report={weeklyReport} />
      </div>

      {/* 筛选与检索工具栏（移动端按需展开，桌面端常驻） */}
      <RecordsFilterBar
        typeFilter={typeFilter}
        onTypeFilterChange={changeTypeFilter}
        selectedTagId={selectedTagId}
        onTagFilterChange={setSelectedTagId}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        tags={tags}
        totalFilteredCount={totalFilteredCount}
        mobileOpen={mobileFilterOpen}
      />

      {expenseView ? (
        <div ref={reportRef} tabIndex={-1} className="scroll-mt-4 outline-none">
          <ExpensePeriodPanel
            transactions={transactions}
            mode={periodMode}
            onMode={(next) => {
              setConfirmedTrendRange(null)
              setPeriodMode(next)
            }}
            anchor={periodAnchor}
            onAnchor={(next) => {
              setConfirmedTrendRange(null)
              setPeriodAnchor(next)
            }}
            custom={customRange}
            onCustom={(next) => {
              setConfirmedTrendRange(null)
              setCustomRange(next)
            }}
            onConfirmedRange={(next) =>
              setConfirmedTrendRange(next ? { scope: expenseScope, range: next } : null)
            }
          />
        </div>
      ) : eventView ? (
        <EventStatsPanel
          eventRecords={eventRecords}
          timedActivities={timedActivities}
          karmaEntries={karmaEntries}
          mode={periodMode}
          onMode={(next) => setPeriodMode(next)}
          anchor={periodAnchor}
          onAnchor={(next) => setPeriodAnchor(next)}
          custom={customRange}
          onCustom={(next) => setCustomRange(next)}
        />
      ) : null}

      {/* 记录主列表 */}
      <RecordsList
        transactions={transactions}
        eventRecords={eventRecords}
        checkIns={checkIns}
        habits={allHabits}
        karmaEntries={karmaEntries}
        tags={tags}
        typeFilter={typeFilter}
        selectedTagId={selectedTagId}
        searchQuery={searchQuery}
        range={expenseView ? expenseRange : undefined}
        selecting={batchSelecting}
        onSelectingChange={setBatchSelecting}
        onEdit={handleOpenEdit}
        onDelete={handleOpenDelete}
        onOpenDetail={setDetailTarget}
        onClearFilters={handleClearFilters}
        onAddTransaction={handleOpenAddTransaction}
        onAddEvent={handleOpenAddEvent}
      />

      {paging.rangeLoading ? (
        <div className="flex items-center justify-center">
          <span className="rounded-full border border-soft bg-subtle/80 px-3 py-1 text-xs font-medium text-secondary">
            {paging.rangeProgress && paging.rangeProgress.totalPages > 1
              ? `正在加载时间范围记录（${paging.rangeProgress.loadedPages}/${paging.rangeProgress.totalPages} 页）…`
              : '正在加载时间范围记录…'}
          </span>
        </div>
      ) : eventView ? (
        <EventStatsPanel
          eventRecords={eventRecords}
          timedActivities={timedActivities}
          karmaEntries={karmaEntries}
          mode={periodMode}
          onMode={(next) => setPeriodMode(next)}
          anchor={periodAnchor}
          onAnchor={(next) => setPeriodAnchor(next)}
          custom={customRange}
          onCustom={(next) => setCustomRange(next)}
        />
      ) : null}

      {paging.hasMore ? (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            disabled={paging.loading}
            onClick={() => void loadNextAccountPage(paging.pageSize)}
            className="rounded-xl border border-soft bg-card px-4 py-2 text-xs font-semibold text-secondary transition-colors hover:bg-subtle hover:text-primary disabled:opacity-50"
          >
            {paging.loading
              ? '正在加载更早记录…'
              : `加载更早历史记录（已缓存 ${paging.loadedRecords}${paging.totalRecords > paging.loadedRecords ? ` / ${paging.totalRecords}` : ''} 条）`}
          </button>
          <label className="inline-flex items-center gap-1.5 rounded-xl border border-soft bg-subtle/60 px-2.5 py-1.5 text-xs text-secondary">
            <span>每页</span>
            <select
              aria-label="每页加载条数"
              value={paging.pageSize}
              onChange={(event) => setAccountPageSize(Number(event.target.value))}
              className="bg-transparent font-semibold text-primary outline-none"
            >
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={200}>200</option>
            </select>
            <span>条</span>
          </label>
        </div>
      ) : eventView ? (
        <EventStatsPanel
          eventRecords={eventRecords}
          timedActivities={timedActivities}
          karmaEntries={karmaEntries}
          mode={periodMode}
          onMode={(next) => setPeriodMode(next)}
          anchor={periodAnchor}
          onAnchor={(next) => setPeriodAnchor(next)}
          custom={customRange}
          onCustom={(next) => setCustomRange(next)}
        />
      ) : null}

      {/* 编辑/新建弹窗 */}
      <RecordEditModal
        isOpen={editModal.isOpen}
        mode={editModal.mode}
        kind={editModal.kind}
        record={editModal.record}
        onClose={() =>
          setEditModal((prev) => ({ ...prev, isOpen: false, record: null }))
        }
      />

      {editingTimer ? <TimedActivityEditDialog key={editingTimer.id} activity={editingTimer} onClose={() => setEditingTimer(null)} /> : null}
      {editingCheckIn ? (
        <CheckInEditDialog
          key={editingCheckIn.checkIn.id}
          checkIn={editingCheckIn.checkIn}
          habitName={editingCheckIn.habitName}
          onClose={() => setEditingCheckIn(null)}
        />
      ) : null}

      {/* 导出弹窗 */}
      {isExportModalOpen ? (
        <RecordExportModal
          isOpen={isExportModalOpen}
          onClose={() => setIsExportModalOpen(false)}
          filteredRecords={filteredExportRecords}
          allRecords={allExportRecords}
          tags={tags}
          isFiltered={isFiltered}
        />
      ) : null}

      {/* 删除二次确认对话框 */}
      <RecordDeleteDialog
        isOpen={deleteDialog.isOpen}
        item={deleteDialog.item}
        onClose={() => setDeleteDialog({ isOpen: false, item: null })}
        onConfirm={handleConfirmDelete}
      />
      {detailTarget ? <RecordDetailDialog target={detailTarget} onClose={closeDetail} /> : null}
    </div>
  )
}
