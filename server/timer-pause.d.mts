export interface NormalizedPauseInterval {
  startMs: number
  endMs: number
  pausedAt: string
  resumedAt: string
}

export function normalizePauseIntervals(
  pauses: ReadonlyArray<{ pausedAt?: string; resumedAt?: string }> | undefined | null,
  startedAtMs: number,
  effectiveEndMs: number,
): NormalizedPauseInterval[]
