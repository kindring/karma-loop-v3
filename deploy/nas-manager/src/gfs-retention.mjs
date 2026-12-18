export const DEFAULT_RETENTION_POLICY = Object.freeze({
  hourly: 24,
  daily: 14,
  weekly: 8,
  monthly: 12,
})

function pad2(value) {
  return String(value).padStart(2, '0')
}

function isoWeekKey(date) {
  const utc = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  )
  const dayNum = utc.getUTCDay() || 7
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1))
  const weekNo = Math.ceil(((utc - yearStart) / 86_400_000 + 1) / 7)
  return `${utc.getUTCFullYear()}-W${pad2(weekNo)}`
}

function bucketKeysFor(isoTimestamp) {
  const date = new Date(isoTimestamp)
  if (Number.isNaN(date.getTime())) {
    return null
  }
  const y = date.getUTCFullYear()
  const m = pad2(date.getUTCMonth() + 1)
  const d = pad2(date.getUTCDate())
  const h = pad2(date.getUTCHours())
  return {
    hourly: `${y}-${m}-${d}T${h}`,
    daily: `${y}-${m}-${d}`,
    weekly: isoWeekKey(date),
    monthly: `${y}-${m}`,
  }
}

export function normalizeRetentionPolicy(input = {}) {
  const clamp = (value, fallback) => {
    const num = Number(value)
    return Number.isSafeInteger(num) && num >= 1 && num <= 3650 ? num : fallback
  }
  return {
    hourly: clamp(input.hourly, DEFAULT_RETENTION_POLICY.hourly),
    daily: clamp(input.daily, DEFAULT_RETENTION_POLICY.daily),
    weekly: clamp(input.weekly, DEFAULT_RETENTION_POLICY.weekly),
    monthly: clamp(input.monthly, DEFAULT_RETENTION_POLICY.monthly),
  }
}

/**
 * Pure GFS (hourly/daily/weekly/monthly) retention selector.
 * Invariants:
 *  - Archives with `protected === true` (pre-upgrade or manually locked) are NEVER pruned.
 *  - The single newest archive is NEVER pruned.
 */
export function selectArchivesToPrune(archives, policyInput = {}) {
  const policy = normalizeRetentionPolicy(policyInput)
  const sorted = [...archives].sort(
    (a, b) => Date.parse(b.archivedAt) - Date.parse(a.archivedAt),
  )

  const keepIds = new Set()
  const tiersById = new Map()
  const addTier = (id, tier) => {
    keepIds.add(id)
    const list = tiersById.get(id) ?? []
    if (!list.includes(tier)) list.push(tier)
    tiersById.set(id, list)
  }

  if (sorted.length > 0) {
    addTier(sorted[0].id, 'latest')
  }

  const seenHourly = new Set()
  const seenDaily = new Set()
  const seenWeekly = new Set()
  const seenMonthly = new Set()

  for (const item of sorted) {
    if (item.protected) {
      addTier(item.id, 'protected')
      continue
    }
    const keys = bucketKeysFor(item.archivedAt)
    if (!keys) {
      addTier(item.id, 'unparseable-keep')
      continue
    }
    if (seenHourly.size < policy.hourly && !seenHourly.has(keys.hourly)) {
      seenHourly.add(keys.hourly)
      addTier(item.id, 'hourly')
    }
    if (seenDaily.size < policy.daily && !seenDaily.has(keys.daily)) {
      seenDaily.add(keys.daily)
      addTier(item.id, 'daily')
    }
    if (seenWeekly.size < policy.weekly && !seenWeekly.has(keys.weekly)) {
      seenWeekly.add(keys.weekly)
      addTier(item.id, 'weekly')
    }
    if (seenMonthly.size < policy.monthly && !seenMonthly.has(keys.monthly)) {
      seenMonthly.add(keys.monthly)
      addTier(item.id, 'monthly')
    }
  }

  const prune = sorted.filter((item) => !item.protected && !keepIds.has(item.id))
  return {
    keepIds,
    tiersById,
    prune,
  }
}
