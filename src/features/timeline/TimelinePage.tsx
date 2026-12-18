import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  buildUnifiedTimeline,
  type ExtendedTimelineItem,
} from '../../lib/recordManagement'
import { getLocalDateKey } from '../../lib/date'
import {
  formatDayGroupHeader,
  projectCompactDayTimeline,
  shiftTimelineDateKey,
  timelineVisibleDateKeys,
} from '../../lib/timelineGrouping'
import { timelineDaySummary } from '../../lib/timelineDaySummary'
import { usePrototypeStore } from '../../stores/usePrototypeStore'
import { TimelineDayGroup } from './components/TimelineDayGroup'
import { getTimelineDisplayType } from './timelineDisplayType'
import { TimelineDeleteDialog } from './components/TimelineDeleteDialog'
import {
  TimelineFilterBar,
  type TimelineTypeFilter,
} from './components/TimelineFilterBar'
import { TimelineHeader } from './components/TimelineHeader'
import { TimedSchedule } from './components/TimedSchedule'
import {
  RecordDetailDialog,
  type RecordDetailTarget,
} from '../records/components/RecordDetailDialog'
import { RecordEditModal } from '../records/components/RecordEditModal'
import { TimedActivityEditDialog } from './components/TimedActivityEditDialog'
import { SearchIcon } from '../../components/icons'
import type { RecordDetailSelection } from '../../lib/recordDetail'
import type {
  EventRecord,
  Habit,
  TimedActivity,
  Transaction,
} from '../../types/domain'

function formatCompactMetrics(summary: {
  expense: number
  recordedMinutes: number
  earnedKarma: number
}): string[] {
  const parts: string[] = []
  if (summary.expense > 0) parts.push(`支出 ¥${summary.expense.toFixed(2)}`)
  if (summary.recordedMinutes > 0)
    parts.push(`${summary.recordedMinutes} 分钟`)
  if (summary.earnedKarma > 0) parts.push(`+${summary.earnedKarma} Karma`)
  return parts
}

export function TimelinePage() {
  const [selectedDateKey, setSelectedDateKey] = useState(() =>
    getLocalDateKey(),
  )
  const [viewMode, setViewMode] = useState<'day' | 'week'>('day')
  const [previousDays, setPreviousDays] = useState(1)
  const [collapsedDates, setCollapsedDates] = useState<Set<string>>(
    () => new Set(),
  )
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false)
  const dateFlowRef = useRef<HTMLElement>(null)
  const lastScrollY = useRef(0)
  const loadPending = useRef(false)
  const [showSchedule, setShowSchedule] = useState(false)
  const [detailTarget, setDetailTarget] = useState<RecordDetailTarget | null>(
    null,
  )
  const [editingRecord, setEditingRecord] = useState<{
    kind: 'transaction' | 'event'
    record: Transaction | EventRecord
  } | null>(null)
  const [editingTimer, setEditingTimer] = useState<TimedActivity | null>(null)
  const closeDetail = useCallback(() => setDetailTarget(null), [])
  const checkIns = usePrototypeStore((state) => state.checkIns)
  const timedActivities = usePrototypeStore((state) => state.timedActivities)
  const transactions = usePrototypeStore((state) => state.transactions)
  const eventRecords = usePrototypeStore((state) => state.eventRecords)
  const karmaEntries = usePrototypeStore((state) => state.karmaEntries)
  const wishes = usePrototypeStore((state) => state.wishes)
  const habitPlans = usePrototypeStore((state) => state.habitPlans)
  const independentHabits = usePrototypeStore(
    (state) => state.independentHabits,
  )
  const tags = usePrototypeStore((state) => state.tags)

  const deleteTransaction = usePrototypeStore(
    (state) => state.deleteTransaction,
  )
  const deleteEventRecord = usePrototypeStore(
    (state) => state.deleteEventRecord,
  )
  const undoCheckIn = usePrototypeStore((state) => state.undoCheckIn)

  const openEdit = (selection: RecordDetailSelection) => {
    if (selection.kind === 'expense') {
      const record = transactions.find((item) => item.id === selection.id)
      if (record) setEditingRecord({ kind: 'transaction', record })
    } else if (selection.kind === 'event') {
      const record = eventRecords.find((item) => item.id === selection.id)
      if (record) setEditingRecord({ kind: 'event', record })
    } else if (selection.kind === 'timer') {
      const activity = timedActivities.find(
        (item) => item.id === selection.id && item.endedAt,
      )
      if (activity) setEditingTimer(activity)
    }
  }

  const allHabits = useMemo(
    () => [...independentHabits, ...habitPlans.flatMap((p) => p.habits)],
    [habitPlans, independentHabits],
  )
  const habitById = useMemo(
    () => new Map(allHabits.map((habit) => [habit.id, habit])),
    [allHabits],
  )
  const expenseIds = useMemo(
    () =>
      new Set(
        transactions
          .filter((item) => item.type === 'expense')
          .map((item) => item.id),
      ),
    [transactions],
  )

  // 1. 构建全量统一时间线集合（保持真实发生时间顺序，不自动聚合）
  const allTimelineItems = useMemo(
    () =>
      buildUnifiedTimeline(
        checkIns,
        transactions,
        eventRecords,
        karmaEntries,
        allHabits,
        undefined,
        timedActivities,
        wishes,
      ),
    [
      checkIns,
      transactions,
      eventRecords,
      karmaEntries,
      allHabits,
      timedActivities,
      wishes,
    ],
  )

  const recordedDateKeys = useMemo(() => {
    const keys = new Set<string>()
    for (const item of allTimelineItems) {
      keys.add(getLocalDateKey(item.occurredAt))
    }
    return keys
  }, [allTimelineItems])

  const earliestDateKey = useMemo(
    () =>
      allTimelineItems.reduce<string | null>((earliest, item) => {
        const dateKey = getLocalDateKey(item.occurredAt)
        return earliest === null || dateKey < earliest ? dateKey : earliest
      }, null),
    [allTimelineItems],
  )

  // 2. 筛选状态
  const [currentFilter, setCurrentFilter] = useState<TimelineTypeFilter>('all')
  const isFiltered = currentFilter !== 'all'

  // 3. 删除对话框状态
  const [deleteDialogItem, setDeleteDialogItem] =
    useState<ExtendedTimelineItem | null>(null)

  const visibleDateKeys = useMemo(
    () => timelineVisibleDateKeys(selectedDateKey, viewMode, previousDays),
    [selectedDateKey, viewMode, previousDays],
  )
  const canLoadPreviousDay =
    viewMode === 'day' &&
    earliestDateKey !== null &&
    visibleDateKeys[visibleDateKeys.length - 1]! > earliestDateKey
  const loadPreviousDay = useCallback(() => {
    if (!canLoadPreviousDay || loadPending.current) return
    loadPending.current = true
    setPreviousDays((count) => count + 1)
  }, [canLoadPreviousDay])
  useEffect(() => {
    loadPending.current = false
  }, [selectedDateKey, viewMode, previousDays])
  useEffect(() => {
    lastScrollY.current = window.scrollY
    if (!canLoadPreviousDay) return
    const onScroll = () => {
      const scrollY = window.scrollY
      const movingDown = scrollY > lastScrollY.current
      lastScrollY.current = scrollY
      const bottom = dateFlowRef.current?.getBoundingClientRect().bottom
      if (
        movingDown &&
        bottom !== undefined &&
        bottom >= 0 &&
        bottom < window.innerHeight + 240
      ) {
        loadPreviousDay()
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [canLoadPreviousDay, loadPreviousDay])

  const itemsByDate = useMemo(() => {
    const dates = new Map(
      visibleDateKeys.map((key) => [key, [] as ExtendedTimelineItem[]]),
    )
    for (const item of allTimelineItems) {
      const items = dates.get(getLocalDateKey(item.occurredAt))
      if (items) items.push(item)
    }
    return dates
  }, [allTimelineItems, visibleDateKeys])

  const visibleItems = useMemo(
    () => visibleDateKeys.flatMap((key) => itemsByDate.get(key) ?? []),
    [visibleDateKeys, itemsByDate],
  )

  const checkInById = useMemo(
    () => new Map(checkIns.map((record) => [record.id, record])),
    [checkIns],
  )

  // 解析每条时间线项关联的习惯（供手绘素材渲染；历史已删习惯返回 undefined 走安全线性回退）
  const habitByItemId = useMemo(() => {
    const map = new Map<string, Habit>()
    for (const item of visibleItems) {
      let habit: Habit | undefined
      if (item.checkInId) {
        const ci = checkInById.get(item.checkInId)
        if (ci) habit = habitById.get(ci.habitId)
      } else if (item.checkInGroup) {
        const ids = new Set(item.checkInGroup.members.map((m) => m.habitId))
        if (ids.size === 1) {
          const onlyId = item.checkInGroup.members[0]?.habitId
          if (onlyId) habit = habitById.get(onlyId)
        }
      } else if (item.timedActivity?.habitId) {
        habit = habitById.get(item.timedActivity.habitId)
      }
      if (habit) map.set(item.id, habit)
    }
    return map
  }, [visibleItems, checkInById, habitById])

  const tagNamesByItemId = useMemo(() => {
    const tagById = new Map(tags.map((tag) => [tag.id, tag.name]))
    const transactionById = new Map(
      transactions.map((record) => [record.id, record]),
    )
    const eventById = new Map(eventRecords.map((record) => [record.id, record]))
    return new Map(
      visibleItems.map((item) => {
        const tagIds = item.checkInGroup
          ? item.checkInGroup.members.flatMap((member) => member.tagIds)
          : item.transactionId
            ? transactionById.get(item.transactionId)?.tagIds
            : item.eventRecordId
              ? eventById.get(item.eventRecordId)?.tagIds
              : item.checkInId
                ? checkInById.get(item.checkInId)?.tagIds
                : []
        return [
          item.id,
          [...new Set(tagIds ?? [])].flatMap((id) => {
            const name = tagById.get(id)
            return name ? [name] : []
          }),
        ] as const
      }),
    )
  }, [visibleItems, tags, transactions, eventRecords, checkInById])

  const dayGroups = useMemo(
    () =>
      visibleDateKeys.map((dateKey) => {
        const items = itemsByDate.get(dateKey) ?? []
        const filtered =
          currentFilter === 'all'
            ? items
            : items.filter(
                (item) => getTimelineDisplayType(item) === currentFilter,
              )
        return {
          dateKey,
          hasItems: items.length > 0,
          compactItems: projectCompactDayTimeline(filtered, dateKey),
          summary: timelineDaySummary(
            dateKey,
            items,
            transactions,
            eventRecords,
            checkIns,
            karmaEntries,
            timedActivities,
          ),
        }
      }),
    [
      visibleDateKeys,
      itemsByDate,
      currentFilter,
      transactions,
      eventRecords,
      checkIns,
      karmaEntries,
      timedActivities,
    ],
  )

  const selectDate = (dateKey: string) => {
    setSelectedDateKey(dateKey)
    setPreviousDays(1)
    setCollapsedDates(new Set())
    loadPending.current = false
    lastScrollY.current = window.scrollY
    closeDetail()
  }

  const handleSelectStripDay = (dateKey: string) => {
    if (viewMode === 'week') setViewMode('day')
    selectDate(dateKey)
  }

  const handleChangeViewMode = (mode: 'day' | 'week') => {
    setViewMode(mode)
    setPreviousDays(1)
    setCollapsedDates(new Set())
    loadPending.current = false
    lastScrollY.current = window.scrollY
    closeDetail()
  }

  const toggleCollapsed = (dateKey: string) =>
    setCollapsedDates((previous) => {
      const next = new Set(previous)
      if (next.has(dateKey)) next.delete(dateKey)
      else next.add(dateKey)
      return next
    })

  // 处理删除/撤销二次确认
  const handleConfirmDelete = () => {
    if (!deleteDialogItem) return

    if (deleteDialogItem.checkInId) {
      undoCheckIn(deleteDialogItem.checkInId)
    } else if (deleteDialogItem.transactionId) {
      deleteTransaction(deleteDialogItem.transactionId)
    } else if (deleteDialogItem.eventRecordId) {
      deleteEventRecord(deleteDialogItem.eventRecordId)
    }

    setDeleteDialogItem(null)
  }

  const weekNonEmptyGroups = useMemo(
    () => dayGroups.filter((group) => group.compactItems.length > 0),
    [dayGroups],
  )
  const weekHasAnyRawItems = useMemo(
    () => dayGroups.some((group) => group.hasItems),
    [dayGroups],
  )
  const weekTotalCount = useMemo(
    () =>
      weekNonEmptyGroups.reduce(
        (sum, group) => sum + group.compactItems.length,
        0,
      ),
    [weekNonEmptyGroups],
  )
  const weekRangeText = `${visibleDateKeys[visibleDateKeys.length - 1]?.slice(5)} 至 ${visibleDateKeys[0]?.slice(5)}`

  const todayKey = getLocalDateKey()

  return (
    <div className="space-y-3.5 lg:space-y-4">
      {/* 编辑式标题 + 日/周视图紧凑切换（与记录页保持一致节奏） */}
      <header className="flex items-center justify-between gap-3">
        <h1 className="sd-editorial-heading text-[26px] font-semibold tracking-tight text-primary lg:text-[32px]">
          记录
        </h1>

        <div
          role="group"
          aria-label="时间线视图"
          className="inline-flex shrink-0 items-center rounded-full border border-soft/80 bg-card/85 p-0.5"
        >
          {(['day', 'week'] as const).map((mode) => {
            const active = viewMode === mode
            return (
              <button
                key={mode}
                type="button"
                aria-pressed={active}
                onClick={() => handleChangeViewMode(mode)}
                className={`rounded-full px-3 py-1 text-xs transition-colors ${
                  active
                    ? 'bg-accent-soft font-semibold text-accent-strong'
                    : 'font-medium text-secondary hover:text-primary'
                }`}
              >
                {mode === 'day' ? '日视图' : '周视图'}
              </button>
            )
          })}
        </div>
      </header>

      {/* 列表 / 时间线细线切换 + 移动端按需筛选触发 */}
      <div className="flex items-center justify-between border-b border-soft/80">
        <nav aria-label="记录视图" className="flex gap-6">
          <Link
            to="/records"
            className="pb-2.5 text-sm font-medium text-secondary transition-colors hover:text-primary"
          >
            列表
          </Link>
          <Link
            to="/records?view=timeline"
            aria-current="page"
            className="relative pb-2.5 text-sm font-semibold text-primary after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-accent-strong"
          >
            时间线
          </Link>
        </nav>

        <button
          type="button"
          aria-expanded={mobileFilterOpen || isFiltered}
          onClick={() => setMobileFilterOpen((open) => !open)}
          className={`mb-1.5 inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs transition-colors lg:hidden ${
            mobileFilterOpen || isFiltered
              ? 'bg-accent-soft font-semibold text-accent-strong'
              : 'font-medium text-secondary hover:bg-subtle hover:text-primary'
          }`}
        >
          <SearchIcon className="size-3.5" />
          <span>{isFiltered ? '已筛选' : '筛选'}</span>
        </button>
      </div>

      {/* 紧凑周日期带（上一周/下一周、点击日期看当天、点击月份打开日期选择器、有记录显示圆点） */}
      <TimelineHeader
        dateKey={selectedDateKey}
        mode={viewMode}
        recordedDateKeys={recordedDateKeys}
        onDateChange={selectDate}
        onSelectDay={handleSelectStripDay}
        onPreviousWeek={() =>
          selectDate(shiftTimelineDateKey(selectedDateKey, -7))
        }
        onNextWeek={() => selectDate(shiftTimelineDateKey(selectedDateKey, 7))}
      />

      {/* 按需筛选条（移动端默认折叠，桌面端常驻） */}
      <TimelineFilterBar
        currentFilter={currentFilter}
        onFilterChange={setCurrentFilter}
        mobileOpen={mobileFilterOpen}
      />

      {/* 裸布局连续时间轴（移动端直接呈现在纸色底面上，桌面端保留清爽白底纸页） */}
      <section
        ref={dateFlowRef}
        aria-label="时间线日期"
        className="min-w-0 lg:rounded-[var(--radius-card)] lg:border lg:border-soft/60 lg:bg-card lg:px-6 lg:py-4"
      >
        {viewMode === 'day' ? (
          <div className="space-y-4">
            {dayGroups.map(
              ({ dateKey, hasItems, compactItems, summary }, index) => {
                const isSelectedDay = index === 0
                const isHistorical = dateKey < todayKey
                const collapsed = collapsedDates.has(dateKey)
                const headerInfo = formatDayGroupHeader(dateKey)
                const metrics = formatCompactMetrics(summary)

                return (
                  <div key={dateKey}>
                    {isSelectedDay ? (
                      /* 选中日：不重复整行日期标题，仅给轻量摘要条 */
                      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <h2 className="text-xs font-medium text-secondary">
                          {headerInfo.isToday
                            ? '今天'
                            : headerInfo.isYesterday
                              ? '昨天'
                              : headerInfo.displayDate}
                          {' · '}
                          <span className="font-semibold text-primary">
                            {summary.count} 条
                          </span>
                        </h2>
                        {metrics.length ? (
                          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted">
                            {metrics.map((part) => (
                              <span key={part}>{part}</span>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      /* 历史延伸日：细线分隔 + 可折叠按钮 */
                      <div className="mb-1.5 pt-2">
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            aria-hidden="true"
                            className="h-px min-w-0 flex-1 bg-soft"
                          />
                          <h2 className="min-w-0 text-center text-xs font-semibold text-primary">
                            {isHistorical ? (
                              <button
                                type="button"
                                aria-expanded={!collapsed}
                                aria-label={`${collapsed ? '展开' : '折叠'}${headerInfo.displayDate}记录`}
                                onClick={() => toggleCollapsed(dateKey)}
                                className="hover:text-accent-strong focus-visible:outline-2 focus-visible:outline-accent-strong"
                              >
                                {headerInfo.displayDate} · {summary.count} 条{' '}
                                <span aria-hidden="true">
                                  {collapsed ? '▾' : '▴'}
                                </span>
                              </button>
                            ) : (
                              <span>
                                {headerInfo.displayDate} · {summary.count} 条
                              </span>
                            )}
                          </h2>
                          <span
                            aria-hidden="true"
                            className="h-px min-w-0 flex-1 bg-soft"
                          />
                        </div>
                        {!collapsed && metrics.length ? (
                          <div className="mt-1 flex flex-wrap justify-center gap-x-3 gap-y-0.5 text-[11px] text-muted">
                            {metrics.map((part) => (
                              <span key={part}>{part}</span>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    )}

                    {!collapsed ? (
                      compactItems.length ? (
                        <TimelineDayGroup
                          items={compactItems}
                          dateKey={dateKey}
                          showDateTitle={false}
                          showPeriods
                          habits={allHabits}
                          habitByItemId={habitByItemId}
                          expenseIds={expenseIds}
                          tagNamesByItemId={tagNamesByItemId}
                          onDelete={setDeleteDialogItem}
                          onEdit={openEdit}
                          onOpenDetail={setDetailTarget}
                        />
                      ) : (
                        <p className="py-5 text-center text-xs text-muted">
                          {hasItems ? '这一天没有该类型记录' : '这一天还没有记录'}
                        </p>
                      )
                    ) : null}
                  </div>
                )
              },
            )}
          </div>
        ) : (
          /* 周视图：避免为无记录日期堆砌空状态卡片，仅连续呈现有记录日期 */
          <div className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-secondary">
              <span>本周（{weekRangeText}）</span>
              <span>
                共 <strong className="text-primary">{weekTotalCount}</strong> 条
              </span>
            </div>

            {weekNonEmptyGroups.length ? (
              weekNonEmptyGroups.map(({ dateKey, compactItems, summary }) => {
                const headerInfo = formatDayGroupHeader(dateKey)
                const metrics = formatCompactMetrics(summary)
                return (
                  <div
                    key={dateKey}
                    className="border-t border-soft/65 pt-3 first:border-t-0 first:pt-0"
                  >
                    <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                      <h2 className="text-xs font-semibold text-primary">
                        {headerInfo.displayDate} · {compactItems.length} 条
                      </h2>
                      {metrics.length ? (
                        <div className="flex flex-wrap gap-x-3 text-[11px] text-muted">
                          {metrics.map((part) => (
                            <span key={part}>{part}</span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    <TimelineDayGroup
                      items={compactItems}
                      dateKey={dateKey}
                      showDateTitle={false}
                      showPeriods={false}
                      habits={allHabits}
                      habitByItemId={habitByItemId}
                      expenseIds={expenseIds}
                      tagNamesByItemId={tagNamesByItemId}
                      onDelete={setDeleteDialogItem}
                      onEdit={openEdit}
                      onOpenDetail={setDetailTarget}
                    />
                  </div>
                )
              })
            ) : (
              <p className="py-6 text-center text-xs text-muted">
                {weekHasAnyRawItems
                  ? '这一周没有该类型记录'
                  : '这一周还没有记录'}
              </p>
            )}
          </div>
        )}
      </section>

      {/* 底部轻量延伸操作：加载上一天 / 时间表与补录 */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        {canLoadPreviousDay ? (
          <button
            type="button"
            onClick={loadPreviousDay}
            className="rounded-full border border-soft bg-card/80 px-3.5 py-1.5 text-xs font-medium text-accent-strong transition-colors hover:bg-subtle"
          >
            查看上一天
          </button>
        ) : (
          <span />
        )}

        {viewMode === 'day' ? (
          <button
            type="button"
            aria-expanded={showSchedule}
            onClick={() => setShowSchedule((open) => !open)}
            className="text-xs font-medium text-secondary underline decoration-soft underline-offset-4 transition-colors hover:text-accent-strong"
          >
            {showSchedule ? '收起时间表' : '时间表与补录'}
          </button>
        ) : null}
      </div>

      {viewMode === 'day' && showSchedule ? (
        <section>
          <TimedSchedule
            activities={timedActivities}
            habits={allHabits}
            dateKey={selectedDateKey}
          />
        </section>
      ) : null}

      {/* 撤销 / 删除确认弹窗 */}
      <TimelineDeleteDialog
        isOpen={Boolean(deleteDialogItem)}
        item={deleteDialogItem}
        onClose={() => setDeleteDialogItem(null)}
        onConfirm={handleConfirmDelete}
      />
      {detailTarget ? (
        <RecordDetailDialog target={detailTarget} onClose={closeDetail} />
      ) : null}
      {editingRecord ? (
        <RecordEditModal
          isOpen
          mode="edit"
          kind={editingRecord.kind}
          record={editingRecord.record}
          onClose={() => setEditingRecord(null)}
        />
      ) : null}
      {editingTimer ? (
        <TimedActivityEditDialog
          key={editingTimer.id}
          activity={editingTimer}
          onClose={() => setEditingTimer(null)}
        />
      ) : null}
    </div>
  )
}
