const STORAGE_KEY = 'karma_loop_last_timer_minutes_v1'

export type SavedTimerDuration = number | 'manual'

export interface TimerDurationSuggestion {
  minutes: number
  isLast: boolean
}

function readAll(): Record<string, SavedTimerDuration> {
  if (typeof window === 'undefined' || !window.localStorage) return {}
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const result: Record<string, SavedTimerDuration> = {}
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (value === 'manual') {
        result[key] = 'manual'
      } else if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) {
        result[key] = value
      }
    }
    return result
  } catch {
    return {}
  }
}

export function readLastTimerDuration(scopeKey: string): SavedTimerDuration | null {
  return readAll()[scopeKey] ?? null
}

export function saveLastTimerDuration(
  scopeKey: string,
  value: SavedTimerDuration,
): void {
  if (typeof window === 'undefined' || !window.localStorage) return
  if (value !== 'manual' && (!Number.isSafeInteger(value) || value <= 0)) return
  try {
    const next = { ...readAll(), [scopeKey]: value }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    /* Non-fatal if storage is unavailable. */
  }
}

export function formatTimerMinutesShort(minutes: number): string {
  return minutes === 60 ? '1 小时' : `${minutes} 分钟`
}

export function buildTimerDurationSuggestions(
  defaults: readonly number[],
  lastMinutes: number | null,
): TimerDurationSuggestion[] {
  const seen = new Set<number>()
  const list: TimerDurationSuggestion[] = []
  if (lastMinutes !== null && Number.isSafeInteger(lastMinutes) && lastMinutes > 0) {
    seen.add(lastMinutes)
    list.push({ minutes: lastMinutes, isLast: true })
  }
  for (const minutes of defaults) {
    if (!Number.isSafeInteger(minutes) || minutes <= 0 || seen.has(minutes)) continue
    seen.add(minutes)
    list.push({ minutes, isLast: false })
  }
  return list
}
