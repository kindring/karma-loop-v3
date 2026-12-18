import { useCallback, useEffect, useState } from 'react'
import { getLocalDateKey, isToday } from '../../../lib/date'
import { buildUnifiedTimeline, formatEventDuration, formatTimedActivityDetail, type ExtendedTimelineItem } from '../../../lib/recordManagement'
import { resolveRecordDetailSelection } from '../../../lib/recordDetail'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'
import { CheckInGroupDetails } from '../../records/components/CheckInGroupDetails'
import { RecordDetailDialog, type RecordDetailTarget } from '../../records/components/RecordDetailDialog'
import { RecordEditModal } from '../../records/components/RecordEditModal'
import { TimelineDeleteDialog } from '../../timeline/components/TimelineDeleteDialog'
import { TimedActivityEditDialog } from '../../timeline/components/TimedActivityEditDialog'
import { CheckInEditDialog } from '../../timeline/components/CheckInEditDialog'
import type { RecordDetailSelection } from '../../../lib/recordDetail'
import type { CheckIn, EventRecord, TimedActivity, Transaction } from '../../../types/domain'

const timeFormatter = new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

interface TodayTimelineProps {
  selectedDateKey?: string
  onResetToday?: () => void
}

export function TodayTimeline({
  selectedDateKey,
  onResetToday,
}: TodayTimelineProps) {
  const [detailTarget, setDetailTarget] = useState<(RecordDetailTarget & { dateKey: string }) | null>(null)
  const [editingRecord, setEditingRecord] = useState<{ kind: 'transaction' | 'event'; record: Transaction | EventRecord } | null>(null)
  const [editingTimer, setEditingTimer] = useState<TimedActivity | null>(null)
  const [editingCheckIn, setEditingCheckIn] = useState<CheckIn | null>(null)
  const [deleteDialogItem, setDeleteDialogItem] = useState<ExtendedTimelineItem | null>(null)
  const closeDetail = useCallback(() => setDetailTarget(null), [])
  const habitPlans = usePrototypeStore((state) => state.habitPlans)
  const independentHabits = usePrototypeStore((state) => state.independentHabits)
  const habits = [...independentHabits, ...habitPlans.flatMap((plan) => plan.habits)]
  const checkIns = usePrototypeStore((state) => state.checkIns)
  const transactions = usePrototypeStore((state) => state.transactions)
  const eventRecords = usePrototypeStore((state) => state.eventRecords)
  const karmaEntries = usePrototypeStore((state) => state.karmaEntries)
  const wishes = usePrototypeStore((state) => state.wishes)
  const timedActivities = usePrototypeStore((state) => state.timedActivities)
  const undoCheckIn = usePrototypeStore((state) => state.undoCheckIn)
  const deleteTransaction = usePrototypeStore(
    (state) => state.deleteTransaction,
  )
  const deleteEventRecord = usePrototypeStore(
    (state) => state.deleteEventRecord,
  )

  const openEdit = (selection: RecordDetailSelection) => {
    if (selection.kind === 'expense') {
      const record = transactions.find((item) => item.id === selection.id)
      if (record) setEditingRecord({ kind: 'transaction', record })
    } else if (selection.kind === 'event') {
      const record = eventRecords.find((item) => item.id === selection.id)
      if (record) setEditingRecord({ kind: 'event', record })
    } else if (selection.kind === 'timer') {
      const activity = timedActivities.find((item) => item.id === selection.id && item.endedAt)
      if (activity) setEditingTimer(activity)
    } else if (selection.kind === 'habit') {
      const record = checkIns.find((item) => item.id === selection.id)
      if (record) setEditingCheckIn(record)
    }
  }

  const effectiveKey = selectedDateKey || getLocalDateKey()
  const isViewingToday = isToday(effectiveKey)
  useEffect(() => {
    if (detailTarget && detailTarget.dateKey !== effectiveKey) closeDetail()
  }, [detailTarget, effectiveKey, closeDetail])
  const confirmDelete = () => {
    if (deleteDialogItem?.checkInId) undoCheckIn(deleteDialogItem.checkInId)
    else if (deleteDialogItem?.transactionId) deleteTransaction(deleteDialogItem.transactionId)
    else if (deleteDialogItem?.eventRecordId) deleteEventRecord(deleteDialogItem.eventRecordId)
    setDeleteDialogItem(null)
  }

  // 1. 使用纯函数构建运行时多源时间线
  const runtimeItems = buildUnifiedTimeline(
    checkIns,
    transactions,
    eventRecords,
    karmaEntries,
    habits,
    effectiveKey,
    timedActivities,
    wishes,
  )

  const allItems = runtimeItems.sort(
    (a, b) =>
      new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
  )

  return (
    <section className="sd-card-quiet min-w-0 p-5 md:p-6 xl:sticky xl:top-8">
      <div className="flex items-center justify-between gap-2 border-b border-soft pb-3">
        <div>
          <p className="text-xs font-semibold tracking-wider text-muted uppercase">
            Timeline
          </p>
          <h2 className="mt-0.5 text-lg font-semibold">
            {isViewingToday ? '今日时间线' : `${effectiveKey} 记录`}
          </h2>
        </div>
        {!isViewingToday && onResetToday ? (
          <button
            type="button"
            onClick={onResetToday}
            className="rounded-lg bg-subtle px-2.5 py-1 text-xs font-semibold text-accent hover:bg-accent-soft hover:text-accent-strong cursor-pointer transition-colors"
          >
            返回今日
          </button>
        ) : null}
      </div>

      {allItems.length === 0 ? (
        <p className="mt-5 rounded-xl bg-subtle px-4 py-4 text-center text-sm text-secondary">
          {isViewingToday
            ? '今天还没有记录，从一次小行动开始吧。'
            : '该日期暂无记录。'}
        </p>
      ) : (
        <ol className="mt-4 space-y-1">
          {allItems.map((item) => {
            const detailKind = item.checkInGroup ? null : item.checkInId ? 'habit' : item.eventRecordId ? 'event' : item.transactionId && transactions.some((transaction) => transaction.id === item.transactionId && transaction.type === 'expense') ? 'expense' : null
            return (
            <li
              key={item.id}
              className="group relative flex gap-2.5 rounded-xl border-b border-soft/70 px-1.5 py-2.5 transition-colors first:pt-1.5 last:border-0 last:pb-0 hover:bg-white/80"
            >
              {detailKind ? <button type="button" className="absolute inset-0 rounded-xl focus-visible:outline-2 focus-visible:outline-accent-strong" aria-label={`查看${item.title}详情`} onClick={(event) => {
                const id = detailKind === 'expense' ? item.transactionId! : detailKind === 'event' ? item.eventRecordId! : item.checkInId!
                const resolved = resolveRecordDetailSelection({ kind: detailKind, id }, timedActivities)
                setDetailTarget({ ...resolved, dateKey: effectiveKey, trigger: event.currentTarget, actions: [
                  {
                    label:
                      resolved.kind === 'timer'
                        ? '编辑时间段'
                        : resolved.kind === 'habit'
                          ? '编辑打卡'
                          : '编辑记录',
                    onSelect: () => openEdit(resolved),
                  },
                  { label: item.checkInId ? '撤销打卡' : '删除记录', onSelect: () => setDeleteDialogItem(item) },
                ] })
              }} /> : null}
              <time
                className="w-10 shrink-0 pt-0.5 font-mono text-xs text-muted tabular-nums"
                dateTime={item.occurredAt}
              >
                {timeFormatter.format(new Date(item.occurredAt))}
              </time>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className="inline-block rounded-md px-1.5 py-0.5 text-[10px] font-semibold leading-none"
                      style={
                        item.type === 'check-in'
                          ? { backgroundColor: 'var(--sd-tone-positive-bg)', color: 'var(--color-positive)' }
                          : item.type === 'transaction'
                            ? { backgroundColor: 'var(--sd-tone-negative-bg)', color: 'var(--color-negative)' }
                            : item.type === 'wish'
                              ? { backgroundColor: 'var(--color-accent-soft)', color: 'var(--color-accent-strong)' }
                              : { backgroundColor: 'var(--sd-tone-info-bg)', color: 'var(--color-accent-strong)' }
                      }
                    >
                      {item.type === 'check-in'
                        ? '打卡'
                        : item.type === 'transaction'
                          ? '消费'
                          : item.type === 'wish'
                            ? '愿望'
                            : '事件'}
                    </span>
                    <p className="text-sm font-medium">{item.title}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.amount ? (
                      <span className="text-xs font-semibold text-primary">
                        −¥{Math.abs(item.amount)}
                      </span>
                    ) : null}
                    {item.karmaPoints !== undefined &&
                    item.karmaPoints !== 0 ? (
                      <span
                        className={`text-xs font-semibold ${
                          item.karmaPoints > 0
                            ? 'text-positive'
                            : 'text-negative'
                        }`}
                      >
                        {item.checkInGroup ? '合计 ' : ''}
                        {item.karmaPoints > 0
                          ? `+${item.karmaPoints}`
                          : item.karmaPoints}{' '}
                        Karma
                      </span>
                    ) : null}
                  </div>
                </div>

                {item.note ? (
                  <p className="mt-0.5 text-xs text-secondary truncate">
                    {item.note}
                  </p>
                ) : null}

                {item.timedActivity ? (
                  <p className="mt-0.5 text-xs text-secondary">
                    {formatTimedActivityDetail(item.timedActivity)}
                  </p>
                ) : null}
                {!item.timedActivity && item.eventStartedAt ? <p className="mt-0.5 text-xs text-secondary">{formatEventDuration(item.eventStartedAt, item.occurredAt)}</p> : null}

                {item.checkInGroup ? (
                  <CheckInGroupDetails
                    group={item.checkInGroup}
                    habits={habits}
                    timedActivities={item.timedGroupMembers}
                    onUndo={(member) => undoCheckIn(member.id)}
                    onOpenMember={(member, trigger) => {
                      const memberItem = { ...item, id: member.id, checkInId: member.id, checkInGroup: undefined, title: habits.find((habit) => habit.id === member.habitId)?.name ?? '习惯打卡', occurredAt: member.occurredAt, karmaPoints: member.karmaPoints }
                      const resolved = resolveRecordDetailSelection({ kind: 'habit', id: member.id }, timedActivities)
                      setDetailTarget({ ...resolved, dateKey: effectiveKey, trigger, actions: [
                        {
                          label: resolved.kind === 'timer' ? '编辑时间段' : '编辑打卡',
                          onSelect: () => openEdit(resolved),
                        },
                        { label: '撤销打卡', onSelect: () => setDeleteDialogItem(memberItem) },
                      ] })
                    }}
                  />
                ) : null}

              </div>
            </li>
          )})}
        </ol>
      )}
      {detailTarget && detailTarget.dateKey === effectiveKey ? <RecordDetailDialog target={detailTarget} onClose={closeDetail} /> : null}
      {editingRecord ? <RecordEditModal isOpen mode="edit" kind={editingRecord.kind} record={editingRecord.record} onClose={() => setEditingRecord(null)} /> : null}
      {editingTimer ? <TimedActivityEditDialog key={editingTimer.id} activity={editingTimer} onClose={() => setEditingTimer(null)} /> : null}
      {editingCheckIn ? (
        <CheckInEditDialog
          key={editingCheckIn.id}
          checkIn={editingCheckIn}
          habitName={habits.find((h) => h.id === editingCheckIn.habitId)?.name ?? '习惯打卡'}
          onClose={() => setEditingCheckIn(null)}
        />
      ) : null}
      <TimelineDeleteDialog isOpen={Boolean(deleteDialogItem)} item={deleteDialogItem} onClose={() => setDeleteDialogItem(null)} onConfirm={confirmDelete} />
    </section>
  )
}
