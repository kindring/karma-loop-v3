import type { PersistentData } from './storage'

export const PAGED_COLLECTIONS = [
  'transactions',
  'eventRecords',
  'checkIns',
  'timedActivities',
  'karmaEntries',
] as const

export type PagedCollectionName = (typeof PAGED_COLLECTIONS)[number]

export const ID_COLLECTIONS = [
  'habitPlans',
  'independentHabits',
  'tags',
  'wishes',
  'visions',
  ...PAGED_COLLECTIONS,
] as const

export const ASSET_COLLECTIONS = ['floristryUnlocks'] as const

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
] as const

export interface CollectionDiff {
  upserts: unknown[]
  deletes: string[]
}

export interface DataPatch {
  collections: Record<string, CollectionDiff>
  fields: Record<string, unknown>
}

export interface DataDigests {
  overall: string
  collections: Record<string, string>
}

export interface DataSummary {
  karmaBalance: number
  counts: Record<PagedCollectionName, number>
}

export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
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

export function fingerprintText(text: string): string {
  const bytes = new TextEncoder().encode(String(text))
  let h1 = 0xcbf29ce484222325n
  let h2 = 0x84222325cbf29ce4n
  for (let i = 0; i < bytes.length; i++) {
    const b = BigInt(bytes[i] ?? 0)
    h1 ^= b
    h1 = (h1 * FNV_PRIME_64) & MASK_64
    h2 ^= b + BigInt((i * 31) & 0xff)
    h2 = ((h2 * 0x9e3779b185ebca87n) ^ (h2 >> 29n)) & MASK_64
  }
  return (
    h1.toString(16).padStart(16, '0') + h2.toString(16).padStart(16, '0')
  )
}

function itemKeyFor(collectionName: string, item: unknown): string | null {
  if (!item || typeof item !== 'object') return null
  const rec = item as Record<string, unknown>
  if (collectionName === 'floristryUnlocks') {
    return typeof rec.assetId === 'string' && rec.assetId ? rec.assetId : null
  }
  return typeof rec.id === 'string' && rec.id ? rec.id : null
}

function hashCollection(collectionName: string, items: unknown): string {
  const list = Array.isArray(items) ? items : []
  const keyed: [string, string][] = list
    .map((item, idx): [string, string] => [
      itemKeyFor(collectionName, item) ?? `__idx_${idx}`,
      stableStringify(item),
    ])
    .sort(([a], [b]) => a.localeCompare(b))
  return fingerprintText(keyed.map(([k, v]) => `${k}=${v}`).join('\n'))
}

export function computeDataDigests(data: PersistentData): DataDigests {
  const rec = data as unknown as Record<string, unknown>
  const collections: Record<string, string> = {}
  for (const name of [...ID_COLLECTIONS, ...ASSET_COLLECTIONS]) {
    collections[name] = hashCollection(name, rec[name])
  }
  const metaObj: Record<string, unknown> = {}
  for (const field of SCALAR_FIELDS) {
    if (rec[field] !== undefined) {
      metaObj[field] = rec[field]
    }
  }
  collections.meta = fingerprintText(stableStringify(metaObj))
  const overall = fingerprintText(stableStringify(collections))
  return { overall, collections }
}

export function computeDataPatch(
  before: PersistentData,
  after: PersistentData,
): DataPatch {
  const prevRec = before as unknown as Record<string, unknown>
  const nextRec = after as unknown as Record<string, unknown>
  const collections: Record<string, CollectionDiff> = {}

  for (const name of [...ID_COLLECTIONS, ...ASSET_COLLECTIONS]) {
    const prevList = Array.isArray(prevRec[name]) ? (prevRec[name] as unknown[]) : []
    const nextList = Array.isArray(nextRec[name]) ? (nextRec[name] as unknown[]) : []
    const prevMap = new Map<string, string>()
    for (const item of prevList) {
      const k = itemKeyFor(name, item)
      if (k) prevMap.set(k, stableStringify(item))
    }
    const nextMap = new Map<string, string>()
    const upserts: unknown[] = []
    for (const item of nextList) {
      const k = itemKeyFor(name, item)
      if (!k) continue
      const serialized = stableStringify(item)
      nextMap.set(k, serialized)
      if (prevMap.get(k) !== serialized) {
        upserts.push(item)
      }
    }
    const deletes: string[] = []
    for (const k of prevMap.keys()) {
      if (!nextMap.has(k)) deletes.push(k)
    }
    if (upserts.length > 0 || deletes.length > 0) {
      collections[name] = { upserts, deletes }
    }
  }

  const fields: Record<string, unknown> = {}
  for (const field of SCALAR_FIELDS) {
    const prevVal = prevRec[field]
    const nextVal = nextRec[field]
    if (stableStringify(prevVal) !== stableStringify(nextVal)) {
      fields[field] = nextVal === undefined ? null : nextVal
    }
  }

  return { collections, fields }
}

export function isEmptyDataPatch(patch: DataPatch | null | undefined): boolean {
  if (!patch) return true
  return (
    Object.keys(patch.collections ?? {}).length === 0 &&
    Object.keys(patch.fields ?? {}).length === 0
  )
}

export function applyDataPatch(
  baseData: PersistentData,
  patch: DataPatch,
): PersistentData {
  const baseRec = baseData as unknown as Record<string, unknown>
  const next: Record<string, unknown> = { ...baseRec }
  const colPatch = patch.collections ?? {}

  for (const name of [...ID_COLLECTIONS, ...ASSET_COLLECTIONS]) {
    const change = colPatch[name]
    if (!change) continue
    const deleteSet = new Set(Array.isArray(change.deletes) ? change.deletes : [])
    const upsertMap = new Map<string, unknown>()
    const upsertOrder: string[] = []
    for (const item of Array.isArray(change.upserts) ? change.upserts : []) {
      const k = itemKeyFor(name, item)
      if (!k) continue
      if (!upsertMap.has(k)) upsertOrder.push(k)
      upsertMap.set(k, item)
    }

    const existing = Array.isArray(baseRec[name]) ? (baseRec[name] as unknown[]) : []
    const seen = new Set<string>()
    const updated: unknown[] = []
    for (const item of existing) {
      const k = itemKeyFor(name, item)
      if (!k || deleteSet.has(k)) continue
      seen.add(k)
      updated.push(upsertMap.has(k) ? upsertMap.get(k) : item)
    }
    const added: unknown[] = []
    for (const k of upsertOrder) {
      if (!seen.has(k) && !deleteSet.has(k)) {
        added.push(upsertMap.get(k))
      }
    }
    next[name] = [...added, ...updated]
  }

  const fieldPatch = patch.fields ?? {}
  for (const field of SCALAR_FIELDS) {
    if (!Object.hasOwn(fieldPatch, field)) continue
    const val = fieldPatch[field]
    if (val === null && field === 'themeId') {
      delete next.themeId
    } else {
      next[field] = val
    }
  }

  return next as unknown as PersistentData
}

export function mergePagedCollections(
  current: PersistentData,
  pageCollections: Partial<Record<PagedCollectionName, { items: unknown[] }>>,
): PersistentData {
  const next: Record<string, unknown> = {
    ...(current as unknown as Record<string, unknown>),
  }
  for (const name of PAGED_COLLECTIONS) {
    const incoming = pageCollections[name]?.items
    if (!Array.isArray(incoming) || incoming.length === 0) continue
    const existing = Array.isArray(next[name]) ? (next[name] as unknown[]) : []
    const seen = new Set<string>()
    const merged: unknown[] = []
    for (const item of existing) {
      const k = itemKeyFor(name, item)
      if (k) seen.add(k)
      merged.push(item)
    }
    for (const item of incoming) {
      const k = itemKeyFor(name, item)
      if (k && seen.has(k)) continue
      if (k) seen.add(k)
      merged.push(item)
    }
    next[name] = merged
  }
  return next as unknown as PersistentData
}
