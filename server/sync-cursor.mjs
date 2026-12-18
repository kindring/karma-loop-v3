/**
 * Lightweight Sync Cursor Service & LRU Summary Cache (KL-S01 Stage 1B)
 *
 * Rules: SYNC-CUR-001
 * - Read-only: NEVER mutates account_data or settles expired timers.
 * - On cache hit: reads ONLY `SELECT revision FROM account_data WHERE user_id = ?`
 *   (avoids reading or JSON.parsing account_data.payload).
 * - On cache miss / expiry / eviction: falls back to reading payload once to rebuild summary.
 *   Never treats a cache miss as "0 active timers".
 * - Distinguishes `activeTimersCount` (running/paused & not past autoEndAt) from
 *   `pendingAutoSettleCount` (autoEndAt <= nowMs & not paused, awaiting lazy settlement).
 * - ETag covers revision, dateKey, timezone, dayStartHour, custom habit dayStartHour boundaries,
 *   and timer state digest; NEVER includes continuously-ticking serverTime so 304 works reliably.
 */

import { ApiError, ErrorCode } from './api.mjs'
import { fingerprintText } from './data-diff.mjs'
import {
  DEFAULT_TIMEZONE,
  getDateKeyInTimeZone,
  isValidTimeZone,
  normalizeDayStartHour,
} from '../shared/habit-domain.mjs'

export const DEFAULT_CURSOR_CACHE_MAX_ENTRIES = 2000
export const DEFAULT_CURSOR_CACHE_IDLE_TTL_MS = 30 * 60 * 1000

export function extractCursorSummaryFromData(data) {
  const timers = Array.isArray(data?.timedActivities) ? data.timedActivities : []
  const activeTimers = []
  for (const t of timers) {
    if (!t || typeof t.id !== 'string' || !t.id || t.endedAt) continue
    activeTimers.push({
      id: t.id,
      pausedAt: typeof t.pausedAt === 'string' && t.pausedAt ? t.pausedAt : null,
      autoEndAt: typeof t.autoEndAt === 'string' && t.autoEndAt ? t.autoEndAt : null,
      startedAt: typeof t.startedAt === 'string' ? t.startedAt : '',
      pauseCount: Array.isArray(t.pauses) ? t.pauses.length : 0,
    })
  }
  activeTimers.sort((a, b) => a.id.localeCompare(b.id))

  const customHours = new Set()
  for (const plan of Array.isArray(data?.habitPlans) ? data.habitPlans : []) {
    for (const habit of Array.isArray(plan?.habits) ? plan.habits : []) {
      const h = normalizeDayStartHour(habit?.dayStartHour)
      if (h > 0) customHours.add(h)
    }
  }
  for (const habit of Array.isArray(data?.independentHabits) ? data.independentHabits : []) {
    const h = normalizeDayStartHour(habit?.dayStartHour)
    if (h > 0) customHours.add(h)
  }

  return {
    activeTimers,
    customDayStartHours: [...customHours].sort((a, b) => a - b),
  }
}

export function createSyncCursorService(
  db,
  {
    now = () => Date.now(),
    maxEntries = Number(process.env.KARMA_CURSOR_CACHE_MAX_ENTRIES) ||
      DEFAULT_CURSOR_CACHE_MAX_ENTRIES,
    idleTtlMs = Number(process.env.KARMA_CURSOR_CACHE_IDLE_TTL_MS) ||
      DEFAULT_CURSOR_CACHE_IDLE_TTL_MS,
  } = {},
) {
  const effectiveMaxEntries =
    Number.isSafeInteger(maxEntries) && maxEntries >= 1
      ? maxEntries
      : DEFAULT_CURSOR_CACHE_MAX_ENTRIES
  const effectiveIdleTtlMs =
    Number.isFinite(idleTtlMs) && idleTtlMs >= 1000
      ? idleTtlMs
      : DEFAULT_CURSOR_CACHE_IDLE_TTL_MS

  /** @type {Map<string, { revision: number, activeTimers: any[], customDayStartHours: number[], lastAccessedAt: number }>} */
  const cache = new Map()

  const selectRevisionStmt = db.prepare(
    'SELECT revision, sync_epoch FROM account_data WHERE user_id = ?',
  )
  const selectFullStmt = db.prepare(
    'SELECT revision, sync_epoch, payload FROM account_data WHERE user_id = ?',
  )

  let cacheHits = 0
  let cacheMisses = 0
  let cacheEvictions = 0
  let payloadParseCount = 0

  function setCacheEntry(userId, revision, syncEpoch, summary, nowMs) {
    try {
      if (cache.has(userId)) {
        cache.delete(userId)
      } else if (cache.size >= effectiveMaxEntries) {
        const oldestKey = cache.keys().next().value
        if (oldestKey !== undefined) {
          cache.delete(oldestKey)
          cacheEvictions += 1
        }
      }
      cache.set(userId, {
        revision,
        syncEpoch,
        activeTimers: summary.activeTimers,
        customDayStartHours: summary.customDayStartHours,
        lastAccessedAt: nowMs,
      })
    } catch {
      // Cache errors must never break cursor queries or business writes
    }
  }

  function updateFromData(userId, revision, data) {
    if (typeof userId !== 'string' || !userId || !Number.isSafeInteger(revision)) return
    try {
      const existing = cache.get(userId)
      const syncEpoch =
        existing?.syncEpoch ??
        Number(selectRevisionStmt.get(userId)?.sync_epoch ?? 1)
      const summary = extractCursorSummaryFromData(data)
      setCacheEntry(userId, revision, syncEpoch, summary, now())
    } catch {
      cache.delete(userId)
    }
  }

  function invalidate(userId) {
    if (typeof userId === 'string' && userId) {
      cache.delete(userId)
    }
  }

  function clear() {
    cache.clear()
  }

  function loadSummary(userId, expectedRevision, expectedEpoch, nowMs) {
    try {
      const existing = cache.get(userId)
      if (existing) {
        const expired = nowMs - existing.lastAccessedAt > effectiveIdleTtlMs
        if (
          !expired &&
          existing.revision === expectedRevision &&
          existing.syncEpoch === expectedEpoch
        ) {
          // Promote to MRU tail
          cache.delete(userId)
          existing.lastAccessedAt = nowMs
          cache.set(userId, existing)
          cacheHits += 1
          return existing
        }
        cache.delete(userId)
      }
    } catch {
      // Fall through to DB source of truth
    }

    cacheMisses += 1
    const fullRow = selectFullStmt.get(userId)
    if (!fullRow) return null
    const parsed = JSON.parse(fullRow.payload)
    payloadParseCount += 1
    const summary = extractCursorSummaryFromData(parsed)
    const syncEpoch = Number(fullRow.sync_epoch ?? 1)
    const entry = {
      revision: fullRow.revision,
      syncEpoch,
      activeTimers: summary.activeTimers,
      customDayStartHours: summary.customDayStartHours,
      lastAccessedAt: nowMs,
    }
    setCacheEntry(userId, fullRow.revision, syncEpoch, summary, nowMs)
    return entry
  }

  function parseDayStartHourParam(raw) {
    if (raw === undefined || raw === null || raw === '') return 0
    const parsed = Number(raw)
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 23) {
      throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'dayStartHour 须为 0–23 的整数')
    }
    return parsed
  }

  function parseTimezoneParam(raw, fallback = DEFAULT_TIMEZONE) {
    if (raw === undefined || raw === null || raw === '') return fallback
    if (typeof raw !== 'string' || !isValidTimeZone(raw.trim())) {
      throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'timezone 必须是合法的 IANA 时区')
    }
    return raw.trim()
  }

  function getCursor(userId, { timezone, defaultTimezone = DEFAULT_TIMEZONE, dayStartHour } = {}) {
    const nowMs = now()
    const nowDate = new Date(nowMs)
    const tz = parseTimezoneParam(timezone, defaultTimezone)
    const effectiveDayStartHour = parseDayStartHourParam(dayStartHour)

    const revRow = selectRevisionStmt.get(userId)
    if (!revRow) {
      throw new ApiError(404, ErrorCode.NOT_FOUND, '账号数据不存在')
    }

    const summary = loadSummary(
      userId,
      revRow.revision,
      Number(revRow.sync_epoch ?? 1),
      nowMs,
    )
    if (!summary) {
      throw new ApiError(404, ErrorCode.NOT_FOUND, '账号数据不存在')
    }

    const revision = summary.revision
    const syncEpoch = summary.syncEpoch
    let activeTimersCount = 0
    let pendingAutoSettleCount = 0
    let nextAutoEndMs = Infinity
    let nextAutoEndAt = null
    const stateTuples = []

    for (const t of summary.activeTimers) {
      const deadlineMs = t.autoEndAt ? Date.parse(t.autoEndAt) : NaN
      const isPendingAutoSettle =
        !t.pausedAt && Number.isFinite(deadlineMs) && deadlineMs <= nowMs
      if (isPendingAutoSettle) {
        pendingAutoSettleCount += 1
        stateTuples.push(`${t.id}:pending:${t.autoEndAt}`)
      } else {
        activeTimersCount += 1
        if (!t.pausedAt && Number.isFinite(deadlineMs) && deadlineMs < nextAutoEndMs) {
          nextAutoEndMs = deadlineMs
          nextAutoEndAt = t.autoEndAt
        }
        stateTuples.push(
          `${t.id}:${t.pausedAt ? `paused@${t.pausedAt}` : 'running'}:${t.autoEndAt ?? ''}:${t.pauseCount}`,
        )
      }
    }

    const timersStateHash = fingerprintText(
      `${activeTimersCount}|${pendingAutoSettleCount}|${stateTuples.join(';')}`,
    ).slice(0, 12)

    const dateKey = getDateKeyInTimeZone(nowDate, tz, effectiveDayStartHour)

    // Cover custom habit dayStartHour boundaries so ETag invalidates when any habit day rolls over
    const customDayParts = summary.customDayStartHours.map(
      (h) => `${h}=${getDateKeyInTimeZone(nowDate, tz, h)}`,
    )
    const boundaryDigest =
      customDayParts.length > 0
        ? `-${fingerprintText(customDayParts.join(',')).slice(0, 8)}`
        : ''
    const tzHash = fingerprintText(tz).slice(0, 6)

    // ETag deliberately excludes serverTime so unchanged state returns 304 Not Modified
    const etag = `W/"cur-e${syncEpoch}-r${revision}-d${dateKey}-h${effectiveDayStartHour}-tz${tzHash}${boundaryDigest}-t${timersStateHash}"`

    return {
      etag,
      payload: {
        revision,
        syncEpoch,
        dateKey,
        timezone: tz,
        dayStartHour: effectiveDayStartHour,
        activeTimersCount,
        pendingAutoSettleCount,
        nextAutoEndAt,
        timersStateHash,
      },
    }
  }

  function stats() {
    return {
      size: cache.size,
      maxEntries: effectiveMaxEntries,
      idleTtlMs: effectiveIdleTtlMs,
      cacheHits,
      cacheMisses,
      cacheEvictions,
      payloadParseCount,
    }
  }

  return {
    getCursor,
    updateFromData,
    invalidate,
    clear,
    stats,
  }
}
