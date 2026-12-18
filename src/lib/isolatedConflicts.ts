import type { EventRecord, KarmaEntry, Transaction } from '../types/domain'
import { computeDataPatch, stableStringify } from './dataDiff'
import { mergeAccountData } from './mergeAccountData'
import type { PersistentData } from './storage'

type RecordKind = 'event' | 'transaction'
type Slice = { record?: EventRecord | Transaction; karma: KarmaEntry[] }

interface ConflictRecord {
  kind: RecordKind
  id: string
  ancestor: Slice
  local: Slice
  firstLocal?: Slice
  firstRemote: Slice
}

export interface IsolatedConflicts {
  accountId: string
  epoch: number
  revision: number
  detectedAt: string
  records: ConflictRecord[]
}

const same = (left: unknown, right: unknown) =>
  stableStringify(left) === stableStringify(right)

function readSlice(data: PersistentData, kind: RecordKind, id: string): Slice {
  const records = kind === 'event' ? data.eventRecords : data.transactions
  return {
    record: records.find((record) => record.id === id),
    karma: data.karmaEntries
      .filter(({ source }) => source.type === kind && source.recordId === id)
      .sort((left, right) => left.id.localeCompare(right.id)),
  }
}

export function isolatedRecordsAreOrdinary(data: PersistentData, conflicts: IsolatedConflicts): boolean {
  const eventsWithTimers = new Set((data.timedActivities ?? []).map(({ eventRecordId }) => eventRecordId))
  return conflicts.records.every(({ kind, id }) => kind !== 'event' || !eventsWithTimers.has(id))
}

export function touchesIsolatedReferences(
  confirmed: PersistentData,
  draft: PersistentData,
  conflicts: IsolatedConflicts,
): boolean {
  const patch = computeDataPatch(confirmed, draft)
  const tags = new Set<string>()
  const visions = new Set<string>()
  let hasTransactions = false
  for (const group of conflicts.records) {
    hasTransactions ||= group.kind === 'transaction'
    for (const { record } of [group.ancestor, group.local, readSlice(confirmed, group.kind, group.id)]) {
      if (!record) continue
      for (const id of record.tagIds) tags.add(id)
      if ('visionId' in record && record.visionId) visions.add(record.visionId)
    }
  }
  const touchesIds = (name: string, ids: Set<string>) => {
    const change = patch.collections[name]
    return change && (
      change.deletes.some((id) => ids.has(id)) ||
      (change.upserts as Array<{ id: string }>).some(({ id }) => ids.has(id))
    )
  }
  return Boolean(
    touchesIds('tags', tags) ||
    touchesIds('visions', visions) ||
    (tags.size && Object.hasOwn(patch.fields, 'tagGroups')) ||
    (hasTransactions && ['expenseCategories', 'customCategories', 'customSubcategories']
      .some((field) => Object.hasOwn(patch.fields, field))),
  )
}

function replaceItem<T extends { id: string }>(records: T[], id: string, next?: T): T[] {
  const index = records.findIndex((record) => record.id === id)
  if (index < 0) return next ? [next, ...records] : records
  return next
    ? records.map((record, i) => i === index ? next : record)
    : records.filter((_, i) => i !== index)
}

function replaceSlice(data: PersistentData, { kind, id }: ConflictRecord, slice: Slice): PersistentData {
  let karmaEntries = data.karmaEntries.filter(
    (entry) => entry.source.type !== kind || entry.source.recordId !== id ||
      slice.karma.some((next) => next.id === entry.id),
  )
  for (const entry of slice.karma) karmaEntries = replaceItem(karmaEntries, entry.id, entry)
  return kind === 'event'
    ? { ...data, karmaEntries, eventRecords: replaceItem(data.eventRecords, id, slice.record as EventRecord) }
    : { ...data, karmaEntries, transactions: replaceItem(data.transactions, id, slice.record as Transaction) }
}

function applySliceEdits(kind: RecordKind, before: Slice, edited: Slice, target: Slice): Slice {
  if (!before.record || !edited.record || !target.record) return edited
  const original = before.record
  const next = edited.record
  const current = target.record
  const project = (slice: Slice) => {
    const { note: _note, ...body } = slice.record!
    if (kind === 'transaction' || !('title' in body)) return { body, karma: slice.karma }
    const { title, ...facts } = body
    return {
      body: facts,
      karma: slice.karma.map((entry) => entry.source.label === title && entry.detail === `生活事件：${title}`
        ? { ...entry, source: { ...entry.source, label: '' }, detail: '' }
        : entry),
    }
  }
  const group = same(project(before), project(edited)) ? target : edited
  const record = { ...group.record!, note: same(original.note, next.note) ? current.note : next.note }
  if (kind !== 'event' || !('title' in original && 'title' in next && 'title' in current && 'title' in record)) {
    return { record, karma: group.karma }
  }
  const oldTitle = record.title
  const title = same(original.title, next.title) ? current.title : next.title
  return {
    record: { ...record, title },
    karma: group.karma.map((entry) => entry.source.label === oldTitle && entry.detail === `生活事件：${oldTitle}`
      ? { ...entry, source: { ...entry.source, label: title }, detail: `生活事件：${title}` }
      : entry),
  }
}

export function overlayIsolatedLocal(data: PersistentData, conflicts: IsolatedConflicts): PersistentData {
  return conflicts.records.reduce((next, record) => replaceSlice(next, record,
    applySliceEdits(record.kind, record.ancestor, record.local, readSlice(next, record.kind, record.id))),
  data)
}

export function overlayIsolatedAncestor(data: PersistentData, conflicts: IsolatedConflicts): PersistentData {
  return conflicts.records.reduce((next, record) => replaceSlice(next, record, record.ancestor), data)
}

export function constrainIsolatedChoice(
  server: PersistentData,
  chosen: PersistentData,
  conflicts: IsolatedConflicts,
): PersistentData {
  return conflicts.records.reduce(
    (next, record) => replaceSlice(next, record, readSlice(chosen, record.kind, record.id)),
    server,
  )
}

export function selectIsolatedGroups(
  server: PersistentData,
  chosen: PersistentData,
  conflicts: IsolatedConflicts,
): PersistentData {
  return conflicts.records.reduce((next, group) =>
    same(readSlice(server, group.kind, group.id), readSlice(chosen, group.kind, group.id))
      ? next
      : replaceSlice(next, group, applySliceEdits(
          group.kind, group.ancestor, group.local, readSlice(next, group.kind, group.id),
        )),
  server)
}

/** The normal upload only sees the server slice. Edits remain in the conflict draft. */
export function separateIsolatedDraft(
  data: PersistentData,
  visible: PersistentData,
  conflicts: IsolatedConflicts,
) {
  let upload = data
  const records = conflicts.records.map((record) => {
    const before = readSlice(visible, record.kind, record.id)
    const after = readSlice(data, record.kind, record.id)
    if (same(before, after)) return record
    upload = replaceSlice(upload, record, before)
    return { ...record, local: applySliceEdits(record.kind, before, after, record.local) }
  })
  return { upload, conflicts: upload === data ? conflicts : { ...conflicts, records } }
}

export function refreshIsolatedConflicts(
  conflicts: IsolatedConflicts,
  remote: PersistentData,
  draft: PersistentData,
) {
  let upload = draft
  const records = conflicts.records.filter((record) => {
    if (record.kind === 'event' &&
        remote.timedActivities?.some(({ eventRecordId }) => eventRecordId === record.id)) return true
    const current = readSlice(remote, record.kind, record.id)
    if (same(current, record.local)) return false
    const originalBase = replaceSlice(remote, record, record.ancestor)
    const originalLocal = replaceSlice(remote, record, record.local)
    const merged = mergeAccountData(originalBase, originalLocal, remote)
    if (merged) {
      upload = replaceSlice(upload, record, readSlice(merged, record.kind, record.id))
      return false
    }
    return true
  })
  return { upload, conflicts: records.length ? { ...conflicts, records } : null }
}

export function isolateRecordConflicts(
  ancestor: PersistentData,
  local: PersistentData,
  remote: PersistentData,
  context: Omit<IsolatedConflicts, 'records' | 'detectedAt'>,
) {
  let safeLocal = local
  const records: ConflictRecord[] = []
  const timerEvents = new Set(
    [ancestor, local, remote].flatMap((data) => (data.timedActivities ?? []).map((item) => item.eventRecordId)),
  )
  const leftPatch = computeDataPatch(ancestor, local)
  const rightPatch = computeDataPatch(ancestor, remote)
  const changedIds = (kind: RecordKind, patch: ReturnType<typeof computeDataPatch>) => {
    const collection = patch.collections[kind === 'event' ? 'eventRecords' : 'transactions']
    const ledger = patch.collections.karmaEntries
    const changedKarma = new Set([
      ...(ledger?.deletes ?? []),
      ...((ledger?.upserts ?? []) as KarmaEntry[]).map(({ id }) => id),
    ])
    const references = [ancestor, local, remote].flatMap((snapshot) => snapshot.karmaEntries
      .filter((entry) => changedKarma.has(entry.id) && entry.source.type === kind && entry.source.recordId)
      .map(({ source }) => source.recordId!))
    return new Set([
      ...(collection?.deletes ?? []),
      ...((collection?.upserts ?? []) as Array<{ id: string }>).map(({ id }) => id),
      ...references,
    ])
  }
  for (const kind of ['event', 'transaction'] as const) {
    const rightIds = changedIds(kind, rightPatch)
    const ids = [...changedIds(kind, leftPatch)].filter((id) => rightIds.has(id))
    for (const id of ids) {
      if (kind === 'event' && (timerEvents.has(id) || id.startsWith('timed-event-'))) continue
      const before = readSlice(ancestor, kind, id)
      const left = readSlice(local, kind, id)
      const right = readSlice(remote, kind, id)
      if (same(before, left) || same(before, right) || same(left, right)) continue
      const record = { kind, id, ancestor: before, local: left, firstLocal: left, firstRemote: right }
      // Reuse the domain merger to distinguish compatible record edits from conflict.
      const isolatedLocal = replaceSlice(ancestor, record, left)
      const isolatedRemote = replaceSlice(ancestor, record, right)
      if (mergeAccountData(ancestor, isolatedLocal, isolatedRemote)) continue
      records.push(record)
      safeLocal = replaceSlice(safeLocal, record, right)
    }
  }
  if (!records.length) return null
  const comparableBase = records.reduce(
    (snapshot, record) => replaceSlice(snapshot, record, record.firstRemote), ancestor,
  )
  const upload = mergeAccountData(comparableBase, safeLocal, remote)
  if (!upload) return null
  return { upload, conflicts: { ...context, detectedAt: new Date().toISOString(), records } }
}

export function readIsolatedConflicts(value: unknown, accountId: string): IsolatedConflicts | null {
  if (!value || typeof value !== 'object') return null
  const data = value as IsolatedConflicts
  if (data.accountId !== accountId || !Number.isSafeInteger(data.epoch) ||
      !Number.isSafeInteger(data.revision) || typeof data.detectedAt !== 'string' ||
      !Array.isArray(data.records) || !data.records.length) return null
  return data.records.every((item) => item &&
    (item.kind === 'event' || item.kind === 'transaction') && typeof item.id === 'string' &&
    [item.ancestor, item.local, item.firstLocal ?? item.local, item.firstRemote].every((slice) =>
      slice && (!slice.record || slice.record.id === item.id) && Array.isArray(slice.karma) &&
      slice.karma.every((entry) => entry?.source?.type === item.kind && entry.source.recordId === item.id),
    )) ? data : null
}
