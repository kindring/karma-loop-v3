import { isToday } from './date'
import type { CheckIn, KarmaEntry } from '../types/domain'

export interface KarmaCalculationResult {
  karmaTotal: number
  todayKarma: number
  todayRecordsCount: number
}

/**
 * KC-001 ~ KC-004: Pure function for calculating Karma total, today's Karma, and records count
 */
export function calculateKarmaSummary(
  checkIns: CheckIn[],
  baseKarmaTotal: number = 0,
  baseTodayKarma: number = 0,
  now: Date = new Date(),
  karmaEntries: KarmaEntry[] = [],
): KarmaCalculationResult {
  // KC-002: Total Karma sum
  const runtimeTotal = checkIns.reduce(
    (acc, c) => acc + (c.karmaPoints ?? 0),
    0,
  )

  // KC-001, KC-003: Today's Karma sum
  const todayCheckIns = checkIns.filter((c) => isToday(c.occurredAt, now))
  const runtimeToday = todayCheckIns.reduce(
    (acc, c) => acc + (c.karmaPoints ?? 0),
    0,
  )
  const entryTotal = karmaEntries.reduce(
    (total, entry) => total + (entry.points ?? 0),
    0,
  )
  const todayEntries = karmaEntries.filter((entry) =>
    isToday(entry.occurredAt, now),
  )
  const todayEntryKarma = todayEntries.reduce(
    (total, entry) => total + (entry.points ?? 0),
    0,
  )

  return {
    karmaTotal: baseKarmaTotal + runtimeTotal + entryTotal,
    todayKarma: baseTodayKarma + runtimeToday + todayEntryKarma,
    todayRecordsCount:
      todayCheckIns.length +
      todayEntries.filter((entry) => entry.source.type !== 'shop').length,
  }
}
