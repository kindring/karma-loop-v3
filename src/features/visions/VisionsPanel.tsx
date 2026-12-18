import { useCallback, useMemo, useState } from 'react'
import {
  CheckIcon,
  EditIcon,
  PlusIcon,
  TimerIcon,
  TrashIcon,
} from '../../components/icons'
import { C2LifeObject, C2Stamp } from '../../components/soft-doodle/C2ArtAssets'
import { formatDateTime } from '../../lib/date'
import type { RecordDetailSelection } from '../../lib/recordDetail'
import {
  buildVisionProgressLog,
  filterVisions,
  VISION_HORIZON_LABELS,
  VISION_STATUS_LABELS,
  type VisionProgressSegment,
} from '../../lib/visions'
import { usePrototypeStore } from '../../stores/usePrototypeStore'
import type { EventRecord, TimedActivity, Vision, VisionHorizon, VisionStatus } from '../../types/domain'
import { RecordDetailDialog, type RecordDetailTarget } from '../records/components/RecordDetailDialog'
import { RecordEditModal } from '../records/components/RecordEditModal'
import { TimedActivityEditDialog } from '../timeline/components/TimedActivityEditDialog'
import {
  VisionCompleteModal,
  VisionProgressModal,
  VisionTimerModal,
} from './VisionActionModals'
import { VisionFormModal } from './VisionFormModal'

const sectionMeta: ReadonlyArray<{
  status: VisionStatus
  title: string
  hint: string
}> = [
  {
    status: 'active',
    title: '推进中',
    hint: '同步显示在「今日」页，随时记推进或计时',
  },
  {
    status: 'backlog',
    title: '待安排',
    hint: '先收在灵感池，不打扰今日首页',
  },
  {
    status: 'done',
    title: '已完成',
    hint: '已收尾归档',
  },
]

function formatDurationTotal(minutes: number): string {
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60)
    const rest = minutes % 60
    return `${hours} 小时${rest ? ` ${rest} 分钟` : ''}`
  }
  return `${minutes} 分钟`
}

export function VisionsPanel() {
  const visions = usePrototypeStore((state) => state.visions)
  const eventRecords = usePrototypeStore((state) => state.eventRecords)
  const timedActivities = usePrototypeStore((state) => state.timedActivities)
  const tags = usePrototypeStore((state) => state.tags)
  const setVisionStatus = usePrototypeStore((state) => state.setVisionStatus)
  const deleteVision = usePrototypeStore((state) => state.deleteVision)
  const deleteEventRecord = usePrototypeStore((state) => state.deleteEventRecord)
  const deleteTimedActivity = usePrototypeStore((state) => state.deleteTimedActivity)

  const [statusFilter, setStatusFilter] = useState<'all' | VisionStatus>('all')
  const [horizonFilter, setHorizonFilter] = useState<'all' | VisionHorizon>('all')
  const [expandedLogs, setExpandedLogs] = useState<Set<string>>(() => new Set())
  const [formOpen, setFormOpen] = useState(false)
  const [editingVision, setEditingVision] = useState<Vision | null>(null)
  const [progressVision, setProgressVision] = useState<Vision | null>(null)
  const [timerVision, setTimerVision] = useState<Vision | null>(null)
  const [completeVision, setCompleteVision] = useState<Vision | null>(null)
  const [deletingVision, setDeletingVision] = useState<Vision | null>(null)
  const [detailTarget, setDetailTarget] = useState<RecordDetailTarget | null>(null)
  const [editingEvent, setEditingEvent] = useState<EventRecord | null>(null)
  const [editingTimer, setEditingTimer] = useState<TimedActivity | null>(null)
  const [deletingSegment, setDeletingSegment] = useState<VisionProgressSegment | null>(null)

  const closeDetail = useCallback(() => setDetailTarget(null), [])
  const tagById = useMemo(() => new Map(tags.map((tag) => [tag.id, tag])), [tags])

  const counts = useMemo(
    () => ({
      all: visions.length,
      active: visions.filter((item) => item.status === 'active').length,
      backlog: visions.filter((item) => item.status === 'backlog').length,
      done: visions.filter((item) => item.status === 'done').length,
    }),
    [visions],
  )

  const visibleVisions = useMemo(
    () => filterVisions(visions, { status: statusFilter, horizon: horizonFilter }),
    [visions, statusFilter, horizonFilter],
  )

  const groupedSections = useMemo(() => {
    const order =
      statusFilter === 'all'
        ? sectionMeta
        : sectionMeta.filter((section) => section.status === statusFilter)
    return order
      .map((section) => ({
        ...section,
        items: visibleVisions.filter((item) => item.status === section.status),
      }))
      .filter((section) => section.items.length > 0)
  }, [statusFilter, visibleVisions])

  const progressLogByVisionId = useMemo(
    () =>
      new Map(
        visibleVisions.map((vision) => [
          vision.id,
          buildVisionProgressLog(vision.id, eventRecords, timedActivities),
        ]),
      ),
    [visibleVisions, eventRecords, timedActivities],
  )

  const openEditFromDetail = (selection: RecordDetailSelection) => {
    if (selection.kind === 'timer') {
      const timer = timedActivities.find(
        (item) => item.id === selection.id && item.endedAt,
      )
      if (timer) setEditingTimer(timer)
    } else if (selection.kind === 'event') {
      const record = eventRecords.find((item) => item.id === selection.id)
      if (record) setEditingEvent(record)
    }
  }

  const openSegmentDetail = (
    segment: VisionProgressSegment,
    trigger: HTMLElement,
  ) => {
    setDetailTarget({
      ...segment.detailSelection,
      trigger,
      actions: [
        {
          label: segment.detailSelection.kind === 'timer' ? '编辑时间段' : '编辑记录',
          onSelect: () => openEditFromDetail(segment.detailSelection),
        },
        {
          label: '删除记录',
          onSelect: () => setDeletingSegment(segment),
        },
      ],
    })
  }

  const confirmDeleteSegment = () => {
    if (!deletingSegment) return
    if (deletingSegment.detailSelection.kind === 'timer') {
      deleteTimedActivity(deletingSegment.detailSelection.id)
    } else {
      deleteEventRecord(deletingSegment.detailSelection.id)
    }
    setDeletingSegment(null)
  }

  const toggleExpandLog = (visionId: string) => {
    setExpandedLogs((previous) => {
      const next = new Set(previous)
      if (next.has(visionId)) next.delete(visionId)
      else next.add(visionId)
      return next
    })
  }

  const openNew = () => {
    setEditingVision(null)
    setFormOpen(true)
  }

  const openEdit = (vision: Vision) => {
    setEditingVision(vision)
    setFormOpen(true)
  }

  return (
    <div className="space-y-5">
      <div className="sd-card-bright flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0 flex-1 space-y-2.5">
          <div role="group" aria-label="按状态筛选愿景" className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', '全部'],
                ['active', VISION_STATUS_LABELS.active],
                ['backlog', VISION_STATUS_LABELS.backlog],
                ['done', VISION_STATUS_LABELS.done],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={statusFilter === value}
                onClick={() => setStatusFilter(value)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  statusFilter === value
                    ? 'bg-accent-strong text-white'
                    : 'bg-subtle text-secondary hover:text-primary'
                }`}
              >
                <span>{label}</span>
                <span className="opacity-75">{counts[value]}</span>
              </button>
            ))}
          </div>

          <div role="group" aria-label="按时段筛选愿景" className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', '全部时段'],
                ['week', VISION_HORIZON_LABELS.week],
                ['month', VISION_HORIZON_LABELS.month],
                ['long-term', VISION_HORIZON_LABELS['long-term']],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={horizonFilter === value}
                onClick={() => setHorizonFilter(value)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  horizonFilter === value
                    ? 'bg-accent-soft text-accent-strong'
                    : 'text-secondary hover:bg-subtle hover:text-primary'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-accent-strong px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-accent"
        >
          <PlusIcon className="size-4" />
          新建愿景
        </button>
      </div>

      {visibleVisions.length === 0 ? (
        <div className="sd-card-bright px-6 py-12 text-center">
          <C2LifeObject asset="seed-growth" size={58} className="mx-auto" />
          <p className="mt-3 text-sm font-medium text-primary">
            {visions.length === 0
              ? '还没有长期愿景，把突然想做的事放进来吧'
              : '当前筛选下没有愿景'}
          </p>
          <p className="mt-1 text-xs text-secondary">
            先放入「待安排」收好想法；准备动手时点「放到今日推进」，它就会出现在今日首页。
          </p>
          <button
            type="button"
            onClick={openNew}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-accent-soft px-4 py-2 text-xs font-semibold text-accent-strong hover:bg-subtle"
          >
            <PlusIcon className="size-3.5" />
            记个愿景
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedSections.map((section) => (
            <section key={section.status} className="space-y-3">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 px-1">
                <h3 className="text-sm font-semibold text-primary">
                  {section.title}
                  <span className="ml-1.5 text-xs font-normal text-secondary">
                    {section.items.length}
                  </span>
                </h3>
                <p className="text-xs text-secondary">{section.hint}</p>
              </div>
              <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {section.items.map((vision) => {
                  const visionTags = vision.tagIds.flatMap((id) => {
                    const tag = tagById.get(id)
                    return tag ? [tag] : []
                  })
                  const log = progressLogByVisionId.get(vision.id) ?? {
                    segments: [],
                    runningTimers: [],
                    totalCount: 0,
                    totalMinutes: 0,
                  }
                  const displayCount = Math.max(log.totalCount, vision.progressCount ?? 0)
                  const isExpanded = expandedLogs.has(vision.id)
                  const displayedSegments = isExpanded
                    ? log.segments
                    : log.segments.slice(0, 3)
                  const statusTone =
                    vision.status === 'active'
                      ? 'bg-accent-soft text-accent-strong'
                      : vision.status === 'done'
                        ? 'bg-emerald-500/15 text-positive'
                        : 'bg-subtle text-secondary'

                  return (
                    <li
                      key={vision.id}
                      className={`flex min-w-0 flex-col justify-between p-4 sm:p-5 ${vision.status === 'done' ? 'sd-card-quiet' : 'sd-card-bright'}`}
                    >
                      <div className="min-w-0 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${statusTone}`}>
                                {VISION_STATUS_LABELS[vision.status]}
                              </span>
                              <span className="rounded-md bg-subtle px-2 py-0.5 text-[11px] text-secondary">
                                {VISION_HORIZON_LABELS[vision.horizon]}
                              </span>
                              {log.runningTimers.length > 0 ? (
                                <span className="rounded-md bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent-strong">
                                  计时进行中
                                </span>
                              ) : null}
                              {displayCount > 0 ? (
                                <span className="text-[11px] text-secondary">
                                  已推进 {displayCount} 次
                                  {log.totalMinutes > 0
                                    ? ` · 累计 ${formatDurationTotal(log.totalMinutes)}`
                                    : ''}
                                </span>
                              ) : null}
                            </div>
                            <h4 className="mt-2 break-words text-base font-semibold leading-snug text-primary">
                              {vision.title}
                            </h4>
                            {vision.createdAt ? (
                              <p className="mt-0.5 text-[11px] text-muted tabular-nums">
                                创建于 {formatDateTime(vision.createdAt)}
                              </p>
                            ) : null}
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(vision)}
                              aria-label={`编辑${vision.title}`}
                              title="编辑"
                              className="rounded-lg p-1.5 text-secondary hover:bg-subtle hover:text-primary"
                            >
                              <EditIcon className="size-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingVision(vision)}
                              aria-label={`删除${vision.title}`}
                              title="删除"
                              className="rounded-lg p-1.5 text-secondary hover:bg-rose-50 hover:text-negative"
                            >
                              <TrashIcon className="size-4" />
                            </button>
                          </div>
                        </div>

                        {vision.note ? (
                          <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-secondary">
                            {vision.note}
                          </p>
                        ) : null}

                        {visionTags.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {visionTags.map((tag) => (
                              <span
                                key={tag.id}
                                className="rounded-md px-2 py-0.5 text-[11px] font-medium"
                                style={{
                                  backgroundColor: `${tag.color}15`,
                                  color: tag.color,
                                  border: `1px solid ${tag.color}30`,
                                }}
                              >
                                #{tag.name}
                              </span>
                            ))}
                          </div>
                        ) : null}

                        {log.segments.length > 0 ? (
                          <div className="rounded-xl border border-soft/70 bg-subtle/40 px-3 py-2.5">
                            <p className="text-[11px] font-medium text-secondary">
                              推进轨迹（共 {log.segments.length} 段）
                            </p>
                            <ol className="mt-2 space-y-2 border-l border-soft pl-3">
                              {displayedSegments.map((segment) => (
                                <li
                                  key={segment.id}
                                  className="relative before:absolute before:-left-[15.5px] before:top-1.5 before:size-1.5 before:rounded-full before:bg-accent"
                                >
                                  <button
                                    type="button"
                                    onClick={(event) =>
                                      openSegmentDetail(segment, event.currentTarget)
                                    }
                                    className="block w-full rounded-md px-1 py-0.5 text-left transition-colors hover:bg-card/80 focus-visible:outline-2 focus-visible:outline-accent-strong"
                                  >
                                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-[11px] text-secondary">
                                      <time dateTime={segment.occurredAt} className="font-mono">
                                        {formatDateTime(segment.occurredAt).slice(5)}
                                      </time>
                                      {segment.durationLabel ? (
                                        <span className="text-accent-strong">
                                          {segment.durationLabel}
                                        </span>
                                      ) : null}
                                    </div>
                                    <p className="mt-0.5 break-words text-xs font-medium text-primary">
                                      {segment.title}
                                    </p>
                                    {segment.note ? (
                                      <p className="mt-0.5 whitespace-pre-wrap break-words text-xs text-secondary">
                                        {segment.note}
                                      </p>
                                    ) : null}
                                  </button>
                                </li>
                              ))}
                            </ol>
                            {log.segments.length > 3 ? (
                              <button
                                type="button"
                                onClick={() => toggleExpandLog(vision.id)}
                                className="mt-2 text-[11px] font-medium text-accent hover:underline"
                              >
                                {isExpanded
                                  ? '收起推进轨迹'
                                  : `展开全部 ${log.segments.length} 段推进`}
                              </button>
                            ) : null}
                          </div>
                        ) : null}
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-soft pt-3">
                        {vision.status === 'backlog' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setVisionStatus(vision.id, 'active')}
                              className="rounded-xl bg-accent-strong px-3 py-1.5 text-xs font-medium text-white hover:bg-accent"
                            >
                              放到今日推进
                            </button>
                            <button
                              type="button"
                              onClick={() => setProgressVision(vision)}
                              className="rounded-xl border border-soft bg-subtle/60 px-3 py-1.5 text-xs font-medium text-primary hover:bg-subtle"
                            >
                              记推进
                            </button>
                            <button
                              type="button"
                              onClick={() => setTimerVision(vision)}
                              className="inline-flex items-center gap-1 rounded-xl border border-soft bg-subtle/60 px-3 py-1.5 text-xs font-medium text-primary hover:bg-subtle"
                            >
                              <TimerIcon className="size-3.5" />
                              计时
                            </button>
                          </>
                        ) : vision.status === 'active' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setProgressVision(vision)}
                              className="rounded-xl bg-accent-strong px-3 py-1.5 text-xs font-medium text-white hover:bg-accent"
                            >
                              记一次推进
                            </button>
                            <button
                              type="button"
                              onClick={() => setTimerVision(vision)}
                              className="inline-flex items-center gap-1 rounded-xl border border-soft bg-subtle/60 px-3 py-1.5 text-xs font-medium text-primary hover:bg-subtle"
                            >
                              <TimerIcon className="size-3.5" />
                              开始计时
                            </button>
                            <button
                              type="button"
                              onClick={() => setCompleteVision(vision)}
                              className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-positive hover:bg-emerald-500/25"
                            >
                              <CheckIcon className="size-3.5" />
                              完成
                            </button>
                            <button
                              type="button"
                              onClick={() => setVisionStatus(vision.id, 'backlog')}
                              className="rounded-xl px-2.5 py-1.5 text-xs text-secondary hover:bg-subtle hover:text-primary"
                            >
                              移回待安排
                            </button>
                          </>
                        ) : (
                          <div className="flex w-full items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setVisionStatus(vision.id, 'active')}
                              className="rounded-xl border border-soft bg-white px-3 py-1.5 text-xs font-medium text-primary hover:bg-subtle"
                            >
                              重新开启
                            </button>
                            <C2Stamp text="已完成" size={38} className="shrink-0" />
                          </div>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      <VisionFormModal
        isOpen={formOpen}
        initialVision={editingVision}
        onClose={() => setFormOpen(false)}
      />
      {progressVision ? (
        <VisionProgressModal
          vision={progressVision}
          onClose={() => setProgressVision(null)}
        />
      ) : null}
      {timerVision ? (
        <VisionTimerModal
          vision={timerVision}
          onClose={() => setTimerVision(null)}
        />
      ) : null}
      {completeVision ? (
        <VisionCompleteModal
          vision={completeVision}
          onClose={() => setCompleteVision(null)}
        />
      ) : null}
      {detailTarget ? (
        <RecordDetailDialog target={detailTarget} onClose={closeDetail} />
      ) : null}
      {editingEvent ? (
        <RecordEditModal
          isOpen
          mode="edit"
          kind="event"
          record={editingEvent}
          onClose={() => setEditingEvent(null)}
        />
      ) : null}
      {editingTimer ? (
        <TimedActivityEditDialog
          key={editingTimer.id}
          activity={editingTimer}
          onClose={() => setEditingTimer(null)}
        />
      ) : null}
      {deletingSegment ? (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="删除推进记录确认"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-soft bg-card p-5 shadow-2xl">
            <p className="text-sm font-semibold text-primary">
              删除推进记录「{deletingSegment.title}」？
            </p>
            <p className="mt-2 text-xs text-secondary">
              对应时间线事件、计时与关联 Karma 将按现有规则一并更新。
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingSegment(null)}
                className="rounded-xl px-3 py-2 text-xs text-secondary hover:bg-subtle"
              >
                取消
              </button>
              <button
                type="button"
                onClick={confirmDeleteSegment}
                className="rounded-xl bg-negative px-3.5 py-2 text-xs font-semibold text-white"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {deletingVision ? (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="删除愿景确认"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-soft bg-card p-5 shadow-2xl">
            <p className="text-sm font-semibold text-primary">
              删除愿景「{deletingVision.title}」？
            </p>
            <p className="mt-2 text-xs text-secondary">
              仅移除该愿景条目，之前已记录的推进事件、计时与 Karma 会保留。
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingVision(null)}
                className="rounded-xl px-3 py-2 text-xs text-secondary hover:bg-subtle"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteVision(deletingVision.id)
                  setDeletingVision(null)
                }}
                className="rounded-xl bg-negative px-3.5 py-2 text-xs font-semibold text-white"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
