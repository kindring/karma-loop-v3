import {
  DATA_SCHEMA_VERSION,
  migratePersistentData,
  savePersistentData,
  type PersistentData,
} from './storage'
import { apiRequest, ApiErrorCode, ApiRequestError } from './api'
import {
  applyDataPatch,
  computeDataDigests,
  computeDataPatch,
  isEmptyDataPatch,
  mergePagedCollections,
  PAGED_COLLECTIONS,
  type DataDigests,
  type DataPatch,
  type DataSummary,
  type PagedCollectionName,
} from './dataDiff'
import { mergeAccountData } from './mergeAccountData'
import {
  constrainIsolatedChoice,
  isolateRecordConflicts,
  isolatedRecordsAreOrdinary,
  overlayIsolatedAncestor,
  overlayIsolatedLocal,
  readIsolatedConflicts,
  refreshIsolatedConflicts,
  selectIsolatedGroups,
  separateIsolatedDraft,
  touchesIsolatedReferences,
  type IsolatedConflicts,
} from './isolatedConflicts'
import { fillUnloadedRecordsFromRemote } from './partialSnapshot'
import {
  createSyncStream,
  type SyncStreamController,
  type SyncStreamOptions,
} from './syncStream'
import type {
  AccountNamespace,
  AccountRepository,
  AccountSnapshotEnvelope,
} from './persistence/accountRepository'
import { applyLocalShopAction } from './persistence/localShop'

export type SyncStatus =
  | 'idle'
  | 'offline'
  | 'syncing'
  | 'saved'
  | 'auth_expired'
  | 'error'
  | 'conflict'

export interface SyncSnapshot {
  status: SyncStatus
  message: string
  hasIsolatedConflicts?: boolean
}

interface CachedAccountData {
  revision: number
  syncEpoch?: number
  pending: boolean
  data: PersistentData
  base?: PersistentData
  digest?: string
  pagingComplete?: boolean
  serverKarmaBalance?: number | null
  pagingNextOffset?: number | null
  pagingTotalRecords?: number
  isolatedConflicts?: IsolatedConflicts | null
}

export interface AccountPagingSnapshot {
  hasMore: boolean
  nextOffset: number | null
  loading: boolean
  totalRecords: number
  loadedRecords: number
  pageSize: number
  rangeLoading: boolean
  rangeProgress: { loadedPages: number; totalPages: number } | null
}

export interface SyncConflictState {
  localRevision: number
  serverRevision: number
  baseData: PersistentData | null
  localData: PersistentData
  serverData: PersistentData
  detectedAt: string
  reason?: 'merge-conflict' | 'epoch-changed'
  isolated?: IsolatedConflicts
  serverEpoch?: number
}

export interface DataDiffResponse {
  status: 'up-to-date' | 'diff' | 'full-sync-required'
  reason?: string
  fromRevision?: number
  revision: number
  syncEpoch?: number
  digests: DataDigests
  summary?: DataSummary
  patch?: DataPatch
}

export interface DataBootstrapResponse {
  revision: number
  syncEpoch?: number
  payload: unknown
  summary: DataSummary
  digests: DataDigests
  paging: {
    limit: number
    hasMore: boolean
    collections: Record<
      PagedCollectionName,
      { total: number; loaded: number; hasMore: boolean; nextOffset: number | null }
    >
  }
}

export interface DataPageAllResponse {
  accountId?: string
  revision: number
  syncEpoch?: number
  collection: 'all'
  offset: number
  limit: number
  hasMore: boolean
  nextOffset: number | null
  collections: Record<
    PagedCollectionName,
    { items: unknown[]; total: number; hasMore: boolean; nextOffset: number | null }
  >
}

let userId: string | null = null
let localMode = false
let localData: PersistentData | null = null
let localPersist: ((data: PersistentData) => Promise<unknown>) | null = null
let cloudRepo: AccountRepository | null = null
let cloudNamespace: AccountNamespace | null = null
let latestCloudData: PersistentData | null = null
let revision = 0
let syncEpoch = 1
let base: PersistentData | null = null
let pending: PersistentData | null = null
let sending = false
let reconciling = false
let shopActionRunning = false
let pendingTargetRevision = 0
let pendingTargetEpoch: number | null = null
let debounceMs = 300
let maxWaitMs = 1500
let debounceTimer: ReturnType<typeof setTimeout> | null = null
let maxWaitTimer: ReturnType<typeof setTimeout> | null = null
let activeStream: SyncStreamController | null = null
let activeStreamGeneration = -1
let lastStreamOptions: Omit<
  SyncStreamOptions,
  'getLastRevision' | 'onConnected' | 'onSync' | 'onAuthExpired' | 'onCursorFallback'
> | null = null
let lastCursorEtag: string | null = null
const PAGE_SIZE_STORAGE_KEY = 'karma-account-page-size'

function readStoredPageSize(): number {
  try {
    const raw = Number(window.localStorage.getItem(PAGE_SIZE_STORAGE_KEY))
    if (Number.isFinite(raw) && raw >= 20 && raw <= 500) return Math.floor(raw)
  } catch {
    // ignore storage errors
  }
  return 100
}

let pagingComplete = true
let serverKarmaBalance: number | null = null
const loadedRangeKeys = new Set<string>()
let rangeRequestSeq = 0
let nextPageRequestSeq = 0
let pagingCursorVersion = ''
let pagingSnapshot: AccountPagingSnapshot = {
  hasMore: false,
  nextOffset: null,
  loading: false,
  totalRecords: 0,
  loadedRecords: 0,
  pageSize: readStoredPageSize(),
  rangeLoading: false,
  rangeProgress: null,
}
let conflictState: SyncConflictState | null = null
let isolatedConflicts: IsolatedConflicts | null = null
let conflictRetries = 0
const MAX_CONFLICT_RETRIES = 3
let generation = 0
let snapshot: SyncSnapshot = { status: 'idle', message: '' }
const listeners = new Set<() => void>()
const pagingListeners = new Set<() => void>()
let hydrateMerged:
  | ((
      data: PersistentData,
      options?: { serverKarmaBalance?: number | null },
    ) => void)
  | null = null

function emitPaging() {
  pagingListeners.forEach((listener) => listener())
}

function updatePagingSnapshot(next: Partial<AccountPagingSnapshot>) {
  pagingSnapshot = { ...pagingSnapshot, ...next }
  emitPaging()
}

function countLoadedPagedRecords(data: PersistentData): number {
  return (
    data.transactions.length +
    data.eventRecords.length +
    data.checkIns.length +
    (data.timedActivities?.length ?? 0)
  )
}

function countSummaryRecords(summary?: DataSummary | null): number {
  if (!summary?.counts) return 0
  return (
    (summary.counts.transactions || 0) +
    (summary.counts.eventRecords || 0) +
    (summary.counts.checkIns || 0) +
    (summary.counts.timedActivities || 0)
  )
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entryValue]) => entryValue !== undefined)
      .sort(([left], [right]) => left.localeCompare(right))
    return `{${entries
      .map(([key, entryValue]) => `${JSON.stringify(key)}:${stableStringify(entryValue)}`)
      .join(',')}}`
  }
  return JSON.stringify(value)
}

function isSamePersistentData(a: PersistentData, b: PersistentData): boolean {
  return stableStringify(a) === stableStringify(b)
}

function cacheKey(id: string) {
  return `karma_loop_account_${id}`
}

function setStatus(status: SyncStatus, message = '') {
  snapshot = { status, message, ...(isolatedConflicts ? { hasIsolatedConflicts: true } : {}) }
  listeners.forEach((listener) => listener())
}

function isNetworkFailure(cause: unknown): boolean {
  return !(cause instanceof ApiRequestError) || cause.status === 0
}

function writeCache(
  id: string,
  data: PersistentData,
  currentRevision: number,
  isPending: boolean,
  isPagingComplete = pagingComplete,
) {
  latestCloudData = data
  if (cloudRepo && cloudNamespace) {
    const repo = cloudRepo
    const namespace = cloudNamespace
    const syncBase = isPending ? (base ?? null) : null
    void repo
      .save(namespace, {
        data,
        syncedRevision: currentRevision,
        pendingSync: isPending,
        syncBase,
        syncEpoch,
        isolatedConflicts,
      })
      .catch(() => {
        setStatus('error', '本机云缓存保存失败')
      })
    return
  }
  try {
    const value: CachedAccountData = {
      revision: currentRevision,
      syncEpoch,
      pending: isPending,
      data,
      base: isPending ? (base ?? undefined) : undefined,
      digest: isPagingComplete ? computeDataDigests(data).overall : undefined,
      pagingComplete: isPagingComplete,
      serverKarmaBalance,
      pagingNextOffset: pagingSnapshot.hasMore ? pagingSnapshot.nextOffset : null,
      pagingTotalRecords: pagingSnapshot.totalRecords,
      ...(isolatedConflicts ? { isolatedConflicts } : {}),
    }
    window.localStorage.setItem(cacheKey(id), JSON.stringify(value))
  } catch {
    setStatus('error', '本地草稿保存失败')
  }
}

export function readCachedAccountForBoot(id: string): CachedAccountData | null {
  return readCache(id)
}

function readCache(id: string): CachedAccountData | null {
  try {
    const raw = window.localStorage.getItem(cacheKey(id))
    if (!raw) return null
    const parsed = JSON.parse(raw) as CachedAccountData
    const data = migratePersistentData(parsed.data)
    const cachedBase =
      parsed.base === undefined ? undefined : migratePersistentData(parsed.base)
    if (!data || !Number.isSafeInteger(parsed.revision)) return null
    return {
      revision: parsed.revision,
      syncEpoch:
        typeof parsed.syncEpoch === 'number' && Number.isSafeInteger(parsed.syncEpoch)
          ? parsed.syncEpoch
          : undefined,
      pending: parsed.pending === true,
      data,
      isolatedConflicts: readIsolatedConflicts(parsed.isolatedConflicts, id),
      base: cachedBase ?? undefined,
      digest: typeof parsed.digest === 'string' ? parsed.digest : undefined,
      pagingComplete: parsed.pagingComplete !== false,
      serverKarmaBalance:
        typeof parsed.serverKarmaBalance === 'number' &&
        Number.isFinite(parsed.serverKarmaBalance)
          ? parsed.serverKarmaBalance
          : null,
      pagingNextOffset:
        typeof parsed.pagingNextOffset === 'number'
          ? parsed.pagingNextOffset
          : null,
      pagingTotalRecords:
        typeof parsed.pagingTotalRecords === 'number'
          ? parsed.pagingTotalRecords
          : countLoadedPagedRecords(data),
    }
  } catch {
    return null
  }
}

function isBlockedSyncStatus(): boolean {
  return snapshot.status === 'conflict' || snapshot.status === 'auth_expired'
}

function isolateMergeFailure(
  id: string,
  ancestor: PersistentData,
  draft: PersistentData,
  remote: PersistentData,
  remoteRevision: number,
): PersistentData | null {
  if (isolatedConflicts && isolatedConflicts.epoch !== syncEpoch) return null
  const result = isolateRecordConflicts(ancestor, draft, remote, {
    accountId: id, epoch: syncEpoch, revision: remoteRevision,
  })
  if (!result) return null
  isolatedConflicts = isolatedConflicts
    ? { ...isolatedConflicts, records: [...isolatedConflicts.records, ...result.conflicts.records] }
    : result.conflicts
  return result.upload
}

function reconcileIsolated(remote: PersistentData, draft: PersistentData): PersistentData {
  if (!isolatedConflicts || isolatedConflicts.epoch !== syncEpoch) return draft
  const result = refreshIsolatedConflicts(isolatedConflicts, remote, draft)
  isolatedConflicts = result.conflicts
  return result.upload
}

function hasUnverifiedWebDraft(): boolean {
  return !cloudRepo && !base && Boolean(pending)
}

function clearCoordinatorTimers() {
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer)
    debounceTimer = null
  }
  if (maxWaitTimer !== null) {
    clearTimeout(maxWaitTimer)
    maxWaitTimer = null
  }
  clearWriteDebounceTimers()
}

let writeDebounceTimer: ReturnType<typeof setTimeout> | null = null
let writeMaxWaitTimer: ReturnType<typeof setTimeout> | null = null
const WRITE_DEBOUNCE_MS = 250
const WRITE_MAX_WAIT_MS = 1200

function clearWriteDebounceTimers() {
  if (writeDebounceTimer !== null) {
    clearTimeout(writeDebounceTimer)
    writeDebounceTimer = null
  }
  if (writeMaxWaitTimer !== null) {
    clearTimeout(writeMaxWaitTimer)
    writeMaxWaitTimer = null
  }
}

function scheduleFlush(expectedGeneration: number) {
  if (writeDebounceTimer !== null) {
    clearTimeout(writeDebounceTimer)
  }
  writeDebounceTimer = setTimeout(() => {
    clearWriteDebounceTimers()
    if (generation === expectedGeneration) {
      void flush()
    }
  }, WRITE_DEBOUNCE_MS)

  if (writeMaxWaitTimer === null) {
    writeMaxWaitTimer = setTimeout(() => {
      clearWriteDebounceTimers()
      if (generation === expectedGeneration) {
        void flush()
      }
    }, WRITE_MAX_WAIT_MS)
  }
}

function resetRealtimeState() {
  clearCoordinatorTimers()
  pendingTargetRevision = 0
  pendingTargetEpoch = null
  lastCursorEtag = null
  if (activeStream) {
    activeStream.stop()
    activeStream = null
  }
  activeStreamGeneration = -1
}

function triggerScheduledReconcile(expectedGeneration: number) {
  clearCoordinatorTimers()
  if (generation !== expectedGeneration || localMode || !userId) return
  if (sending || reconciling || shopActionRunning) return
  if (
    pendingTargetRevision > revision ||
    (pendingTargetEpoch !== null && pendingTargetEpoch !== syncEpoch)
  ) {
    void reconcileCloudAccount()
  }
}

/**
 * Unified Sync Coordinator entry point for remote invalidation hints (SSE / Cursor).
 * - Deduplicates & debounces bursts (300ms debounce, 1500ms max wait).
 * - Single Flight: if upload (sending) or pull (reconciling) is in progress, records
 *   pendingTargetRevision and converges automatically once the active operation finishes.
 */
export function notifyRemoteSyncHint(
  targetRevision: number,
  targetEpoch?: number,
  sourceGeneration: number = generation,
): void {
  if (
    sourceGeneration !== generation ||
    localMode ||
    !userId ||
    snapshot.status === 'conflict' ||
    snapshot.status === 'auth_expired'
  ) {
    return
  }
  const epochChanged =
    typeof targetEpoch === 'number' &&
    Number.isSafeInteger(targetEpoch) &&
    targetEpoch !== syncEpoch
  if (epochChanged) {
    pendingTargetEpoch = targetEpoch
  }
  if (Number.isSafeInteger(targetRevision) && targetRevision > pendingTargetRevision) {
    pendingTargetRevision = targetRevision
  }
  if (!epochChanged && targetRevision <= revision) {
    return
  }
  // If a sync operation is already in flight, let its finally-block drain pendingTargetRevision
  if (sending || reconciling || shopActionRunning) {
    return
  }
  const currentGen = generation
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer)
  }
  debounceTimer = setTimeout(() => {
    triggerScheduledReconcile(currentGen)
  }, debounceMs)

  if (maxWaitTimer === null) {
    maxWaitTimer = setTimeout(() => {
      triggerScheduledReconcile(currentGen)
    }, maxWaitMs)
  }
}

async function flush() {
  if (
    sending ||
    reconciling ||
    !pending ||
    hasUnverifiedWebDraft() ||
    !userId ||
    snapshot.status === 'conflict' ||
    snapshot.status === 'auth_expired'
  )
    return
  if (isolatedConflicts?.epoch === syncEpoch && base &&
      touchesIsolatedReferences(base, pending, isolatedConflicts)) {
    setStatus('error', '部分修改依赖待处理的同步差异，草稿已保留')
    return
  }
  clearWriteDebounceTimers()
  sending = true
  const currentGeneration = generation
  const currentUserId = userId
  const data = pending
  pending = null
  setStatus('syncing', '正在同步')
  try {
    let result: { revision: number }
    const patch = base ? computeDataPatch(base, data) : null
    if (patch && isEmptyDataPatch(patch)) {
      if (generation !== currentGeneration || userId !== currentUserId) return
      const latest = pending ?? data
      writeCache(currentUserId, latest, revision, Boolean(pending))
      setStatus(pending ? 'syncing' : 'saved', pending ? '正在同步' : '已同步')
      return
    }
    if (patch) {
      try {
        result = await apiRequest<{ revision: number }>('/api/data/diff', {
          method: 'PATCH',
          body: JSON.stringify({
            baseRevision: revision,
            patch,
            ...(pagingComplete
              ? { clientDigest: computeDataDigests(data).overall }
              : {}),
          }),
        })
      } catch (patchCause) {
        // Fallback to full PUT only when talking to an older server without /api/data/diff AND paging is complete
        if (
          patchCause instanceof ApiRequestError &&
          patchCause.status === 404 &&
          pagingComplete &&
          !isolatedConflicts
        ) {
          result = await apiRequest<{ revision: number }>('/api/data', {
            method: 'PUT',
            body: JSON.stringify({
              revision,
              payload: { ...data, schemaVersion: DATA_SCHEMA_VERSION },
            }),
          })
        } else {
          throw patchCause
        }
      }
    } else if (pagingComplete && !isolatedConflicts) {
      result = await apiRequest<{ revision: number }>('/api/data', {
        method: 'PUT',
        body: JSON.stringify({
          revision,
          payload: { ...data, schemaVersion: DATA_SCHEMA_VERSION },
        }),
      })
    } else {
      // Never PUT a partial paged snapshot over the full server database; force reconcile first
      throw new ApiRequestError('需要先与服务端对账完整快照', 409, ApiErrorCode.REVISION_CONFLICT, null)
    }
    if (generation !== currentGeneration || userId !== currentUserId) return
    revision = result.revision
    if (pendingTargetRevision <= revision) {
      pendingTargetRevision = 0
    }
    base = data
    conflictRetries = 0
    const latest = pending ?? data
    writeCache(currentUserId, latest, revision, Boolean(pending))
    setStatus(pending ? 'syncing' : 'saved', pending ? '正在同步' : '已同步')
  } catch (cause) {
    if (generation === currentGeneration && userId === currentUserId) {
      pending = pending ?? data
      const revisionRejected =
        cause instanceof ApiRequestError &&
        cause.status === 409 &&
        cause.code === ApiErrorCode.REVISION_CONFLICT
      // Snapshot PATCH returns the server digest only when its CAS revision matched.
      const digestMismatch =
        revisionRejected &&
        cause.data !== null &&
        typeof cause.data === 'object' &&
        'serverDigest' in cause.data
      const digestMessage = '同步摘要不一致，本地草稿已保留，请重试'
      if (cause instanceof ApiRequestError && cause.status === 401) {
        writeCache(currentUserId, pending, revision, true)
        setStatus('auth_expired', '登录已过期，本地草稿已保留')
      } else if (isNetworkFailure(cause)) {
        writeCache(currentUserId, pending, revision, true)
        setStatus('offline', '当前离线，本地变更已安全保存')
      } else if (revisionRejected && base) {
        try {
          const latest = await apiRequest<{
            revision: number
            payload: unknown
            syncEpoch?: number
          }>('/api/data', { cache: 'no-store' })
          const remote = migratePersistentData(latest.payload)
          if (!remote) throw new Error('服务端数据格式无效')
          if (generation !== currentGeneration || userId !== currentUserId)
            return
          if (latest.syncEpoch !== undefined && latest.syncEpoch !== syncEpoch) {
            pendingTargetEpoch = latest.syncEpoch
            setStatus('error', '同步世代已变化，正在重新对账')
            return
          }
          // If local had no actual delta against base, adopt remote silently without conflict
          const localDelta = computeDataPatch(base, pending)
          if (isEmptyDataPatch(localDelta) && !isolatedConflicts) {
            revision = latest.revision
            base = remote
            pending = null
            conflictState = null
            conflictRetries = 0
            serverKarmaBalance = null
            pagingComplete = true
            updatePagingSnapshot({
              hasMore: false,
              nextOffset: null,
              loading: false,
              totalRecords: countLoadedPagedRecords(remote),
              loadedRecords: countLoadedPagedRecords(remote),
            })
            writeCache(currentUserId, remote, revision, false, true)
            hydrateMerged?.(remote, { serverKarmaBalance: null })
            setStatus('saved', '已同步')
            return
          }
          const candidate = mergeAccountData(base, pending, remote) ??
            (!digestMismatch && pagingComplete
              ? isolateMergeFailure(currentUserId, base, pending, remote, latest.revision)
              : null)
          const merged = candidate ? reconcileIsolated(remote, candidate) : null
          if (merged) {
            revision = latest.revision
            base = remote
            serverKarmaBalance = null
            pagingComplete = true
            updatePagingSnapshot({
              hasMore: false,
              nextOffset: null,
              loading: false,
              totalRecords: countLoadedPagedRecords(remote),
              loadedRecords: countLoadedPagedRecords(remote),
            })
            // Idempotent retry short-circuit: server already holds the exact merged snapshot
            if (isSamePersistentData(merged, remote)) {
              pending = null
              conflictState = null
              conflictRetries = 0
              writeCache(currentUserId, remote, revision, false, true)
              hydrateMerged?.(remote, { serverKarmaBalance: null })
              setStatus('saved', '已同步')
            } else if (digestMismatch || conflictRetries >= MAX_CONFLICT_RETRIES) {
              pending = merged
              conflictState = null
              writeCache(currentUserId, merged, revision, true, true)
              hydrateMerged?.(merged, { serverKarmaBalance: null })
              setStatus(
                'error',
                digestMismatch ? digestMessage : '服务端数据持续更新，本地草稿已保留，请重试',
              )
            } else {
              conflictRetries += 1
              pending = merged
              writeCache(currentUserId, merged, revision, true, true)
              hydrateMerged?.(merged, { serverKarmaBalance: null })
              setStatus('syncing', '正在合并同步')
            }
          } else if (digestMismatch) {
            writeCache(currentUserId, pending, revision, true)
            setStatus('error', digestMessage)
          } else {
            // Hydrate unloaded historical records into localData so Diff modal NEVER shows phantom deletions
            const hydratedLocal = fillUnloadedRecordsFromRemote(
              base,
              pending,
              remote,
              pagingComplete,
            )
            conflictState = {
              localRevision: revision,
              serverRevision: latest.revision,
              baseData: base,
              localData: hydratedLocal,
              serverData: remote,
              detectedAt: new Date().toISOString(),
            }
            writeCache(currentUserId, hydratedLocal, revision, true, true)
            setStatus('conflict', '两端修改有冲突，请查看差异并选择保留版本')
          }
        } catch (fetchCause) {
          if (generation === currentGeneration && userId === currentUserId) {
            if (fetchCause instanceof ApiRequestError && fetchCause.status === 401) {
              setStatus('auth_expired', '登录已过期，本地草稿已保留')
            } else if (isNetworkFailure(fetchCause)) {
              setStatus('offline', '当前离线，本地变更已安全保存')
            } else {
              setStatus('error', '读取服务端失败，本地草稿已保留')
            }
          }
        }
      } else {
        writeCache(currentUserId, pending, revision, true)
        const message = cause instanceof ApiRequestError && cause.status === 409
          ? digestMismatch ? digestMessage : `${cause.message}，本地草稿已保留`
          : '同步失败，本地草稿已保留'
        setStatus('error', message)
      }
    }
  } finally {
    if (generation === currentGeneration) {
      sending = false
      if (pending && snapshot.status === 'syncing' && !shopActionRunning) {
        void flush()
      } else if (
        !shopActionRunning &&
        !isBlockedSyncStatus() &&
        (pendingTargetRevision > revision ||
          (pendingTargetEpoch !== null && pendingTargetEpoch !== syncEpoch))
      ) {
        void reconcileCloudAccount()
      }
    }
  }
}

export function startLocalAccount(
  initialData: PersistentData,
  persist: (data: PersistentData) => Promise<unknown>,
) {
  generation += 1
  resetRealtimeState()
  userId = null
  localMode = true
  localData = initialData
  localPersist = persist
  cloudRepo = null
  cloudNamespace = null
  latestCloudData = null
  revision = 0
  syncEpoch = 1
  base = null
  pending = null
  isolatedConflicts = null
  sending = false
  reconciling = false
  shopActionRunning = false
  conflictRetries = 0
  setStatus('idle')
  return initialData
}

/**
 * Native offline-first cloud boot: immediately hydrates from atomic AccountRepository
 * snapshot without blocking on network, then allows background reconcileCloudAccount().
 */
export function startCloudAccountFromRepository(
  id: string,
  envelope: AccountSnapshotEnvelope,
  repo: AccountRepository,
  namespace: AccountNamespace,
): PersistentData {
  generation += 1
  resetRealtimeState()
  localMode = false
  localData = null
  localPersist = null
  cloudRepo = repo
  cloudNamespace = namespace
  userId = id
  revision = envelope.syncedRevision
  syncEpoch = envelope.syncEpoch ?? 1
  isolatedConflicts = envelope.isolatedConflicts ?? null
  base = envelope.pendingSync ? (envelope.syncBase ?? envelope.data) : envelope.data
  pending = envelope.pendingSync ? envelope.data : null
  latestCloudData = envelope.data
  pagingComplete = true
  loadedRangeKeys.clear()
  const loadedRecords = countLoadedPagedRecords(envelope.data)
  updatePagingSnapshot({
    hasMore: false,
    nextOffset: null,
    loading: false,
    loadedRecords,
    totalRecords: loadedRecords,
    rangeLoading: false,
    rangeProgress: null,
  })
  sending = false
  reconciling = false
  shopActionRunning = false
  conflictRetries = 0
  setStatus(
    envelope.pendingSync ? 'offline' : 'saved',
    envelope.pendingSync ? '有待同步变更，联网后自动同步' : '已同步',
  )
  return envelope.data
}

export function startAccount(
  id: string,
  serverRevision: number,
  serverData: PersistentData,
  options?: {
    repository?: AccountRepository
    namespace?: AccountNamespace
    cachedEnvelope?: AccountSnapshotEnvelope | null
    pagingComplete?: boolean
    serverKarmaBalance?: number | null
    pagingNextOffset?: number | null
    pagingTotalRecords?: number
    syncEpoch?: number
    webCache?: CachedAccountData
  },
) {
  generation += 1
  resetRealtimeState()
  localMode = false
  localData = null
  localPersist = null
  cloudRepo = options?.repository ?? null
  cloudNamespace = options?.namespace ?? null
  userId = id
  revision = serverRevision
  syncEpoch =
    typeof options?.syncEpoch === 'number' && Number.isSafeInteger(options.syncEpoch)
      ? options.syncEpoch
      : 1
  loadedRangeKeys.clear()
  base = serverData
  pending = null
  latestCloudData = serverData
  pagingComplete = options?.pagingComplete !== false
  serverKarmaBalance =
    typeof options?.serverKarmaBalance === 'number' &&
    Number.isFinite(options.serverKarmaBalance)
      ? options.serverKarmaBalance
      : null
  conflictState = null
  const loadedRecords = countLoadedPagedRecords(serverData)
  pagingCursorVersion = pageVersion()
  updatePagingSnapshot({
    hasMore: !pagingComplete,
    nextOffset: !pagingComplete ? (options?.pagingNextOffset ?? 50) : null,
    loading: false,
    totalRecords: options?.pagingTotalRecords ?? loadedRecords,
    loadedRecords,
    rangeLoading: false,
    rangeProgress: null,
  })
  sending = false
  reconciling = false
  shopActionRunning = false
  conflictRetries = 0

  const cached: CachedAccountData | null = options?.webCache ?? (options?.repository
    ? options.cachedEnvelope?.pendingSync
      ? {
          revision: options.cachedEnvelope.syncedRevision,
          pending: true,
          data: options.cachedEnvelope.data,
          base: options.cachedEnvelope.syncBase ?? undefined,
        }
      : null
    : readCache(id))
  isolatedConflicts = options?.repository
    ? options.cachedEnvelope?.isolatedConflicts ?? null
    : cached?.isolatedConflicts ?? null

  if (cached?.pending) {
    pending = cached.data
    latestCloudData = cached.data
    if (options?.webCache) {
      base = cached.base ?? null
      setStatus(
        base ? 'offline' : 'error',
        base
          ? '有待同步变更，联网后自动同步'
          : '本地草稿缺少同步基础，草稿已保留，请导出或核对服务端版本',
      )
      return cached.data
    }
    if (cached.revision === revision) {
      base = serverData
      setStatus('syncing', '正在同步本地草稿')
      void flush()
    } else {
      const merged = cached.base && (
        mergeAccountData(cached.base, cached.data, serverData) ??
        (pagingComplete && (cached.syncEpoch ?? options?.cachedEnvelope?.syncEpoch ?? syncEpoch) === syncEpoch
          ? isolateMergeFailure(id, cached.base, cached.data, serverData, serverRevision)
          : null)
      )
      if (merged) {
        if (isSamePersistentData(merged, serverData)) {
          pending = null
          writeCache(id, serverData, revision, false)
          setStatus('saved', '已同步')
          return serverData
        }
        pending = merged
        writeCache(id, merged, revision, true)
        setStatus('syncing', '正在合并同步')
        void flush()
        return merged
      }
      base = cached.base ?? null
      conflictState = {
        localRevision: cached.revision,
        serverRevision: revision,
        baseData: cached.base ?? null,
        localData: cached.data,
        serverData,
        detectedAt: new Date().toISOString(),
      }
      setStatus('conflict', '两端修改有冲突，请查看差异并选择保留版本')
    }
    return cached.data
  }
  writeCache(id, serverData, revision, false)
  setStatus('saved', '已同步')
  return serverData
}

export function stopAccount() {
  generation += 1
  resetRealtimeState()
  localMode = false
  localData = null
  localPersist = null
  cloudRepo = null
  cloudNamespace = null
  latestCloudData = null
  userId = null
  pending = null
  base = null
  isolatedConflicts = null
  sending = false
  reconciling = false
  shopActionRunning = false
  conflictRetries = 0
  setStatus('idle')
}

export function saveAccountData(data: PersistentData) {
  if (localMode) {
    localData = data
    const persist = localPersist
    if (persist) {
      void persist(data).catch(() => {
        setStatus('error', '本机快照保存失败')
      })
    }
    return
  }
  if (!userId) {
    savePersistentData(data)
    return
  }
  const visible = pending ?? latestCloudData ?? base
  if (isolatedConflicts?.epoch === syncEpoch && visible) {
    const result = separateIsolatedDraft(data, visible, isolatedConflicts)
    data = result.upload
    isolatedConflicts = result.conflicts
  }
  pending = data
  conflictRetries = 0
  writeCache(userId, data, revision, true)
  if (hasUnverifiedWebDraft()) return
  if (shopActionRunning) {
    setStatus('syncing', '正在同步')
    return
  }
  if (
    snapshot.status !== 'conflict' &&
    snapshot.status !== 'auth_expired' &&
    !shopActionRunning
  ) {
    if (!sending && !reconciling) {
      setStatus('syncing', '正在同步')
      scheduleFlush(generation)
    }
  }
}

/**
 * Background reconciliation for cloud-synced accounts (after offline boot,
 * network recovery, app resume, or manual "立即同步").
 */
export async function reconcileCloudAccount(pullFirst = false): Promise<void> {
  if (
    localMode ||
    !userId ||
    hasUnverifiedWebDraft() ||
    sending ||
    reconciling ||
    shopActionRunning ||
    snapshot.status === 'conflict'
  ) {
    return
  }
  if (pending) {
    // Only short-circuit to flush when no newer remote revision/epoch needs pulling first
    const needRemotePull =
      pullFirst || pendingTargetRevision > revision ||
      (pendingTargetEpoch !== null && pendingTargetEpoch !== syncEpoch)
    if (!needRemotePull) {
      if (snapshot.status === 'auth_expired') {
        setStatus('syncing', '正在同步')
      }
      await flush()
      return
    }
  }
  reconciling = true
  clearCoordinatorTimers()
  const currentGeneration = generation
  const currentUserId = userId
  let allowFollowup = true
  try {
    let remote: PersistentData | null = null
    let remoteRevision = revision
    let remoteEpoch = syncEpoch
    let remoteSummary: DataSummary | null = null
    let isEpochChanged =
      pendingTargetEpoch !== null && pendingTargetEpoch !== syncEpoch

    // Always prefer lightweight /api/data/diff (~200 B when unchanged; sends digest only when full cache is loaded)
    if (base && !isolatedConflicts) {
      try {
        const digestParam = pagingComplete
          ? `&digest=${encodeURIComponent(computeDataDigests(base).overall)}`
          : ''
        const epochParam = `&sinceEpoch=${encodeURIComponent(String(syncEpoch))}`
        const diffRes = await apiRequest<DataDiffResponse>(
          `/api/data/diff?sinceRevision=${encodeURIComponent(String(revision))}${epochParam}${digestParam}`,
        )
        if (generation !== currentGeneration || userId !== currentUserId) return
        if (
          typeof diffRes.syncEpoch === 'number' &&
          Number.isSafeInteger(diffRes.syncEpoch)
        ) {
          if (diffRes.syncEpoch !== syncEpoch) {
            isEpochChanged = true
          }
          remoteEpoch = diffRes.syncEpoch
        }
        if (diffRes.reason === 'epoch-changed') {
          isEpochChanged = true
        }
        if (diffRes.summary) {
          remoteSummary = diffRes.summary
          serverKarmaBalance = diffRes.summary.karmaBalance
        }
        if (diffRes.status === 'up-to-date') {
          syncEpoch = remoteEpoch
          pendingTargetEpoch = null
          if (!pending) {
            hydrateMerged?.(base, { serverKarmaBalance })
            setStatus('saved', '已同步')
          } else {
            // Will flush in finally block after reconciling=false
          }
          return
        }
        if (diffRes.status === 'diff' && diffRes.patch && !isEpochChanged) {
          const patched = applyDataPatch(base, diffRes.patch)
          const digestOk =
            !pagingComplete ||
            computeDataDigests(patched).overall === diffRes.digests.overall
          if (digestOk) {
            remote = patched
            remoteRevision = diffRes.revision
          }
        }
      } catch (diffCause) {
        if (diffCause instanceof ApiRequestError && diffCause.status === 401) {
          throw diffCause
        }
        if (isNetworkFailure(diffCause)) {
          throw diffCause
        }
        // Older server (404) or fallback -> bootstrap below
      }
    }

    if (!remote) {
      // Fallback uses paged /api/data/bootstrap?limit=50 instead of downloading full DB!
      let bootstrap: DataBootstrapResponse | null = null
      if (!isolatedConflicts) {
        try {
          bootstrap = await apiRequest<DataBootstrapResponse>(
            '/api/data/bootstrap?limit=50',
            { cache: 'no-store' },
          )
        } catch (bootCause) {
          if (!(bootCause instanceof ApiRequestError) || bootCause.status !== 404) {
            throw bootCause
          }
        }
      }
      if (generation !== currentGeneration || userId !== currentUserId) return
      if (bootstrap) {
        const parsed = migratePersistentData(bootstrap.payload)
        if (!parsed) throw new Error('服务端数据格式无效')
        remote = parsed
        remoteRevision = bootstrap.revision
        if (
          typeof bootstrap.syncEpoch === 'number' &&
          Number.isSafeInteger(bootstrap.syncEpoch)
        ) {
          if (bootstrap.syncEpoch !== syncEpoch) isEpochChanged = true
          remoteEpoch = bootstrap.syncEpoch
        }
        remoteSummary = bootstrap.summary
        serverKarmaBalance = bootstrap.summary.karmaBalance
        pagingComplete = !bootstrap.paging.hasMore
        loadedRangeKeys.clear()
        pagingCursorVersion = pageVersion(remoteRevision, remoteEpoch)
        updatePagingSnapshot({
          hasMore: bootstrap.paging.hasMore,
          nextOffset: bootstrap.paging.hasMore ? bootstrap.paging.limit : null,
          loading: false,
          totalRecords: countSummaryRecords(bootstrap.summary),
          loadedRecords: countLoadedPagedRecords(parsed),
        })
      } else {
        const latest = await apiRequest<{
          revision: number
          syncEpoch?: number
          payload: unknown
        }>('/api/data', { cache: 'no-store' })
        if (generation !== currentGeneration || userId !== currentUserId) return
        const parsed = migratePersistentData(latest.payload)
        if (!parsed) throw new Error('服务端数据格式无效')
        remote = parsed
        remoteRevision = latest.revision
        if (
          typeof latest.syncEpoch === 'number' &&
          Number.isSafeInteger(latest.syncEpoch)
        ) {
          if (latest.syncEpoch !== syncEpoch) isEpochChanged = true
          remoteEpoch = latest.syncEpoch
        }
        serverKarmaBalance = null
        pagingComplete = true
        updatePagingSnapshot({
          hasMore: false,
          nextOffset: null,
          loading: false,
          totalRecords: countLoadedPagedRecords(parsed),
          loadedRecords: countLoadedPagedRecords(parsed),
        })
      }
    }
    if (generation !== currentGeneration || userId !== currentUserId) return

    // Admin backup restore / data generation changed: NEVER auto-merge or auto-write pre-restore edits!
    if (isEpochChanged) {
      syncEpoch = remoteEpoch
      pendingTargetEpoch = null
      if (pending) {
        const isolatedLocal = pending
        const oldBase = base
        const oldRevision = revision
        pending = null
        revision = remoteRevision
        base = remote
        conflictState = {
          localRevision: oldRevision,
          serverRevision: remoteRevision,
          baseData: oldBase,
          localData: isolatedLocal,
          serverData: remote,
          detectedAt: new Date().toISOString(),
          reason: 'epoch-changed',
        }
        writeCache(currentUserId, remote, revision, false, pagingComplete)
        hydrateMerged?.(remote, { serverKarmaBalance })
        setStatus(
          'conflict',
          '服务端已执行数据恢复，旧设备未同步草稿已隔离，请确认保留版本',
        )
        return
      }
      revision = remoteRevision
      base = remote
      writeCache(currentUserId, remote, revision, false, pagingComplete)
      hydrateMerged?.(remote, { serverKarmaBalance })
      setStatus('saved', '已同步')
      return
    }

    syncEpoch = remoteEpoch
    pendingTargetEpoch = null

    if (pending) {
      if (remoteRevision === revision && base && isSamePersistentData(base, remote)) {
        return
      }
      if (base && isEmptyDataPatch(computeDataPatch(base, pending))) {
        revision = remoteRevision
        base = remote
        pending = null
        conflictState = null
        writeCache(currentUserId, remote, revision, false, pagingComplete)
        hydrateMerged?.(remote, { serverKarmaBalance })
        setStatus('saved', '已同步')
        return
      }
      const candidate = base && (
        mergeAccountData(base, pending, remote) ??
        (pagingComplete ? isolateMergeFailure(currentUserId, base, pending, remote, remoteRevision) : null)
      )
      const merged = candidate ? reconcileIsolated(remote, candidate) : null
      if (!merged) {
        const hydratedLocal = fillUnloadedRecordsFromRemote(
          base,
          pending,
          remote,
          pagingComplete,
        )
        conflictState = {
          localRevision: revision,
          serverRevision: remoteRevision,
          baseData: base,
          localData: hydratedLocal,
          serverData: remote,
          detectedAt: new Date().toISOString(),
          reason: 'merge-conflict',
        }
        writeCache(currentUserId, hydratedLocal, revision, true, pagingComplete)
        setStatus('conflict', '两端修改有冲突，请查看差异并选择保留版本')
        return
      }
      revision = remoteRevision
      base = remote
      if (isSamePersistentData(merged, remote)) {
        pending = null
        conflictState = null
        writeCache(currentUserId, remote, revision, false, pagingComplete)
        hydrateMerged?.(remote, { serverKarmaBalance })
        setStatus('saved', '已同步')
      } else {
        pending = merged
        writeCache(currentUserId, merged, revision, true, pagingComplete)
        hydrateMerged?.(merged, { serverKarmaBalance })
        setStatus('syncing', '正在合并同步')
      }
      return
    }

    if (
      remoteRevision !== revision ||
      !base ||
      !isSamePersistentData(base, remote) ||
      remoteSummary || isolatedConflicts
    ) {
      revision = remoteRevision
      base = remote
      const visible = reconcileIsolated(remote, remote)
      pending = isSamePersistentData(visible, remote) ? null : visible
      writeCache(currentUserId, visible, revision, Boolean(pending), pagingComplete)
      hydrateMerged?.(visible, { serverKarmaBalance })
    }
    setStatus('saved', '已同步')
  } catch (cause) {
    allowFollowup = !pullFirst
    if (generation !== currentGeneration || userId !== currentUserId) return
    if (cause instanceof ApiRequestError && cause.status === 401) {
      setStatus('auth_expired', '登录已过期，请重新登录同步')
    } else if (isNetworkFailure(cause)) {
      setStatus('offline', '当前离线，联网后自动同步')
    } else {
      setStatus('error', '同步失败，稍后重试')
    }
  } finally {
    if (generation === currentGeneration) {
      reconciling = false
      if (allowFollowup && !shopActionRunning && !isBlockedSyncStatus()) {
        if (pending) {
          void flush()
        } else if (
          pendingTargetRevision > revision ||
          (pendingTargetEpoch !== null && pendingTargetEpoch !== syncEpoch)
        ) {
          void reconcileCloudAccount()
        }
      }
    }
  }
}

export function setAccountPageSize(nextSize: number) {
  const safeSize = Math.max(20, Math.min(500, Math.floor(Number(nextSize) || 100)))
  try {
    window.localStorage.setItem(PAGE_SIZE_STORAGE_KEY, String(safeSize))
  } catch {
    // ignore storage errors
  }
  updatePagingSnapshot({ pageSize: safeSize })
}

function localDateBoundaryIso(dateKey: string, isEnd: boolean): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim())
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2]) - 1
  const day = Number(m[3])
  const date = isEnd
    ? new Date(year, month, day, 23, 59, 59, 999)
    : new Date(year, month, day, 0, 0, 0, 0)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function pageVersion(pageRevision = revision, pageEpoch = syncEpoch): string {
  return `${generation}:${pageEpoch}:${pageRevision}`
}

function capturePageContext(id: string) {
  return {
    id,
    generation,
    version: pageVersion(),
    revision,
    syncEpoch,
    base,
    nextOffset: pagingSnapshot.nextOffset,
    totalRecords: pagingSnapshot.totalRecords,
  }
}

type PageContext = ReturnType<typeof capturePageContext>

function isPageAccountCurrent(context: PageContext): boolean {
  return !localMode && userId === context.id && generation === context.generation
}

function isPageCoverageCurrent(context: PageContext): boolean {
  return (
    isPageAccountCurrent(context) &&
    context.version === pageVersion() &&
    base === context.base &&
    !pagingComplete &&
    pagingSnapshot.hasMore &&
    pagingSnapshot.nextOffset === context.nextOffset &&
    pagingSnapshot.totalRecords === context.totalRecords
  )
}

function matchesPageRequest(
  context: PageContext,
  page: DataPageAllResponse,
  offset: number,
  limit: number,
): boolean {
  if (
    !isPageCoverageCurrent(context) ||
    (page.accountId !== undefined && page.accountId !== context.id) ||
    page.revision !== context.revision ||
    (page.syncEpoch !== undefined && page.syncEpoch !== context.syncEpoch) ||
    page.collection !== 'all' ||
    page.offset !== offset ||
    page.limit !== limit ||
    !page.collections
  ) return false

  const completeSlice = PAGED_COLLECTIONS.every((name) => {
    const collection = page.collections[name]
    return collection &&
      Number.isSafeInteger(collection.total) &&
      collection.total >= 0 &&
      Array.isArray(collection.items) &&
      collection.items.length === Math.min(limit, Math.max(0, collection.total - offset))
  })
  if (!completeSlice) return false
  const hasMore = PAGED_COLLECTIONS.some((name) => page.collections[name].total > offset + limit)
  return page.hasMore === hasMore && page.nextOffset === (hasMore ? offset + limit : null)
}

function mergeAccountPages(pages: DataPageAllResponse[]): PersistentData {
  const mergePages = (data: PersistentData) =>
    pages.reduce((current, page) => mergePagedCollections(current, page.collections), data)
  // Range fills and a restarted cursor can overlap records the draft has deleted.
  const localChanges = pending && base ? computeDataPatch(base, pending) : null
  const merged = mergePages(pending ?? latestCloudData ?? base!)
  const visible = localChanges ? applyDataPatch(merged, localChanges) : merged
  if (base) base = mergePages(base)
  if (pending) pending = visible
  latestCloudData = visible
  return visible
}

export async function loadAccountRange(
  range: { start: string; end: string },
  options?: { pageSize?: number; maxConcurrency?: number },
): Promise<boolean> {
  if (localMode || !userId || pagingComplete) return false
  const fromIso = localDateBoundaryIso(range.start, false)
  const toIso = localDateBoundaryIso(range.end, true)
  if (!fromIso || !toIso || fromIso > toIso) return false

  const id = userId
  const context = capturePageContext(id)
  const rangeKey = `${id}:${context.version}:${range.start}:${range.end}`
  if (loadedRangeKeys.has(rangeKey)) return false

  const effectivePageSize = Math.max(
    20,
    Math.min(500, Math.floor(options?.pageSize ?? pagingSnapshot.pageSize ?? 100)),
  )
  const concurrency = Math.max(
    1,
    Math.min(4, Math.floor(options?.maxConcurrency ?? 3)),
  )
  const seq = ++rangeRequestSeq
  updatePagingSnapshot({
    rangeLoading: true,
    rangeProgress: { loadedPages: 0, totalPages: 1 },
  })

  const fetchRangePage = async (offset: number) => {
    const page = await apiRequest<DataPageAllResponse>(
      `/api/data/page?collection=all&offset=${encodeURIComponent(String(offset))}&limit=${encodeURIComponent(String(effectivePageSize))}&from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`,
    )
    if (seq !== rangeRequestSeq || !matchesPageRequest(context, page, offset, effectivePageSize)) {
      throw new Error('分页范围已变化')
    }
    return page
  }

  try {
    const firstPage = await fetchRangePage(0)

    const maxTotal = Math.max(
      0,
      ...Object.values(firstPage.collections).map((c) => c?.total ?? 0),
    )
    const totalPages = Math.max(1, Math.ceil(maxTotal / effectivePageSize))
    let completedPages = 1
    if (seq === rangeRequestSeq) {
      updatePagingSnapshot({
        rangeLoading: totalPages > 1,
        rangeProgress: { loadedPages: completedPages, totalPages },
      })
    }

    const pages: DataPageAllResponse[] = [firstPage]
    if (totalPages > 1) {
      const offsets: number[] = []
      for (let pageIdx = 1; pageIdx < totalPages; pageIdx += 1) {
        offsets.push(pageIdx * effectivePageSize)
      }
      let cursor = 0
      const workers = Array.from(
        { length: Math.min(concurrency, offsets.length) },
        async () => {
          while (cursor < offsets.length) {
            const offset = offsets[cursor++]
            if (offset === undefined) break
            const page = await fetchRangePage(offset)
            if (PAGED_COLLECTIONS.some((name) =>
              page.collections[name].total !== firstPage.collections[name].total
            )) throw new Error('分页范围总数已变化')
            pages.push(page)
            completedPages += 1
            if (seq === rangeRequestSeq) {
              updatePagingSnapshot({
                rangeLoading: true,
                rangeProgress: { loadedPages: completedPages, totalPages },
              })
            }
          }
        },
      )
      await Promise.all(workers)
    }
    if (seq !== rangeRequestSeq || !isPageCoverageCurrent(context)) return false

    const mergedVisible = mergeAccountPages(pages)
    // A date range does not establish coverage of the unfiltered cursor.
    updatePagingSnapshot({ loadedRecords: countLoadedPagedRecords(mergedVisible) })
    writeCache(id, mergedVisible, revision, Boolean(pending), pagingComplete)
    hydrateMerged?.(mergedVisible, { serverKarmaBalance })
    loadedRangeKeys.add(rangeKey)
    return true
  } catch {
    return false
  } finally {
    if (isPageAccountCurrent(context) && seq === rangeRequestSeq) {
      rangeRequestSeq += 1
      updatePagingSnapshot({ rangeLoading: false, rangeProgress: null })
    }
  }
}

export async function loadNextAccountPage(
  pageSize = pagingSnapshot.pageSize,
): Promise<boolean> {
  if (
    localMode ||
    !userId ||
    pagingSnapshot.loading ||
    !pagingSnapshot.hasMore ||
    pagingSnapshot.nextOffset === null
  ) {
    return false
  }
  const id = userId
  const context = capturePageContext(id)
  const seq = ++nextPageRequestSeq
  const offset = context.version === pagingCursorVersion ? pagingSnapshot.nextOffset : 0
  const limit = Math.max(1, Math.min(500, Math.floor(Number(pageSize) || 100)))
  updatePagingSnapshot({ loading: true })
  try {
    const page = await apiRequest<DataPageAllResponse>(
      `/api/data/page?collection=all&offset=${encodeURIComponent(String(offset))}&limit=${encodeURIComponent(String(limit))}`,
    )
    if (seq !== nextPageRequestSeq || !matchesPageRequest(context, page, offset, limit)) return false
    const mergedVisible = mergeAccountPages([page])
    const done = !page.hasMore || page.nextOffset === null
    pagingComplete = done
    pagingCursorVersion = context.version
    updatePagingSnapshot({
      hasMore: !done,
      nextOffset: done ? null : page.nextOffset,
      loading: false,
      loadedRecords: countLoadedPagedRecords(mergedVisible),
    })
    writeCache(id, mergedVisible, revision, Boolean(pending), done)
    hydrateMerged?.(mergedVisible, { serverKarmaBalance })
    return true
  } catch {
    return false
  } finally {
    if (isPageAccountCurrent(context) && seq === nextPageRequestSeq && pagingSnapshot.loading) {
      updatePagingSnapshot({ loading: false })
    }
  }
}

export function getAccountPagingSnapshot(): AccountPagingSnapshot {
  return pagingSnapshot
}

export function subscribeAccountPaging(listener: () => void) {
  pagingListeners.add(listener)
  return () => pagingListeners.delete(listener)
}

export function getSyncConflictState(): SyncConflictState | null {
  if (isolatedConflicts && base) {
    return {
      localRevision: isolatedConflicts.revision,
      serverRevision: revision,
      serverEpoch: syncEpoch,
      baseData: overlayIsolatedAncestor(base, isolatedConflicts),
      localData: overlayIsolatedLocal(base, isolatedConflicts),
      serverData: base,
      detectedAt: isolatedConflicts.detectedAt,
      isolated: isolatedConflicts,
    }
  }
  return conflictState
}

export async function fetchLatestConflictState(): Promise<SyncConflictState> {
  if (!userId) throw new Error('未登录')
  const scoped = isolatedConflicts && getSyncConflictState()
  if (scoped) return scoped
  const latest = await apiRequest<{ revision: number; payload: unknown }>(
    '/api/data',
    { cache: 'no-store' },
  )
  const serverData = migratePersistentData(latest.payload)
  if (!serverData) throw new Error('服务端数据格式无效')
  const rawLocalSnap = pending ?? latestCloudData ?? base ?? serverData
  const localDataSnap = fillUnloadedRecordsFromRemote(
    base,
    rawLocalSnap,
    serverData,
    pagingComplete,
  )
  const next: SyncConflictState = {
    localRevision: revision,
    serverRevision: latest.revision,
    baseData: base,
    localData: localDataSnap,
    serverData,
    detectedAt: new Date().toISOString(),
  }
  conflictState = next
  return next
}

export async function resolveConflictWithServer(): Promise<PersistentData> {
  if (!userId) throw new Error('未登录')
  if (isolatedConflicts) throw new Error('请重新打开待处理差异')
  const state = conflictState ?? (await fetchLatestConflictState())
  const id = userId
  conflictState = null
  pending = null
  conflictRetries = 0
  revision = state.serverRevision
  base = state.serverData
  serverKarmaBalance = null
  pagingComplete = true
  updatePagingSnapshot({
    hasMore: false,
    nextOffset: null,
    loading: false,
    totalRecords: countLoadedPagedRecords(state.serverData),
    loadedRecords: countLoadedPagedRecords(state.serverData),
  })
  writeCache(id, state.serverData, revision, false, true)
  hydrateMerged?.(state.serverData, { serverKarmaBalance: null })
  setStatus('saved', '已采用服务端版本')
  return state.serverData
}

export async function resolveConflictWithCustom(
  chosenData: PersistentData,
): Promise<PersistentData> {
  if (!userId) throw new Error('未登录')
  if (isolatedConflicts) throw new Error('请重新打开待处理差异')
  const state = conflictState ?? (await fetchLatestConflictState())
  const id = userId
  setStatus('syncing', '正在保存所选版本')
  const result = await apiRequest<{ revision: number }>('/api/data', {
    method: 'PUT',
    body: JSON.stringify({
      revision: state.serverRevision,
      payload: { ...chosenData, schemaVersion: DATA_SCHEMA_VERSION },
    }),
  })
  conflictState = null
  pending = null
  conflictRetries = 0
  revision = result.revision
  base = chosenData
  serverKarmaBalance = null
  pagingComplete = true
  updatePagingSnapshot({
    hasMore: false,
    nextOffset: null,
    loading: false,
    totalRecords: countLoadedPagedRecords(chosenData),
    loadedRecords: countLoadedPagedRecords(chosenData),
  })
  writeCache(id, chosenData, revision, false, true)
  hydrateMerged?.(chosenData, { serverKarmaBalance: null })
  setStatus('saved', '已按所选版本覆盖同步')
  return chosenData
}

export async function resolveConflictWithLocal(): Promise<PersistentData> {
  const state = conflictState ?? (await fetchLatestConflictState())
  return resolveConflictWithCustom(state.localData)
}

export async function resolveIsolatedConflict(
  observed: SyncConflictState,
  chosen: PersistentData,
): Promise<void> {
  const selected = observed.isolated
  const id = userId
  const expectedGeneration = generation
  const observedBase = base
  const staleMessage = '服务端版本已变化，请重新打开差异并核对'
  if (!id || !observedBase || !selected || selected !== isolatedConflicts || observed.serverRevision !== revision ||
      selected.epoch !== syncEpoch || observed.serverEpoch !== syncEpoch) throw new Error(staleMessage)
  if (snapshot.status === 'conflict') throw new Error('另有整组同步冲突，局部提交已暂停')
  if (sending || reconciling || shopActionRunning) throw new Error('正在同步，请稍后重试')
  const stillCurrent = () => userId === id && generation === expectedGeneration
  sending = true
  let pullAgain = false
  try {
    const latest = await apiRequest<{
      revision: number
      syncEpoch?: number
      supportsConflictEpoch?: boolean
      payload: unknown
    }>('/api/data', { cache: 'no-store' })
    if (!stillCurrent() || selected !== isolatedConflicts) throw new Error(staleMessage)
    if (latest.supportsConflictEpoch !== true || latest.syncEpoch === undefined) {
      throw new Error('服务端需升级后才能提交局部解决，草稿已保留')
    }
    if (latest.revision !== observed.serverRevision || latest.syncEpoch !== selected.epoch) {
      pullAgain = true
      throw new Error(staleMessage)
    }
    const serverData = migratePersistentData(latest.payload)
    if (!serverData) throw new Error('服务端数据格式无效')
    if (!isolatedRecordsAreOrdinary(serverData, selected)) {
      throw new Error('记录已关联计时，草稿已保留')
    }
    const target = selectIsolatedGroups(serverData, chosen, selected)
    const result = await apiRequest<{ revision: number }>('/api/data/diff', {
      method: 'PATCH',
      body: JSON.stringify({
        baseRevision: latest.revision,
        baseEpoch: latest.syncEpoch,
        patch: computeDataPatch(serverData, target),
        clientDigest: computeDataDigests(target).overall,
      }),
    })
    if (!stillCurrent()) return
    revision = result.revision
    base = target
    pagingComplete = true
    serverKarmaBalance = null
    if (isolatedConflicts === selected) isolatedConflicts = null
    if (pending) {
      const queued = constrainIsolatedChoice(pending, observedBase, selected)
      const rebased = mergeAccountData(observedBase, queued, target)
      if (!rebased) {
        conflictState = {
          localRevision: observed.serverRevision,
          serverRevision: revision,
          baseData: observedBase,
          localData: queued,
          serverData: target,
          detectedAt: new Date().toISOString(),
          reason: 'merge-conflict',
        }
        writeCache(id, queued, revision, true, false)
        setStatus('conflict', '局部差异已提交，其他草稿仍需核对')
        return
      }
      pending = isSamePersistentData(rebased, target) ? null : rebased
    }
    const visible = pending ?? target
    updatePagingSnapshot({
      hasMore: false, nextOffset: null, loading: false,
      totalRecords: countLoadedPagedRecords(target), loadedRecords: countLoadedPagedRecords(visible),
    })
    writeCache(id, visible, revision, Boolean(pending))
    hydrateMerged?.(visible, { serverKarmaBalance })
    setStatus(pending ? 'syncing' : 'saved', pending ? '正在同步' : '已处理差异')
  } catch (cause) {
    if (cause instanceof ApiRequestError && cause.status === 409 && cause.code === ApiErrorCode.REVISION_CONFLICT) {
      pullAgain = true
      throw new Error(staleMessage)
    }
    throw cause
  } finally {
    if (stillCurrent()) {
      sending = false
      if (!isBlockedSyncStatus()) {
        if (pullAgain || pendingTargetRevision > revision || pendingTargetEpoch !== null) {
          void reconcileCloudAccount(true)
        } else if (pending) {
          void flush()
        }
      }
    }
  }
}
export async function loadRemainingAccountPages(
  id: string,
  initialOffset: number,
  pageSize = 100,
): Promise<void> {
  const context = capturePageContext(id)
  if (context.nextOffset !== initialOffset) return
  while (isPageAccountCurrent(context) && pagingSnapshot.hasMore) {
    if (!(await loadNextAccountPage(pageSize))) return
  }
}

export function resumeAfterReauth(): void {
  if (!userId || localMode) return
  if (snapshot.status === 'auth_expired') {
    setStatus(pending ? 'syncing' : 'idle', pending ? '正在同步' : '')
  }
  void reconcileCloudAccount()
}

function waitForSynced(): Promise<void> {
  if (!userId) return Promise.reject(new Error('未登录'))
  if (!pending && !sending && snapshot.status === 'saved') return Promise.resolve()
  if (snapshot.status === 'offline')
    return Promise.reject(new Error('兑换需联网确认余额，请联网后重试'))
  if (snapshot.status === 'auth_expired')
    return Promise.reject(new Error('登录已过期，请先重新登录'))
  if (snapshot.status === 'error' || snapshot.status === 'conflict')
    return Promise.reject(new Error(snapshot.message || '请先完成数据同步'))
  return new Promise((resolve, reject) => {
    const initialGeneration = generation
    const unsubscribe = subscribeAccountSync(() => {
      if (
        generation !== initialGeneration ||
        !userId ||
        snapshot.status === 'offline' ||
        snapshot.status === 'auth_expired' ||
        snapshot.status === 'error' ||
        snapshot.status === 'conflict'
      ) {
        unsubscribe()
        reject(
          new Error(
            snapshot.status === 'offline'
              ? '兑换需联网确认余额，请联网后重试'
              : snapshot.message || '账号已切换或同步失败',
          ),
        )
      } else if (!pending && snapshot.status === 'saved') {
        unsubscribe()
        resolve()
      }
    })
  })
}

export async function runShopAction(
  type: 'wish' | 'asset' | 'fulfill',
  id: string,
): Promise<PersistentData> {
  if (localMode) {
    if (shopActionRunning || !localData) throw new Error('正在处理上一项操作')
    shopActionRunning = true
    try {
      const next = applyLocalShopAction(localData, type, id)
      localData = next
      if (localPersist) {
        await localPersist(next)
      }
      hydrateMerged?.(next)
      return next
    } finally {
      shopActionRunning = false
    }
  }
  await waitForSynced()
  if (shopActionRunning || !userId || !base) throw new Error('正在处理上一项操作')
  shopActionRunning = true
  const initialGeneration = generation
  const accountId = userId
  const prior = base
  try {
    const result = await apiRequest<{ revision: number; payload: unknown }>(
      type === 'wish'
        ? '/api/shop/redeem'
        : type === 'fulfill'
          ? '/api/shop/fulfill'
          : '/api/shop/actions',
      {
        method: 'POST',
        body: JSON.stringify(
          type === 'asset' ? { revision, type, id } : { revision, id },
        ),
      },
    )
    const data = migratePersistentData(result.payload)
    if (!data) throw new Error('服务端数据格式无效')
    if (generation !== initialGeneration || userId !== accountId)
      throw new Error('账号已切换')
    revision = result.revision
    base = data
    if (pending) {
      const merged = mergeAccountData(prior, pending, data)
      if (!merged) {
        writeCache(accountId, pending, revision, true)
        setStatus('conflict', '收获操作已完成，但本地修改有冲突')
        throw new Error('收获操作已完成，但本地修改有冲突')
      }
      pending = merged
      writeCache(accountId, merged, revision, true)
      hydrateMerged?.(merged)
      setStatus('syncing', '正在同步')
      return merged
    }
    writeCache(accountId, data, revision, false)
    hydrateMerged?.(data)
    setStatus('saved', '已同步')
    return data
  } catch (cause) {
    if (isNetworkFailure(cause)) {
      throw new Error('兑换需联网确认余额，请联网后重试')
    }
    if (
      (type === 'wish' || type === 'fulfill') &&
      cause instanceof ApiRequestError &&
      cause.status === 404
    )
      throw new Error(
        `当前服务端缺少${type === 'wish' ? '兑换' : '兑现'}接口，请更新并重启服务端`,
      )
    if (
      cause instanceof ApiRequestError &&
      cause.code === ApiErrorCode.REVISION_CONFLICT &&
      generation === initialGeneration &&
      userId === accountId &&
      !pending
    ) {
      try {
        const latest = await apiRequest<{ revision: number; payload: unknown }>(
          '/api/data',
        )
        const data = migratePersistentData(latest.payload)
        if (data && generation === initialGeneration && userId === accountId) {
          revision = latest.revision
          base = data
          writeCache(accountId, data, revision, false)
          hydrateMerged?.(data)
          setStatus('saved', '已同步')
        }
      } catch {
        /* keep current data and original error */
      }
    }
    throw cause
  } finally {
    shopActionRunning = false
    if (pending && snapshot.status === 'syncing') void flush()
  }
}

export function retryAccountSync() {
  if (hasUnverifiedWebDraft()) return
  if (
    (snapshot.status === 'error' || snapshot.status === 'offline') &&
    pending
  ) {
    conflictRetries = 0
    setStatus('syncing', '正在重试')
    void flush()
  } else if (snapshot.status === 'error' || snapshot.status === 'offline') {
    void reconcileCloudAccount()
  }
}

export async function loadServerAccount() {
  if (!userId) throw new Error('未登录')
  const id = userId
  const repo = cloudRepo
  const namespace = cloudNamespace
  const currentGeneration = generation
  if (isolatedConflicts) {
    if (sending || reconciling || shopActionRunning || snapshot.status === 'conflict') {
      throw new Error('本地仍有待核对的草稿，请稍后重试')
    }
    await reconcileCloudAccount(true)
    if (generation !== currentGeneration || userId !== id) throw new Error('账号已切换')
    if (snapshot.status === 'offline' || snapshot.status === 'error' || snapshot.status === 'auth_expired') {
      throw new Error(snapshot.message)
    }
    const visible = pending ?? latestCloudData ?? base
    if (!visible) throw new Error('未获得服务端版本')
    return visible
  }
  const result = await apiRequest<{ revision: number; payload: unknown }>(
    '/api/data',
  )
  const data = migratePersistentData(result.payload)
  if (!data) throw new Error('服务端数据格式无效')
  if (generation !== currentGeneration || userId !== id)
    throw new Error('账号已切换')
  if (repo && namespace) {
    return startAccount(id, result.revision, data, {
      repository: repo,
      namespace,
      cachedEnvelope: null,
    })
  }
  window.localStorage.removeItem(cacheKey(id))
  return startAccount(id, result.revision, data)
}

export function currentDraft() {
  if (localMode) return localData
  if (cloudRepo) return pending ?? latestCloudData
  return userId ? (readCache(userId)?.data ?? null) : null
}

export function hasAccountDraft(id: string) {
  const cached = readCache(id)
  return cached?.pending === true || Boolean(cached?.isolatedConflicts)
}

export function subscribeAccountSync(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getAccountSyncSnapshot() {
  return snapshot
}

export function setAccountDataHydrator(
  hydrate: (
    data: PersistentData,
    options?: { serverKarmaBalance?: number | null },
  ) => void,
) {
  hydrateMerged = hydrate
}

export async function checkSyncCursorConsistency(): Promise<void> {
  if (
    localMode ||
    !userId ||
    sending ||
    reconciling ||
    snapshot.status === 'conflict' ||
    snapshot.status === 'auth_expired'
  ) {
    return
  }
  const currentGen = generation
  try {
    const cursor = await apiRequest<{
      revision: number
      syncEpoch?: number
    }>('/api/sync/cursor', {
      headers: lastCursorEtag ? { 'If-None-Match': lastCursorEtag } : undefined,
    })
    if (generation !== currentGen) return
    if (
      cursor.revision > revision ||
      (typeof cursor.syncEpoch === 'number' && cursor.syncEpoch !== syncEpoch)
    ) {
      notifyRemoteSyncHint(cursor.revision, cursor.syncEpoch, currentGen)
    }
  } catch {
    // Fallback check is advisory; ignore transient errors
  }
}

export function startRealtimeSync(
  options?: Omit<
    SyncStreamOptions,
    'getLastRevision' | 'onConnected' | 'onSync' | 'onAuthExpired' | 'onCursorFallback'
  >,
): void {
  if (localMode || !userId) return
  if (activeStream && activeStream.isActive() && activeStreamGeneration === generation) {
    return
  }
  if (activeStream) {
    activeStream.stop()
    activeStream = null
  }
  const boundGeneration = generation
  lastStreamOptions = options ?? null
  activeStreamGeneration = boundGeneration
  activeStream = createSyncStream({
    ...options,
    getLastRevision: () => revision,
    onConnected: ({ revision: serverRev, syncEpoch: serverEpoch }) => {
      notifyRemoteSyncHint(serverRev, serverEpoch, boundGeneration)
    },
    onSync: ({ revision: serverRev }) => {
      notifyRemoteSyncHint(serverRev, undefined, boundGeneration)
    },
    onAuthExpired: () => {
      if (generation === boundGeneration) {
        setStatus('auth_expired', '登录已过期，请重新登录同步')
      }
    },
    onCursorFallback: () => {
      if (generation === boundGeneration) {
        void checkSyncCursorConsistency()
      }
    },
  })
  activeStream.start()
}

export function stopRealtimeSync(): void {
  clearCoordinatorTimers()
  if (activeStream) {
    activeStream.stop()
    activeStream = null
  }
  activeStreamGeneration = -1
}

export function pauseRealtimeSync(): void {
  stopRealtimeSync()
}

export function resumeRealtimeSync(): void {
  if (localMode || !userId) return
  startRealtimeSync(lastStreamOptions ?? undefined)
  // SSE `connected(revision)` will automatically trigger a diff pull ONLY if server is ahead.
  // Only force immediate reconcile/flush when there are unsent local edits or SSE is inactive.
  if (pending || !(activeStream?.isActive() ?? false)) {
    void reconcileCloudAccount()
  }
}

export function getRealtimeSyncDebugState() {
  return {
    generation,
    revision,
    syncEpoch,
    pendingTargetRevision,
    pendingTargetEpoch,
    sending,
    reconciling,
    streamActive: activeStream?.isActive() ?? false,
    streamConnectionCount: activeStream?.getActiveConnectionCount() ?? 0,
  }
}

export function configureSyncDebounceForTest(options: {
  debounceMs?: number
  maxWaitMs?: number
}) {
  if (typeof options.debounceMs === 'number' && options.debounceMs >= 0) {
    debounceMs = options.debounceMs
  }
  if (typeof options.maxWaitMs === 'number' && options.maxWaitMs >= 0) {
    maxWaitMs = options.maxWaitMs
  }
}
