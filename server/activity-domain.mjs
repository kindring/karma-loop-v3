/**
 * Shared Activity Domain Pure Functions (KL-A02)
 *
 * Single source of truth for TimedActivity (habit & event timers + lazy auto-settlement),
 * EventRecord, Transaction (following "only legal amount required" & tag-based Karma),
 * and tag Karma calculation. Mirrors src/stores/usePrototypeStore.ts.
 */

import {
  calculateHabitStreak,
  DEFAULT_TIMEZONE,
  findHabitContext,
  getDateKeyInTimeZone,
  normalizeDayStartHour,
} from '../shared/habit-domain.mjs'
import { normalizePauseIntervals } from './timer-pause.mjs'

export { normalizePauseIntervals }

export function resolveTagSelection(allTags, rawTagIds) {
  const tagMap = new Map()
  for (const tag of Array.isArray(allTags) ? allTags : []) {
    if (tag?.id && !tag.archivedAt) {
      tagMap.set(tag.id, tag)
    }
  }
  const seen = new Set()
  const selectedTags = []
  let karmaPoints = 0
  for (const id of Array.isArray(rawTagIds) ? rawTagIds : []) {
    if (typeof id !== 'string' || seen.has(id)) continue
    const tag = tagMap.get(id)
    if (!tag) continue
    seen.add(id)
    selectedTags.push(tag)
    karmaPoints += Number(tag.karmaPoints) || 0
  }
  return {
    selectedTags,
    validTagIds: selectedTags.map((t) => t.id),
    karmaPoints,
  }
}

export function computeTimerPauseStats(timer, referenceMs = Date.now()) {
  const startMs = Date.parse(timer?.startedAt ?? '')
  const endMs = timer?.endedAt ? Date.parse(timer.endedAt) : referenceMs
  const totalElapsedSeconds =
    Number.isFinite(startMs) && Number.isFinite(endMs)
      ? Math.max(0, Math.round((endMs - startMs) / 1000))
      : 0

  const rawPauses = Array.isArray(timer?.pauses) ? [...timer.pauses] : []
  if (
    timer?.pausedAt &&
    !timer?.endedAt &&
    !rawPauses.some((p) => p && !p.resumedAt)
  ) {
    rawPauses.push({ pausedAt: timer.pausedAt })
  }

  const normalized = normalizePauseIntervals(rawPauses, startMs, endMs)
  let pausedMs = 0
  for (const interval of normalized) {
    pausedMs += interval.endMs - interval.startMs
  }
  const pausedSeconds = Math.max(0, Math.round(pausedMs / 1000))
  const activeSeconds = Math.max(0, totalElapsedSeconds - pausedSeconds)
  return {
    totalElapsedSeconds,
    pausedSeconds,
    activeSeconds,
    pauseCount: normalized.length,
    isPaused: Boolean(timer?.pausedAt && !timer?.endedAt),
  }
}

function sameNormalizedPauses(beforeTimer, afterTimer) {
  const startMs = Date.parse(beforeTimer?.startedAt ?? '')
  const endMs = Date.parse(beforeTimer?.endedAt ?? '')
  const beforeNorm = normalizePauseIntervals(beforeTimer?.pauses, startMs, endMs)
  const afterNorm = normalizePauseIntervals(afterTimer?.pauses, startMs, endMs)
  if (beforeNorm.length !== afterNorm.length) return false
  for (let i = 0; i < beforeNorm.length; i++) {
    if (
      beforeNorm[i].startMs !== afterNorm[i].startMs ||
      beforeNorm[i].endMs !== afterNorm[i].endMs
    ) {
      return false
    }
  }
  return true
}

/**
 * Unified server-side timer FSM & tombstone transition guard (SYNC-FSM-001).
 * Protects all normal business write paths (Actions API, PATCH /api/data/diff, PUT /api/data).
 * Preserves legitimate edits to non-lifecycle metadata (title, tagIds, visionId, note, etc.)
 * on already-ended timers while forbidding resurrection or mutation of authoritative settlement fields.
 */
export function validateTimerTransitions(
  beforeData,
  afterData,
  { deletedTimerIds = new Set() } = {},
) {
  const beforeTimers = Array.isArray(beforeData?.timedActivities)
    ? beforeData.timedActivities
    : []
  const afterTimers = Array.isArray(afterData?.timedActivities)
    ? afterData.timedActivities
    : []

  const beforeMap = new Map()
  for (const item of beforeTimers) {
    if (item && typeof item.id === 'string' && item.id) {
      beforeMap.set(item.id, item)
    }
  }
  const afterMap = new Map()
  for (const item of afterTimers) {
    if (item && typeof item.id === 'string' && item.id) {
      afterMap.set(item.id, item)
    }
  }

  const newlyDeletedTimerIds = []
  for (const id of beforeMap.keys()) {
    if (!afterMap.has(id)) {
      newlyDeletedTimerIds.push(id)
    }
  }

  for (const [id, after] of afterMap.entries()) {
    if (deletedTimerIds && deletedTimerIds.has(id)) {
      return {
        ok: false,
        status: 409,
        code: 40900,
        reason: 'timer_already_deleted',
        timerId: id,
        currentTimer: null,
        message: '该计时器已删除，禁止旧设备重新写入',
      }
    }

    const before = beforeMap.get(id)
    if (before?.endedAt) {
      if (!after.endedAt) {
        return {
          ok: false,
          status: 409,
          code: 40900,
          reason: 'timer_already_ended',
          timerId: id,
          currentTimer: before,
          message: '该计时器已结束，禁止恢复为运行或暂停状态',
        }
      }
      if (after.pausedAt) {
        return {
          ok: false,
          status: 409,
          code: 40900,
          reason: 'timer_ended_cannot_pause',
          timerId: id,
          currentTimer: before,
          message: '已结束的计时器不允许处于暂停状态',
        }
      }
      const immutableChanged =
        after.startedAt !== before.startedAt ||
        after.endedAt !== before.endedAt ||
        (after.endReason ?? null) !== (before.endReason ?? null) ||
        (after.rewardTiming ?? null) !== (before.rewardTiming ?? null) ||
        (after.rewardPoints ?? null) !== (before.rewardPoints ?? null) ||
        (after.checkInId ?? null) !== (before.checkInId ?? null) ||
        (after.eventRecordId ?? null) !== (before.eventRecordId ?? null) ||
        !sameNormalizedPauses(before, after)

      if (immutableChanged) {
        return {
          ok: false,
          status: 409,
          code: 40900,
          reason: 'timer_terminal_immutable',
          timerId: id,
          currentTimer: before,
          message: '已结束计时器的权威时长与结算信息不可被旧状态覆盖',
        }
      }
      continue
    }

    if (after.endedAt && after.pausedAt) {
      return {
        ok: false,
        status: 409,
        code: 40900,
        reason: 'timer_ended_cannot_pause',
        timerId: id,
        currentTimer: before ?? null,
        message: '已结束的计时器不允许处于暂停状态',
      }
    }
  }

  return { ok: true, newlyDeletedTimerIds }
}

export function finishTimerInData(data, timer, endedAtIso, endReason = 'manual') {
  if (!timer || timer.endedAt) {
    return { nextData: data, timer, createdCheckIn: null, createdEvent: null, karmaDelta: 0 }
  }
  // Close any open pause interval at endedAtIso and normalize into disjoint canonical intervals
  const rawPauses = Array.isArray(timer.pauses) ? [...timer.pauses] : []
  if (timer.pausedAt && !rawPauses.some((p) => p && !p.resumedAt)) {
    rawPauses.push({ pausedAt: timer.pausedAt })
  }
  const startMs = Date.parse(timer.startedAt ?? '')
  const endMs = Date.parse(endedAtIso ?? '')
  let nextPauses = undefined
  if (rawPauses.length > 0) {
    const normalized = normalizePauseIntervals(rawPauses, startMs, endMs)
    if (normalized.length > 0) {
      nextPauses = normalized.map((p) => ({
        pausedAt: p.pausedAt,
        resumedAt: p.resumedAt,
      }))
    }
  }
  const finished = {
    ...timer,
    endedAt: endedAtIso,
    endReason,
    ...(nextPauses ? { pauses: nextPauses } : {}),
  }
  delete finished.pausedAt
  let checkIns = Array.isArray(data.checkIns) ? data.checkIns : []
  let eventRecords = Array.isArray(data.eventRecords) ? data.eventRecords : []
  let karmaEntries = Array.isArray(data.karmaEntries) ? data.karmaEntries : []
  let createdCheckIn = null
  let createdEvent = null
  let karmaDelta = 0

  if (timer.habitId) {
    const checkInId = `timed-check-in-${timer.id}`
    finished.checkInId = checkInId
    if (!checkIns.some((item) => item?.id === checkInId)) {
      const pts =
        timer.rewardTiming === 'start' ? 0 : (Number(timer.rewardPoints) || 0)
      createdCheckIn = {
        id: checkInId,
        habitId: timer.habitId,
        occurredAt: endedAtIso,
        karmaPoints: pts,
        tagIds: Array.isArray(timer.tagIds) ? [...timer.tagIds] : [],
      }
      checkIns = [createdCheckIn, ...checkIns]
      karmaDelta += pts
    }
  } else {
    const eventRecordId = `timed-event-${timer.id}`
    finished.eventRecordId = eventRecordId
    if (!eventRecords.some((item) => item?.id === eventRecordId)) {
      createdEvent = {
        id: eventRecordId,
        title: timer.title,
        occurredAt: endedAtIso,
        tagIds: Array.isArray(timer.tagIds) ? [...timer.tagIds] : [],
        ...(timer.visionId ? { visionId: timer.visionId } : {}),
      }
      eventRecords = [createdEvent, ...eventRecords]
    }
    if (
      !karmaEntries.some(
        (item) =>
          item?.source?.type === 'event' &&
          item?.source?.recordId === eventRecordId,
      )
    ) {
      const tagSel = resolveTagSelection(data.tags, timer.tagIds)
      const entry = {
        id: `timed-karma-${timer.id}`,
        points: tagSel.karmaPoints,
        source: {
          type: 'event',
          recordId: eventRecordId,
          label: timer.title,
        },
        detail: `生活事件：${timer.title}`,
        occurredAt: endedAtIso,
      }
      karmaEntries = [entry, ...karmaEntries]
      karmaDelta += tagSel.karmaPoints
    }
  }

  const timedActivities = (
    Array.isArray(data.timedActivities) ? data.timedActivities : []
  ).map((item) => (item?.id === timer.id ? finished : item))

  return {
    nextData: {
      ...data,
      timedActivities,
      checkIns,
      eventRecords,
      karmaEntries,
    },
    timer: finished,
    createdCheckIn,
    createdEvent,
    karmaDelta,
  }
}

export function removeTimerInData(data, timer) {
  const existingTimers = Array.isArray(data.timedActivities)
    ? data.timedActivities
    : []
  const existingCheckIns = Array.isArray(data.checkIns) ? data.checkIns : []
  const existingEvents = Array.isArray(data.eventRecords)
    ? data.eventRecords
    : []
  const existingKarma = Array.isArray(data.karmaEntries)
    ? data.karmaEntries
    : []

  const removedCheckIn = timer.checkInId
    ? existingCheckIns.find((item) => item?.id === timer.checkInId) ?? null
    : null
  const removedKarmaEntries = existingKarma.filter(
    (item) =>
      (item?.source?.type === 'check-in' &&
        item?.source?.recordId === timer.id) ||
      (timer.eventRecordId &&
        item?.source?.type === 'event' &&
        item?.source?.recordId === timer.eventRecordId),
  )
  const removedKarmaPoints =
    (Number(removedCheckIn?.karmaPoints) || 0) +
    removedKarmaEntries.reduce(
      (sum, item) => sum + (Number(item?.points) || 0),
      0,
    )

  return {
    nextData: {
      ...data,
      timedActivities: existingTimers.filter((item) => item?.id !== timer.id),
      checkIns: timer.checkInId
        ? existingCheckIns.filter((item) => item?.id !== timer.checkInId)
        : existingCheckIns,
      eventRecords: timer.eventRecordId
        ? existingEvents.filter((item) => item?.id !== timer.eventRecordId)
        : existingEvents,
      karmaEntries: existingKarma.filter(
        (item) =>
          !(
            item?.source?.type === 'check-in' &&
            item?.source?.recordId === timer.id
          ) &&
          !(
            timer.eventRecordId &&
            item?.source?.type === 'event' &&
            item?.source?.recordId === timer.eventRecordId
          ),
      ),
    },
    removedKarmaPoints,
  }
}

/**
 * Lazy auto-settlement: settles any active timers whose autoEndAt <= nowMs.
 */
export function settleExpiredTimers(data, nowMs) {
  const timers = Array.isArray(data?.timedActivities) ? data.timedActivities : []
  let working = data
  const settledTimers = []
  for (const timer of timers) {
    // Paused timers do not auto-end until resumed
    if (!timer || timer.endedAt || timer.pausedAt || !timer.autoEndAt) continue
    const deadlineMs = Date.parse(timer.autoEndAt)
    if (!Number.isFinite(deadlineMs) || deadlineMs > nowMs) continue
    const res = finishTimerInData(working, timer, timer.autoEndAt, 'auto')
    working = res.nextData
    settledTimers.push(res.timer)
  }
  return {
    nextData: working,
    settledCount: settledTimers.length,
    settledTimers,
  }
}

export function applyPauseTimer(data, { timerId, nowDate }) {
  const nowMs = nowDate.getTime()
  const settled = settleExpiredTimers(data, nowMs)
  const working = settled.nextData
  const timers = Array.isArray(working.timedActivities) ? working.timedActivities : []
  const target = timers.find((item) => item?.id === timerId)
  if (!target) {
    return { ok: false, status: 404, code: 40400, message: '计时器不存在' }
  }
  if (target.endedAt) {
    return {
      ok: false,
      status: 409,
      code: 40900,
      reason: 'timer_already_ended',
      currentTimer: target,
      message: '该计时器已结束，无法暂停',
    }
  }
  if (target.pausedAt) {
    return {
      ok: false,
      status: 409,
      code: 40900,
      reason: 'timer_already_paused',
      currentTimer: target,
      message: '该计时器已处于暂停状态',
    }
  }
  const nowIso = nowDate.toISOString()
  const existingPauses = Array.isArray(target.pauses) ? target.pauses : []
  const updated = {
    ...target,
    pausedAt: nowIso,
    pauses: [...existingPauses, { pausedAt: nowIso }],
  }
  return {
    ok: true,
    timer: updated,
    nextData: {
      ...working,
      timedActivities: timers.map((item) => (item?.id === timerId ? updated : item)),
    },
  }
}

export function applyResumeTimer(data, { timerId, nowDate }) {
  const nowMs = nowDate.getTime()
  const settled = settleExpiredTimers(data, nowMs)
  const working = settled.nextData
  const timers = Array.isArray(working.timedActivities) ? working.timedActivities : []
  const target = timers.find((item) => item?.id === timerId)
  if (!target) {
    return { ok: false, status: 404, code: 40400, message: '计时器不存在' }
  }
  if (target.endedAt) {
    return {
      ok: false,
      status: 409,
      code: 40900,
      reason: 'timer_already_ended',
      currentTimer: target,
      message: '该计时器已结束，无法继续',
    }
  }
  if (!target.pausedAt) {
    return {
      ok: false,
      status: 409,
      code: 40900,
      reason: 'timer_not_paused',
      currentTimer: target,
      message: '该计时器未处于暂停状态',
    }
  }
  const nowIso = nowDate.toISOString()
  const pausedAtMs = Date.parse(target.pausedAt)
  const pauseDeltaMs = Number.isFinite(pausedAtMs) ? Math.max(0, nowMs - pausedAtMs) : 0

  const existingPauses = Array.isArray(target.pauses) ? target.pauses : []
  const nextPauses =
    existingPauses.length > 0
      ? existingPauses.map((p, idx) =>
          idx === existingPauses.length - 1 && !p.resumedAt
            ? { ...p, resumedAt: nowIso }
            : p,
        )
      : [{ pausedAt: target.pausedAt, resumedAt: nowIso }]

  let nextAutoEndAt = target.autoEndAt
  if (target.autoEndAt) {
    const oldEndMs = Date.parse(target.autoEndAt)
    if (Number.isFinite(oldEndMs)) {
      nextAutoEndAt = new Date(oldEndMs + pauseDeltaMs).toISOString()
    }
  }

  const updated = {
    ...target,
    ...(nextAutoEndAt ? { autoEndAt: nextAutoEndAt } : {}),
    pauses: nextPauses,
  }
  delete updated.pausedAt

  return {
    ok: true,
    timer: updated,
    resumedPauseSeconds: Math.round(pauseDeltaMs / 1000),
    nextData: {
      ...working,
      timedActivities: timers.map((item) => (item?.id === timerId ? updated : item)),
    },
  }
}

export function applyPostponeTimer(data, { timerId, minutes = 10, nowDate }) {
  const nowMs = nowDate.getTime()
  const settled = settleExpiredTimers(data, nowMs)
  const working = settled.nextData
  const timers = Array.isArray(working.timedActivities) ? working.timedActivities : []
  const target = timers.find((item) => item?.id === timerId)
  if (!target) {
    return { ok: false, status: 404, code: 40400, message: '计时器不存在' }
  }
  if (target.endedAt) {
    return {
      ok: false,
      status: 409,
      code: 40900,
      reason: 'timer_already_ended',
      currentTimer: target,
      message: '该计时器已结束，无法延后',
    }
  }
  if (target.pausedAt) {
    return {
      ok: false,
      status: 409,
      code: 40900,
      reason: 'timer_paused_cannot_postpone',
      currentTimer: target,
      message: '暂停中的计时器请先继续后再延后',
    }
  }
  const nextAutoEndAt = new Date(nowMs + minutes * 60_000).toISOString()
  const updated = { ...target, autoEndAt: nextAutoEndAt }
  return {
    ok: true,
    timer: updated,
    nextData: {
      ...working,
      timedActivities: timers.map((item) => (item?.id === timerId ? updated : item)),
    },
  }
}

export function applyStartHabitTimer(
  data,
  {
    habitId,
    timerId,
    nowDate,
    startedAtDate = nowDate,
    durationMinutes = null,
    autoEndAt = null,
    timeZone = DEFAULT_TIMEZONE,
  },
) {
  const nowMs = nowDate.getTime()
  const startDate = startedAtDate instanceof Date ? startedAtDate : nowDate
  const startMs = startDate.getTime()
  const settled = settleExpiredTimers(data, nowMs)
  const working = settled.nextData

  const ctx = findHabitContext(working, habitId)
  if (!ctx) {
    return { ok: false, status: 404, code: 40400, message: '习惯不存在' }
  }
  const { habit, effectiveSchedule } = ctx
  if (!habit.timed) {
    return {
      ok: false,
      status: 409,
      code: 40900,
      message: '非计时习惯不支持启动计时器',
    }
  }
  const existingTimers = Array.isArray(working.timedActivities)
    ? working.timedActivities
    : []
  const activeHabitTimer = existingTimers.find((t) => t?.habitId === habitId && !t.endedAt)
  if (activeHabitTimer) {
    return {
      ok: false,
      status: 409,
      code: 40900,
      reason: 'habit_timer_already_active',
      currentTimer: activeHabitTimer,
      message: '该习惯已有正在进行的计时器',
    }
  }

  // Timed habits allow multiple sessions per day (completion-days still counts unique days).
  const existingCheckIns = Array.isArray(working.checkIns) ? working.checkIns : []

  let deadlineMs
  if (autoEndAt) {
    deadlineMs = Date.parse(autoEndAt)
  } else {
    const mins =
      durationMinutes !== null && durationMinutes !== undefined
        ? durationMinutes
        : (Number(habit.expectedDurationMinutes) || 30)
    deadlineMs = startMs + mins * 60_000
  }
  if (!Number.isFinite(deadlineMs) || deadlineMs <= startMs) {
    return {
      ok: false,
      status: 400,
      code: 40000,
      message: '计时结束时间必须晚于开始时间',
    }
  }

  const streak = calculateHabitStreak(
    habit,
    existingCheckIns,
    startDate,
    effectiveSchedule,
    timeZone,
  )
  const startedAtIso = startDate.toISOString()
  const timer = {
    id: timerId,
    title: habit.name,
    habitId: habit.id,
    startedAt: startedAtIso,
    autoEndAt: new Date(deadlineMs).toISOString(),
    tagIds: Array.isArray(habit.tagIds) ? [...habit.tagIds] : [],
    rewardTiming: habit.rewardTiming ?? 'end',
    rewardPoints: streak.effectiveKarmaPoints,
  }

  const existingKarma = Array.isArray(working.karmaEntries)
    ? working.karmaEntries
    : []
  let karmaDelta = 0
  let nextKarmaEntries = existingKarma
  if (timer.rewardTiming === 'start') {
    karmaDelta = streak.effectiveKarmaPoints
    nextKarmaEntries = [
      {
        id: `timed-start-karma-${timer.id}`,
        points: streak.effectiveKarmaPoints,
        source: { type: 'check-in', recordId: timer.id, label: habit.name },
        detail: `计时习惯：${habit.name}`,
        occurredAt: startedAtIso,
      },
      ...existingKarma,
    ]
  }

  return {
    ok: true,
    timer,
    habit,
    streak,
    karmaDelta,
    settledCount: settled.settledCount,
    nextData: {
      ...working,
      timedActivities: [timer, ...existingTimers],
      karmaEntries: nextKarmaEntries,
    },
  }
}

export const DEFAULT_UNTITLED_TIMER_TITLE = '未命名计时'

export function applyStartEventTimer(
  data,
  {
    timerId,
    title,
    tagIds = [],
    durationMinutes = 30,
    autoEndAt = null,
    nowDate,
    startedAtDate = nowDate,
  },
) {
  const nowMs = nowDate.getTime()
  const startDate = startedAtDate instanceof Date ? startedAtDate : nowDate
  const startMs = startDate.getTime()
  const settled = settleExpiredTimers(data, nowMs)
  const working = settled.nextData

  const rawTitle = typeof title === 'string' ? title.trim() : ''
  if (rawTitle.length > 80) {
    return { ok: false, status: 400, code: 40000, message: '计时标题不能超过 80 个字符' }
  }
  const cleanTitle = rawTitle || DEFAULT_UNTITLED_TIMER_TITLE
  let autoEndAtIso = undefined
  if (autoEndAt) {
    const deadlineMs = Date.parse(autoEndAt)
    if (!Number.isFinite(deadlineMs) || deadlineMs <= startMs) {
      return { ok: false, status: 400, code: 40000, message: '计时结束时间必须晚于开始时间' }
    }
    autoEndAtIso = new Date(deadlineMs).toISOString()
  } else if (durationMinutes !== null && durationMinutes !== undefined) {
    const deadlineMs = startMs + durationMinutes * 60_000
    if (!Number.isFinite(deadlineMs) || deadlineMs <= startMs) {
      return { ok: false, status: 400, code: 40000, message: '计时时长无效' }
    }
    autoEndAtIso = new Date(deadlineMs).toISOString()
  }

  const tagSel = resolveTagSelection(working.tags, tagIds)
  const timer = {
    id: timerId,
    title: cleanTitle,
    startedAt: startDate.toISOString(),
    ...(autoEndAtIso ? { autoEndAt: autoEndAtIso } : {}),
    tagIds: tagSel.validTagIds,
  }
  const existingTimers = Array.isArray(working.timedActivities)
    ? working.timedActivities
    : []

  return {
    ok: true,
    timer,
    settledCount: settled.settledCount,
    nextData: {
      ...working,
      timedActivities: [timer, ...existingTimers],
    },
  }
}

export function applyFinishTimer(data, { timerId, title = null, nowDate }) {
  const nowMs = nowDate.getTime()
  const timers = Array.isArray(data?.timedActivities) ? data.timedActivities : []
  const target = timers.find((item) => item?.id === timerId)
  if (!target) {
    return { ok: false, status: 404, code: 40400, message: '计时器不存在' }
  }
  if (target.endedAt) {
    return {
      ok: false,
      status: 409,
      code: 40900,
      reason: 'timer_already_ended',
      currentTimer: target,
      message: '该计时器已结束',
    }
  }

  let effectiveTarget = target
  if (!target.habitId && typeof title === 'string' && title.trim()) {
    const cleanTitle = title.trim()
    if (cleanTitle.length > 80) {
      return { ok: false, status: 400, code: 40000, message: '计时标题不能超过 80 个字符' }
    }
    effectiveTarget = { ...target, title: cleanTitle }
  }

  const deadlineMs = effectiveTarget.autoEndAt ? Date.parse(effectiveTarget.autoEndAt) : NaN
  const isAuto = !effectiveTarget.pausedAt && Number.isFinite(deadlineMs) && nowMs >= deadlineMs
  const endedAtIso = isAuto ? effectiveTarget.autoEndAt : nowDate.toISOString()
  const endReason = isAuto ? 'auto' : 'manual'

  const finished = finishTimerInData(data, effectiveTarget, endedAtIso, endReason)
  // Also settle any other expired timers in the same snapshot
  const settledOthers = settleExpiredTimers(finished.nextData, nowMs)
  return {
    ok: true,
    timer: finished.timer,
    createdCheckIn: finished.createdCheckIn,
    createdEvent: finished.createdEvent,
    karmaDelta: finished.karmaDelta,
    nextData: settledOthers.nextData,
  }
}

export function applyCancelTimer(data, { timerId, nowDate }) {
  const nowMs = nowDate.getTime()
  const timers = Array.isArray(data?.timedActivities) ? data.timedActivities : []
  const target = timers.find((item) => item?.id === timerId)
  if (!target) {
    return { ok: false, status: 404, code: 40400, message: '计时器不存在' }
  }
  if (target.endedAt) {
    return {
      ok: false,
      status: 409,
      code: 40900,
      reason: 'timer_already_ended',
      currentTimer: target,
      message: '该计时器已结束，无法取消',
    }
  }

  // Mirror usePrototypeStore.ts: if already past autoEndAt (and not paused), settle as auto-finished
  const deadlineMs = target.autoEndAt ? Date.parse(target.autoEndAt) : NaN
  if (!target.pausedAt && Number.isFinite(deadlineMs) && deadlineMs <= nowMs) {
    const finished = finishTimerInData(data, target, target.autoEndAt, 'auto')
    const settledOthers = settleExpiredTimers(finished.nextData, nowMs)
    return {
      ok: true,
      outcome: 'auto-finished',
      timer: finished.timer,
      createdCheckIn: finished.createdCheckIn,
      createdEvent: finished.createdEvent,
      karmaDelta: finished.karmaDelta,
      nextData: settledOthers.nextData,
    }
  }

  const removed = removeTimerInData(data, target)
  const settledOthers = settleExpiredTimers(removed.nextData, nowMs)
  return {
    ok: true,
    outcome: 'canceled',
    canceledTimerId: target.id,
    timer: target,
    karmaDelta: -removed.removedKarmaPoints,
    nextData: settledOthers.nextData,
  }
}

export function applyCreateEvent(
  data,
  { eventId, karmaEntryId, title, occurredAtIso, startedAtIso, note, tagIds = [] },
) {
  const cleanTitle = typeof title === 'string' ? title.trim() : ''
  if (!cleanTitle || cleanTitle.length > 80) {
    return { ok: false, status: 400, code: 40000, message: '事件标题需为 1–80 个字符' }
  }
  if (startedAtIso) {
    const sMs = Date.parse(startedAtIso)
    const eMs = Date.parse(occurredAtIso)
    if (!Number.isFinite(sMs) || sMs > eMs) {
      return { ok: false, status: 400, code: 40000, message: '开始时间不能晚于发生时间' }
    }
  }
  const tagSel = resolveTagSelection(data?.tags, tagIds)
  const cleanNote = typeof note === 'string' && note.trim() ? note.trim().slice(0, 200) : undefined
  const eventRecord = {
    id: eventId,
    title: cleanTitle,
    occurredAt: occurredAtIso,
    ...(startedAtIso ? { startedAt: startedAtIso } : {}),
    ...(cleanNote ? { note: cleanNote } : {}),
    tagIds: tagSel.validTagIds,
  }
  const karmaEntry = {
    id: karmaEntryId,
    points: tagSel.karmaPoints,
    source: { type: 'event', recordId: eventId, label: cleanTitle },
    detail: `生活事件：${cleanTitle}`,
    occurredAt: occurredAtIso,
  }
  const existingEvents = Array.isArray(data?.eventRecords) ? data.eventRecords : []
  const existingKarma = Array.isArray(data?.karmaEntries) ? data.karmaEntries : []

  return {
    ok: true,
    eventRecord,
    karmaDelta: tagSel.karmaPoints,
    nextData: {
      ...data,
      eventRecords: [eventRecord, ...existingEvents],
      karmaEntries: [karmaEntry, ...existingKarma],
    },
  }
}

export function applyDeleteEvent(data, eventId) {
  const existingEvents = Array.isArray(data?.eventRecords) ? data.eventRecords : []
  const target = existingEvents.find((item) => item?.id === eventId)
  if (!target) {
    return { ok: false, status: 404, code: 40400, message: '事件记录不存在' }
  }
  const existingTimers = Array.isArray(data?.timedActivities) ? data.timedActivities : []
  const linkedTimer = existingTimers.find((item) => item?.eventRecordId === eventId)
  let working = data
  let removedKarmaPoints = 0
  if (linkedTimer) {
    const res = removeTimerInData(working, linkedTimer)
    working = res.nextData
    removedKarmaPoints += res.removedKarmaPoints
  }
  const remainingEvents = (Array.isArray(working.eventRecords) ? working.eventRecords : []).filter(
    (item) => item?.id !== eventId,
  )
  const existingKarma = Array.isArray(working.karmaEntries) ? working.karmaEntries : []
  const extraKarma = existingKarma.filter(
    (entry) => entry?.source?.type === 'event' && entry?.source?.recordId === eventId,
  )
  removedKarmaPoints += extraKarma.reduce((s, item) => s + (Number(item?.points) || 0), 0)
  const remainingKarma = existingKarma.filter(
    (entry) => !(entry?.source?.type === 'event' && entry?.source?.recordId === eventId),
  )

  return {
    ok: true,
    deletedEvent: target,
    removedKarmaPoints,
    nextData: {
      ...working,
      eventRecords: remainingEvents,
      karmaEntries: remainingKarma,
    },
  }
}

export function applyCreateTransaction(
  data,
  {
    transactionId,
    karmaEntryId,
    amount,
    category,
    subcategory,
    occurredAtIso,
    note,
    tagIds = [],
  },
) {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
    return { ok: false, status: 400, code: 40000, message: '金额须为大于 0 的合法数字' }
  }
  const normalizedAmount = Math.round(amount * 100) / 100
  const cleanCategory =
    typeof category === 'string' && category.trim() ? category.trim().slice(0, 40) : '未分类'
  const cleanSubcategory =
    typeof subcategory === 'string' && subcategory.trim()
      ? subcategory.trim().slice(0, 40)
      : undefined
  const cleanNote = typeof note === 'string' && note.trim() ? note.trim().slice(0, 200) : undefined
  const tagSel = resolveTagSelection(data?.tags, tagIds)
  const baseKarma = Math.max(0, Math.floor(Number(data?.transactionBaseKarma) || 0))
  const totalPoints = tagSel.karmaPoints + baseKarma

  const transaction = {
    id: transactionId,
    type: 'expense',
    amount: normalizedAmount,
    currency: 'CNY',
    category: cleanCategory,
    ...(cleanSubcategory ? { subcategory: cleanSubcategory } : {}),
    categoryPaths: [
      {
        category: cleanCategory,
        ...(cleanSubcategory ? { subcategory: cleanSubcategory } : {}),
      },
    ],
    occurredAt: occurredAtIso,
    ...(cleanNote ? { note: cleanNote } : {}),
    tagIds: tagSel.validTagIds,
  }
  const karmaEntry = {
    id: karmaEntryId,
    points: totalPoints,
    source: { type: 'transaction', recordId: transactionId, label: cleanCategory },
    detail: `快捷记账：${cleanCategory}`,
    occurredAt: occurredAtIso,
  }
  const existingTx = Array.isArray(data?.transactions) ? data.transactions : []
  const existingKarma = Array.isArray(data?.karmaEntries) ? data.karmaEntries : []

  return {
    ok: true,
    transaction,
    karmaDelta: totalPoints,
    nextData: {
      ...data,
      transactions: [transaction, ...existingTx],
      karmaEntries: [karmaEntry, ...existingKarma],
    },
  }
}

export function applyDeleteTransaction(data, transactionId) {
  const existingTx = Array.isArray(data?.transactions) ? data.transactions : []
  const target = existingTx.find((item) => item?.id === transactionId)
  if (!target) {
    return { ok: false, status: 404, code: 40400, message: '记账记录不存在' }
  }
  const existingKarma = Array.isArray(data?.karmaEntries) ? data.karmaEntries : []
  const removedEntries = existingKarma.filter(
    (entry) =>
      entry?.source?.type === 'transaction' && entry?.source?.recordId === transactionId,
  )
  const removedKarmaPoints = removedEntries.reduce(
    (s, item) => s + (Number(item?.points) || 0),
    0,
  )
  return {
    ok: true,
    deletedTransaction: target,
    removedKarmaPoints,
    nextData: {
      ...data,
      transactions: existingTx.filter((item) => item?.id !== transactionId),
      karmaEntries: existingKarma.filter(
        (entry) =>
          !(
            entry?.source?.type === 'transaction' &&
            entry?.source?.recordId === transactionId
          ),
      ),
    },
  }
}
