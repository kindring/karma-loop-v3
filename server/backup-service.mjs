import { createHash, randomBytes } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { DatabaseSync, backup as sqliteBackup } from 'node:sqlite'
import { gunzipSync, gzipSync } from 'node:zlib'
import { normalizeData, openDatabase } from './db.mjs'

const MANIFEST_SCHEMA_VERSION = 1
const VERSION_ID_RE = /^[A-Za-z0-9._-]+$/
const DEFAULT_INTERVAL_MS = 60 * 60 * 1000
const DEFAULT_MAX_CHAIN_LENGTH = 12

function normalizePathForCompare(targetPath) {
  const resolved = resolve(targetPath)
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

function isSameOrSubPath(parentPath, childPath) {
  const parent = normalizePathForCompare(parentPath)
  const child = normalizePathForCompare(childPath)
  const rel = relative(parent, child)
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

export function defaultBackupDirFor(dbPath, rootDir) {
  if (!dbPath || dbPath === ':memory:') {
    return resolve(rootDir, 'backups')
  }
  const dataDir = dirname(resolve(dbPath))
  if (basename(dataDir).toLowerCase() === 'data') {
    return resolve(dataDir, '..', 'backups')
  }
  return `${dataDir}-backups`
}

export function assertBackupDirOutsideData(dbPath, backupDir) {
  if (!backupDir || typeof backupDir !== 'string') {
    throw new Error('备份目录不能为空')
  }
  const resolvedBackupDir = resolve(backupDir)
  if (dbPath && dbPath !== ':memory:') {
    const dataDir = dirname(resolve(dbPath))
    if (
      isSameOrSubPath(dataDir, resolvedBackupDir) ||
      isSameOrSubPath(resolvedBackupDir, dataDir)
    ) {
      throw new Error(
        `备份目录必须独立于数据目录之外（data: ${dataDir}，backup: ${resolvedBackupDir}）`,
      )
    }
  }
  return resolvedBackupDir
}

function sha256Buffer(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

function sha256Json(value) {
  return sha256Buffer(Buffer.from(JSON.stringify(value), 'utf8'))
}

function writeFileAtomic(targetPath, data) {
  mkdirSync(dirname(targetPath), { recursive: true })
  const tmpPath = `${targetPath}.tmp.${process.pid}.${randomBytes(4).toString('hex')}`
  writeFileSync(tmpPath, data)
  renameSync(tmpPath, targetPath)
}

function makeTempSqlitePath(prefix) {
  return join(
    tmpdir(),
    `karma-loop-${prefix}-${process.pid}-${Date.now()}-${randomBytes(4).toString('hex')}.sqlite`,
  )
}

function readDatabaseState(db) {
  const users = db
    .prepare(
      'SELECT id, username, password_hash, parent_user_id, enabled, created_at FROM users ORDER BY created_at ASC, id ASC',
    )
    .all()
    .map((row) => ({
      id: row.id,
      username: row.username,
      password_hash: row.password_hash,
      parent_user_id: row.parent_user_id ?? null,
      enabled: Number(row.enabled),
      created_at: row.created_at,
    }))

  const accountData = db
    .prepare(
      'SELECT user_id, revision, payload, updated_at FROM account_data ORDER BY user_id ASC',
    )
    .all()
    .map((row) => ({
      user_id: row.user_id,
      revision: Number(row.revision),
      payload: row.payload,
      updated_at: row.updated_at,
    }))

  const pushSubscriptions = db
    .prepare(
      'SELECT endpoint, user_id, subscription, created_at FROM push_subscriptions ORDER BY endpoint ASC',
    )
    .all()
    .map((row) => ({
      endpoint: row.endpoint,
      user_id: row.user_id,
      subscription: row.subscription,
      created_at: row.created_at,
    }))

  return { users, accountData, pushSubscriptions }
}

function countRecordsInPayload(payloadString) {
  try {
    const parsed = JSON.parse(payloadString)
    return (
      (Array.isArray(parsed.checkIns) ? parsed.checkIns.length : 0) +
      (Array.isArray(parsed.transactions) ? parsed.transactions.length : 0) +
      (Array.isArray(parsed.eventRecords) ? parsed.eventRecords.length : 0) +
      (Array.isArray(parsed.wishes) ? parsed.wishes.length : 0) +
      (Array.isArray(parsed.visions) ? parsed.visions.length : 0)
    )
  } catch {
    return 0
  }
}

function inspectStateMetadata(state) {
  const usersSha256 = sha256Json(state.users)
  const pushSha256 = sha256Json(state.pushSubscriptions)
  const accountState = {}
  let totalRecords = 0
  for (const row of state.accountData) {
    accountState[row.user_id] = {
      revision: row.revision,
      payloadSha256: sha256Buffer(Buffer.from(row.payload, 'utf8')),
      updatedAt: row.updated_at,
    }
    totalRecords += countRecordsInPayload(row.payload)
  }
  const stateDigest = sha256Json({
    usersSha256,
    pushSha256,
    accountState,
  })
  return {
    usersSha256,
    pushSha256,
    accountState,
    stateDigest,
    userCount: state.users.length,
    totalRecords,
  }
}

function buildDeltaPayload(prevMeta, currentState, currentMeta) {
  const prevAccounts = prevMeta.accountState ?? {}
  const accountDataUpserts = []
  const accountDataDeletes = []
  const currentUserIds = new Set()

  for (const row of currentState.accountData) {
    currentUserIds.add(row.user_id)
    const prev = prevAccounts[row.user_id]
    const curr = currentMeta.accountState[row.user_id]
    if (
      !prev ||
      prev.revision !== curr.revision ||
      prev.payloadSha256 !== curr.payloadSha256
    ) {
      accountDataUpserts.push(row)
    }
  }

  for (const prevUserId of Object.keys(prevAccounts)) {
    if (!currentUserIds.has(prevUserId)) {
      accountDataDeletes.push(prevUserId)
    }
  }

  const usersChanged = prevMeta.usersSha256 !== currentMeta.usersSha256
  const pushChanged = prevMeta.pushSha256 !== currentMeta.pushSha256

  return {
    delta: {
      schemaVersion: 1,
      users: usersChanged ? currentState.users : null,
      pushSubscriptions: pushChanged ? currentState.pushSubscriptions : null,
      accountDataUpserts,
      accountDataDeletes,
    },
    changedAccountCount: accountDataUpserts.length + accountDataDeletes.length,
    usersChanged,
    pushChanged,
  }
}

function writeStateToSqliteGz(state, targetGzPath) {
  const tmpSqlite = makeTempSqlitePath('materialize')
  let tmpDb = null
  try {
    tmpDb = openDatabase(tmpSqlite)
    applyStateToDatabase(tmpDb, state, { bumpRevisions: false, keepSessions: false })
    tmpDb.close()
    tmpDb = null
    const gz = gzipSync(readFileSync(tmpSqlite), { level: 6 })
    writeFileAtomic(targetGzPath, gz)
    return { sha256: sha256Buffer(gz), sizeBytes: gz.length }
  } finally {
    try {
      tmpDb?.close()
    } catch {
      // ignore close errors during cleanup
    }
    rmSync(tmpSqlite, { force: true })
  }
}

function applyStateToDatabase(
  db,
  state,
  { bumpRevisions = true, keepSessions = true } = {},
) {
  const owners = state.users.filter((user) => user.parent_user_id === null)
  const children = state.users.filter((user) => user.parent_user_id !== null)
  const orderedUsers = [...owners, ...children]
  const targetUserIds = new Set(orderedUsers.map((user) => user.id))

  db.exec('BEGIN IMMEDIATE')
  try {
    const currentMetaRows = db
      .prepare('SELECT user_id, revision, sync_epoch FROM account_data')
      .all()
    const currentRevisionMap = new Map(
      currentMetaRows.map((row) => [row.user_id, Number(row.revision)]),
    )
    const currentEpochMap = new Map(
      currentMetaRows.map((row) => [row.user_id, Number(row.sync_epoch ?? 1)]),
    )

    // Delete users no longer present (children first to satisfy parent_user_id FK)
    const existingUsers = db
      .prepare('SELECT id, parent_user_id FROM users')
      .all()
    const usersToDelete = existingUsers.filter((u) => !targetUserIds.has(u.id))
    const deleteStmt = db.prepare('DELETE FROM users WHERE id = ?')
    for (const row of usersToDelete.filter((u) => u.parent_user_id !== null)) {
      deleteStmt.run(row.id)
    }
    for (const row of usersToDelete.filter((u) => u.parent_user_id === null)) {
      deleteStmt.run(row.id)
    }

    // Upsert users (owners first, then children)
    const upsertUser = db.prepare(`
      INSERT INTO users (id, username, password_hash, parent_user_id, enabled, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        username = excluded.username,
        password_hash = excluded.password_hash,
        parent_user_id = excluded.parent_user_id,
        enabled = excluded.enabled,
        created_at = excluded.created_at
    `)
    // Avoid transient UNIQUE(username) collisions if usernames swapped between IDs
    const currentById = new Map(existingUsers.map((u) => [u.id, u]))
    for (const user of orderedUsers) {
      if (currentById.has(user.id)) {
        db.prepare('UPDATE users SET username = ? WHERE id = ?').run(
          `__restore_tmp_${user.id}`,
          user.id,
        )
      }
    }
    for (const user of orderedUsers) {
      upsertUser.run(
        user.id,
        user.username,
        user.password_hash,
        user.parent_user_id,
        user.enabled ? 1 : 0,
        user.created_at,
      )
    }

    // Replace account_data rows & clear timer_tombstones / revision diff history (explicit admin restore boundary)
    db.prepare('DELETE FROM account_data').run()
    db.prepare('DELETE FROM account_data_revisions').run()
    db.prepare('DELETE FROM timer_tombstones').run()
    const insertAccountData = db.prepare(
      'INSERT INTO account_data (user_id, revision, sync_epoch, payload, updated_at) VALUES (?, ?, ?, ?, ?)',
    )
    for (const row of state.accountData) {
      const currentRev = currentRevisionMap.get(row.user_id) ?? 0
      const currentEpoch = currentEpochMap.get(row.user_id) ?? 1
      const nextRevision = bumpRevisions
        ? Math.max(currentRev, Number(row.revision) || 0) + 1
        : Number(row.revision) || 0
      const nextSyncEpoch = bumpRevisions
        ? Math.max(currentEpoch, 1) + 1
        : Math.max(currentEpoch, 1)
      insertAccountData.run(
        row.user_id,
        nextRevision,
        nextSyncEpoch,
        row.payload,
        row.updated_at,
      )
    }

    // Replace push_subscriptions
    db.prepare('DELETE FROM push_subscriptions').run()
    const insertPush = db.prepare(
      'INSERT INTO push_subscriptions (endpoint, user_id, subscription, created_at) VALUES (?, ?, ?, ?)',
    )
    for (const sub of state.pushSubscriptions) {
      if (targetUserIds.has(sub.user_id)) {
        insertPush.run(sub.endpoint, sub.user_id, sub.subscription, sub.created_at)
      }
    }

    // Clean sessions for disabled users or clear all if non-live restore
    if (!keepSessions) {
      db.prepare('DELETE FROM sessions').run()
    } else {
      db.prepare(
        'DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE enabled = 0)',
      ).run()
    }

    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

function sanitizeNote(note) {
  if (typeof note !== 'string') return ''
  return note.trim().slice(0, 120)
}

function generateVersionId(existingIds, now = new Date()) {
  const pad = (n, len = 2) => String(n).padStart(len, '0')
  const stamp =
    `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}-` +
    `${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`
  for (let seq = 1; seq <= 999; seq += 1) {
    const candidate = `v${stamp}-${pad(seq, 3)}`
    if (!existingIds.has(candidate)) return candidate
  }
  return `v${stamp}-${randomBytes(3).toString('hex')}`
}

function publicVersionEntry(entry) {
  return {
    id: entry.id,
    createdAt: entry.createdAt,
    kind: entry.kind,
    trigger: entry.trigger,
    baseId: entry.baseId,
    parentId: entry.parentId,
    note: entry.note ?? '',
    sizeBytes: entry.sizeBytes,
    sha256: entry.sha256,
    stateDigest: entry.stateDigest,
    summary: entry.summary,
  }
}

export function createBackupService({
  db,
  dbPath,
  backupDir,
  intervalMs = DEFAULT_INTERVAL_MS,
  maxChainLength = DEFAULT_MAX_CHAIN_LENGTH,
  onRestoreCommitted,
}) {
  const resolvedBackupDir = assertBackupDirOutsideData(dbPath, backupDir)
  const versionsDir = join(resolvedBackupDir, 'versions')
  const manifestPath = join(resolvedBackupDir, 'manifest.json')

  let queue = Promise.resolve()
  function runExclusive(task) {
    const next = queue.then(task, task)
    queue = next.catch(() => {})
    return next
  }

  function loadManifest() {
    if (!existsSync(manifestPath)) {
      return { schemaVersion: MANIFEST_SCHEMA_VERSION, versions: [] }
    }
    const parsed = JSON.parse(readFileSync(manifestPath, 'utf8'))
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !Array.isArray(parsed.versions)
    ) {
      throw new Error('备份索引文件 manifest.json 格式损坏')
    }
    return parsed
  }

  function saveManifest(manifest) {
    writeFileAtomic(
      manifestPath,
      `${JSON.stringify(
        {
          schemaVersion: MANIFEST_SCHEMA_VERSION,
          versions: manifest.versions,
        },
        null,
        2,
      )}\n`,
    )
  }

  function versionFilePath(entry) {
    const full = resolve(resolvedBackupDir, entry.file)
    if (!isSameOrSubPath(versionsDir, full)) {
      throw new Error(`非法备份文件路径：${entry.file}`)
    }
    return full
  }

  function assertValidVersionId(versionId) {
    if (typeof versionId !== 'string' || !VERSION_ID_RE.test(versionId)) {
      throw Object.assign(new Error('无效的备份版本号'), { status: 400 })
    }
  }

  function resolveChain(manifest, targetId) {
    const byId = new Map(manifest.versions.map((item) => [item.id, item]))
    const target = byId.get(targetId)
    if (!target) {
      throw Object.assign(new Error('备份版本不存在'), { status: 404 })
    }
    const chain = []
    const seen = new Set()
    let cursor = target
    while (cursor) {
      if (seen.has(cursor.id)) {
        throw new Error(`备份版本链存在循环引用：${cursor.id}`)
      }
      seen.add(cursor.id)
      chain.push(cursor)
      if (cursor.kind === 'full') break
      if (!cursor.parentId) {
        throw new Error(`增量版本缺少父版本引用：${cursor.id}`)
      }
      cursor = byId.get(cursor.parentId)
      if (!cursor) {
        throw new Error(`增量链断裂，缺少父版本：${chain.at(-1).parentId}`)
      }
    }
    chain.reverse()
    if (chain[0]?.kind !== 'full') {
      throw new Error(`版本 ${targetId} 无法追溯到全量基线`)
    }
    return chain
  }

  function readVerifiedFile(entry) {
    const filePath = versionFilePath(entry)
    if (!existsSync(filePath)) {
      throw new Error(`备份文件缺失：${entry.file}`)
    }
    const raw = readFileSync(filePath)
    const actualHash = sha256Buffer(raw)
    if (actualHash !== entry.sha256) {
      throw new Error(`备份文件校验失败（可能已损坏）：${entry.id}`)
    }
    return raw
  }

  function materializeState(manifest, targetId) {
    const chain = resolveChain(manifest, targetId)
    const baseEntry = chain[0]
    const baseRawGz = readVerifiedFile(baseEntry)
    const tmpSqlite = makeTempSqlitePath('restore')
    let baseDb = null
    let state
    try {
      writeFileSync(tmpSqlite, gunzipSync(baseRawGz))
      baseDb = new DatabaseSync(tmpSqlite, { readOnly: true })
      state = readDatabaseState(baseDb)
      baseDb.close()
      baseDb = null
    } finally {
      try {
        baseDb?.close()
      } catch {
        // ignore close error
      }
      rmSync(tmpSqlite, { force: true })
    }

    const accountMap = new Map(
      state.accountData.map((row) => [row.user_id, row]),
    )
    let users = state.users
    let pushSubscriptions = state.pushSubscriptions

    for (let index = 1; index < chain.length; index += 1) {
      const deltaEntry = chain[index]
      const deltaGz = readVerifiedFile(deltaEntry)
      const delta = JSON.parse(gunzipSync(deltaGz).toString('utf8'))
      if (Array.isArray(delta.users)) users = delta.users
      if (Array.isArray(delta.pushSubscriptions)) {
        pushSubscriptions = delta.pushSubscriptions
      }
      for (const removedId of delta.accountDataDeletes ?? []) {
        accountMap.delete(removedId)
      }
      for (const row of delta.accountDataUpserts ?? []) {
        accountMap.set(row.user_id, {
          user_id: row.user_id,
          revision: Number(row.revision),
          payload: row.payload,
          updated_at: row.updated_at,
        })
      }
    }

    const accountData = Array.from(accountMap.values()).sort((a, b) =>
      a.user_id.localeCompare(b.user_id),
    )

    // Validate every account payload strictly before trusting reconstructed state
    for (const row of accountData) {
      let parsed
      try {
        parsed = JSON.parse(row.payload)
      } catch {
        throw new Error(`备份账号数据 JSON 解析失败：${row.user_id}`)
      }
      if (!normalizeData(parsed)) {
        throw new Error(`备份账号数据结构校验失败：${row.user_id}`)
      }
    }

    return { users, accountData, pushSubscriptions }
  }

  function chainDepthFor(manifest, entry) {
    if (!entry) return 0
    if (entry.kind === 'full') return 0
    return resolveChain(manifest, entry.id).length - 1
  }

  async function createBackupInternal({
    mode = 'auto',
    trigger = 'manual',
    note = '',
    force = false,
  } = {}) {
    const manifest = loadManifest()
    const currentState = readDatabaseState(db)
    const currentMeta = inspectStateMetadata(currentState)
    const latest = manifest.versions.at(-1) ?? null

    if (!force && latest && latest.stateDigest === currentMeta.stateDigest) {
      return {
        skipped: true,
        reason: 'no_changes',
        latest: publicVersionEntry(latest),
      }
    }

    const depth = latest ? chainDepthFor(manifest, latest) : 0
    const shouldFull =
      mode === 'full' || !latest || depth >= Math.max(1, maxChainLength)

    const existingIds = new Set(manifest.versions.map((v) => v.id))
    const now = new Date()
    const id = generateVersionId(existingIds, now)
    const cleanNote = sanitizeNote(note)

    let entry
    if (shouldFull) {
      const relFile = `versions/${id}.base.sqlite.gz`
      const absFile = join(resolvedBackupDir, relFile)
      const tmpSqlite = makeTempSqlitePath('full')
      try {
        await sqliteBackup(db, tmpSqlite)
        const gz = gzipSync(readFileSync(tmpSqlite), { level: 6 })
        writeFileAtomic(absFile, gz)
        entry = {
          id,
          createdAt: now.toISOString(),
          kind: 'full',
          trigger,
          baseId: id,
          parentId: null,
          note: cleanNote,
          file: relFile,
          sha256: sha256Buffer(gz),
          sizeBytes: gz.length,
          summary: {
            userCount: currentMeta.userCount,
            changedAccountCount: currentState.accountData.length,
            totalRecords: currentMeta.totalRecords,
          },
          stateDigest: currentMeta.stateDigest,
          accountState: currentMeta.accountState,
          usersSha256: currentMeta.usersSha256,
          pushSha256: currentMeta.pushSha256,
        }
      } finally {
        rmSync(tmpSqlite, { force: true })
      }
    } else {
      const { delta, changedAccountCount } = buildDeltaPayload(
        latest,
        currentState,
        currentMeta,
      )
      const relFile = `versions/${id}.delta.json.gz`
      const absFile = join(resolvedBackupDir, relFile)
      const gz = gzipSync(Buffer.from(JSON.stringify(delta), 'utf8'), {
        level: 6,
      })
      writeFileAtomic(absFile, gz)
      entry = {
        id,
        createdAt: now.toISOString(),
        kind: 'incremental',
        trigger,
        baseId: latest.baseId,
        parentId: latest.id,
        note: cleanNote,
        file: relFile,
        sha256: sha256Buffer(gz),
        sizeBytes: gz.length,
        summary: {
          userCount: currentMeta.userCount,
          changedAccountCount,
          totalRecords: currentMeta.totalRecords,
        },
        stateDigest: currentMeta.stateDigest,
        accountState: currentMeta.accountState,
        usersSha256: currentMeta.usersSha256,
        pushSha256: currentMeta.pushSha256,
      }
    }

    manifest.versions.push(entry)
    saveManifest(manifest)
    return {
      skipped: false,
      version: publicVersionEntry(entry),
    }
  }

  function status() {
    const manifest = loadManifest()
    const currentState = readDatabaseState(db)
    const currentMeta = inspectStateMetadata(currentState)
    const latest = manifest.versions.at(-1) ?? null
    const totalSizeBytes = manifest.versions.reduce(
      (sum, item) => sum + (Number(item.sizeBytes) || 0),
      0,
    )
    return {
      backupDir: resolvedBackupDir,
      intervalMs,
      maxChainLength,
      versionCount: manifest.versions.length,
      totalSizeBytes,
      hasPendingChanges: !latest || latest.stateDigest !== currentMeta.stateDigest,
      versions: [...manifest.versions].reverse().map(publicVersionEntry),
    }
  }

  function createBackup(options = {}) {
    return runExclusive(() => createBackupInternal(options))
  }

  function restoreVersion(versionId, { createSafetyBackup = true } = {}) {
    return runExclusive(async () => {
      assertValidVersionId(versionId)
      const manifest = loadManifest()
      // Materialize and verify target BEFORE making any mutation
      const targetState = materializeState(manifest, versionId)
      const targetMeta = inspectStateMetadata(targetState)

      let safetyBackup = null
      if (createSafetyBackup) {
        const res = await createBackupInternal({
          mode: 'auto',
          trigger: 'pre-restore',
          note: `恢复前自动备份（目标：${versionId}）`,
          force: false,
        })
        safetyBackup = res.skipped ? null : res.version
      }

      applyStateToDatabase(db, targetState, {
        bumpRevisions: true,
        keepSessions: true,
      })

      const restoredRevisions = db
        .prepare('SELECT user_id, revision FROM account_data')
        .all()
        .map((row) => ({ userId: row.user_id, revision: Number(row.revision) }))
      onRestoreCommitted?.(restoredRevisions)

      return {
        restoredVersionId: versionId,
        safetyBackup,
        summary: {
          userCount: targetMeta.userCount,
          totalRecords: targetMeta.totalRecords,
        },
      }
    })
  }

  function deleteVersion(versionId) {
    return runExclusive(async () => {
      assertValidVersionId(versionId)
      const manifest = loadManifest()
      const idx = manifest.versions.findIndex((item) => item.id === versionId)
      if (idx < 0) {
        throw Object.assign(new Error('备份版本不存在'), { status: 404 })
      }
      const target = manifest.versions[idx]
      const children = manifest.versions.filter(
        (item) => item.parentId === target.id,
      )
      const filesToDelete = [versionFilePath(target)]

      for (const child of children) {
        const childState = materializeState(manifest, child.id)
        const childMeta = inspectStateMetadata(childState)

        if (target.kind === 'full' || !target.parentId) {
          // Promote child to a standalone full baseline
          const oldChildFile = versionFilePath(child)
          const newRelFile = `versions/${child.id}.base.sqlite.gz`
          const newAbsFile = join(resolvedBackupDir, newRelFile)
          const { sha256, sizeBytes } = writeStateToSqliteGz(
            childState,
            newAbsFile,
          )
          child.kind = 'full'
          child.parentId = null
          child.baseId = child.id
          child.file = newRelFile
          child.sha256 = sha256
          child.sizeBytes = sizeBytes
          if (oldChildFile !== newAbsFile) filesToDelete.push(oldChildFile)

          // Reassign baseId for all descendants in this chain
          const descendants = new Set([child.id])
          for (const item of manifest.versions) {
            if (item.parentId && descendants.has(item.parentId)) {
              item.baseId = child.id
              descendants.add(item.id)
            }
          }
        } else {
          // Rebase child incremental directly onto target.parentId
          const parentEntry = manifest.versions.find(
            (item) => item.id === target.parentId,
          )
          if (!parentEntry) {
            throw new Error(`缺少父版本：${target.parentId}`)
          }
          const { delta, changedAccountCount } = buildDeltaPayload(
            parentEntry,
            childState,
            childMeta,
          )
          const gz = gzipSync(Buffer.from(JSON.stringify(delta), 'utf8'), {
            level: 6,
          })
          const absFile = versionFilePath(child)
          writeFileAtomic(absFile, gz)
          child.parentId = parentEntry.id
          child.baseId = parentEntry.baseId
          child.sha256 = sha256Buffer(gz)
          child.sizeBytes = gz.length
          child.summary = {
            ...child.summary,
            changedAccountCount,
          }
        }
      }

      manifest.versions.splice(idx, 1)
      saveManifest(manifest)

      for (const filePath of filesToDelete) {
        rmSync(filePath, { force: true })
      }

      return {
        deletedId: versionId,
        remainingCount: manifest.versions.length,
      }
    })
  }

  function pruneVersions({ keepCount }) {
    return runExclusive(async () => {
      if (!Number.isSafeInteger(keepCount) || keepCount < 1) {
        throw Object.assign(new Error('保留数量须为大于 0 的整数'), {
          status: 400,
        })
      }
      const manifest = loadManifest()
      if (manifest.versions.length <= keepCount) {
        return {
          deletedIds: [],
          remainingCount: manifest.versions.length,
        }
      }

      const splitIndex = manifest.versions.length - keepCount
      const toDelete = manifest.versions.slice(0, splitIndex)
      const toKeep = manifest.versions.slice(splitIndex)
      const deleteIdSet = new Set(toDelete.map((item) => item.id))
      const filesToDelete = toDelete.map((item) => versionFilePath(item))

      // Ensure every kept version whose parent/base is being deleted gets promoted cleanly
      for (const kept of toKeep) {
        if (
          kept.kind === 'incremental' &&
          (deleteIdSet.has(kept.parentId) || deleteIdSet.has(kept.baseId))
        ) {
          const state = materializeState(manifest, kept.id)
          const oldFile = versionFilePath(kept)
          const newRelFile = `versions/${kept.id}.base.sqlite.gz`
          const newAbsFile = join(resolvedBackupDir, newRelFile)
          const { sha256, sizeBytes } = writeStateToSqliteGz(state, newAbsFile)
          kept.kind = 'full'
          kept.parentId = null
          kept.baseId = kept.id
          kept.file = newRelFile
          kept.sha256 = sha256
          kept.sizeBytes = sizeBytes
          if (oldFile !== newAbsFile) filesToDelete.push(oldFile)

          const descendants = new Set([kept.id])
          for (const candidate of toKeep) {
            if (candidate.parentId && descendants.has(candidate.parentId)) {
              candidate.baseId = kept.id
              descendants.add(candidate.id)
            }
          }
        }
      }

      manifest.versions = toKeep
      saveManifest(manifest)

      for (const filePath of filesToDelete) {
        rmSync(filePath, { force: true })
      }

      return {
        deletedIds: toDelete.map((item) => item.id),
        remainingCount: toKeep.length,
      }
    })
  }

  function verifyAll() {
    const manifest = loadManifest()
    const results = []
    for (const entry of manifest.versions) {
      try {
        readVerifiedFile(entry)
        resolveChain(manifest, entry.id)
        results.push({ id: entry.id, ok: true })
      } catch (error) {
        results.push({
          id: entry.id,
          ok: false,
          error: error instanceof Error ? error.message : String(error),
        })
      }
    }
    return {
      ok: results.every((item) => item.ok),
      checkedCount: results.length,
      results,
    }
  }

  function exportVersionSnapshot(versionId) {
    return runExclusive(async () => {
      assertValidVersionId(versionId)
      const manifest = loadManifest()
      const entry = manifest.versions.find((item) => item.id === versionId)
      if (!entry) {
        throw Object.assign(new Error('备份版本不存在'), { status: 404 })
      }
      if (entry.kind === 'full') {
        const buffer = readVerifiedFile(entry)
        return {
          id: entry.id,
          createdAt: entry.createdAt,
          kind: entry.kind,
          filename: `karma-loop-${entry.id}.sqlite.gz`,
          buffer,
          sizeBytes: buffer.length,
          sha256: entry.sha256,
          stateDigest: entry.stateDigest,
        }
      }
      const state = materializeState(manifest, versionId)
      const tmpGz = join(
        tmpdir(),
        `karma-loop-export-${process.pid}-${Date.now()}-${randomBytes(4).toString('hex')}.sqlite.gz`,
      )
      try {
        const { sha256, sizeBytes } = writeStateToSqliteGz(state, tmpGz)
        const buffer = readFileSync(tmpGz)
        return {
          id: entry.id,
          createdAt: entry.createdAt,
          kind: entry.kind,
          filename: `karma-loop-${entry.id}.sqlite.gz`,
          buffer,
          sizeBytes,
          sha256,
          stateDigest: entry.stateDigest,
        }
      } finally {
        rmSync(tmpGz, { force: true })
      }
    })
  }

  return {
    backupDir: resolvedBackupDir,
    status,
    createBackup,
    restoreVersion,
    deleteVersion,
    pruneVersions,
    verifyAll,
    exportVersionSnapshot,
  }
}
