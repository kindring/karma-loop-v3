import { createHash, randomBytes } from 'node:crypto'
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { gunzipSync } from 'node:zlib'
import {
  decryptSecret,
  encryptSecret,
  loadOrCreateSecretKey,
  maskSecret,
  readJsonSafe,
  writeFileAtomic,
  writeJsonAtomic,
} from './crypto-store.mjs'
import {
  DEFAULT_RETENTION_POLICY,
  normalizeRetentionPolicy,
  selectArchivesToPrune,
} from './gfs-retention.mjs'

const ARCHIVE_ID_RE = /^[A-Za-z0-9._-]+$/
const RELEASE_ID_RE = /^[A-Za-z0-9._-]+$/
const LOCAL_APK_NAME_RE = /^[A-Za-z0-9._-]+\.apk$/i
const LOCAL_PROGRAM_NAME_RE = /^[A-Za-z0-9._-]+\.klpkg\.gz$/i
const MAX_APK_UPLOAD_BYTES = 50 * 1024 * 1024
const MAX_PROGRAM_UPLOAD_BYTES = 30 * 1024 * 1024
const MAX_RUN_HISTORY = 200

function hasZipMagic(buffer) {
  return (
    Buffer.isBuffer(buffer) &&
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  )
}

function sha256Buffer(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

function isSubPath(parentPath, childPath) {
  const rel = relative(resolve(parentPath), resolve(childPath))
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

export function normalizeTargetUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return ''
  const trimmed = rawUrl.trim().replace(/\/+$/, '')
  if (!trimmed) return ''
  let parsed
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error('服务器地址格式无效，请填写完整的 http:// 或 https:// 地址')
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('服务器地址仅支持 https:// 或 http:// 协议')
  }
  return `${parsed.protocol}//${parsed.host}${parsed.pathname.replace(/\/+$/, '')}`
}

export function verifySqliteGzSnapshot(gzBuffer, expectedSha256 = null) {
  const actualSha256 = sha256Buffer(gzBuffer)
  if (
    expectedSha256 &&
    actualSha256.toLowerCase() !== expectedSha256.toLowerCase()
  ) {
    throw new Error(
      `SHA-256 校验失败（期望 ${expectedSha256.slice(0, 12)}...，实际 ${actualSha256.slice(0, 12)}...）`,
    )
  }

  let sqliteBytes
  try {
    sqliteBytes = gunzipSync(gzBuffer)
  } catch (error) {
    throw new Error(
      `备份压缩包解压失败：${error instanceof Error ? error.message : String(error)}`,
    )
  }

  const tmpSqlite = join(
    tmpdir(),
    `karma-mgr-verify-${process.pid}-${Date.now()}-${randomBytes(4).toString('hex')}.sqlite`,
  )
  let db = null
  try {
    writeFileAtomic(tmpSqlite, sqliteBytes)
    db = new DatabaseSync(tmpSqlite, { readOnly: true })
    const integrity = db.prepare('PRAGMA integrity_check').get()
    if (!integrity || integrity.integrity_check !== 'ok') {
      throw new Error(
        `SQLite 完整性校验失败：${JSON.stringify(integrity)}`,
      )
    }
    const usersCount = Number(
      db.prepare('SELECT COUNT(*) AS c FROM users').get()?.c ?? 0,
    )
    const accountDataCount = Number(
      db.prepare('SELECT COUNT(*) AS c FROM account_data').get()?.c ?? 0,
    )
    return {
      sha256: actualSha256,
      sizeBytes: gzBuffer.length,
      uncompressedBytes: sqliteBytes.length,
      integrity: {
        ok: true,
        result: 'ok',
        userCount: usersCount,
        accountDataCount,
        checkedAt: new Date().toISOString(),
      },
    }
  } finally {
    try {
      db?.close()
    } catch {
      // ignore close errors
    }
    rmSync(tmpSqlite, { force: true })
  }
}

export function createManagerCore({
  configDir,
  logsDir,
  archivesDir,
  apksDir = process.env.MANAGER_APKS_DIR ?? '',
  programsDir = process.env.MANAGER_PROGRAMS_DIR ?? '',
  imagesDir = process.env.MANAGER_IMAGES_DIR ?? '',
  secret = process.env.MANAGER_SECRET ?? '',
  initialTargetUrl = process.env.KARMA_TARGET_URL ?? '',
  initialBackupToken = process.env.KARMA_BACKUP_API_TOKEN ?? '',
  initialReleaseToken = process.env.KARMA_RELEASE_API_TOKEN ?? '',
  initialUpdaterToken = process.env.KARMA_UPDATER_TOKEN ?? '',
  initialAutoEnabled = process.env.MANAGER_AUTO_BACKUP !== '0',
  initialIntervalMinutes = Number(process.env.MANAGER_INTERVAL_MINUTES ?? 60),
  stagingDataDir = process.env.STAGING_DATA_DIR ?? '',
  stagingHealthUrl = process.env.STAGING_HEALTH_URL ?? '',
  stagingRuntimeDir = process.env.STAGING_RUNTIME_DIR ?? '',
  fetchImpl = globalThis.fetch,
} = {}) {
  const resolvedConfigDir = resolve(configDir)
  const resolvedLogsDir = resolve(logsDir)
  const resolvedArchivesDir = resolve(archivesDir)
  const resolvedApksDir = resolve(
    typeof apksDir === 'string' && apksDir.trim()
      ? apksDir.trim()
      : join(resolvedArchivesDir, '..', 'apks'),
  )
  const defaultProgramsDir = join(resolvedArchivesDir, '..', 'programs')
  const fallbackProgramsDir = join(resolvedArchivesDir, '_programs')
  let resolvedProgramsDir =
    typeof programsDir === 'string' && programsDir.trim()
      ? resolve(programsDir.trim())
      : defaultProgramsDir
  const resolvedStagingDataDir =
    typeof stagingDataDir === 'string' && stagingDataDir.trim()
      ? resolve(stagingDataDir.trim())
      : null
  const resolvedStagingRuntimeDir =
    typeof stagingRuntimeDir === 'string' && stagingRuntimeDir.trim()
      ? resolve(stagingRuntimeDir.trim())
      : null
  const resolvedImagesDir =
    typeof imagesDir === 'string' && imagesDir.trim()
      ? resolve(imagesDir.trim())
      : null
  const normalizedStagingHealthUrl =
    typeof stagingHealthUrl === 'string' && stagingHealthUrl.trim()
      ? normalizeTargetUrl(stagingHealthUrl)
      : ''
  mkdirSync(resolvedConfigDir, { recursive: true })
  mkdirSync(resolvedLogsDir, { recursive: true })
  mkdirSync(resolvedArchivesDir, { recursive: true })
  mkdirSync(resolvedApksDir, { recursive: true })
  try {
    mkdirSync(resolvedProgramsDir, { recursive: true })
  } catch (error) {
    if (
      (error?.code === 'EACCES' || error?.code === 'EROFS') &&
      resolvedProgramsDir === defaultProgramsDir
    ) {
      resolvedProgramsDir = fallbackProgramsDir
      mkdirSync(resolvedProgramsDir, { recursive: true })
    } else {
      throw error
    }
  }

  const secretKey = loadOrCreateSecretKey(resolvedConfigDir, secret)
  const settingsPath = join(resolvedConfigDir, 'settings.json')
  const runsPath = join(resolvedLogsDir, 'runs.json')
  const logFilePath = join(resolvedLogsDir, 'manager.log')

  let queue = Promise.resolve()
  function runExclusive(task) {
    const next = queue.then(task, task)
    queue = next.catch(() => {})
    return next
  }

  function appendLog(event, fields = {}) {
    const line = JSON.stringify({
      ts: new Date().toISOString(),
      event,
      ...fields,
    })
    try {
      appendFileSync(logFilePath, `${line}\n`, 'utf8')
    } catch {
      // ignore log append failures
    }
  }

  function loadSettingsRaw() {
    const existing = readJsonSafe(settingsPath, null)
    if (existing && typeof existing === 'object') {
      return {
        targetUrl: existing.targetUrl ?? '',
        backupTokenEnc: existing.backupTokenEnc ?? null,
        releaseTokenEnc: existing.releaseTokenEnc ?? null,
        updaterTokenEnc: existing.updaterTokenEnc ?? null,
        autoEnabled: existing.autoEnabled !== false,
        intervalMinutes:
          Number.isFinite(Number(existing.intervalMinutes)) &&
          Number(existing.intervalMinutes) >= 5
            ? Number(existing.intervalMinutes)
            : 60,
        retention: normalizeRetentionPolicy(existing.retention),
        lastHealth: existing.lastHealth ?? null,
        updatedAt: existing.updatedAt ?? null,
      }
    }

    const normalizedUrl = initialTargetUrl
      ? normalizeTargetUrl(initialTargetUrl)
      : ''
    const trimmedToken =
      typeof initialBackupToken === 'string' ? initialBackupToken.trim() : ''
    const trimmedReleaseToken =
      typeof initialReleaseToken === 'string' ? initialReleaseToken.trim() : ''
    const trimmedUpdaterToken =
      typeof initialUpdaterToken === 'string' ? initialUpdaterToken.trim() : ''
    const seeded = {
      targetUrl: normalizedUrl,
      backupTokenEnc: trimmedToken
        ? encryptSecret(trimmedToken, secretKey)
        : null,
      releaseTokenEnc: trimmedReleaseToken
        ? encryptSecret(trimmedReleaseToken, secretKey)
        : null,
      updaterTokenEnc: trimmedUpdaterToken
        ? encryptSecret(trimmedUpdaterToken, secretKey)
        : null,
      autoEnabled: Boolean(initialAutoEnabled),
      intervalMinutes:
        Number.isFinite(initialIntervalMinutes) && initialIntervalMinutes >= 5
          ? Math.round(initialIntervalMinutes)
          : 60,
      retention: { ...DEFAULT_RETENTION_POLICY },
      lastHealth: null,
      updatedAt: new Date().toISOString(),
    }
    writeJsonAtomic(settingsPath, seeded, { mode: 0o600 })
    return seeded
  }

  function saveSettingsRaw(next) {
    writeJsonAtomic(settingsPath, next, { mode: 0o600 })
  }

  function getPublicSettings() {
    const raw = loadSettingsRaw()
    const decrypted = decryptSecret(raw.backupTokenEnc, secretKey)
    const decryptedRelease = decryptSecret(raw.releaseTokenEnc, secretKey)
    const decryptedUpdater = decryptSecret(raw.updaterTokenEnc, secretKey)
    return {
      targetUrl: raw.targetUrl,
      hasBackupToken: Boolean(decrypted),
      backupTokenMasked: decrypted ? maskSecret(decrypted) : '',
      hasReleaseToken: Boolean(decryptedRelease),
      releaseTokenMasked: decryptedRelease ? maskSecret(decryptedRelease) : '',
      hasUpdaterToken: Boolean(decryptedUpdater),
      updaterTokenMasked: decryptedUpdater ? maskSecret(decryptedUpdater) : '',
      autoEnabled: raw.autoEnabled,
      intervalMinutes: raw.intervalMinutes,
      retention: raw.retention,
      lastHealth: raw.lastHealth,
      updatedAt: raw.updatedAt,
    }
  }

  function updateSettings({
    targetUrl,
    backupToken,
    clearBackupToken = false,
    releaseToken,
    clearReleaseToken = false,
    updaterToken,
    clearUpdaterToken = false,
    autoEnabled,
    intervalMinutes,
    retention,
  } = {}) {
    const raw = loadSettingsRaw()
    if (targetUrl !== undefined) {
      raw.targetUrl = normalizeTargetUrl(targetUrl)
    }
    if (clearBackupToken) {
      raw.backupTokenEnc = null
    } else if (typeof backupToken === 'string' && backupToken.trim()) {
      const clean = backupToken.trim()
      if (clean.length < 32) {
        throw new Error('备份凭据（KARMA_BACKUP_API_TOKEN）长度不得少于 32 个字符')
      }
      raw.backupTokenEnc = encryptSecret(clean, secretKey)
    }
    if (clearReleaseToken) {
      raw.releaseTokenEnc = null
    } else if (typeof releaseToken === 'string' && releaseToken.trim()) {
      const clean = releaseToken.trim()
      if (clean.length < 32) {
        throw new Error('发版凭据（KARMA_RELEASE_API_TOKEN）长度不得少于 32 个字符')
      }
      raw.releaseTokenEnc = encryptSecret(clean, secretKey)
    }
    if (clearUpdaterToken) {
      raw.updaterTokenEnc = null
    } else if (typeof updaterToken === 'string' && updaterToken.trim()) {
      const clean = updaterToken.trim()
      if (clean.length < 32) {
        throw new Error('云端镜像更新凭据（KARMA_UPDATER_TOKEN）长度不得少于 32 个字符')
      }
      raw.updaterTokenEnc = encryptSecret(clean, secretKey)
    }
    if (autoEnabled !== undefined) {
      raw.autoEnabled = Boolean(autoEnabled)
    }
    if (intervalMinutes !== undefined) {
      const parsed = Number(intervalMinutes)
      if (!Number.isSafeInteger(parsed) || parsed < 5 || parsed > 10080) {
        throw new Error('自动备份周期须为 5 至 10080 分钟的整数')
      }
      raw.intervalMinutes = parsed
    }
    if (retention !== undefined) {
      raw.retention = normalizeRetentionPolicy(retention)
    }
    raw.updatedAt = new Date().toISOString()
    saveSettingsRaw(raw)
    appendLog('settings_updated', {
      targetUrl: raw.targetUrl,
      autoEnabled: raw.autoEnabled,
      intervalMinutes: raw.intervalMinutes,
      hasToken: Boolean(raw.backupTokenEnc),
      hasReleaseToken: Boolean(raw.releaseTokenEnc),
    })
    return getPublicSettings()
  }

  function loadRuns() {
    const data = readJsonSafe(runsPath, [])
    return Array.isArray(data) ? data : []
  }

  function recordRun(entry) {
    const runs = loadRuns()
    runs.unshift(entry)
    const trimmed = runs.slice(0, MAX_RUN_HISTORY)
    writeJsonAtomic(runsPath, trimmed)
    appendLog('backup_run', entry)
    return entry
  }

  function listArchives() {
    const files = readdirSync(resolvedArchivesDir).filter((name) =>
      name.endsWith('.meta.json'),
    )
    const items = []
    for (const name of files) {
      const meta = readJsonSafe(join(resolvedArchivesDir, name), null)
      if (!meta || typeof meta.id !== 'string') continue
      const gzPath = join(resolvedArchivesDir, `${meta.id}.sqlite.gz`)
      if (!existsSync(gzPath)) continue
      items.push(meta)
    }
    items.sort((a, b) => Date.parse(b.archivedAt) - Date.parse(a.archivedAt))

    const raw = loadSettingsRaw()
    const { tiersById } = selectArchivesToPrune(items, raw.retention)
    return items.map((item) => ({
      ...item,
      retentionTiers: tiersById.get(item.id) ?? [],
    }))
  }

  function resolveArchivePaths(archiveId) {
    if (!archiveId || !ARCHIVE_ID_RE.test(archiveId)) {
      throw Object.assign(new Error('归档 ID 格式无效'), { status: 400 })
    }
    const gzPath = join(resolvedArchivesDir, `${archiveId}.sqlite.gz`)
    const metaPath = join(resolvedArchivesDir, `${archiveId}.meta.json`)
    if (
      !isSubPath(resolvedArchivesDir, gzPath) ||
      !isSubPath(resolvedArchivesDir, metaPath)
    ) {
      throw Object.assign(new Error('非法归档路径'), { status: 400 })
    }
    return { gzPath, metaPath }
  }

  function toggleArchiveProtection(archiveId, isProtected) {
    return runExclusive(async () => {
      const { gzPath, metaPath } = resolveArchivePaths(archiveId)
      if (!existsSync(metaPath) || !existsSync(gzPath)) {
        throw Object.assign(new Error('归档文件不存在'), { status: 404 })
      }
      const meta = readJsonSafe(metaPath, null)
      meta.protected = Boolean(isProtected)
      meta.protectionUpdatedAt = new Date().toISOString()
      writeJsonAtomic(metaPath, meta)
      appendLog('archive_protection_updated', {
        archiveId,
        protected: meta.protected,
      })
      return meta
    })
  }

  function deleteArchive(archiveId) {
    return runExclusive(async () => {
      const { gzPath, metaPath } = resolveArchivePaths(archiveId)
      if (!existsSync(metaPath)) {
        throw Object.assign(new Error('归档文件不存在'), { status: 404 })
      }
      const meta = readJsonSafe(metaPath, null)
      if (meta?.protected) {
        throw Object.assign(
          new Error('该归档已启用重要备份保护，请先取消锁定后再删除'),
          { status: 409 },
        )
      }
      rmSync(gzPath, { force: true })
      rmSync(metaPath, { force: true })
      appendLog('archive_deleted', { archiveId })
      return { deletedId: archiveId }
    })
  }

  function readArchiveForDownload(archiveId) {
    const { gzPath, metaPath } = resolveArchivePaths(archiveId)
    if (!existsSync(gzPath) || !existsSync(metaPath)) {
      throw Object.assign(new Error('归档文件不存在'), { status: 404 })
    }
    const meta = readJsonSafe(metaPath, null)
    const buffer = readFileSync(gzPath)
    return {
      filename: `${archiveId}.sqlite.gz`,
      buffer,
      meta,
    }
  }

  async function checkHealth() {
    const raw = loadSettingsRaw()
    if (!raw.targetUrl) {
      throw new Error('请先配置生产服务器地址')
    }
    const startedAt = Date.now()
    const checkedAt = new Date().toISOString()
    try {
      const res = await fetchImpl(`${raw.targetUrl}/api/health`, {
        signal: AbortSignal.timeout(10_000),
      })
      const latencyMs = Date.now() - startedAt
      let body = null
      try {
        body = await res.json()
      } catch {
        body = null
      }
      const ok = res.ok && body?.code === 0 && body?.data?.status === 'ok'
      const result = {
        ok,
        status: res.status,
        latencyMs,
        version: body?.data?.version ?? null,
        imageVersion: body?.data?.imageVersion ?? null,
        stagingReleaseId: body?.data?.stagingReleaseId ?? null,
        error: ok ? null : (body?.msg ?? `HTTP ${res.status}`),
        checkedAt,
      }
      raw.lastHealth = result
      saveSettingsRaw(raw)
      return result
    } catch (error) {
      const result = {
        ok: false,
        status: 0,
        latencyMs: Date.now() - startedAt,
        version: null,
        imageVersion: null,
        stagingReleaseId: null,
        error: error instanceof Error ? error.message : String(error),
        checkedAt,
      }
      raw.lastHealth = result
      saveSettingsRaw(raw)
      return result
    }
  }

  function runBackup({
    trigger = 'manual',
    force = false,
    note = '',
    protect = false,
  } = {}) {
    return runExclusive(async () => {
      const startedAt = Date.now()
      const runId = `run-${Date.now()}-${randomBytes(2).toString('hex')}`
      const cleanNote = String(note ?? '').trim().slice(0, 120)
      const shouldProtect = Boolean(protect) || trigger === 'pre-upgrade'

      const raw = loadSettingsRaw()
      const token = decryptSecret(raw.backupTokenEnc, secretKey)
      if (!raw.targetUrl) {
        const failed = recordRun({
          id: runId,
          startedAt: new Date(startedAt).toISOString(),
          durationMs: Date.now() - startedAt,
          trigger,
          status: 'failed',
          error: '尚未配置目标服务器地址',
        })
        return failed
      }
      if (!token) {
        const failed = recordRun({
          id: runId,
          startedAt: new Date(startedAt).toISOString(),
          durationMs: Date.now() - startedAt,
          trigger,
          status: 'failed',
          error: '尚未配置备份凭据（KARMA_BACKUP_API_TOKEN）',
        })
        return failed
      }

      const authHeaders = { authorization: `Bearer ${token}` }

      try {
        // Refresh health metadata best-effort
        let sourceImageVersion = raw.lastHealth?.imageVersion ?? null
        try {
          const h = await checkHealth()
          if (h.ok) sourceImageVersion = h.imageVersion
        } catch {
          // ignore health failure; backup call will report exact network error
        }

        // 1. Trigger consistent snapshot on server (respects skip-if-unchanged when force=false)
        const createRes = await fetchImpl(`${raw.targetUrl}/api/backups`, {
          method: 'POST',
          headers: {
            ...authHeaders,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            mode: 'full',
            force: Boolean(force) || shouldProtect,
            note: cleanNote || (shouldProtect ? '升级前保护备份' : ''),
          }),
          signal: AbortSignal.timeout(30_000),
        })
        const createJson = await createRes.json().catch(() => null)
        if (!createRes.ok || createJson?.code !== 0 || !createJson?.data) {
          throw new Error(
            createJson?.msg ?? `触发服务端快照失败（HTTP ${createRes.status}）`,
          )
        }

        const version = createJson.data.skipped
          ? createJson.data.latest
          : createJson.data.version
        if (!version?.id) {
          throw new Error('服务端未返回有效备份版本信息')
        }

        // 2. Skip redundant download if identical stateDigest already archived locally
        const existingArchives = listArchives()
        const duplicate =
          !force &&
          !shouldProtect &&
          version.stateDigest &&
          existingArchives.find(
            (item) =>
              item.stateDigest === version.stateDigest &&
              item.integrity?.ok === true,
          )
        if (duplicate) {
          return recordRun({
            id: runId,
            startedAt: new Date(startedAt).toISOString(),
            durationMs: Date.now() - startedAt,
            trigger,
            status: 'skipped',
            reason: 'no_changes',
            backupId: version.id,
            existingArchiveId: duplicate.id,
            stateDigest: version.stateDigest,
          })
        }

        // 3. Download consistent SQLite snapshot over HTTPS
        const dlRes = await fetchImpl(
          `${raw.targetUrl}/api/backups/${encodeURIComponent(version.id)}/download`,
          {
            headers: authHeaders,
            signal: AbortSignal.timeout(120_000),
          },
        )
        if (!dlRes.ok) {
          const errJson = await dlRes.json().catch(() => null)
          throw new Error(
            errJson?.msg ?? `下载备份快照失败（HTTP ${dlRes.status}）`,
          )
        }
        const expectedSha =
          dlRes.headers.get('x-backup-sha256') ?? version.sha256 ?? null
        const headerStateDigest =
          dlRes.headers.get('x-backup-state-digest') ??
          version.stateDigest ??
          null
        const gzBuffer = Buffer.from(await dlRes.arrayBuffer())

        // 4. Verify SHA-256 + SQLite PRAGMA integrity_check BEFORE touching archives
        const verified = verifySqliteGzSnapshot(gzBuffer, expectedSha)

        // 5. Atomically persist archive & metadata
        const archivedAt = new Date().toISOString()
        const archiveId =
          existingArchives.some((item) => item.id === version.id)
            ? `${version.id}-${randomBytes(2).toString('hex')}`
            : version.id
        const { gzPath, metaPath } = resolveArchivePaths(archiveId)
        const meta = {
          id: archiveId,
          backupId: version.id,
          archivedAt,
          sourceCreatedAt: version.createdAt ?? archivedAt,
          sourceUrl: raw.targetUrl,
          sourceImageVersion,
          trigger,
          note: cleanNote || version.note || '',
          protected: shouldProtect,
          sha256: verified.sha256,
          stateDigest: headerStateDigest,
          sizeBytes: verified.sizeBytes,
          uncompressedBytes: verified.uncompressedBytes,
          integrity: verified.integrity,
        }
        writeFileAtomic(gzPath, gzBuffer)
        writeJsonAtomic(metaPath, meta)

        // 6. Apply GFS retention (strictly preserving protected & latest archives)
        const allNow = listArchives()
        const { prune } = selectArchivesToPrune(allNow, raw.retention)
        const prunedIds = []
        for (const old of prune) {
          const paths = resolveArchivePaths(old.id)
          rmSync(paths.gzPath, { force: true })
          rmSync(paths.metaPath, { force: true })
          prunedIds.push(old.id)
        }

        return recordRun({
          id: runId,
          startedAt: new Date(startedAt).toISOString(),
          durationMs: Date.now() - startedAt,
          trigger,
          status: 'archived',
          archiveId,
          backupId: version.id,
          protected: shouldProtect,
          sha256: verified.sha256,
          sizeBytes: verified.sizeBytes,
          integrity: verified.integrity,
          prunedCount: prunedIds.length,
        })
      } catch (error) {
        return recordRun({
          id: runId,
          startedAt: new Date(startedAt).toISOString(),
          durationMs: Date.now() - startedAt,
          trigger,
          status: 'failed',
          error: error instanceof Error ? error.message : String(error),
        })
      }
    })
  }

  let schedulerTimer = null
  let lastScheduleAttemptMs = 0

  function startScheduler({ tickMs = 30_000 } = {}) {
    if (schedulerTimer) return
    schedulerTimer = setInterval(() => {
      const raw = loadSettingsRaw()
      if (!raw.autoEnabled || !raw.targetUrl || !raw.backupTokenEnc) return
      const intervalMs = raw.intervalMinutes * 60 * 1000
      const runs = loadRuns()
      const lastRunMs = runs[0]?.startedAt
        ? Date.parse(runs[0].startedAt)
        : 0
      const refMs = Math.max(lastRunMs, lastScheduleAttemptMs)
      if (Date.now() - refMs >= intervalMs) {
        lastScheduleAttemptMs = Date.now()
        void runBackup({ trigger: 'scheduled', force: false })
      }
    }, tickMs)
    schedulerTimer.unref()
  }

  function stopScheduler() {
    if (schedulerTimer) {
      clearInterval(schedulerTimer)
      schedulerTimer = null
    }
  }

  function syncArchiveToStaging(archiveId, { timeoutMs = 20_000 } = {}) {
    return runExclusive(async () => {
      const startedAt = Date.now()
      const runId = `sync-${Date.now()}-${randomBytes(2).toString('hex')}`
      if (!resolvedStagingDataDir) {
        throw Object.assign(
          new Error('当前未挂载本地测试版数据目录（STAGING_DATA_DIR）'),
          { status: 400 },
        )
      }
      mkdirSync(resolvedStagingDataDir, { recursive: true })

      try {
        const { buffer, meta } = readArchiveForDownload(archiveId)
        verifySqliteGzSnapshot(buffer, meta?.sha256 ?? null)
        const sqliteBytes = gunzipSync(buffer)
        const sqliteSha256 = sha256Buffer(sqliteBytes)
        const requestId = `req-${Date.now()}-${randomBytes(3).toString('hex')}`

        const incomingSqlitePath = join(
          resolvedStagingDataDir,
          '.incoming-restore.sqlite',
        )
        const incomingReqPath = join(
          resolvedStagingDataDir,
          '.incoming-restore.json',
        )
        const resultPath = join(
          resolvedStagingDataDir,
          '.incoming-restore-result.json',
        )

        writeFileAtomic(incomingSqlitePath, sqliteBytes)
        writeJsonAtomic(incomingReqPath, {
          requestId,
          archiveId,
          sha256: sqliteSha256,
          requestedAt: new Date().toISOString(),
        })

        const deadline = Date.now() + timeoutMs
        let swapResult = null
        while (Date.now() < deadline) {
          const parsed = readJsonSafe(resultPath, null)
          if (parsed?.requestId === requestId) {
            swapResult = parsed
            break
          }
          await new Promise((r) => setTimeout(r, 250))
        }

        if (!swapResult) {
          throw new Error(
            '等待本地测试版 Staging Supervisor 切换数据库超时（请确认 karma-loop-staging 容器正在运行且已升级至支持数据同步的版本）',
          )
        }
        if (!swapResult.ok) {
          throw new Error(swapResult.error || '本地测试版切换数据库失败')
        }

        if (normalizedStagingHealthUrl) {
          const hRes = await fetchImpl(`${normalizedStagingHealthUrl}/api/health`, {
            signal: AbortSignal.timeout(5000),
          })
          if (!hRes.ok) {
            throw new Error(`Staging 健康检查返回 HTTP ${hRes.status}`)
          }
        }

        return recordRun({
          id: runId,
          startedAt: new Date(startedAt).toISOString(),
          durationMs: Date.now() - startedAt,
          trigger: 'sync-staging',
          status: 'synced-staging',
          archiveId,
          userCount: swapResult.userCount,
          accountDataCount: swapResult.accountDataCount,
        })
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        recordRun({
          id: runId,
          startedAt: new Date(startedAt).toISOString(),
          durationMs: Date.now() - startedAt,
          trigger: 'sync-staging',
          status: 'failed',
          archiveId,
          error: message,
        })
        throw error
      }
    })
  }

  async function pullLatestAndSyncToStaging({
    force = false,
    note = '',
  } = {}) {
    const backupRun = await runBackup({
      trigger: 'manual',
      force: Boolean(force),
      note: note || '拉取最新并同步本地测试版',
      protect: false,
    })
    if (backupRun.status === 'failed') {
      return { backupRun, syncRun: null }
    }
    const targetArchiveId =
      backupRun.status === 'skipped'
        ? backupRun.existingArchiveId
        : backupRun.archiveId
    if (!targetArchiveId) {
      throw new Error('未能定位可同步的本地归档版本')
    }
    const syncRun = await syncArchiveToStaging(targetArchiveId)
    return { backupRun, syncRun }
  }

  function getOverview() {
    const settings = getPublicSettings()
    const archives = listArchives()
    const runs = loadRuns()
    const lastSuccess =
      runs.find((r) => r.status === 'archived' || r.status === 'skipped') ??
      null
    const lastFailure = runs.find((r) => r.status === 'failed') ?? null
    const latestRun = runs[0] ?? null
    const totalArchiveBytes = archives.reduce(
      (sum, item) => sum + (Number(item.sizeBytes) || 0),
      0,
    )
    return {
      settings,
      capabilities: {
        stagingSyncEnabled: Boolean(resolvedStagingDataDir),
      },
      summary: {
        archiveCount: archives.length,
        protectedCount: archives.filter((a) => a.protected).length,
        totalArchiveBytes,
        lastSuccess,
        lastFailure,
        hasActiveFailureAlert: latestRun?.status === 'failed',
      },
    }
  }

  function resolveReleaseTarget(target = 'production') {
    const normalizedTarget = target === 'staging' ? 'staging' : 'production'
    const raw = loadSettingsRaw()
    if (normalizedTarget === 'staging') {
      if (!normalizedStagingHealthUrl) {
        throw Object.assign(new Error('未配置本地测试版 Staging 地址'), {
          status: 400,
        })
      }
      return { target: 'staging', baseUrl: normalizedStagingHealthUrl, raw }
    }
    if (!raw.targetUrl) {
      throw Object.assign(new Error('尚未配置生产服务器地址'), { status: 400 })
    }
    return { target: 'production', baseUrl: raw.targetUrl, raw }
  }

  function requireReleaseToken(raw) {
    const token = decryptSecret(raw.releaseTokenEnc, secretKey)
    if (!token || token.length < 32) {
      throw Object.assign(
        new Error('请先在上方配置并保存独立 App 发版凭据（KARMA_RELEASE_API_TOKEN）'),
        { status: 400 },
      )
    }
    return token
  }

  async function listAppReleases({ target = 'production' } = {}) {
    const { target: resolvedTarget, baseUrl } = resolveReleaseTarget(target)
    const response = await fetchImpl(`${baseUrl}/api/app-releases`, {
      method: 'GET',
      signal: AbortSignal.timeout(15_000),
    })
    const json = await response.json().catch(() => null)
    if (!response.ok || json?.code !== 0 || !Array.isArray(json?.data?.releases)) {
      throw Object.assign(
        new Error(
          json?.msg ??
            `获取 App 发版列表失败（HTTP ${response.status}，请确认目标服务已升级至支持发版接口的版本）`,
        ),
        { status: response.status >= 400 ? response.status : 502 },
      )
    }
    return {
      target: resolvedTarget,
      baseUrl,
      releases: json.data.releases,
    }
  }

  async function uploadAppRelease({
    target = 'production',
    buffer,
    versionName,
    versionCode,
    channel = 'stable',
    notes = '',
    setLatest = true,
  } = {}) {
    const { target: resolvedTarget, baseUrl, raw } = resolveReleaseTarget(target)
    const token = requireReleaseToken(raw)
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw Object.assign(new Error('请先选择有效的 APK 文件'), { status: 400 })
    }
    if (buffer.length > MAX_APK_UPLOAD_BYTES) {
      throw Object.assign(new Error('APK 文件超过 50 MB 上限'), { status: 413 })
    }
    const cleanVersion = typeof versionName === 'string' ? versionName.trim() : ''
    const parsedCode = Number(versionCode)
    if (!cleanVersion) {
      throw Object.assign(new Error('请填写版本号（如 1.0.0）'), { status: 400 })
    }
    if (!Number.isSafeInteger(parsedCode) || parsedCode < 1) {
      throw Object.assign(new Error('versionCode 须为大于 0 的整数'), {
        status: 400,
      })
    }
    const normalizedChannel = channel === 'beta' ? 'beta' : 'stable'
    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/vnd.android.package-archive',
      'X-Release-Version-Name': encodeURIComponent(cleanVersion),
      'X-Release-Version-Code': String(parsedCode),
      'X-Release-Channel': normalizedChannel,
      'X-Release-Set-Latest': setLatest === false ? '0' : '1',
    }
    const cleanNotes = typeof notes === 'string' ? notes.trim() : ''
    if (cleanNotes) {
      headers['X-Release-Notes-Base64'] = Buffer.from(
        cleanNotes,
        'utf8',
      ).toString('base64')
    }

    const response = await fetchImpl(`${baseUrl}/api/app-releases`, {
      method: 'POST',
      headers,
      body: buffer,
      signal: AbortSignal.timeout(120_000),
    })
    const json = await response.json().catch(() => null)
    if (!response.ok || json?.code !== 0 || !json?.data?.release) {
      throw Object.assign(
        new Error(json?.msg ?? `上传发布 APK 失败（HTTP ${response.status}）`),
        { status: response.status >= 400 ? response.status : 502 },
      )
    }
    const release = json.data.release
    appendLog('app_release_uploaded', {
      target: resolvedTarget,
      id: release.id,
      versionName: release.versionName,
      versionCode: release.versionCode,
      channel: release.channel,
      sizeBytes: release.sizeBytes,
      sha256: release.sha256,
    })
    return { target: resolvedTarget, release }
  }

  async function setLatestAppRelease({ target = 'production', releaseId } = {}) {
    if (!releaseId || !RELEASE_ID_RE.test(releaseId)) {
      throw Object.assign(new Error('版本 ID 格式无效'), { status: 400 })
    }
    const { target: resolvedTarget, baseUrl, raw } = resolveReleaseTarget(target)
    const token = requireReleaseToken(raw)
    const response = await fetchImpl(
      `${baseUrl}/api/app-releases/${encodeURIComponent(releaseId)}/set-latest`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
        signal: AbortSignal.timeout(15_000),
      },
    )
    const json = await response.json().catch(() => null)
    if (!response.ok || json?.code !== 0 || !json?.data?.release) {
      throw Object.assign(
        new Error(json?.msg ?? `切换最新版本失败（HTTP ${response.status}）`),
        { status: response.status >= 400 ? response.status : 502 },
      )
    }
    appendLog('app_release_set_latest', {
      target: resolvedTarget,
      id: json.data.release.id,
      versionName: json.data.release.versionName,
    })
    return { target: resolvedTarget, release: json.data.release }
  }

  async function deleteAppRelease({ target = 'production', releaseId } = {}) {
    if (!releaseId || !RELEASE_ID_RE.test(releaseId)) {
      throw Object.assign(new Error('版本 ID 格式无效'), { status: 400 })
    }
    const { target: resolvedTarget, baseUrl, raw } = resolveReleaseTarget(target)
    const token = requireReleaseToken(raw)
    const response = await fetchImpl(
      `${baseUrl}/api/app-releases/${encodeURIComponent(releaseId)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15_000),
      },
    )
    const json = await response.json().catch(() => null)
    if (!response.ok || json?.code !== 0) {
      throw Object.assign(
        new Error(json?.msg ?? `删除版本失败（HTTP ${response.status}）`),
        { status: response.status >= 400 ? response.status : 502 },
      )
    }
    appendLog('app_release_deleted', {
      target: resolvedTarget,
      id: releaseId,
    })
    return { target: resolvedTarget, deletedId: releaseId }
  }

  async function downloadAppRelease({ target = 'production', releaseId } = {}) {
    if (!releaseId || !RELEASE_ID_RE.test(releaseId)) {
      throw Object.assign(new Error('版本 ID 格式无效'), { status: 400 })
    }
    const { baseUrl } = resolveReleaseTarget(target)
    const response = await fetchImpl(
      `${baseUrl}/api/app-releases/${encodeURIComponent(releaseId)}/download`,
      {
        method: 'GET',
        signal: AbortSignal.timeout(120_000),
      },
    )
    if (!response.ok) {
      throw Object.assign(
        new Error(`下载 APK 失败（HTTP ${response.status}）`),
        { status: response.status },
      )
    }
    const buffer = Buffer.from(await response.arrayBuffer())
    return {
      buffer,
      contentType:
        response.headers.get('content-type') ||
        'application/vnd.android.package-archive',
      contentDisposition:
        response.headers.get('content-disposition') ||
        `attachment; filename="${releaseId}.apk"`,
      sha256: response.headers.get('x-release-sha256') || '',
    }
  }

  function resolveLocalApkPaths(fileName) {
    if (
      typeof fileName !== 'string' ||
      !LOCAL_APK_NAME_RE.test(fileName) ||
      fileName.includes('..')
    ) {
      throw Object.assign(new Error('APK 文件名格式无效'), { status: 400 })
    }
    const apkPath = join(resolvedApksDir, fileName)
    const metaPath = `${apkPath}.meta.json`
    const shaPath = `${apkPath}.sha256`
    if (!isSubPath(resolvedApksDir, apkPath)) {
      throw Object.assign(new Error('非法 APK 路径'), { status: 400 })
    }
    return { fileName, apkPath, metaPath, shaPath }
  }

  function listLocalApks() {
    mkdirSync(resolvedApksDir, { recursive: true })
    const entries = readdirSync(resolvedApksDir, { withFileTypes: true })
    const items = []
    for (const entry of entries) {
      if (!entry.isFile() || !LOCAL_APK_NAME_RE.test(entry.name)) continue
      const { apkPath, metaPath, shaPath } = resolveLocalApkPaths(entry.name)
      const meta = readJsonSafe(metaPath, null)
      const verMatch = entry.name.match(
        /v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z._-]+)?)/i,
      )
      const codeMatch = entry.name.match(/-c(\d+)/i)
      let sha256 = typeof meta?.sha256 === 'string' ? meta.sha256 : ''
      if (!sha256 && existsSync(shaPath)) {
        const line = readFileSync(shaPath, 'utf8').trim()
        sha256 = line.split(/\s+/)[0] ?? ''
      }
      const statSize = meta?.sizeBytes ?? readFileSync(apkPath).length
      items.push({
        fileName: entry.name,
        versionName:
          typeof meta?.versionName === 'string' && meta.versionName
            ? meta.versionName
            : (verMatch?.[1] ?? '0.0.0'),
        versionCode: Number(meta?.versionCode ?? codeMatch?.[1] ?? 1),
        buildType: meta?.buildType === 'debug' ? 'debug' : 'release',
        channel: meta?.channel === 'beta' ? 'beta' : 'stable',
        releaseNotes:
          typeof meta?.releaseNotes === 'string' ? meta.releaseNotes : '',
        gitCommit: typeof meta?.gitCommit === 'string' ? meta.gitCommit : '',
        sizeBytes: Number(statSize) || 0,
        sha256,
        builtAt:
          typeof meta?.builtAt === 'string'
            ? meta.builtAt
            : new Date().toISOString(),
        publishedTargets:
          meta?.publishedTargets && typeof meta.publishedTargets === 'object'
            ? meta.publishedTargets
            : {},
      })
    }
    items.sort((a, b) => Date.parse(b.builtAt) - Date.parse(a.builtAt))
    return items
  }

  function saveLocalApk({
    buffer,
    fileName = '',
    versionName,
    versionCode,
    channel = 'stable',
    buildType = 'release',
    notes = '',
  } = {}) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw Object.assign(new Error('请先选择有效的 APK 文件'), { status: 400 })
    }
    if (buffer.length > MAX_APK_UPLOAD_BYTES) {
      throw Object.assign(new Error('APK 文件超过 50 MB 上限'), { status: 413 })
    }
    if (!hasZipMagic(buffer)) {
      throw Object.assign(new Error('文件格式无效，仅支持标准 Android APK 包'), {
        status: 400,
      })
    }
    const cleanVersion =
      typeof versionName === 'string' ? versionName.trim() : ''
    const parsedCode = Number(versionCode)
    if (!cleanVersion || !/^[0-9A-Za-z._-]{1,40}$/.test(cleanVersion)) {
      throw Object.assign(new Error('请填写合法版本号（如 1.0.0）'), {
        status: 400,
      })
    }
    if (!Number.isSafeInteger(parsedCode) || parsedCode < 1) {
      throw Object.assign(new Error('versionCode 须为大于 0 的整数'), {
        status: 400,
      })
    }
    const normalizedChannel = channel === 'beta' ? 'beta' : 'stable'
    const normalizedBuildType = buildType === 'debug' ? 'debug' : 'release'
    const safeName =
      typeof fileName === 'string' && LOCAL_APK_NAME_RE.test(fileName.trim())
        ? fileName.trim()
        : `karma-loop-v${cleanVersion}-c${parsedCode}-${normalizedBuildType}.apk`

    const { apkPath, metaPath, shaPath } = resolveLocalApkPaths(safeName)
    const sha256 = sha256Buffer(buffer)
    const meta = {
      fileName: safeName,
      versionName: cleanVersion,
      versionCode: parsedCode,
      buildType: normalizedBuildType,
      channel: normalizedChannel,
      releaseNotes: typeof notes === 'string' ? notes.trim() : '',
      gitCommit: '',
      sizeBytes: buffer.length,
      sha256,
      builtAt: new Date().toISOString(),
      publishedTargets: {},
    }
    writeFileAtomic(apkPath, buffer)
    writeFileAtomic(shaPath, Buffer.from(`${sha256}  ${safeName}\n`, 'utf8'))
    writeJsonAtomic(metaPath, meta)
    appendLog('local_apk_saved', {
      fileName: safeName,
      versionName: cleanVersion,
      versionCode: parsedCode,
      sizeBytes: buffer.length,
      sha256,
    })
    return meta
  }

  function readLocalApkForDownload(fileName) {
    const { apkPath, metaPath } = resolveLocalApkPaths(fileName)
    if (!existsSync(apkPath)) {
      throw Object.assign(new Error('找不到该本地 APK 包'), { status: 404 })
    }
    const buffer = readFileSync(apkPath)
    const meta = readJsonSafe(metaPath, null)
    return {
      fileName,
      buffer,
      sha256: meta?.sha256 || sha256Buffer(buffer),
    }
  }

  function deleteLocalApk(fileName) {
    const { apkPath, metaPath, shaPath } = resolveLocalApkPaths(fileName)
    if (!existsSync(apkPath)) {
      throw Object.assign(new Error('找不到该本地 APK 包'), { status: 404 })
    }
    rmSync(apkPath, { force: true })
    rmSync(metaPath, { force: true })
    rmSync(shaPath, { force: true })
    appendLog('local_apk_deleted', { fileName })
    return { deletedFileName: fileName }
  }

  async function publishLocalApk({
    fileName,
    target = 'production',
    channel,
    notes,
    setLatest = true,
  } = {}) {
    const { apkPath, metaPath, shaPath } = resolveLocalApkPaths(fileName)
    if (!existsSync(apkPath)) {
      throw Object.assign(new Error(`找不到本地 APK 包：${fileName}`), {
        status: 404,
      })
    }
    const buffer = readFileSync(apkPath)
    const actualSha = sha256Buffer(buffer)
    const meta = readJsonSafe(metaPath, {}) ?? {}

    let expectedSha = typeof meta.sha256 === 'string' ? meta.sha256.trim() : ''
    if (!expectedSha && existsSync(shaPath)) {
      expectedSha = readFileSync(shaPath, 'utf8').trim().split(/\s+/)[0] ?? ''
    }
    if (expectedSha && expectedSha.toLowerCase() !== actualSha.toLowerCase()) {
      throw Object.assign(
        new Error(
          `本地 APK 完整性校验失败（期望 ${expectedSha.slice(0, 12)}...，实际 ${actualSha.slice(0, 12)}...），已中止推送`,
        ),
        { status: 400 },
      )
    }

    const verMatch = fileName.match(/v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z._-]+)?)/i)
    const codeMatch = fileName.match(/-c(\d+)/i)
    const versionName = meta.versionName || verMatch?.[1] || ''
    const versionCode = Number(meta.versionCode || codeMatch?.[1] || 0)
    const resolvedChannel =
      channel === 'beta' || channel === 'stable'
        ? channel
        : meta.channel === 'beta'
          ? 'beta'
          : 'stable'
    const resolvedNotes =
      typeof notes === 'string'
        ? notes
        : typeof meta.releaseNotes === 'string'
          ? meta.releaseNotes
          : ''

    const result = await uploadAppRelease({
      target,
      buffer,
      versionName,
      versionCode,
      channel: resolvedChannel,
      notes: resolvedNotes,
      setLatest,
    })

    if (
      result.release.sha256 &&
      result.release.sha256.toLowerCase() !== actualSha.toLowerCase()
    ) {
      throw Object.assign(
        new Error('推送后远端返回 SHA-256 与本地 APK 不一致'),
        { status: 502 },
      )
    }

    const nextMeta = {
      ...meta,
      fileName,
      versionName,
      versionCode,
      channel: resolvedChannel,
      releaseNotes: resolvedNotes,
      sizeBytes: buffer.length,
      sha256: actualSha,
      builtAt: meta.builtAt || new Date().toISOString(),
      publishedTargets: {
        ...(meta.publishedTargets && typeof meta.publishedTargets === 'object'
          ? meta.publishedTargets
          : {}),
        [result.target]: {
          releaseId: result.release.id,
          publishedAt: new Date().toISOString(),
        },
      },
    }
    writeJsonAtomic(metaPath, nextMeta)
    return { ...result, localApk: nextMeta }
  }

  async function getStagingStatus() {
    const enabled = Boolean(
      resolvedStagingDataDir || normalizedStagingHealthUrl,
    )
    if (!enabled) {
      return { enabled: false }
    }

    let health = { ok: false, error: '未配置 Staging 健康检查地址' }
    if (normalizedStagingHealthUrl) {
      const started = Date.now()
      try {
        const res = await fetchImpl(`${normalizedStagingHealthUrl}/api/health`, {
          signal: AbortSignal.timeout(5000),
        })
        const json = await res.json().catch(() => null)
        if (res.ok && json?.code === 0 && json?.data?.status === 'ok') {
          health = {
            ok: true,
            latencyMs: Date.now() - started,
            version: json.data.version ?? null,
            imageVersion: json.data.imageVersion ?? null,
            stagingReleaseId: json.data.stagingReleaseId ?? null,
            checkedAt: new Date().toISOString(),
          }
        } else {
          health = {
            ok: false,
            latencyMs: Date.now() - started,
            error: `HTTP ${res.status}`,
            checkedAt: new Date().toISOString(),
          }
        }
      } catch (error) {
        health = {
          ok: false,
          latencyMs: Date.now() - started,
          error: error instanceof Error ? error.message : String(error),
          checkedAt: new Date().toISOString(),
        }
      }
    }

    let dbStats = null
    if (resolvedStagingDataDir) {
      const dbPath = join(resolvedStagingDataDir, 'karma-loop.sqlite')
      if (existsSync(dbPath)) {
        let db = null
        try {
          db = new DatabaseSync(dbPath, { readOnly: true })
          const users = Number(
            db.prepare('SELECT COUNT(*) AS c FROM users').get()?.c ?? 0,
          )
          const accountData = Number(
            db.prepare('SELECT COUNT(*) AS c FROM account_data').get()?.c ?? 0,
          )
          const latestUpdatedAt =
            db.prepare('SELECT MAX(updated_at) AS m FROM account_data').get()
              ?.m ?? null
          dbStats = {
            exists: true,
            userCount: users,
            accountDataCount: accountData,
            latestUpdatedAt,
          }
        } catch (error) {
          dbStats = {
            exists: true,
            error: error instanceof Error ? error.message : String(error),
          }
        } finally {
          try {
            db?.close()
          } catch {
            // ignore
          }
        }
      } else {
        dbStats = { exists: false }
      }
    }

    let runtime = {
      mounted: false,
      current: null,
      releases: [],
    }
    if (resolvedStagingRuntimeDir && existsSync(resolvedStagingRuntimeDir)) {
      const current = readJsonSafe(
        join(resolvedStagingRuntimeDir, 'current.json'),
        null,
      )
      const state = readJsonSafe(
        join(resolvedStagingRuntimeDir, 'deploy-state.json'),
        null,
      )
      const releasesDir = join(resolvedStagingRuntimeDir, 'releases')
      const historyList = Array.isArray(state?.history)
        ? [...state.history].reverse()
        : []
      const seen = new Set()
      const releases = []
      for (const item of historyList) {
        if (!item?.releaseId || seen.has(item.releaseId)) continue
        seen.add(item.releaseId)
        const relDir = join(releasesDir, item.releaseId)
        const hasServer = existsSync(join(relDir, 'server', 'index.mjs'))
        const hasDist = existsSync(join(relDir, 'dist', 'index.html'))
        if (!hasServer && !hasDist) continue
        releases.push({
          releaseId: item.releaseId,
          serverReleaseId: item.serverReleaseId ?? null,
          frontendReleaseId: item.frontendReleaseId ?? null,
          mode: item.mode ?? 'all',
          gitCommit: item.gitCommit ?? '',
          updatedAt: item.updatedAt ?? null,
          hasServer,
          hasDist,
          isActive: current?.releaseId === item.releaseId,
        })
      }
      runtime = {
        mounted: true,
        current,
        releases,
      }
    }

    return {
      enabled: true,
      baseUrl: normalizedStagingHealthUrl,
      health,
      dbStats,
      runtime,
    }
  }

  async function switchStagingRelease(releaseId) {
    if (!resolvedStagingRuntimeDir || !existsSync(resolvedStagingRuntimeDir)) {
      throw Object.assign(
        new Error('未挂载本地测试版 runtime 目录（请确认 compose 已挂载 ./staging/runtime:/app/staging-runtime）'),
        { status: 400 },
      )
    }
    if (!releaseId || !RELEASE_ID_RE.test(releaseId)) {
      throw Object.assign(new Error('目标版本 ID 格式无效'), { status: 400 })
    }
    return runExclusive(async () => {
      const releasesDir = join(resolvedStagingRuntimeDir, 'releases')
      const statePath = join(resolvedStagingRuntimeDir, 'deploy-state.json')
      const pointerPath = join(resolvedStagingRuntimeDir, 'current.json')
      const distLiveDir = join(resolvedStagingRuntimeDir, 'dist-live')
      const state = readJsonSafe(statePath, null)
      const current = readJsonSafe(pointerPath, {}) ?? {}
      const targetEntry = Array.isArray(state?.history)
        ? [...state.history].reverse().find((h) => h.releaseId === releaseId)
        : null

      const nextServerId = targetEntry?.serverReleaseId ?? releaseId
      const nextFrontendId = targetEntry?.frontendReleaseId ?? releaseId
      const serverEntry = join(releasesDir, nextServerId, 'server', 'index.mjs')
      const frontendDist = join(releasesDir, nextFrontendId, 'dist')

      if (!isSubPath(releasesDir, serverEntry) || !existsSync(serverEntry)) {
        throw Object.assign(new Error(`找不到版本 ${nextServerId} 的后端文件，无法切换`), {
          status: 404,
        })
      }

      if (isSubPath(releasesDir, frontendDist) && existsSync(join(frontendDist, 'index.html'))) {
        // Sync dist-live cleanly from the chosen historical release
        const copyTree = (src, dest) => {
          mkdirSync(dest, { recursive: true })
          for (const ent of readdirSync(src, { withFileTypes: true })) {
            const s = join(src, ent.name)
            const d = join(dest, ent.name)
            if (ent.isDirectory()) {
              copyTree(s, d)
            } else if (ent.isFile()) {
              writeFileAtomic(d, readFileSync(s))
            }
          }
        }
        copyTree(frontendDist, distLiveDir)
      }

      const nowIso = new Date().toISOString()
      const nextPointer = {
        releaseId,
        serverReleaseId: nextServerId,
        frontendReleaseId: nextFrontendId,
        serverRev: (Number(current.serverRev) || 0) + 1,
        frontendRev: (Number(current.frontendRev) || 0) + 1,
        mode: 'manager-switch',
        updatedAt: nowIso,
      }
      writeJsonAtomic(pointerPath, nextPointer)
      if (state && typeof state === 'object') {
        state.activeReleaseId = releaseId
        state.updatedAt = nowIso
        writeJsonAtomic(statePath, state)
      }

      appendLog('staging_release_switched', {
        releaseId,
        serverReleaseId: nextServerId,
        frontendReleaseId: nextFrontendId,
      })

      // Wait briefly for supervisor to switch & pass healthcheck
      if (normalizedStagingHealthUrl) {
        const deadline = Date.now() + 15_000
        while (Date.now() < deadline) {
          try {
            const res = await fetchImpl(`${normalizedStagingHealthUrl}/api/health`, {
              signal: AbortSignal.timeout(3000),
            })
            if (res.ok) {
              const json = await res.json().catch(() => null)
              if (
                json?.code === 0 &&
                json?.data?.status === 'ok' &&
                json?.data?.stagingReleaseId === nextServerId
              ) {
                break
              }
            }
          } catch {
            // retry until healthy
          }
          await new Promise((r) => setTimeout(r, 400))
        }
      }

      return { pointer: nextPointer, status: await getStagingStatus() }
    })
  }

  function resolveLocalProgramPaths(fileName) {
    if (
      typeof fileName !== 'string' ||
      !LOCAL_PROGRAM_NAME_RE.test(fileName) ||
      fileName.includes('..')
    ) {
      throw Object.assign(new Error('程序版本包文件名格式无效（须以 .klpkg.gz 结尾）'), {
        status: 400,
      })
    }
    const pkgPath = join(resolvedProgramsDir, fileName)
    const metaPath = `${pkgPath}.meta.json`
    const shaPath = `${pkgPath}.sha256`
    if (!isSubPath(resolvedProgramsDir, pkgPath)) {
      throw Object.assign(new Error('非法程序包路径'), { status: 400 })
    }
    return { fileName, pkgPath, metaPath, shaPath }
  }

  function listLocalPrograms() {
    mkdirSync(resolvedProgramsDir, { recursive: true })
    const items = []
    for (const entry of readdirSync(resolvedProgramsDir, { withFileTypes: true })) {
      if (!entry.isFile() || !LOCAL_PROGRAM_NAME_RE.test(entry.name)) continue
      const { pkgPath, metaPath, shaPath } = resolveLocalProgramPaths(entry.name)
      const meta = readJsonSafe(metaPath, null)
      const verMatch = entry.name.match(/program-(v?[0-9A-Za-z._-]+)\.klpkg\.gz$/i)
      let sha256 = typeof meta?.sha256 === 'string' ? meta.sha256 : ''
      if (!sha256 && existsSync(shaPath)) {
        sha256 = readFileSync(shaPath, 'utf8').trim().split(/\s+/)[0] ?? ''
      }
      const sizeBytes = meta?.sizeBytes ?? readFileSync(pkgPath).length
      items.push({
        fileName: entry.name,
        version:
          typeof meta?.version === 'string' && meta.version
            ? meta.version
            : (verMatch?.[1] ?? entry.name),
        notes: typeof meta?.notes === 'string' ? meta.notes : '',
        gitCommit: typeof meta?.gitCommit === 'string' ? meta.gitCommit : '',
        sizeBytes: Number(sizeBytes) || 0,
        sha256,
        builtAt:
          typeof meta?.builtAt === 'string'
            ? meta.builtAt
            : new Date().toISOString(),
        deployedTargets:
          meta?.deployedTargets && typeof meta.deployedTargets === 'object'
            ? meta.deployedTargets
            : {},
      })
    }
    items.sort((a, b) => Date.parse(b.builtAt) - Date.parse(a.builtAt))
    return items
  }

  function saveLocalProgram({ buffer, fileName = '', version = '', notes = '' } = {}) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw Object.assign(new Error('请先选择有效的程序版本包（.klpkg.gz）'), {
        status: 400,
      })
    }
    if (buffer.length > MAX_PROGRAM_UPLOAD_BYTES) {
      throw Object.assign(new Error('程序版本包超过 30 MB 上限'), { status: 413 })
    }
    let parsed
    try {
      parsed = JSON.parse(gunzipSync(buffer).toString('utf8'))
    } catch {
      throw Object.assign(new Error('程序版本包解压或解析失败'), { status: 400 })
    }
    if (parsed?.format !== 'karma-program-v1' || !Array.isArray(parsed.files)) {
      throw Object.assign(new Error('无效的 Karma Loop 程序版本包格式'), {
        status: 400,
      })
    }
    const cleanVersion = String(version || parsed.version || '').trim()
    if (!cleanVersion || !/^v?[0-9A-Za-z._-]{1,40}$/.test(cleanVersion)) {
      throw Object.assign(new Error('请填写合法程序版本号（例如 v0.1.6）'), {
        status: 400,
      })
    }
    const safeVer = cleanVersion.replace(/[^A-Za-z0-9._-]/g, '_')
    const safeName =
      typeof fileName === 'string' && LOCAL_PROGRAM_NAME_RE.test(fileName.trim())
        ? fileName.trim()
        : `karma-loop-program-${safeVer}.klpkg.gz`
    const { pkgPath, metaPath, shaPath } = resolveLocalProgramPaths(safeName)
    const sha256 = sha256Buffer(buffer)
    const meta = {
      fileName: safeName,
      version: cleanVersion,
      notes: String(notes || parsed.notes || '').trim(),
      gitCommit: typeof parsed.gitCommit === 'string' ? parsed.gitCommit : '',
      sizeBytes: buffer.length,
      sha256,
      builtAt: parsed.builtAt || new Date().toISOString(),
      deployedTargets: {},
    }
    writeFileAtomic(pkgPath, buffer)
    writeFileAtomic(shaPath, Buffer.from(`${sha256}  ${safeName}\n`, 'utf8'))
    writeJsonAtomic(metaPath, meta)
    appendLog('local_program_saved', {
      fileName: safeName,
      version: cleanVersion,
      sizeBytes: buffer.length,
      sha256,
    })
    return meta
  }

  function deleteLocalProgram(fileName) {
    const { pkgPath, metaPath, shaPath } = resolveLocalProgramPaths(fileName)
    if (!existsSync(pkgPath)) {
      throw Object.assign(new Error('找不到该本地程序版本包'), { status: 404 })
    }
    rmSync(pkgPath, { force: true })
    rmSync(metaPath, { force: true })
    rmSync(shaPath, { force: true })
    appendLog('local_program_deleted', { fileName })
    return { deletedFileName: fileName }
  }

  async function waitForTargetHealthRelease(baseUrl, expectedReleaseId, timeoutMs = 15_000) {
    const deadline = Date.now() + timeoutMs
    let lastHealth = null
    while (Date.now() < deadline) {
      try {
        const res = await fetchImpl(`${baseUrl}/api/health`, {
          signal: AbortSignal.timeout(3000),
        })
        if (res.ok) {
          const json = await res.json().catch(() => null)
          if (json?.code === 0 && json?.data?.status === 'ok') {
            lastHealth = json.data
            if (
              !expectedReleaseId ||
              json.data.stagingReleaseId === expectedReleaseId ||
              (expectedReleaseId === 'builtin' &&
                (!json.data.stagingReleaseId ||
                  json.data.stagingReleaseId === 'builtin'))
            ) {
              return lastHealth
            }
          }
        }
      } catch {
        // retry while supervisor restarts child
      }
      await new Promise((r) => setTimeout(r, 400))
    }
    return lastHealth
  }

  function isAllowedProgramFilePath(relPath) {
    if (typeof relPath !== 'string' || !relPath.trim()) return false
    const normalized = relPath.replace(/\\/g, '/')
    if (
      normalized.startsWith('/') ||
      normalized.includes('..') ||
      normalized.includes('\0')
    ) {
      return false
    }
    if (normalized === 'package.json') return true
    if (normalized.startsWith('dist/')) return true
    if (
      normalized.startsWith('server/') &&
      normalized.endsWith('.mjs') &&
      !normalized.endsWith('.test.mjs') &&
      normalized !== 'server/staging-supervisor.mjs'
    ) {
      return true
    }
    if (
      normalized.startsWith('shared/') &&
      normalized.endsWith('.mjs') &&
      !normalized.endsWith('.test.mjs')
    ) {
      return true
    }
    return false
  }

  function isSubPathSafe(parentDir, childPath) {
    const rel = relative(resolve(parentDir), resolve(childPath))
    return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
  }

  function readStagingPointer() {
    if (!resolvedStagingRuntimeDir) return null
    return readJsonSafe(join(resolvedStagingRuntimeDir, 'current.json'), null)
  }

  function readStagingProgramManifest() {
    if (!resolvedStagingRuntimeDir) return { releases: [] }
    const manifest = readJsonSafe(
      join(resolvedStagingRuntimeDir, 'program-manifest.json'),
      null,
    )
    if (manifest && Array.isArray(manifest.releases)) return manifest
    return { releases: [] }
  }

  function writeStagingProgramManifest(manifest) {
    writeJsonAtomic(
      join(resolvedStagingRuntimeDir, 'program-manifest.json'),
      manifest,
    )
  }

  async function readStagingHealthQuick() {
    if (!normalizedStagingHealthUrl) return null
    try {
      const res = await fetchImpl(`${normalizedStagingHealthUrl}/api/health`, {
        signal: AbortSignal.timeout(3000),
      })
      if (!res.ok) return null
      const json = await res.json().catch(() => null)
      if (json?.code === 0 && json?.data?.status === 'ok') {
        return json.data
      }
    } catch {
      // ignore transient error
    }
    return null
  }

  async function listLocalStagingReleases() {
    mkdirSync(resolvedStagingRuntimeDir, { recursive: true })
    const releasesRoot = join(resolvedStagingRuntimeDir, 'releases')
    mkdirSync(releasesRoot, { recursive: true })
    const pointer = readStagingPointer()
    const manifest = readStagingProgramManifest()
    const health = await readStagingHealthQuick()

    const activeReleaseId =
      pointer &&
      typeof pointer.releaseId === 'string' &&
      pointer.releaseId.trim()
        ? pointer.releaseId.trim()
        : pointer && !pointer.serverReleaseId && pointer.mode === 'program-release'
          ? 'builtin'
          : health?.stagingReleaseId || 'builtin'

    const byId = new Map()
    for (const item of manifest.releases) {
      if (!item || typeof item.id !== 'string' || !RELEASE_ID_RE.test(item.id)) {
        continue
      }
      const dir = join(releasesRoot, item.id)
      if (!existsSync(dir)) continue
      byId.set(item.id, {
        id: item.id,
        version: item.version || item.id,
        notes: item.notes || '',
        gitCommit: item.gitCommit || '',
        mode: item.mode || 'program-release',
        createdAt: item.createdAt || null,
        isBuiltin: false,
        isActive: activeReleaseId === item.id,
      })
    }

    for (const ent of readdirSync(releasesRoot, { withFileTypes: true })) {
      if (!ent.isDirectory() || !RELEASE_ID_RE.test(ent.name)) continue
      if (byId.has(ent.name)) continue
      const dir = join(releasesRoot, ent.name)
      const hasServer = existsSync(join(dir, 'server', 'index.mjs'))
      const hasDist = existsSync(join(dir, 'dist', 'index.html'))
      if (!hasServer && !hasDist) continue
      const relMeta = readJsonSafe(join(dir, 'release-meta.json'), null)
      byId.set(ent.name, {
        id: ent.name,
        version: relMeta?.version || relMeta?.appVersion || ent.name,
        notes: relMeta?.notes || (ent.name.startsWith('stg-') ? 'Staging 快速部署版本' : ''),
        gitCommit: relMeta?.gitCommit || '',
        mode: hasServer && hasDist ? 'all' : hasServer ? 'server' : 'frontend',
        createdAt: relMeta?.createdAt || null,
        isBuiltin: false,
        isActive: activeReleaseId === ent.name,
      })
    }

    const sorted = [...byId.values()].sort((a, b) =>
      String(b.createdAt || b.id).localeCompare(String(a.createdAt || a.id)),
    )
    const builtinVersion = health?.imageVersion || 'builtin'
    const builtinEntry = {
      id: 'builtin',
      version: builtinVersion,
      notes: '当前容器基础镜像内置版本',
      gitCommit: '',
      mode: 'builtin',
      createdAt: null,
      isBuiltin: true,
      isActive: activeReleaseId === 'builtin',
    }
    const releases = [builtinEntry, ...sorted]
    const activeItem = releases.find((r) => r.isActive) ?? builtinEntry

    return {
      target: 'staging',
      baseUrl: normalizedStagingHealthUrl || resolvedStagingRuntimeDir,
      supervisorActive: true,
      activeReleaseId: activeItem.id,
      activeVersion: activeItem.version,
      releases,
    }
  }

  async function deployProgramToLocalStaging({
    fileName,
    buffer,
    actualSha,
    meta,
    version,
    resolvedNotes,
    activate,
  }) {
    let payload
    try {
      payload = JSON.parse(gunzipSync(buffer).toString('utf8'))
    } catch {
      throw Object.assign(new Error('程序包不是有效的 gzip JSON 格式'), {
        status: 400,
      })
    }
    if (
      !payload ||
      payload.format !== 'karma-program-v1' ||
      !Array.isArray(payload.files) ||
      payload.files.length === 0
    ) {
      throw Object.assign(new Error('程序包格式无效（需为 karma-program-v1）'), {
        status: 400,
      })
    }

    const finalVersion = String(version || payload.version || 'local').trim()
    const safeVer = finalVersion.replace(/[^A-Za-z0-9._-]/g, '_')
    const stamp = new Date()
      .toISOString()
      .replace(/[-:TZ.]/g, '')
      .slice(0, 14)
    const releaseId = `prg-${safeVer}-${stamp}-${randomBytes(2).toString('hex')}`

    mkdirSync(resolvedStagingRuntimeDir, { recursive: true })
    const releasesRoot = join(resolvedStagingRuntimeDir, 'releases')
    mkdirSync(releasesRoot, { recursive: true })
    const releaseDir = join(releasesRoot, releaseId)
    if (!isSubPathSafe(releasesRoot, releaseDir)) {
      throw Object.assign(new Error('非法目标发布目录'), { status: 400 })
    }
    mkdirSync(releaseDir, { recursive: true })

    try {
      for (const file of payload.files) {
        if (!file || !isAllowedProgramFilePath(file.path)) {
          throw Object.assign(
            new Error(`程序包包含不允许的文件路径：${String(file?.path ?? '')}`),
            { status: 400 },
          )
        }
        const dest = join(releaseDir, file.path)
        if (!isSubPathSafe(releaseDir, dest)) {
          throw Object.assign(new Error(`非法文件路径：${file.path}`), {
            status: 400,
          })
        }
        const rawBytes = Buffer.from(String(file.contentBase64 ?? ''), 'base64')
        writeFileAtomic(dest, rawBytes)
      }
    } catch (err) {
      rmSync(releaseDir, { recursive: true, force: true })
      throw err
    }

    const createdAt = new Date().toISOString()
    const releaseRecord = {
      id: releaseId,
      version: finalVersion,
      notes: resolvedNotes || String(payload.notes ?? ''),
      gitCommit: String(payload.gitCommit ?? meta.gitCommit ?? ''),
      mode: 'program-release',
      sha256: actualSha,
      createdAt,
    }
    writeJsonAtomic(join(releaseDir, 'release-meta.json'), releaseRecord)

    const manifest = readStagingProgramManifest()
    const nextManifest = {
      releases: [
        releaseRecord,
        ...manifest.releases.filter((item) => item?.id !== releaseId),
      ],
    }
    writeStagingProgramManifest(nextManifest)

    let health = null
    if (activate !== false) {
      const prev = readStagingPointer() ?? {}
      const hasServer = existsSync(join(releaseDir, 'server', 'index.mjs'))
      const hasDist = existsSync(join(releaseDir, 'dist', 'index.html'))
      const nextPointer = {
        releaseId,
        appVersion: finalVersion,
        serverReleaseId: hasServer ? releaseId : null,
        frontendReleaseId: hasDist ? releaseId : null,
        useReleaseDist: hasDist,
        mode: 'program-release',
        serverRev: (Number(prev.serverRev) || 0) + 1,
        frontendRev: (Number(prev.frontendRev) || 0) + 1,
        updatedAt: createdAt,
      }
      writeJsonAtomic(
        join(resolvedStagingRuntimeDir, 'current.json'),
        nextPointer,
      )
      if (normalizedStagingHealthUrl) {
        health = await waitForTargetHealthRelease(
          normalizedStagingHealthUrl,
          releaseId,
        )
      }
    }

    const { metaPath } = resolveLocalProgramPaths(fileName)
    const nextMeta = {
      ...meta,
      fileName,
      version: finalVersion,
      notes: resolvedNotes,
      sizeBytes: buffer.length,
      sha256: actualSha,
      builtAt: meta.builtAt || createdAt,
      deployedTargets: {
        ...(meta.deployedTargets && typeof meta.deployedTargets === 'object'
          ? meta.deployedTargets
          : {}),
        staging: {
          releaseId,
          deployedAt: createdAt,
        },
      },
    }
    writeJsonAtomic(metaPath, nextMeta)
    appendLog('program_deployed', {
      target: 'staging',
      mode: 'local-runtime',
      fileName,
      releaseId,
      version: finalVersion,
      activeImageVersion: health?.imageVersion ?? null,
    })
    return {
      target: 'staging',
      release: releaseRecord,
      health,
      localProgram: nextMeta,
    }
  }

  async function activateLocalStagingRelease(releaseId) {
    mkdirSync(resolvedStagingRuntimeDir, { recursive: true })
    const prev = readStagingPointer() ?? {}
    const nowIso = new Date().toISOString()

    if (releaseId === 'builtin') {
      const healthBefore = await readStagingHealthQuick()
      const nextPointer = {
        releaseId: 'builtin',
        appVersion: healthBefore?.imageVersion || null,
        serverReleaseId: null,
        frontendReleaseId: null,
        useReleaseDist: false,
        mode: 'program-release',
        serverRev: (Number(prev.serverRev) || 0) + 1,
        frontendRev: (Number(prev.frontendRev) || 0) + 1,
        updatedAt: nowIso,
      }
      writeJsonAtomic(
        join(resolvedStagingRuntimeDir, 'current.json'),
        nextPointer,
      )
      const health = normalizedStagingHealthUrl
        ? await waitForTargetHealthRelease(normalizedStagingHealthUrl, 'builtin')
        : null
      appendLog('program_activated', {
        target: 'staging',
        mode: 'local-runtime',
        releaseId: 'builtin',
        version: health?.imageVersion || 'builtin',
        activeImageVersion: health?.imageVersion ?? null,
      })
      return {
        target: 'staging',
        activated: { releaseId: 'builtin', version: health?.imageVersion || 'builtin' },
        health,
      }
    }

    const releasesRoot = join(resolvedStagingRuntimeDir, 'releases')
    const releaseDir = join(releasesRoot, releaseId)
    if (!isSubPathSafe(releasesRoot, releaseDir) || !existsSync(releaseDir)) {
      throw Object.assign(new Error(`本地测试版不存在版本：${releaseId}`), {
        status: 404,
      })
    }

    const manifest = readStagingProgramManifest()
    const fromManifest = manifest.releases.find((r) => r?.id === releaseId)
    const relMeta = readJsonSafe(join(releaseDir, 'release-meta.json'), null)
    const version =
      fromManifest?.version || relMeta?.version || relMeta?.appVersion || releaseId
    const hasServer = existsSync(join(releaseDir, 'server', 'index.mjs'))
    const hasDist = existsSync(join(releaseDir, 'dist', 'index.html'))

    const nextPointer = {
      releaseId,
      appVersion: version,
      serverReleaseId: hasServer ? releaseId : null,
      frontendReleaseId: hasDist ? releaseId : null,
      useReleaseDist: hasDist,
      mode: 'program-release',
      serverRev: (Number(prev.serverRev) || 0) + 1,
      frontendRev: (Number(prev.frontendRev) || 0) + 1,
      updatedAt: nowIso,
    }
    writeJsonAtomic(
      join(resolvedStagingRuntimeDir, 'current.json'),
      nextPointer,
    )
    const health = normalizedStagingHealthUrl
      ? await waitForTargetHealthRelease(normalizedStagingHealthUrl, releaseId)
      : null
    appendLog('program_activated', {
      target: 'staging',
      mode: 'local-runtime',
      releaseId,
      version,
      activeImageVersion: health?.imageVersion ?? null,
    })
    return {
      target: 'staging',
      activated: { releaseId, version },
      health,
    }
  }

  function deleteLocalStagingRelease(releaseId) {
    const pointer = readStagingPointer()
    if (pointer?.releaseId === releaseId) {
      throw Object.assign(new Error('不能删除当前正在运行的本地版本'), {
        status: 400,
      })
    }
    const releasesRoot = join(resolvedStagingRuntimeDir, 'releases')
    const releaseDir = join(releasesRoot, releaseId)
    if (!isSubPathSafe(releasesRoot, releaseDir) || !existsSync(releaseDir)) {
      throw Object.assign(new Error(`找不到本地版本：${releaseId}`), {
        status: 404,
      })
    }
    rmSync(releaseDir, { recursive: true, force: true })
    const manifest = readStagingProgramManifest()
    writeStagingProgramManifest({
      releases: manifest.releases.filter((r) => r?.id !== releaseId),
    })
    appendLog('program_deleted', {
      target: 'staging',
      mode: 'local-runtime',
      releaseId,
    })
    return { target: 'staging', deletedId: releaseId }
  }

  async function listProgramReleases({ target = 'production' } = {}) {
    if (target === 'staging' && resolvedStagingRuntimeDir) {
      return listLocalStagingReleases()
    }
    const { target: resolvedTarget, baseUrl, raw } = resolveReleaseTarget(target)
    const token = requireReleaseToken(raw)
    const response = await fetchImpl(`${baseUrl}/api/program-releases`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15_000),
    })
    const json = await response.json().catch(() => null)
    if (!response.ok || json?.code !== 0 || !json?.data) {
      throw Object.assign(
        new Error(
          json?.msg ??
            `获取程序版本列表失败（HTTP ${response.status}，请确认目标服务已升级支持程序版本管理）`,
        ),
        { status: response.status >= 400 ? response.status : 502 },
      )
    }
    return { target: resolvedTarget, baseUrl, ...json.data }
  }

  async function deployLocalProgram({
    fileName,
    target = 'staging',
    notes,
    activate = true,
  } = {}) {
    const { pkgPath, metaPath, shaPath } = resolveLocalProgramPaths(fileName)
    if (!existsSync(pkgPath)) {
      throw Object.assign(new Error(`找不到本地程序包：${fileName}`), {
        status: 404,
      })
    }
    const buffer = readFileSync(pkgPath)
    const actualSha = sha256Buffer(buffer)
    const meta = readJsonSafe(metaPath, {}) ?? {}
    let expectedSha = typeof meta.sha256 === 'string' ? meta.sha256.trim() : ''
    if (!expectedSha && existsSync(shaPath)) {
      expectedSha = readFileSync(shaPath, 'utf8').trim().split(/\s+/)[0] ?? ''
    }
    if (expectedSha && expectedSha.toLowerCase() !== actualSha.toLowerCase()) {
      throw Object.assign(new Error('本地程序包 SHA-256 校验失败，已中止部署'), {
        status: 400,
      })
    }

    const version = meta.version || ''
    const resolvedNotes =
      typeof notes === 'string' ? notes : typeof meta.notes === 'string' ? meta.notes : ''

    if (target === 'staging' && resolvedStagingRuntimeDir) {
      return deployProgramToLocalStaging({
        fileName,
        buffer,
        actualSha,
        meta,
        version,
        resolvedNotes,
        activate,
      })
    }

    const { target: resolvedTarget, baseUrl, raw } = resolveReleaseTarget(target)
    const token = requireReleaseToken(raw)
    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/gzip',
      'X-Program-Activate': activate === false ? '0' : '1',
    }
    if (version) headers['X-Program-Version'] = encodeURIComponent(version)
    if (resolvedNotes.trim()) {
      headers['X-Program-Notes-Base64'] = Buffer.from(
        resolvedNotes.trim(),
        'utf8',
      ).toString('base64')
    }

    const response = await fetchImpl(`${baseUrl}/api/program-releases`, {
      method: 'POST',
      headers,
      body: buffer,
      signal: AbortSignal.timeout(120_000),
    })
    const json = await response.json().catch(() => null)
    if (!response.ok || json?.code !== 0 || !json?.data?.release) {
      throw Object.assign(
        new Error(json?.msg ?? `推送程序版本失败（HTTP ${response.status}）`),
        { status: response.status >= 400 ? response.status : 502 },
      )
    }

    const release = json.data.release
    let health = null
    if (activate !== false) {
      health = await waitForTargetHealthRelease(baseUrl, release.id)
    }

    const nextMeta = {
      ...meta,
      fileName,
      version: release.version || version,
      notes: resolvedNotes,
      sizeBytes: buffer.length,
      sha256: actualSha,
      builtAt: meta.builtAt || new Date().toISOString(),
      deployedTargets: {
        ...(meta.deployedTargets && typeof meta.deployedTargets === 'object'
          ? meta.deployedTargets
          : {}),
        [resolvedTarget]: {
          releaseId: release.id,
          deployedAt: new Date().toISOString(),
        },
      },
    }
    writeJsonAtomic(metaPath, nextMeta)
    appendLog('program_deployed', {
      target: resolvedTarget,
      fileName,
      releaseId: release.id,
      version: release.version,
      activeImageVersion: health?.imageVersion ?? null,
    })
    return { target: resolvedTarget, release, health, localProgram: nextMeta }
  }

  async function activateProgramRelease({ target = 'production', releaseId } = {}) {
    if (releaseId !== 'builtin' && (!releaseId || !RELEASE_ID_RE.test(releaseId))) {
      throw Object.assign(new Error('目标程序版本 ID 格式无效'), { status: 400 })
    }
    if (target === 'staging' && resolvedStagingRuntimeDir) {
      return activateLocalStagingRelease(releaseId)
    }
    const { target: resolvedTarget, baseUrl, raw } = resolveReleaseTarget(target)
    const token = requireReleaseToken(raw)
    const response = await fetchImpl(
      `${baseUrl}/api/program-releases/${encodeURIComponent(releaseId)}/activate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
        signal: AbortSignal.timeout(15_000),
      },
    )
    const json = await response.json().catch(() => null)
    if (!response.ok || json?.code !== 0 || !json?.data) {
      throw Object.assign(
        new Error(json?.msg ?? `切换程序版本失败（HTTP ${response.status}）`),
        { status: response.status >= 400 ? response.status : 502 },
      )
    }
    const health = await waitForTargetHealthRelease(baseUrl, releaseId)
    appendLog('program_activated', {
      target: resolvedTarget,
      releaseId,
      version: json.data.version,
      activeImageVersion: health?.imageVersion ?? null,
    })
    return { target: resolvedTarget, activated: json.data, health }
  }

  async function deleteProgramRelease({ target = 'production', releaseId } = {}) {
    if (!releaseId || !RELEASE_ID_RE.test(releaseId) || releaseId === 'builtin') {
      throw Object.assign(new Error('不可删除该版本 ID'), { status: 400 })
    }
    if (target === 'staging' && resolvedStagingRuntimeDir) {
      return deleteLocalStagingRelease(releaseId)
    }
    const { target: resolvedTarget, baseUrl, raw } = resolveReleaseTarget(target)
    const token = requireReleaseToken(raw)
    const response = await fetchImpl(
      `${baseUrl}/api/program-releases/${encodeURIComponent(releaseId)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15_000),
      },
    )
    const json = await response.json().catch(() => null)
    if (!response.ok || json?.code !== 0) {
      throw Object.assign(
        new Error(json?.msg ?? `删除程序版本失败（HTTP ${response.status}）`),
        { status: response.status >= 400 ? response.status : 502 },
      )
    }
    appendLog('program_deleted', { target: resolvedTarget, releaseId })
    return { target: resolvedTarget, deletedId: releaseId }
  }

  const FEEDBACK_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  const DEFAULT_FEEDBACK_EMAIL = '2460131004@qq.com'

  async function getTargetAppConfig({ target = 'staging' } = {}) {
    if (target === 'staging' && resolvedStagingDataDir) {
      const cfg = readJsonSafe(join(resolvedStagingDataDir, 'app-config.json'), null)
      const email =
        typeof cfg?.feedbackEmail === 'string' && FEEDBACK_EMAIL_RE.test(cfg.feedbackEmail.trim())
          ? cfg.feedbackEmail.trim()
          : DEFAULT_FEEDBACK_EMAIL
      return { target: 'staging', feedbackEmail: email }
    }
    const { target: resolvedTarget, baseUrl } = resolveReleaseTarget(target)
    const response = await fetchImpl(`${baseUrl}/api/app-config`, {
      method: 'GET',
      signal: AbortSignal.timeout(10_000),
    })
    const json = await response.json().catch(() => null)
    const email =
      response.ok && typeof json?.data?.feedbackEmail === 'string'
        ? json.data.feedbackEmail.trim()
        : DEFAULT_FEEDBACK_EMAIL
    return { target: resolvedTarget, feedbackEmail: email || DEFAULT_FEEDBACK_EMAIL }
  }

  async function updateTargetAppConfig({ target = 'staging', feedbackEmail = '' } = {}) {
    const clean = String(feedbackEmail ?? '').trim()
    if (!clean || clean.length > 254 || !FEEDBACK_EMAIL_RE.test(clean)) {
      throw Object.assign(new Error('请输入有效的反馈邮箱地址'), { status: 400 })
    }
    if (target === 'staging' && resolvedStagingDataDir) {
      mkdirSync(resolvedStagingDataDir, { recursive: true })
      writeJsonAtomic(join(resolvedStagingDataDir, 'app-config.json'), {
        feedbackEmail: clean,
      })
      appendLog('app_config_updated', { target: 'staging', feedbackEmail: clean })
      return { target: 'staging', feedbackEmail: clean }
    }
    const { target: resolvedTarget, baseUrl, raw } = resolveReleaseTarget(target)
    const token = requireReleaseToken(raw)
    const response = await fetchImpl(`${baseUrl}/api/app-config`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ feedbackEmail: clean }),
      signal: AbortSignal.timeout(15_000),
    })
    const json = await response.json().catch(() => null)
    if (!response.ok || json?.code !== 0 || !json?.data) {
      throw Object.assign(
        new Error(json?.msg ?? `更新反馈邮箱失败（HTTP ${response.status}）`),
        { status: response.status >= 400 ? response.status : 502 },
      )
    }
    appendLog('app_config_updated', { target: resolvedTarget, feedbackEmail: clean })
    return { target: resolvedTarget, feedbackEmail: json.data.feedbackEmail || clean }
  }

  function requireCloudUpdaterConfig() {
    const raw = loadSettingsRaw()
    if (!raw.targetUrl) {
      throw Object.assign(new Error('尚未配置生产服务器地址'), { status: 400 })
    }
    const token = decryptSecret(raw.updaterTokenEnc, secretKey)
    if (!token || token.length < 32) {
      throw Object.assign(
        new Error('请先在「连接与凭据」中配置并保存云端镜像更新凭据（KARMA_UPDATER_TOKEN）'),
        { status: 400 },
      )
    }
    return { baseUrl: raw.targetUrl.replace(/\/+$/, ''), token }
  }

  function listLocalDockerImages() {
    if (!resolvedImagesDir || !existsSync(resolvedImagesDir)) return []
    const items = []
    for (const ent of readdirSync(resolvedImagesDir, { withFileTypes: true })) {
      if (!ent.isDirectory()) continue
      if (ent.name.startsWith('manager-')) continue
      const dir = join(resolvedImagesDir, ent.name)
      let files = []
      try {
        files = readdirSync(dir)
      } catch {
        continue
      }
      const tarFile = files.find(
        (f) => f.startsWith('karma-loop-') && f.endsWith('-linux-amd64.tar.gz'),
      )
      if (!tarFile) continue
      const meta = readJsonSafe(join(dir, `${tarFile}.meta.json`), {}) ?? {}
      const shaText = existsSync(join(dir, `${tarFile}.sha256`))
        ? readFileSync(join(dir, `${tarFile}.sha256`), 'utf8').trim().split(/\s+/)[0]
        : ''
      items.push({
        folder: ent.name,
        version: meta.version || ent.name,
        fileName: tarFile,
        sizeBytes: meta.archiveSizeBytes || 0,
        sha256: meta.archiveSha256 || shaText || '',
        gitCommit: meta.gitCommit || '',
        builtAt: meta.builtAt || '',
      })
    }
    return items.sort((a, b) =>
      String(b.builtAt || b.version).localeCompare(String(a.builtAt || a.version)),
    )
  }

  async function getCloudUpdaterStatus() {
    const { baseUrl, token } = requireCloudUpdaterConfig()
    const res = await fetchImpl(`${baseUrl}/_updater/status`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15_000),
    })
    const json = await res.json().catch(() => null)
    if (!res.ok || json?.ok === false) {
      throw Object.assign(
        new Error(json?.error ?? `获取云端镜像状态失败（HTTP ${res.status}）`),
        { status: res.status >= 400 ? res.status : 502 },
      )
    }
    return json.data
  }

  async function deployDockerImageToCloud({ folder } = {}) {
    if (!resolvedImagesDir) {
      throw Object.assign(new Error('未挂载 NAS 本地镜像归档目录（MANAGER_IMAGES_DIR）'), {
        status: 400,
      })
    }
    const local = listLocalDockerImages().find(
      (item) => item.folder === folder || item.version === folder,
    )
    if (!local) {
      throw Object.assign(new Error(`找不到本地归档镜像：${String(folder ?? '')}`), {
        status: 404,
      })
    }
    const { baseUrl, token } = requireCloudUpdaterConfig()
    const fullPath = join(resolvedImagesDir, local.folder, local.fileName)
    const buffer = readFileSync(fullPath)
    const actualSha = sha256Buffer(buffer)
    if (local.sha256 && local.sha256.toLowerCase() !== actualSha.toLowerCase()) {
      throw Object.assign(new Error('本地镜像归档 SHA-256 校验失败，已中止上传'), {
        status: 400,
      })
    }
    const res = await fetchImpl(`${baseUrl}/_updater/deploy`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/gzip',
        'X-Image-Version': encodeURIComponent(local.version),
        'X-Image-Sha256': actualSha,
      },
      body: buffer,
      signal: AbortSignal.timeout(300_000),
    })
    const json = await res.json().catch(() => null)
    if (!res.ok || json?.ok === false) {
      throw Object.assign(
        new Error(json?.error ?? `推送云端镜像失败（HTTP ${res.status}）`),
        { status: res.status >= 400 ? res.status : 502 },
      )
    }
    appendLog('cloud_image_deployed', { version: local.version, sha256: actualSha })
    return json.data
  }

  async function switchCloudDockerImage({ version } = {}) {
    const { baseUrl, token } = requireCloudUpdaterConfig()
    const res = await fetchImpl(`${baseUrl}/_updater/switch`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ version }),
      signal: AbortSignal.timeout(120_000),
    })
    const json = await res.json().catch(() => null)
    if (!res.ok || json?.ok === false) {
      throw Object.assign(
        new Error(json?.error ?? `切换云端镜像失败（HTTP ${res.status}）`),
        { status: res.status >= 400 ? res.status : 502 },
      )
    }
    appendLog('cloud_image_switched', { version })
    return json.data
  }

  async function pruneCloudDockerImages({ keepCount = 3 } = {}) {
    const { baseUrl, token } = requireCloudUpdaterConfig()
    const res = await fetchImpl(`${baseUrl}/_updater/prune`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ keepCount }),
      signal: AbortSignal.timeout(60_000),
    })
    const json = await res.json().catch(() => null)
    if (!res.ok || json?.ok === false) {
      throw Object.assign(
        new Error(json?.error ?? `清理云端旧镜像失败（HTTP ${res.status}）`),
        { status: res.status >= 400 ? res.status : 502 },
      )
    }
    appendLog('cloud_images_pruned', { removed: json.data?.removed?.length ?? 0 })
    return json.data
  }

  return {
    getPublicSettings,
    updateSettings,
    getOverview,
    listArchives,
    loadRuns,
    checkHealth,
    runBackup,
    syncArchiveToStaging,
    pullLatestAndSyncToStaging,
    getStagingStatus,
    switchStagingRelease,
    toggleArchiveProtection,
    deleteArchive,
    readArchiveForDownload,
    listLocalApks,
    saveLocalApk,
    readLocalApkForDownload,
    deleteLocalApk,
    publishLocalApk,
    listAppReleases,
    uploadAppRelease,
    setLatestAppRelease,
    deleteAppRelease,
    downloadAppRelease,
    listLocalPrograms,
    saveLocalProgram,
    deleteLocalProgram,
    listProgramReleases,
    deployLocalProgram,
    activateProgramRelease,
    deleteProgramRelease,
    getTargetAppConfig,
    updateTargetAppConfig,
    listLocalDockerImages,
    getCloudUpdaterStatus,
    deployDockerImageToCloud,
    switchCloudDockerImage,
    pruneCloudDockerImages,
    startScheduler,
    stopScheduler,
  }
}
