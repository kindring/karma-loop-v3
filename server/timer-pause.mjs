/**
 * Shared Timer Pause Interval Normalization (KL-S01 / SYNC-PAUSE-001)
 *
 * Single source of truth used by both Node server (server/activity-domain.mjs)
 * and Web/App client (src/lib/mergeAccountData.ts).
 * Placed under server/ so NAS Staging bind-mount hot-reload serves it directly.
 */

export function normalizePauseIntervals(pauses, startedAtMs, effectiveEndMs) {
  if (
    !Array.isArray(pauses) ||
    !Number.isFinite(startedAtMs) ||
    !Number.isFinite(effectiveEndMs) ||
    effectiveEndMs <= startedAtMs
  ) {
    return []
  }

  const raw = []
  for (const p of pauses) {
    if (!p || typeof p !== 'object') continue
    const pStart = Date.parse(p.pausedAt ?? '')
    if (!Number.isFinite(pStart)) continue
    const hasResumed =
      p.resumedAt !== undefined && p.resumedAt !== null && p.resumedAt !== ''
    const pEnd = hasResumed ? Date.parse(p.resumedAt) : effectiveEndMs
    if (!Number.isFinite(pEnd)) continue
    const clampedStart = Math.max(startedAtMs, pStart)
    const clampedEnd = Math.min(effectiveEndMs, pEnd)
    if (clampedEnd <= clampedStart) continue
    raw.push([clampedStart, clampedEnd])
  }

  if (raw.length === 0) return []
  raw.sort((a, b) => a[0] - b[0] || a[1] - b[1])

  const merged = [raw[0]]
  for (let i = 1; i < raw.length; i++) {
    const prev = merged[merged.length - 1]
    const cur = raw[i]
    if (cur[0] <= prev[1]) {
      if (cur[1] > prev[1]) prev[1] = cur[1]
    } else {
      merged.push(cur)
    }
  }

  return merged.map(([startMs, endMs]) => ({
    startMs,
    endMs,
    pausedAt: new Date(startMs).toISOString(),
    resumedAt: new Date(endMs).toISOString(),
  }))
}
