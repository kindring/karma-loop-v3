import { useRef } from 'react'
import type { ExtendedTimelineItem } from '../../../lib/recordManagement'
import { getLocalDateKey } from '../../../lib/date'
import type { Habit } from '../../../types/domain'
import { CheckInGroupDetails } from '../../records/components/CheckInGroupDetails'
import type { RecordDetailTarget } from '../../records/components/RecordDetailDialog'
import {
  getTimerPauseSummary,
  resolveRecordDetailSelection,
  type RecordDetailSelection,
} from '../../../lib/recordDetail'
import { getTimelineDisplayType } from '../timelineDisplayType'
import {
  EventIcon,
  FileTextIcon,
  HabitCheckIcon,
  MoneyIcon,
  TimerIcon,
} from '../../../components/icons'
import { HabitLibraryIcon } from '../../../components/icons/HabitLibraryIcon'

const timeFormatter = new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

function formatTimedRange(startedAt: string, endedAt: string) {
  const crossDay = getLocalDateKey(startedAt) !== getLocalDateKey(endedAt)
  const start = `${crossDay ? `${getLocalDateKey(startedAt)} ` : ''}${timeFormatter.format(new Date(startedAt))}`
  const end = `${crossDay ? `${getLocalDateKey(endedAt)} ` : ''}${timeFormatter.format(new Date(endedAt))}`
  return `${start}–${end}`
}

interface TimelineNodeItemProps {
  item: ExtendedTimelineItem
  habits: Habit[]
  resolvedHabit: Habit | null
  expenseIds: ReadonlySet<string>
  tagNames: string[]
  axisAt: string
  showTimeNode: boolean
  isLastInPeriod: boolean
  onDelete: (item: ExtendedTimelineItem) => void
  onEdit: (selection: RecordDetailSelection) => void
  onOpenDetail: (target: RecordDetailTarget) => void
}

const typeLabels = {
  transaction: '支出',
  event: '事件',
  'check-in': '打卡',
  timer: '计时',
  wish: '愿望',
} as const

export function TimelineNodeItem({
  item,
  habits,
  resolvedHabit,
  expenseIds,
  tagNames,
  axisAt,
  showTimeNode,
  isLastInPeriod,
  onDelete,
  onEdit,
  onOpenDetail,
}: TimelineNodeItemProps) {
  const groupContentRef = useRef<HTMLDivElement>(null)
  const displayType = getTimelineDisplayType(item)
  const detailKind = item.checkInGroup
    ? null
    : item.checkInId
      ? 'habit'
      : item.eventRecordId
        ? 'event'
        : item.transactionId && expenseIds.has(item.transactionId)
          ? 'expense'
          : null
  const timedActivity = item.timedActivity?.endedAt ? item.timedActivity : null
  const eventStart =
    !timedActivity && item.eventRecordId ? item.eventStartedAt : undefined
  const displayTitle =
    displayType === 'timer' && timedActivity ? timedActivity.title : item.title
  const amount =
    displayType === 'transaction' && item.amount !== undefined
      ? `−¥${Math.abs(item.amount).toFixed(2)}`
      : null
  const karmaShort = item.karmaPoints
    ? `${item.karmaPoints > 0 ? '+' : ''}${item.karmaPoints}`
    : null
  const karmaFull = item.karmaPoints
    ? `${item.karmaPoints > 0 ? '+' : ''}${item.karmaPoints} Karma`
    : null
  const timerPauseSummary = timedActivity
    ? getTimerPauseSummary(timedActivity)
    : null
  const duration = timedActivity
    ? `总耗时 ${Math.round(timerPauseSummary!.totalSeconds / 60)} 分钟`
    : eventStart
      ? `${Math.round((new Date(item.occurredAt).getTime() - new Date(eventStart).getTime()) / 60_000)} 分钟`
      : null
  const result = amount ?? duration ?? karmaShort
  const resultClass = amount
    ? 'text-negative'
    : duration
      ? 'text-primary'
      : item.karmaPoints && item.karmaPoints > 0
        ? 'text-accent-strong'
        : 'text-secondary'
  const tertiary = [
    amount || duration ? karmaFull : null,
    timerPauseSummary && timerPauseSummary.pausedSeconds > 0
      ? `中途暂停 ${timerPauseSummary.pausedSeconds} 秒`
      : null,
    ...(timerPauseSummary?.pauseLabels ?? []),
    timedActivity?.endReason === 'auto' ? '自动结束' : null,
    ...tagNames.map((name) => `#${name}`),
  ].filter(Boolean)

  const openDetail = (trigger: HTMLElement) => {
    if (!detailKind) return
    const id =
      detailKind === 'expense'
        ? item.transactionId!
        : detailKind === 'event'
          ? item.eventRecordId!
          : item.checkInId!
    const resolved = resolveRecordDetailSelection(
      { kind: detailKind, id },
      item.timedActivity ? [item.timedActivity] : [],
    )
    onOpenDetail({
      ...resolved,
      trigger,
      actions: [
        ...(resolved.kind === 'habit'
          ? []
          : [
            {
              label: resolved.kind === 'timer' ? '编辑时间段' : '编辑记录',
              onSelect: () => onEdit(resolved),
            },
          ]),
        {
          label: item.checkInId ? '撤销打卡' : '删除记录',
          onSelect: () => onDelete(item),
        },
      ],
    })
  }

  const renderNodeIcon = () => {
    // 习惯打卡或关联习惯的计时优先展示手绘素材；已删习惯自动回退下方线性图标
    if (resolvedHabit) {
      return (
        <span className="relative z-10 col-start-2 row-start-1 mt-0.5 flex size-7 items-center justify-center rounded-full bg-page lg:bg-card">
          <HabitLibraryIcon iconId={resolvedHabit.iconId} className="size-6" />
        </span>
      )
    }

    if (displayType === 'transaction') {
      return (
        <span
          aria-hidden="true"
          className="relative z-10 col-start-2 row-start-1 mt-0.5 flex size-7 items-center justify-center rounded-full bg-page lg:bg-card"
        >
          <span className="flex size-6 items-center justify-center rounded-full bg-negative/10 text-negative">
            <MoneyIcon className="size-3.5" />
          </span>
        </span>
      )
    }

    if (displayType === 'event') {
      return (
        <span
          aria-hidden="true"
          className="relative z-10 col-start-2 row-start-1 mt-0.5 flex size-7 items-center justify-center rounded-full bg-page lg:bg-card"
        >
          <span className="flex size-6 items-center justify-center rounded-full bg-accent-soft/75 text-accent-strong">
            <EventIcon className="size-3.5" />
          </span>
        </span>
      )
    }

    if (displayType === 'timer') {
      return (
        <span
          aria-hidden="true"
          className="relative z-10 col-start-2 row-start-1 mt-0.5 flex size-7 items-center justify-center rounded-full bg-page lg:bg-card"
        >
          <span className="flex size-6 items-center justify-center rounded-full bg-subtle text-accent-strong">
            <TimerIcon className="size-3.5" />
          </span>
        </span>
      )
    }

    if (displayType === 'wish') {
      return (
        <span
          aria-hidden="true"
          className="relative z-10 col-start-2 row-start-1 mt-0.5 flex size-7 items-center justify-center rounded-full bg-page lg:bg-card"
        >
          <span className="flex size-6 items-center justify-center rounded-full bg-accent-soft/80 text-accent-strong">
            <FileTextIcon className="size-3.5" />
          </span>
        </span>
      )
    }

    // 历史已删习惯或异质合并打卡的安全线性回退
    return (
      <span
        aria-hidden="true"
        className="relative z-10 col-start-2 row-start-1 mt-0.5 flex size-7 items-center justify-center rounded-full bg-page lg:bg-card"
      >
        <span className="flex size-6 items-center justify-center rounded-full bg-accent-soft/75 text-accent-strong">
          <HabitCheckIcon className="size-3.5" />
        </span>
      </span>
    )
  }

  return (
    <li className="relative grid min-w-0 grid-cols-[40px_28px_minmax(0,1fr)] gap-x-2.5">
      {showTimeNode ? (
        <time
          dateTime={axisAt}
          className="col-start-1 row-start-1 pt-2.5 text-right font-mono text-[11px] leading-5 tabular-nums text-muted"
        >
          {timeFormatter.format(new Date(axisAt))}
        </time>
      ) : null}

      <div className="col-start-2 row-start-1 pt-2">{renderNodeIcon()}</div>

      <div
        ref={groupContentRef}
        className={`relative col-start-3 row-start-1 min-w-0 py-2.5 pl-0.5 transition-colors hover:bg-accent-soft/20 focus-within:bg-accent-soft/20 ${isLastInPeriod ? '' : 'border-b border-soft/50'
          }`}
      >
        {detailKind ? (
          <button
            type="button"
            className="absolute inset-0 z-20 rounded-md focus-visible:outline-2 focus-visible:outline-accent-strong"
            aria-label={`查看${displayTitle}详情`}
            onClick={(event) => openDetail(event.currentTarget)}
          />
        ) : null}

        <div className="relative grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-2">
          {item.checkInGroup ? (
            <button
              type="button"
              className="absolute inset-0 z-20 rounded-md focus-visible:outline-2 focus-visible:outline-accent-strong"
              aria-label={`展开或收起${item.title}`}
              onClick={() => {
                const group = groupContentRef.current?.querySelector('details')
                if (group) group.open = !group.open
              }}
            />
          ) : null}

          <div className="min-w-0">
            <span className="sr-only">{typeLabels[displayType]}：</span>
            <span className="break-words text-[14px] font-medium leading-5 text-primary">
              {displayTitle}
            </span>
          </div>

          {result ? (
            <span
              className={`shrink-0 text-right font-mono text-xs font-semibold leading-5 tabular-nums ${resultClass}`}
            >
              {result}
            </span>
          ) : null}
        </div>

        {timedActivity ? (
          <p className="mt-0.5 break-words text-xs leading-5 text-secondary">
            {formatTimedRange(timedActivity.startedAt, timedActivity.endedAt!)}
          </p>
        ) : null}
        {eventStart ? (
          <p className="mt-0.5 break-words text-xs leading-5 text-secondary">
            {formatTimedRange(eventStart, item.occurredAt)}
          </p>
        ) : null}
        {item.note ? (
          <p className="mt-0.5 break-words whitespace-pre-wrap text-xs leading-5 text-secondary">
            {item.note}
          </p>
        ) : null}
        {tertiary.length ? (
          <p className="mt-0.5 break-words text-[11px] leading-4 text-muted">
            {tertiary.join('  ·  ')}
          </p>
        ) : null}

        {item.checkInGroup ? (
          <CheckInGroupDetails
            group={item.checkInGroup}
            habits={habits}
            timedActivities={item.timedGroupMembers}
            onUndo={(member) =>
              onDelete({
                ...item,
                id: member.id,
                title:
                  habits.find((habit) => habit.id === member.habitId)?.name ??
                  '习惯打卡',
                occurredAt: member.occurredAt,
                karmaPoints: member.karmaPoints,
                checkInId: member.id,
                checkInGroup: undefined,
              })
            }
            onOpenMember={(member, trigger) => {
              const memberItem = {
                ...item,
                id: member.id,
                occurredAt: member.occurredAt,
                checkInId: member.id,
                checkInGroup: undefined,
                title:
                  habits.find((habit) => habit.id === member.habitId)?.name ??
                  '习惯打卡',
                karmaPoints: member.karmaPoints,
              }
              const resolved = resolveRecordDetailSelection(
                { kind: 'habit', id: member.id },
                item.timedGroupMembers?.[member.id]
                  ? [item.timedGroupMembers[member.id]!]
                  : [],
              )
              onOpenDetail({
                ...resolved,
                trigger,
                actions: [
                  ...(resolved.kind === 'timer'
                    ? [
                      {
                        label: '编辑时间段',
                        onSelect: () => onEdit(resolved),
                      },
                    ]
                    : []),
                  {
                    label: '撤销打卡',
                    onSelect: () => onDelete(memberItem),
                  },
                ],
              })
            }}
          />
        ) : null}
      </div>
    </li>
  )
}
