/**
 * In-process Sync Bus (KL-S01 Stage 1B)
 *
 * Pure invalidation event bus bucketed by userId.
 * - Business services ONLY call publish() AFTER a SQLite transaction has committed.
 * - Publish failures are isolated per subscriber and NEVER fail an already-committed transaction.
 * - Minimal wire event contains only { revision, changedDomains } (never userId or sensitive data).
 * - Exposes subscribeAll() so a future MQTT Adapter can subscribe without coupling business services.
 */

const COLLECTION_TO_DOMAIN = Object.freeze({
  habitPlans: 'habit',
  independentHabits: 'habit',
  checkIns: 'habit',
  timedActivities: 'timer',
  eventRecords: 'event',
  transactions: 'transaction',
  visions: 'vision',
  karmaEntries: 'karma',
  tags: 'tag',
  wishes: 'shop',
  floristryUnlocks: 'shop',
})

const FIELD_TO_DOMAIN = Object.freeze({
  weeklyReflections: 'habit',
  bouquet: 'shop',
  themeId: 'settings',
  activePlanId: 'settings',
  customSubcategories: 'settings',
  customCategories: 'settings',
  shortcutRules: 'settings',
  categoryAllocationDefaults: 'settings',
  transactionBaseKarma: 'settings',
  tagGroups: 'settings',
  expenseCategories: 'settings',
})

export function normalizeChangedDomains(domains) {
  if (!Array.isArray(domains) || domains.length === 0) return ['all']
  const out = []
  const seen = new Set()
  for (const d of domains) {
    if (typeof d !== 'string') continue
    const clean = d.trim()
    if (!clean || seen.has(clean)) continue
    seen.add(clean)
    out.push(clean)
  }
  return out.length > 0 ? out : ['all']
}

export function inferChangedDomainsFromPatch(patch) {
  if (!patch || typeof patch !== 'object') return ['all']
  const domains = new Set()
  if (patch.collections && typeof patch.collections === 'object') {
    for (const [col, delta] of Object.entries(patch.collections)) {
      if (!delta) continue
      const hasChanges =
        (Array.isArray(delta.upserts) && delta.upserts.length > 0) ||
        (Array.isArray(delta.deletes) && delta.deletes.length > 0)
      if (!hasChanges) continue
      const mapped = COLLECTION_TO_DOMAIN[col]
      domains.add(mapped ?? col)
    }
  }
  if (patch.fields && typeof patch.fields === 'object') {
    for (const field of Object.keys(patch.fields)) {
      const mapped = FIELD_TO_DOMAIN[field]
      domains.add(mapped ?? 'settings')
    }
  }
  return domains.size > 0 ? [...domains] : ['all']
}

export function createSyncBus({ onError } = {}) {
  /** @type {Map<string, Set<(event: { revision: number, changedDomains: string[] }) => void>>} */
  const userBuckets = new Map()
  /** @type {Set<(envelope: { userId: string, event: { revision: number, changedDomains: string[] } }) => void>} */
  const globalSubscribers = new Set()

  let publishedCount = 0
  let subscriberErrors = 0

  function safeInvoke(fn, arg) {
    try {
      fn(arg)
    } catch (error) {
      subscriberErrors += 1
      if (typeof onError === 'function') {
        try {
          onError(error)
        } catch {
          // Never allow error reporter to propagate into business callers
        }
      }
    }
  }

  function subscribe(userId, listener) {
    if (typeof userId !== 'string' || !userId || typeof listener !== 'function') {
      return () => {}
    }
    let bucket = userBuckets.get(userId)
    if (!bucket) {
      bucket = new Set()
      userBuckets.set(userId, bucket)
    }
    bucket.add(listener)
    return () => {
      const current = userBuckets.get(userId)
      if (!current) return
      current.delete(listener)
      if (current.size === 0) {
        userBuckets.delete(userId)
      }
    }
  }

  /**
   * Adapter hook (e.g. future MQTT Adapter). Receives internal userId for topic routing
   * alongside the sanitized wire event { revision, changedDomains }.
   */
  function subscribeAll(listener) {
    if (typeof listener !== 'function') return () => {}
    globalSubscribers.add(listener)
    return () => {
      globalSubscribers.delete(listener)
    }
  }

  /**
   * Publish an invalidation event AFTER transaction COMMIT.
   * Never throws.
   */
  function publish(userId, { revision, changedDomains = ['all'] } = {}) {
    if (typeof userId !== 'string' || !userId) return
    if (!Number.isSafeInteger(revision) || revision < 0) return
    const event = Object.freeze({
      revision,
      changedDomains: Object.freeze(normalizeChangedDomains(changedDomains)),
    })
    publishedCount += 1

    const bucket = userBuckets.get(userId)
    if (bucket && bucket.size > 0) {
      for (const listener of [...bucket]) {
        safeInvoke(listener, event)
      }
    }
    if (globalSubscribers.size > 0) {
      const envelope = Object.freeze({ userId, event })
      for (const listener of [...globalSubscribers]) {
        safeInvoke(listener, envelope)
      }
    }
  }

  function clear() {
    userBuckets.clear()
    globalSubscribers.clear()
  }

  function stats() {
    let totalUserSubscribers = 0
    for (const bucket of userBuckets.values()) {
      totalUserSubscribers += bucket.size
    }
    return {
      publishedCount,
      subscriberErrors,
      activeUserBuckets: userBuckets.size,
      totalUserSubscribers,
      globalSubscribers: globalSubscribers.size,
    }
  }

  return {
    subscribe,
    subscribeAll,
    publish,
    clear,
    stats,
  }
}
