import {
  DATA_SCHEMA_VERSION,
  migratePersistentData,
  type PersistentData,
} from '../storage'
import { readIsolatedConflicts, type IsolatedConflicts } from '../isolatedConflicts'

export const ENVELOPE_VERSION = 1

export interface AccountNamespace {
  serverOrigin: string | null
  accountId: string
}

export interface AccountSnapshotEnvelope {
  envelopeVersion: number
  namespaceKey: string
  serverOrigin: string | null
  accountId: string
  dataSchemaVersion: number
  localVersion: number
  syncedRevision: number
  pendingSync: boolean
  updatedAt: string
  data: PersistentData
  syncBase: PersistentData | null
  syncEpoch?: number
  isolatedConflicts?: IsolatedConflicts | null
}

export type LoadAccountResult =
  | {
      status: 'ok'
      envelope: AccountSnapshotEnvelope
      recoveredFromBackup: boolean
      migratedSchema: boolean
    }
  | { status: 'missing' }
  | { status: 'incompatible'; reason: string }
  | { status: 'corrupted'; reason: string }

export interface SaveAccountInput {
  data: PersistentData
  syncedRevision?: number
  pendingSync?: boolean
  syncBase?: PersistentData | null
  syncEpoch?: number
  isolatedConflicts?: IsolatedConflicts | null
  updatedAt?: string
}

export interface AccountRepository {
  getBackendName(): 'native-atomic-json' | 'web-local-storage'
  load(namespace: AccountNamespace): Promise<LoadAccountResult>
  save(
    namespace: AccountNamespace,
    input: SaveAccountInput,
  ): Promise<AccountSnapshotEnvelope>
  remove(namespace: AccountNamespace): Promise<void>
}

export interface AtomicFileDriver {
  readText(path: string): Promise<string | null>
  writeText(path: string, content: string): Promise<void>
  rename(fromPath: string, toPath: string): Promise<void>
  deleteFile(path: string): Promise<void>
}

export class IncompatibleSnapshotError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'IncompatibleSnapshotError'
  }
}

export function normalizeServerOrigin(serverOrigin: string | null): string | null {
  if (!serverOrigin) return null
  const trimmed = serverOrigin.trim()
  if (!trimmed) return null
  try {
    return new URL(trimmed).origin.toLowerCase()
  } catch {
    return trimmed.replace(/\/+$/, '').toLowerCase()
  }
}

function fnv1a64Hex(input: string): string {
  let hash = 0xcbf29ce484222325n
  const prime = 0x100000001b3n
  const mask = 0xffffffffffffffffn
  for (let i = 0; i < input.length; i += 1) {
    hash ^= BigInt(input.charCodeAt(i))
    hash = (hash * prime) & mask
  }
  return hash.toString(16).padStart(16, '0')
}

function sanitizeSegment(value: string): string {
  const safe = value.trim().replace(/[^a-zA-Z0-9._-]/g, '_')
  return safe.length > 0 ? safe.slice(0, 64) : 'default'
}

export function namespaceKeyFor(namespace: AccountNamespace): string {
  const origin = normalizeServerOrigin(namespace.serverOrigin)
  const accountId = namespace.accountId.trim() || 'default'
  return origin ? `${origin}::${accountId}` : `local::${accountId}`
}

export function namespaceDirSlugFor(namespace: AccountNamespace): string {
  const origin = normalizeServerOrigin(namespace.serverOrigin)
  const safeAccount = sanitizeSegment(namespace.accountId)
  if (!origin) return `local__${safeAccount}`
  return `srv_${fnv1a64Hex(origin)}__${safeAccount}`
}

type ParseEnvelopeResult =
  | { status: 'ok'; envelope: AccountSnapshotEnvelope; migratedSchema: boolean }
  | { status: 'incompatible'; reason: string }
  | { status: 'corrupted'; reason: string }

function parseEnvelope(raw: string, expectedNamespaceKey: string): ParseEnvelopeResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { status: 'corrupted', reason: '快照 JSON 格式损坏' }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { status: 'corrupted', reason: '快照结构无效' }
  }
  const record = parsed as Record<string, unknown>
  const envelopeVersion = record.envelopeVersion
  if (
    typeof envelopeVersion !== 'number' ||
    !Number.isInteger(envelopeVersion) ||
    envelopeVersion < 1
  ) {
    return { status: 'corrupted', reason: '快照信封版本号无效' }
  }
  if (envelopeVersion > ENVELOPE_VERSION) {
    return {
      status: 'incompatible',
      reason: `本地快照信封版本 v${envelopeVersion} 高于当前应用支持版本 v${ENVELOPE_VERSION}`,
    }
  }
  const dataSchemaVersion = record.dataSchemaVersion
  if (
    typeof dataSchemaVersion !== 'number' ||
    !Number.isInteger(dataSchemaVersion) ||
    dataSchemaVersion < 0
  ) {
    return { status: 'corrupted', reason: '业务数据 Schema 版本无效' }
  }
  if (dataSchemaVersion > DATA_SCHEMA_VERSION) {
    return {
      status: 'incompatible',
      reason: `本地数据版本 v${dataSchemaVersion} 高于当前应用支持版本 v${DATA_SCHEMA_VERSION}`,
    }
  }
  if (
    typeof record.namespaceKey !== 'string' ||
    record.namespaceKey !== expectedNamespaceKey
  ) {
    return { status: 'corrupted', reason: '快照命名空间不匹配' }
  }
  const localVersion = record.localVersion
  const syncedRevision = record.syncedRevision
  if (
    typeof localVersion !== 'number' ||
    !Number.isSafeInteger(localVersion) ||
    localVersion < 0 ||
    typeof syncedRevision !== 'number' ||
    !Number.isSafeInteger(syncedRevision) ||
    syncedRevision < 0 ||
    typeof record.pendingSync !== 'boolean' ||
    typeof record.updatedAt !== 'string'
  ) {
    return { status: 'corrupted', reason: '快照元字段损坏' }
  }

  const rawData =
    record.data && typeof record.data === 'object' && !Array.isArray(record.data)
      ? { ...(record.data as Record<string, unknown>), schemaVersion: dataSchemaVersion }
      : null
  const migratedData = rawData ? migratePersistentData(rawData) : null
  if (!migratedData) {
    return { status: 'corrupted', reason: '业务数据内容校验失败' }
  }

  let migratedBase: PersistentData | null = null
  if (record.syncBase !== null && record.syncBase !== undefined) {
    if (typeof record.syncBase !== 'object' || Array.isArray(record.syncBase)) {
      return { status: 'corrupted', reason: '同步基线内容无效' }
    }
    migratedBase = migratePersistentData({
      ...(record.syncBase as Record<string, unknown>),
      schemaVersion: dataSchemaVersion,
    })
    if (!migratedBase) {
      return { status: 'corrupted', reason: '同步基线校验失败' }
    }
  }

  return {
    status: 'ok',
    migratedSchema: dataSchemaVersion < DATA_SCHEMA_VERSION,
    envelope: {
      envelopeVersion: ENVELOPE_VERSION,
      namespaceKey: record.namespaceKey,
      serverOrigin:
        typeof record.serverOrigin === 'string'
          ? normalizeServerOrigin(record.serverOrigin)
          : null,
      accountId:
        typeof record.accountId === 'string' && record.accountId.trim()
          ? record.accountId
          : 'default',
      dataSchemaVersion: DATA_SCHEMA_VERSION,
      localVersion,
      syncedRevision,
      pendingSync: record.pendingSync,
      updatedAt: record.updatedAt,
      data: migratedData,
      syncBase: migratedBase,
      ...(typeof record.syncEpoch === 'number' && Number.isSafeInteger(record.syncEpoch)
        ? { syncEpoch: record.syncEpoch }
        : {}),
      ...(record.isolatedConflicts
        ? { isolatedConflicts: readIsolatedConflicts(record.isolatedConflicts, String(record.accountId)) }
        : {}),
    },
  }
}

export class AtomicFileAccountRepository implements AccountRepository {
  private readonly driver: AtomicFileDriver
  private readonly rootPrefix: string
  private readonly writeQueues = new Map<string, Promise<unknown>>()
  private readonly lastLoaded = new Map<string, AccountSnapshotEnvelope>()

  constructor(driver: AtomicFileDriver, rootPrefix = 'karma-loop/accounts') {
    this.driver = driver
    this.rootPrefix = rootPrefix.replace(/\/+$/, '')
  }

  getBackendName(): 'native-atomic-json' {
    return 'native-atomic-json'
  }

  private pathsFor(namespace: AccountNamespace) {
    const dir = `${this.rootPrefix}/${namespaceDirSlugFor(namespace)}`
    return {
      primary: `${dir}/snapshot.json`,
      temp: `${dir}/snapshot.tmp.json`,
      backup: `${dir}/snapshot.bak.json`,
    }
  }

  private enqueue<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = this.writeQueues.get(key) ?? Promise.resolve()
    const run = previous.then(task, task)
    const tracked = run.then(
      () => undefined,
      () => undefined,
    ).finally(() => {
      if (this.writeQueues.get(key) === tracked) {
        this.writeQueues.delete(key)
      }
    })
    this.writeQueues.set(key, tracked)
    return run
  }

  async load(namespace: AccountNamespace): Promise<LoadAccountResult> {
    const key = namespaceKeyFor(namespace)
    return this.enqueue(key, () => this.loadInternal(namespace, key))
  }

  private async loadInternal(
    namespace: AccountNamespace,
    key: string,
  ): Promise<LoadAccountResult> {
    const { primary, backup } = this.pathsFor(namespace)
    const primaryRaw = await this.driver.readText(primary)

    if (primaryRaw !== null) {
      const parsed = parseEnvelope(primaryRaw, key)
      if (parsed.status === 'ok') {
        this.lastLoaded.set(key, parsed.envelope)
        return {
          status: 'ok',
          envelope: parsed.envelope,
          recoveredFromBackup: false,
          migratedSchema: parsed.migratedSchema,
        }
      }
      if (parsed.status === 'incompatible') {
        return { status: 'incompatible', reason: parsed.reason }
      }
    }

    const backupRaw = await this.driver.readText(backup)
    if (backupRaw !== null) {
      const parsedBackup = parseEnvelope(backupRaw, key)
      if (parsedBackup.status === 'ok') {
        this.lastLoaded.set(key, parsedBackup.envelope)
        try {
          await this.driver.writeText(primary, JSON.stringify(parsedBackup.envelope))
        } catch {
          /* Best-effort self-heal; caller still receives recovered snapshot. */
        }
        return {
          status: 'ok',
          envelope: parsedBackup.envelope,
          recoveredFromBackup: true,
          migratedSchema: parsedBackup.migratedSchema,
        }
      }
      if (parsedBackup.status === 'incompatible') {
        return { status: 'incompatible', reason: parsedBackup.reason }
      }
      return { status: 'corrupted', reason: parsedBackup.reason }
    }

    if (primaryRaw !== null) {
      return { status: 'corrupted', reason: '主快照损坏且无可用备份' }
    }
    return { status: 'missing' }
  }

  async save(
    namespace: AccountNamespace,
    input: SaveAccountInput,
  ): Promise<AccountSnapshotEnvelope> {
    const key = namespaceKeyFor(namespace)
    return this.enqueue(key, async () => {
      const { primary, temp, backup } = this.pathsFor(namespace)
      const normalizedOrigin = normalizeServerOrigin(namespace.serverOrigin)

      let prevEnvelope = this.lastLoaded.get(key) ?? null
      const existingRaw = await this.driver.readText(primary)
      if (existingRaw !== null) {
        const parsedExisting = parseEnvelope(existingRaw, key)
        if (parsedExisting.status === 'incompatible') {
          throw new IncompatibleSnapshotError(parsedExisting.reason)
        }
        if (parsedExisting.status === 'ok') {
          prevEnvelope = parsedExisting.envelope
        }
      }

      const nextEnvelope: AccountSnapshotEnvelope = {
        envelopeVersion: ENVELOPE_VERSION,
        namespaceKey: key,
        serverOrigin: normalizedOrigin,
        accountId: namespace.accountId.trim() || 'default',
        dataSchemaVersion: DATA_SCHEMA_VERSION,
        localVersion: (prevEnvelope?.localVersion ?? 0) + 1,
        syncedRevision:
          input.syncedRevision ?? prevEnvelope?.syncedRevision ?? 0,
        pendingSync: input.pendingSync ?? prevEnvelope?.pendingSync ?? false,
        updatedAt: input.updatedAt ?? new Date().toISOString(),
        data: input.data,
        syncBase:
          input.syncBase !== undefined
            ? input.syncBase
            : (prevEnvelope?.syncBase ?? null),
        ...(input.syncEpoch !== undefined || prevEnvelope?.syncEpoch !== undefined
          ? { syncEpoch: input.syncEpoch ?? prevEnvelope?.syncEpoch }
          : {}),
        ...(input.isolatedConflicts !== undefined || prevEnvelope?.isolatedConflicts
          ? { isolatedConflicts: input.isolatedConflicts === undefined
            ? prevEnvelope?.isolatedConflicts
            : input.isolatedConflicts }
          : {}),
      }

      const serialized = JSON.stringify(nextEnvelope)

      // 1. Write temporary file first
      await this.driver.writeText(temp, serialized)

      // 2. Verify temp file integrity before promoting
      const verifyRaw = await this.driver.readText(temp)
      if (!verifyRaw) {
        throw new Error('临时快照写入校验失败')
      }
      const verified = parseEnvelope(verifyRaw, key)
      if (
        verified.status !== 'ok' ||
        verified.envelope.localVersion !== nextEnvelope.localVersion
      ) {
        throw new Error('临时快照内容校验失败')
      }

      // 3. Preserve previous valid primary snapshot as backup
      if (existingRaw !== null && prevEnvelope !== null) {
        await this.driver.writeText(backup, existingRaw)
      }

      // 4. Promote temp file to primary atomically (with safe fallback)
      try {
        await this.driver.rename(temp, primary)
      } catch {
        await this.driver.writeText(primary, serialized)
        await this.driver.deleteFile(temp).catch(() => {})
      }

      this.lastLoaded.set(key, nextEnvelope)
      return nextEnvelope
    })
  }

  async remove(namespace: AccountNamespace): Promise<void> {
    const key = namespaceKeyFor(namespace)
    return this.enqueue(key, async () => {
      const { primary, temp, backup } = this.pathsFor(namespace)
      this.lastLoaded.delete(key)
      await Promise.all([
        this.driver.deleteFile(primary).catch(() => {}),
        this.driver.deleteFile(temp).catch(() => {}),
        this.driver.deleteFile(backup).catch(() => {}),
      ])
    })
  }
}
