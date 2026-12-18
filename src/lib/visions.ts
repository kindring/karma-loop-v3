import type {
  EventRecord,
  TimedActivity,
  Vision,
  VisionHorizon,
  VisionStatus,
} from '../types/domain'
import { formatEventDuration, formatTimedActivityDetail } from './recordManagement'
import { resolveRecordDetailSelection, type RecordDetailSelection } from './recordDetail'

export const VISION_HORIZON_LABELS: Record<VisionHorizon, string> = {
  week: '本周',
  month: '本月',
  'long-term': '长期',
}

export const VISION_STATUS_LABELS: Record<VisionStatus, string> = {
  active: '推进中',
  backlog: '待安排',
  done: '已完成',
}

export function formatVisionCreatedTitle(title: string): string {
  const clean = title.trim()
  if (!clean) return '添加了愿景'
  return `添加了${clean}的愿景`
}

export function formatVisionProgressTitle(title: string): string {
  const clean = title.trim()
  if (!clean) return '推进'
  return clean.startsWith('推进') ? clean : `推进 ${clean}`
}

export function formatVisionCompletionTitle(title: string): string {
  const clean = title.trim()
  if (!clean) return '完成'
  return clean.startsWith('完成') ? clean : `完成 ${clean}`
}

const statusOrder: Record<VisionStatus, number> = {
  active: 0,
  backlog: 1,
  done: 2,
}

/**
 * LTV-006: Sort visions by status priority (active -> backlog -> done),
 * then updatedAt desc, createdAt desc, id asc.
 */
export function sortVisions(visions: readonly Vision[]): Vision[] {
  return [...visions].sort((a, b) => {
    const statusDiff = statusOrder[a.status] - statusOrder[b.status]
    if (statusDiff !== 0) return statusDiff
    const updatedDiff = b.updatedAt.localeCompare(a.updatedAt)
    if (updatedDiff !== 0) return updatedDiff
    const createdDiff = b.createdAt.localeCompare(a.createdAt)
    if (createdDiff !== 0) return createdDiff
    return a.id.localeCompare(b.id)
  })
}

export interface VisionFilterOptions {
  status?: 'all' | VisionStatus
  horizon?: 'all' | VisionHorizon
}

export function filterVisions(
  visions: readonly Vision[],
  options: VisionFilterOptions = {},
): Vision[] {
  const { status = 'all', horizon = 'all' } = options
  const matched = visions.filter((item) => {
    if (status !== 'all' && item.status !== status) return false
    if (horizon !== 'all' && item.horizon !== horizon) return false
    return true
  })
  return sortVisions(matched)
}

export interface VisionProgressSegment {
  id: string
  detailSelection: RecordDetailSelection
  occurredAt: string
  title: string
  note?: string
  durationLabel?: string
  durationMinutes: number
  isTimer: boolean
}

export interface VisionProgressLog {
  segments: VisionProgressSegment[]
  runningTimers: TimedActivity[]
  totalCount: number
  totalMinutes: number
}

/**
 * LTV-010: Derive real-time multi-segment progress history for a vision from
 * linked EventRecords and TimedActivities.
 */
export function buildVisionProgressLog(
  visionId: string,
  eventRecords: readonly EventRecord[],
  timedActivities: readonly TimedActivity[],
): VisionProgressLog {
  const runningTimers = timedActivities
    .filter((item) => item.visionId === visionId && !item.endedAt)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt) || a.id.localeCompare(b.id))

  const finishedTimerByEventId = new Map<string, TimedActivity>()
  const standaloneFinishedTimers: TimedActivity[] = []
  for (const timer of timedActivities) {
    if (!timer.endedAt) continue
    if (timer.eventRecordId) {
      finishedTimerByEventId.set(timer.eventRecordId, timer)
    } else if (timer.visionId === visionId) {
      standaloneFinishedTimers.push(timer)
    }
  }

  const segments: VisionProgressSegment[] = []

  for (const event of eventRecords) {
    const linkedTimer = finishedTimerByEventId.get(event.id)
    if (event.visionId !== visionId && linkedTimer?.visionId !== visionId) continue

    let durationLabel: string | undefined
    let durationMinutes = 0
    if (linkedTimer?.endedAt) {
      durationLabel = formatTimedActivityDetail(linkedTimer)
      durationMinutes = Math.max(
        0,
        Math.round(
          (new Date(linkedTimer.endedAt).getTime() -
            new Date(linkedTimer.startedAt).getTime()) /
            60_000,
        ),
      )
    } else if (event.startedAt) {
      durationLabel = formatEventDuration(event.startedAt, event.occurredAt)
      durationMinutes = Math.max(
        0,
        Math.round(
          (new Date(event.occurredAt).getTime() -
            new Date(event.startedAt).getTime()) /
            60_000,
        ),
      )
    }

    segments.push({
      id: event.id,
      detailSelection: resolveRecordDetailSelection(
        { kind: 'event', id: event.id },
        linkedTimer ? [linkedTimer] : [],
      ),
      occurredAt: event.occurredAt,
      title: event.title,
      ...(event.note?.trim() ? { note: event.note } : {}),
      ...(durationLabel ? { durationLabel } : {}),
      durationMinutes,
      isTimer: Boolean(linkedTimer?.endedAt),
    })
  }

  for (const timer of standaloneFinishedTimers) {
    const minutes = Math.max(
      0,
      Math.round(
        (new Date(timer.endedAt!).getTime() - new Date(timer.startedAt).getTime()) /
          60_000,
      ),
    )
    segments.push({
      id: timer.id,
      detailSelection: { kind: 'timer', id: timer.id },
      occurredAt: timer.endedAt!,
      title: timer.title,
      durationLabel: formatTimedActivityDetail(timer),
      durationMinutes: minutes,
      isTimer: true,
    })
  }

  segments.sort(
    (a, b) =>
      new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime() ||
      a.id.localeCompare(b.id),
  )

  return {
    segments,
    runningTimers,
    totalCount: segments.length,
    totalMinutes: segments.reduce((sum, item) => sum + item.durationMinutes, 0),
  }
}
