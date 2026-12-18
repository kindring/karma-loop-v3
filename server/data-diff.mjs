export const PAGED_COLLECTIONS = [
  'transactions',
  'eventRecords',
  'checkIns',
  'timedActivities',
  'karmaEntries',
]

export const ID_COLLECTIONS = [
  'habitPlans',
  'independentHabits',
  'tags',
  'wishes',
  'visions',
  ...PAGED_COLLECTIONS,
]

export const ASSET_COLLECTIONS = ['floristryUnlocks']

export const SCALAR_FIELDS = [
  'themeId',
  'activePlanId',
  'customSubcategories',
  'customCategories',
  'shortcutRules',
  'categoryAllocationDefaults',
  'bouquet',
  'weeklyReflections',
  'transactionBaseKarma',
  'tagGroups',
  'expenseCategories',
]

export function stableStringify(value) {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value)
      .filter(([, entryValue]) => entryValue !== undefined)
      .sort(([left], [right]) => left.localeCompare(right))
    return `{${entries
      .map(
        ([key, entryValue]) =>
          `${JSON.stringify(key)}:${stableStringify(entryValue)}`,
      )
      .join(',')}}`
  }
  return JSON.stringify(value)
}

const FNV_PRIME_64 = 0x100000001b3n
const MASK_64 = 0xffffffffffffffffn

/**
 * Deterministic 128-bit synchronous fingerprint (works identically in Node,
 * HTTPS Web, HTTP LAN Staging, and Capacitor WebView without crypto.subtle).
 */
export function fingerprintText(text) {
  const bytes = new TextEncoder().encode(String(text))
  let h1 = 0xcbf29ce484222325n
  let h2 = 0x84222325cbf29ce4n
  for (let i = 0; i < bytes.length; i++) {
    const b = BigInt(bytes[i])
    h1 ^= b
    h1 = (h1 * FNV_PRIME_64) & MASK_64
    h2 ^= b + BigInt((i * 31) & 0xff)
    h2 = ((h2 * 0x9e3779b185ebca87n) ^ (h2 >> 29n)) & MASK_64
  }
  return (
    h1.toString(16).padStart(16, '0') + h2.toString(16).padStart(16, '0')
  )
}

function itemKeyFor(collectionName, item) {
  if (!item || typeof item !== 'object') return null
  if (collectionName === 'floristryUnlocks') {
    return typeof item.assetId === 'string' && item.assetId
      ? item.assetId
      : null
  }
  return typeof item.id === 'string' && item.id ? item.id : null
}

function hashCollection(collectionName, items) {
  const list = Array.isArray(items) ? items : []
  const keyed = list
    .map((item, idx) => [
      itemKeyFor(collectionName, item) ?? `__idx_${idx}`,
      stableStringify(item),
    ])
    .sort(([a], [b]) => a.localeCompare(b))
  return fingerprintText(
    keyed.map(([k, v]) => `${k}=${v}`).join('\n'),
  )
}

export function computeDataSummary(data) {
  const checkIns = Array.isArray(data?.checkIns) ? data.checkIns : []
  const karmaEntries = Array.isArray(data?.karmaEntries)
    ? data.karmaEntries
    : []
  const karmaBalance =
    checkIns.reduce((sum, item) => sum + (Number(item?.karmaPoints) || 0), 0) +
    karmaEntries.reduce((sum, item) => sum + (Number(item?.points) || 0), 0)

  return {
    karmaBalance,
    counts: {
      transactions: Array.isArray(data?.transactions)
        ? data.transactions.length
        : 0,
      eventRecords: Array.isArray(data?.eventRecords)
        ? data.eventRecords.length
        : 0,
      checkIns: checkIns.length,
      timedActivities: Array.isArray(data?.timedActivities)
        ? data.timedActivities.length
        : 0,
      karmaEntries: karmaEntries.length,
    },
  }
}

export function computeDataDigests(data) {
  const collections = {}
  for (const name of [...ID_COLLECTIONS, ...ASSET_COLLECTIONS]) {
    collections[name] = hashCollection(name, data?.[name])
  }
  const metaObj = {}
  for (const field of SCALAR_FIELDS) {
    if (data && data[field] !== undefined) {
      metaObj[field] = data[field]
    }
  }
  collections.meta = fingerprintText(stableStringify(metaObj))
  const overall = fingerprintText(stableStringify(collections))
  return { overall, collections }
}

export function computeDataPatch(before, after) {
  const collections = {}
  for (const name of [...ID_COLLECTIONS, ...ASSET_COLLECTIONS]) {
    const prevList = Array.isArray(before?.[name]) ? before[name] : []
    const nextList = Array.isArray(after?.[name]) ? after[name] : []
    const prevMap = new Map()
    for (const item of prevList) {
      const k = itemKeyFor(name, item)
      if (k) prevMap.set(k, stableStringify(item))
    }
    const nextMap = new Map()
    const upserts = []
    for (const item of nextList) {
      const k = itemKeyFor(name, item)
      if (!k) continue
      const serialized = stableStringify(item)
      nextMap.set(k, serialized)
      if (prevMap.get(k) !== serialized) {
        upserts.push(item)
      }
    }
    const deletes = []
    for (const k of prevMap.keys()) {
      if (!nextMap.has(k)) deletes.push(k)
    }
    if (upserts.length > 0 || deletes.length > 0) {
      collections[name] = { upserts, deletes }
    }
  }

  const fields = {}
  for (const field of SCALAR_FIELDS) {
    const prevVal = before?.[field]
    const nextVal = after?.[field]
    if (stableStringify(prevVal) !== stableStringify(nextVal)) {
      fields[field] = nextVal === undefined ? null : nextVal
    }
  }

  return { collections, fields }
}

export function isEmptyDataPatch(patch) {
  if (!patch || typeof patch !== 'object') return true
  const colKeys = Object.keys(patch.collections ?? {})
  const fieldKeys = Object.keys(patch.fields ?? {})
  return colKeys.length === 0 && fieldKeys.length === 0
}

export function applyDataPatch(baseData, patch) {
  const next = { ...baseData }
  const colPatch = patch?.collections ?? {}
  for (const name of [...ID_COLLECTIONS, ...ASSET_COLLECTIONS]) {
    const change = colPatch[name]
    if (!change) continue
    const deleteSet = new Set(Array.isArray(change.deletes) ? change.deletes : [])
    const upsertMap = new Map()
    const upsertOrder = []
    for (const item of Array.isArray(change.upserts) ? change.upserts : []) {
      const k = itemKeyFor(name, item)
      if (!k) continue
      if (!upsertMap.has(k)) upsertOrder.push(k)
      upsertMap.set(k, item)
    }

    const existing = Array.isArray(baseData?.[name]) ? baseData[name] : []
    const seen = new Set()
    const updated = []
    for (const item of existing) {
      const k = itemKeyFor(name, item)
      if (!k) continue
      if (deleteSet.has(k)) continue
      seen.add(k)
      updated.push(upsertMap.has(k) ? upsertMap.get(k) : item)
    }
    const added = []
    for (const k of upsertOrder) {
      if (!seen.has(k) && !deleteSet.has(k)) {
        added.push(upsertMap.get(k))
      }
    }
    next[name] = [...added, ...updated]
  }

  const fieldPatch = patch?.fields ?? {}
  for (const field of SCALAR_FIELDS) {
    if (!Object.hasOwn(fieldPatch, field)) continue
    const val = fieldPatch[field]
    if (val === null && field === 'themeId') {
      delete next.themeId
    } else {
      next[field] = val
    }
  }

  return next
}

export function mergeDataPatches(patches) {
  const collections = {}
  const fields = {}

  for (const patch of patches) {
    if (!patch || typeof patch !== 'object') continue
    for (const [name, change] of Object.entries(patch.collections ?? {})) {
      if (!collections[name]) {
        collections[name] = { upsertMap: new Map(), deleteSet: new Set() }
      }
      const bucket = collections[name]
      for (const id of Array.isArray(change?.deletes) ? change.deletes : []) {
        bucket.upsertMap.delete(id)
        bucket.deleteSet.add(id)
      }
      for (const item of Array.isArray(change?.upserts) ? change.upserts : []) {
        const k = itemKeyFor(name, item)
        if (!k) continue
        bucket.deleteSet.delete(k)
        bucket.upsertMap.set(k, item)
      }
    }
    for (const [field, val] of Object.entries(patch.fields ?? {})) {
      fields[field] = val
    }
  }

  const mergedCollections = {}
  for (const [name, bucket] of Object.entries(collections)) {
    const upserts = [...bucket.upsertMap.values()]
    const deletes = [...bucket.deleteSet.values()]
    if (upserts.length > 0 || deletes.length > 0) {
      mergedCollections[name] = { upserts, deletes }
    }
  }
  return { collections: mergedCollections, fields }
}

export function sliceBootstrapData(data, { limit = 50 } = {}) {
  const safeLimit = Math.max(1, Math.min(200, Math.floor(Number(limit) || 50)))
  const payload = { ...data }
  const pagingCollections = {}
  let anyMore = false

  for (const name of PAGED_COLLECTIONS) {
    const allItems = Array.isArray(data?.[name]) ? data[name] : []
    const sliced = allItems.slice(0, safeLimit)
    const hasMore = allItems.length > sliced.length
    if (hasMore) anyMore = true
    payload[name] = sliced
    pagingCollections[name] = {
      total: allItems.length,
      loaded: sliced.length,
      hasMore,
      nextOffset: hasMore ? sliced.length : null,
    }
  }

  return {
    payload,
    summary: computeDataSummary(data),
    digests: computeDataDigests(data),
    paging: {
      limit: safeLimit,
      hasMore: anyMore,
      collections: pagingCollections,
    },
  }
}

function itemTimestampMs(item) {
  if (!item || typeof item !== 'object') return null
  const raw =
    item.occurredAt ??
    item.startedAt ??
    item.endedAt ??
    item.createdAt ??
    null
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = Date.parse(raw)
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

function parseBoundaryMs(value, isEnd = false) {
  if (value === undefined || value === null || value === '') return null
  const str = String(value).trim()
  if (!str) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const suffix = isEnd ? 'T23:59:59.999Z' : 'T00:00:00.000Z'
    const ms = Date.parse(`${str}${suffix}`)
    return Number.isFinite(ms) ? ms : null
  }
  const ms = Date.parse(str)
  return Number.isFinite(ms) ? ms : null
}

function filterByDateRange(items, fromMs, toMs) {
  if (fromMs === null && toMs === null) return items
  return items.filter((item) => {
    const ts = itemTimestampMs(item)
    if (ts === null) return false
    if (fromMs !== null && ts < fromMs) return false
    if (toMs !== null && ts > toMs) return false
    return true
  })
}

export function sliceCollectionPage(
  data,
  { collection = 'all', offset = 0, limit = 100, from = '', to = '' } = {},
) {
  const safeOffset = Math.max(0, Math.floor(Number(offset) || 0))
  const safeLimit = Math.max(1, Math.min(500, Math.floor(Number(limit) || 100)))
  const fromMs = parseBoundaryMs(from, false)
  const toMs = parseBoundaryMs(to, true)

  if (collection === 'all') {
    const collections = {}
    let anyMore = false
    for (const name of PAGED_COLLECTIONS) {
      const rawItems = Array.isArray(data?.[name]) ? data[name] : []
      const allItems = filterByDateRange(rawItems, fromMs, toMs)
      const items = allItems.slice(safeOffset, safeOffset + safeLimit)
      const hasMore = safeOffset + items.length < allItems.length
      if (hasMore) anyMore = true
      collections[name] = {
        items,
        total: allItems.length,
        hasMore,
        nextOffset: hasMore ? safeOffset + items.length : null,
      }
    }
    return {
      collection: 'all',
      offset: safeOffset,
      limit: safeLimit,
      hasMore: anyMore,
      nextOffset: anyMore ? safeOffset + safeLimit : null,
      collections,
    }
  }

  if (!PAGED_COLLECTIONS.includes(collection)) {
    throw Object.assign(new Error(`不支持的分页集合：${collection}`), {
      status: 400,
    })
  }
  const rawItems = Array.isArray(data?.[collection]) ? data[collection] : []
  const allItems = filterByDateRange(rawItems, fromMs, toMs)
  const items = allItems.slice(safeOffset, safeOffset + safeLimit)
  const hasMore = safeOffset + items.length < allItems.length
  return {
    collection,
    items,
    offset: safeOffset,
    limit: safeLimit,
    total: allItems.length,
    hasMore,
    nextOffset: hasMore ? safeOffset + items.length : null,
  }
}
