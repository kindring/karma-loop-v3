import { getLocalDateKey } from '../../../lib/date'
import { formatEventRange } from '../../../lib/recordManagement'
import { formatTransactionCategory } from '../../../lib/transactionSubcategories'
import type {
  CheckIn,
  EventRecord,
  Habit,
  Tag,
  TimedActivity,
  Transaction,
} from '../../../types/domain'
import type { CheckInDisplay } from '../../../lib/checkInGroups'
import { CheckInGroupDetails } from './CheckInGroupDetails'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'
import type { RecordDetailTarget } from './RecordDetailDialog'
import { resolveRecordDetailSelection } from '../../../lib/recordDetail'
import {
  EventIcon,
  HabitCheckIcon,
  MoneyIcon,
  RunningIcon,
} from '../../../components/icons'
import { HabitLibraryIcon } from '../../../components/icons/HabitLibraryIcon'

export type UnifiedRecord =
  | { kind: 'transaction'; data: Transaction; karmaPoints: number }
  | { kind: 'event'; data: EventRecord; karmaPoints: number }
  | { kind: 'check-in'; data: CheckIn; habitName: string; karmaPoints: number }
  | {
      kind: 'check-in-group'
      data: CheckIn
      group: CheckInDisplay
      habitName: string
      karmaPoints: number
    }

interface RecordCardProps {
  item: UnifiedRecord
  tags: Tag[]
  onEdit: (item: UnifiedRecord) => void
  onDelete: (item: UnifiedRecord) => void
  onOpenDetail: (target: RecordDetailTarget) => void
  habits: Habit[]
  selecting?: boolean
  selected?: boolean
  onToggleSelect?: (id: string) => void
  onSplit?: (groupId: string) => void
}

const clock = new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

function timerRange(activity: TimedActivity): string {
  if (!activity.endedAt) return ''
  const startDate = getLocalDateKey(activity.startedAt)
  const endDate = getLocalDateKey(activity.endedAt)
  const crossDay = startDate !== endDate
  const start = `${crossDay ? `${startDate} ` : ''}${clock.format(new Date(activity.startedAt))}`
  const end = `${crossDay ? `${endDate} ` : ''}${clock.format(new Date(activity.endedAt))}`
  return `${start}–${end}${activity.endReason === 'auto' ? ' · 自动结束' : ''}`
}

function resolveHabitForRecord(
  item: UnifiedRecord,
  habits: Habit[],
  timedActivity?: TimedActivity,
): Habit | null {
  if (item.kind === 'check-in') {
    return habits.find((habit) => habit.id === item.data.habitId) ?? null
  }
  if (item.kind === 'check-in-group') {
    const habitIds = new Set(item.group.members.map((member) => member.habitId))
    if (habitIds.size === 1) {
      const onlyId = item.group.members[0]?.habitId
      return habits.find((habit) => habit.id === onlyId) ?? null
    }
    return null
  }
  if (timedActivity?.habitId) {
    return habits.find((habit) => habit.id === timedActivity.habitId) ?? null
  }
  return null
}

export function RecordCard({
  item,
  tags,
  onEdit,
  onDelete,
  onOpenDetail,
  habits,
  selecting,
  selected,
  onToggleSelect,
  onSplit,
}: RecordCardProps) {
  const record = item.data
  const isTransaction = item.kind === 'transaction'
  const isIncome = isTransaction && item.data.type === 'income'
  const isCheckIn =
    item.kind === 'check-in' || item.kind === 'check-in-group'
  const detailKind =
    item.kind === 'event'
      ? 'event'
      : item.kind === 'transaction' && item.data.type === 'expense'
        ? 'expense'
        : item.kind === 'check-in' && !selecting
          ? 'habit'
          : null
  const timedActivities = usePrototypeStore((state) => state.timedActivities)
  const timedActivity = timedActivities.find(
    (activity) =>
      (activity.checkInId === record.id ||
        activity.eventRecordId === record.id) &&
      activity.endedAt,
  )
  const eventStart =
    item.kind === 'event' && !timedActivity ? item.data.startedAt : undefined
  const duration = timedActivity?.endedAt
    ? Math.round(
        (new Date(timedActivity.endedAt).getTime() -
          new Date(timedActivity.startedAt).getTime()) /
          60_000,
      )
    : eventStart
      ? Math.round(
          (new Date(item.data.occurredAt).getTime() -
            new Date(eventStart).getTime()) /
            60_000,
        )
      : null
  const tagIds =
    item.kind === 'check-in-group'
      ? item.group.members.flatMap((member) => member.tagIds)
      : record.tagIds
  const recordTags = tags.filter((tag) => tagIds?.includes(tag.id))
  const title = isTransaction
    ? formatTransactionCategory(record as Transaction)
    : item.kind === 'event'
      ? item.data.title
      : item.kind === 'check-in-group'
        ? `合并打卡 · ${item.group.members.length} 次`
        : item.habitName
  const note = item.kind === 'check-in-group' ? undefined : record.note
  const signedKarma = item.karmaPoints
    ? `${item.karmaPoints > 0 ? '+' : ''}${item.karmaPoints}`
    : null
  const result = isTransaction
    ? `${isIncome ? '+' : '−'}¥${(record as Transaction).amount.toFixed(2)}`
    : duration !== null
      ? `${duration} 分钟`
      : signedKarma
  const auxiliaryKarma = isTransaction || duration !== null ? signedKarma : null
  const karmaTone = item.karmaPoints > 0 ? 'text-positive' : 'text-negative'
  const resultTone = isTransaction
    ? isIncome
      ? 'text-positive'
      : 'text-negative'
    : duration !== null
      ? 'text-primary'
      : karmaTone

  // Content icon: HabitLibraryIcon when linked habit exists; safe semantic linear fallback otherwise
  const linkedHabit = resolveHabitForRecord(item, habits, timedActivity)

  return (
    <article className="group relative mx-auto grid min-h-12 w-full max-w-[680px] min-w-0 grid-cols-[38px_32px_minmax(0,1fr)_auto] items-start gap-x-2.5 py-2.5 transition-colors hover:bg-accent-soft/20 focus-within:bg-accent-soft/20 sm:grid-cols-[44px_36px_minmax(0,1fr)_auto] sm:gap-x-3 sm:px-2 sm:py-3">
      {detailKind ? (
        <button
          type="button"
          className="absolute inset-0 z-10 rounded-lg focus-visible:outline-2 focus-visible:outline-accent-strong active:bg-accent-soft/40"
          aria-label={`查看${title}详情`}
          onClick={(event) => {
            const resolved = resolveRecordDetailSelection(
              { kind: detailKind, id: record.id },
              timedActivities,
            )
            onOpenDetail({
              ...resolved,
              trigger: event.currentTarget,
              actions: [
                ...(item.kind !== 'check-in-group'
                  ? [
                      {
                        label:
                          resolved.kind === 'timer'
                            ? '编辑时间段'
                            : resolved.kind === 'habit'
                              ? '编辑打卡'
                              : '编辑记录',
                        onSelect: () => onEdit(item),
                      },
                    ]
                  : []),
                {
                  label: isCheckIn ? '撤销打卡' : '删除记录',
                  onSelect: () => onDelete(item),
                },
              ],
            })
          }}
        />
      ) : null}

      {/* 1. Time */}
      <time
        dateTime={record.occurredAt}
        className="col-start-1 row-start-1 pt-0.5 font-mono text-[11.5px] leading-[22px] text-muted tabular-nums"
      >
        {clock.format(new Date(record.occurredAt))}
      </time>

      {/* 2. Content Icon (HabitLibraryIcon for habits; semantic linear icon for expense/event/fallback) */}
      <span
        className="col-start-2 row-start-1 flex size-8 items-center justify-center"
        aria-label={
          timedActivity
            ? '计时'
            : isTransaction
              ? isIncome
                ? '收入'
                : '支出'
              : isCheckIn
                ? '打卡'
                : '事件'
        }
      >
        {linkedHabit ? (
          <HabitLibraryIcon
            iconId={linkedHabit.iconId}
            className="size-[30px] -mt-0.5 sm:size-8"
          />
        ) : (
          <span
            className={`grid size-7 place-items-center rounded-[9px] ${
              isTransaction
                ? isIncome
                  ? 'bg-positive/10 text-positive'
                  : 'bg-negative/10 text-negative'
                : timedActivity
                  ? 'bg-subtle text-secondary'
                  : isCheckIn
                    ? 'bg-accent-soft/75 text-accent-strong'
                    : 'bg-accent/10 text-accent-strong'
            }`}
          >
            {isTransaction ? (
              <MoneyIcon className="size-4" />
            ) : timedActivity ? (
              <RunningIcon className="size-4" />
            ) : isCheckIn ? (
              <HabitCheckIcon className="size-4" />
            ) : (
              <EventIcon className="size-4" />
            )}
          </span>
        )}
      </span>

      {/* 3. Title + Supplementary Info */}
      <div className="col-start-3 row-start-1 min-w-0">
        <h3 className="min-w-0 break-words text-[14.5px] font-semibold leading-[22px] text-primary sm:text-[15px]">
          {title}
        </h3>
        {timedActivity ? (
          <p className="mt-0.5 break-words text-[12.5px] leading-[18px] text-secondary">
            {timerRange(timedActivity)}
          </p>
        ) : null}
        {eventStart ? (
          <p className="mt-0.5 break-words text-[12.5px] leading-[18px] text-secondary">
            {formatEventRange(eventStart, record.occurredAt)}
          </p>
        ) : null}
        {note ? (
          <p className="mt-0.5 whitespace-pre-wrap break-words text-[12.5px] leading-[18px] text-secondary">
            {note}
          </p>
        ) : null}
        {recordTags.length ? (
          <p className="mt-1 break-words text-[11.5px] leading-4 text-muted">
            {recordTags.map((tag) => `#${tag.name}`).join('  ')}
          </p>
        ) : null}
        {item.kind === 'check-in-group' ? (
          <CheckInGroupDetails
            group={item.group}
            habits={habits}
            onUndo={(member) =>
              onDelete({
                kind: 'check-in',
                data: member,
                habitName:
                  habits.find((habit) => habit.id === member.habitId)?.name ??
                  '习惯打卡',
                karmaPoints: member.karmaPoints,
              })
            }
            onOpenMember={(member, trigger) => {
              const memberItem: UnifiedRecord = {
                kind: 'check-in',
                data: member,
                habitName:
                  habits.find((habit) => habit.id === member.habitId)?.name ??
                  '习惯打卡',
                karmaPoints: member.karmaPoints,
              }
              const resolved = resolveRecordDetailSelection(
                { kind: 'habit', id: member.id },
                timedActivities,
              )
              onOpenDetail({
                ...resolved,
                trigger,
                actions: [
                  ...(resolved.kind === 'timer'
                    ? [
                        {
                          label: '编辑时间段',
                          onSelect: () => onEdit(memberItem),
                        },
                      ]
                    : []),
                  { label: '撤销打卡', onSelect: () => onDelete(memberItem) },
                ],
              })
            }}
            onSplit={onSplit}
          />
        ) : null}
      </div>

      {/* 4. Result + optional selection checkbox */}
      <div className="col-start-4 row-start-1 flex min-w-0 items-start justify-end gap-2 pt-0.5 text-right">
        <div className="flex flex-col items-end">
          {result ? (
            <span
              className={`font-mono font-semibold leading-[22px] tabular-nums ${resultTone} ${
                isTransaction ? 'text-[14px] sm:text-[15px]' : 'text-[13px]'
              }`}
            >
              {result}
            </span>
          ) : null}
          {auxiliaryKarma ? (
            <span
              className={`font-mono text-[11px] font-medium leading-4 tabular-nums ${karmaTone}`}
            >
              {auxiliaryKarma}
            </span>
          ) : null}
        </div>
        {selecting && item.kind === 'check-in' ? (
          <input
            type="checkbox"
            checked={Boolean(selected)}
            onChange={() => onToggleSelect?.(record.id)}
            aria-label={`选择打卡 ${item.habitName}`}
            className="relative z-20 mt-1 size-4 shrink-0 accent-accent"
          />
        ) : null}
      </div>
    </article>
  )
}
