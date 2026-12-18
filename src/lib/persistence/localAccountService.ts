import { emptyPersistentData, type PersistentData } from '../storage'
import {
  AtomicFileAccountRepository,
  namespaceKeyFor,
  type AccountNamespace,
  type AccountRepository,
  type AccountSnapshotEnvelope,
} from './accountRepository'
import { createNativeFileDriver } from './nativeFileDriver'

export const LOCAL_DEFAULT_NAMESPACE: AccountNamespace = {
  serverOrigin: null,
  accountId: 'default',
}

export interface LocalPersistenceSnapshot {
  backend: 'native-atomic-json' | 'web-local-storage'
  namespaceKey: string
  localVersion: number
  syncedRevision: number
  pendingSync: boolean
  updatedAt: string
  recoveredFromBackup: boolean
  saving: boolean
  lastError: string
}

let repository: AccountRepository | null = null
let currentInfo: LocalPersistenceSnapshot = {
  backend: 'native-atomic-json',
  namespaceKey: namespaceKeyFor(LOCAL_DEFAULT_NAMESPACE),
  localVersion: 0,
  syncedRevision: 0,
  pendingSync: false,
  updatedAt: '',
  recoveredFromBackup: false,
  saving: false,
  lastError: '',
}
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((listener) => listener())
}

function updateInfo(patch: Partial<LocalPersistenceSnapshot>) {
  currentInfo = { ...currentInfo, ...patch }
  emit()
}

export function getNativeAccountRepository(): AccountRepository {
  if (!repository) {
    repository = new AtomicFileAccountRepository(createNativeFileDriver())
  }
  return repository
}

export function subscribeLocalPersistence(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getLocalPersistenceSnapshot(): LocalPersistenceSnapshot {
  return currentInfo
}

export type BootstrapLocalResult =
  | { status: 'ready'; envelope: AccountSnapshotEnvelope; recoveredFromBackup: boolean }
  | { status: 'incompatible'; reason: string }

export async function bootstrapLocalAccount(
  repo: AccountRepository = getNativeAccountRepository(),
  namespace: AccountNamespace = LOCAL_DEFAULT_NAMESPACE,
): Promise<BootstrapLocalResult> {
  const loaded = await repo.load(namespace)
  if (loaded.status === 'incompatible') {
    updateInfo({
      backend: repo.getBackendName(),
      namespaceKey: namespaceKeyFor(namespace),
      lastError: loaded.reason,
    })
    return { status: 'incompatible', reason: loaded.reason }
  }

  if (loaded.status === 'ok') {
    const { envelope, recoveredFromBackup, migratedSchema } = loaded
    let finalEnvelope = envelope
    if (migratedSchema) {
      finalEnvelope = await repo.save(namespace, {
        data: envelope.data,
        syncedRevision: envelope.syncedRevision,
        pendingSync: envelope.pendingSync,
        syncBase: envelope.syncBase,
      })
    }
    updateInfo({
      backend: repo.getBackendName(),
      namespaceKey: finalEnvelope.namespaceKey,
      localVersion: finalEnvelope.localVersion,
      syncedRevision: finalEnvelope.syncedRevision,
      pendingSync: finalEnvelope.pendingSync,
      updatedAt: finalEnvelope.updatedAt,
      recoveredFromBackup,
      saving: false,
      lastError: '',
    })
    return { status: 'ready', envelope: finalEnvelope, recoveredFromBackup }
  }

  // Missing or unrecoverably corrupted (no backup): initialize clean local snapshot
  const initialEnvelope = await repo.save(namespace, {
    data: emptyPersistentData(),
    syncedRevision: 0,
    pendingSync: false,
    syncBase: null,
  })
  updateInfo({
    backend: repo.getBackendName(),
    namespaceKey: initialEnvelope.namespaceKey,
    localVersion: initialEnvelope.localVersion,
    syncedRevision: initialEnvelope.syncedRevision,
    pendingSync: initialEnvelope.pendingSync,
    updatedAt: initialEnvelope.updatedAt,
    recoveredFromBackup: false,
    saving: false,
    lastError:
      loaded.status === 'corrupted'
        ? `原本地快照已损坏（${loaded.reason}），已初始化新存储`
        : '',
  })
  return { status: 'ready', envelope: initialEnvelope, recoveredFromBackup: false }
}

export async function persistLocalAccountData(
  data: PersistentData,
  repo: AccountRepository = getNativeAccountRepository(),
  namespace: AccountNamespace = LOCAL_DEFAULT_NAMESPACE,
): Promise<AccountSnapshotEnvelope> {
  updateInfo({ saving: true, lastError: '' })
  try {
    const saved = await repo.save(namespace, {
      data,
      syncedRevision: 0,
      pendingSync: false,
      syncBase: null,
    })
    updateInfo({
      backend: repo.getBackendName(),
      namespaceKey: saved.namespaceKey,
      localVersion: saved.localVersion,
      syncedRevision: saved.syncedRevision,
      pendingSync: saved.pendingSync,
      updatedAt: saved.updatedAt,
      saving: false,
      lastError: '',
    })
    return saved
  } catch (error) {
    const message = error instanceof Error ? error.message : '本地持久化保存失败'
    updateInfo({ saving: false, lastError: message })
    throw error
  }
}
