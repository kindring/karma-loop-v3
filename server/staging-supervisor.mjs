import { spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import {
  copyFileSync,
  existsSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

const appRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const RELEASE_ID_RE = /^[A-Za-z0-9._-]+$/

function isSubPath(parentPath, childPath) {
  const rel = relative(resolve(parentPath), resolve(childPath))
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

export function readRuntimePointer(runtimeDir) {
  const pointerPath = join(resolve(runtimeDir), 'current.json')
  if (!existsSync(pointerPath)) return null
  try {
    const parsed = JSON.parse(readFileSync(pointerPath, 'utf8'))
    if (!parsed || typeof parsed !== 'object') return null
    return {
      releaseId: typeof parsed.releaseId === 'string' ? parsed.releaseId : null,
      appVersion:
        typeof parsed.appVersion === 'string' && parsed.appVersion.trim()
          ? parsed.appVersion.trim()
          : null,
      serverReleaseId:
        typeof parsed.serverReleaseId === 'string' &&
        RELEASE_ID_RE.test(parsed.serverReleaseId)
          ? parsed.serverReleaseId
          : null,
      frontendReleaseId:
        typeof parsed.frontendReleaseId === 'string' &&
        RELEASE_ID_RE.test(parsed.frontendReleaseId)
          ? parsed.frontendReleaseId
          : null,
      useReleaseDist: Boolean(parsed.useReleaseDist),
      mode: typeof parsed.mode === 'string' ? parsed.mode : null,
      serverRev: Number.isSafeInteger(parsed.serverRev) ? parsed.serverRev : 0,
      frontendRev: Number.isSafeInteger(parsed.frontendRev)
        ? parsed.frontendRev
        : 0,
    }
  } catch {
    return null
  }
}

export function resolveServerEntry({
  runtimeDir,
  serverReleaseId,
  frontendReleaseId = null,
  useReleaseDist = false,
  appVersion = null,
  mode = null,
  baseImageVersion = process.env.KARMA_IMAGE_VERSION ?? 'unversioned',
  fallbackServerEntry = join(appRoot, 'server', 'index.mjs'),
  fallbackDistDir = join(appRoot, 'dist'),
}) {
  const resolvedRuntime = resolve(runtimeDir)
  const releasesRoot = join(resolvedRuntime, 'releases')
  const distLive = join(resolvedRuntime, 'dist-live')

  let distDir = existsSync(join(distLive, 'index.html'))
    ? distLive
    : resolve(fallbackDistDir)
  if (useReleaseDist && frontendReleaseId && RELEASE_ID_RE.test(frontendReleaseId)) {
    const relDist = join(releasesRoot, frontendReleaseId, 'dist')
    if (isSubPath(releasesRoot, relDist) && existsSync(join(relDist, 'index.html'))) {
      distDir = relDist
    }
  } else if (!serverReleaseId && mode === 'program-release') {
    distDir = resolve(fallbackDistDir)
  }

  if (!serverReleaseId) {
    return {
      entry: resolve(fallbackServerEntry),
      releaseId: 'builtin',
      distDir,
      appVersion: appVersion || baseImageVersion,
    }
  }
  if (!RELEASE_ID_RE.test(serverReleaseId)) {
    throw new Error(`非法 serverReleaseId: ${serverReleaseId}`)
  }
  const candidate = join(releasesRoot, serverReleaseId, 'server', 'index.mjs')
  if (!isSubPath(releasesRoot, candidate) || !existsSync(candidate)) {
    throw new Error(`找不到版本入口文件: ${candidate}`)
  }

  let resolvedAppVersion = appVersion
  if (!resolvedAppVersion) {
    const metaPath = join(releasesRoot, serverReleaseId, 'release.json')
    if (existsSync(metaPath)) {
      try {
        const meta = JSON.parse(readFileSync(metaPath, 'utf8'))
        if (typeof meta?.appVersion === 'string' && meta.appVersion.trim()) {
          resolvedAppVersion = meta.appVersion.trim()
        } else if (typeof meta?.version === 'string' && meta.version.trim()) {
          resolvedAppVersion = meta.version.trim()
        }
      } catch {
        // ignore invalid metadata
      }
    }
  }

  return {
    entry: candidate,
    releaseId: serverReleaseId,
    distDir,
    appVersion: resolvedAppVersion || baseImageVersion,
  }
}

export function computeCrashBackoffMs(consecutiveCrashes, maxMs = 30_000) {
  const attempt = Math.max(1, consecutiveCrashes)
  return Math.min(maxMs, 1000 * 2 ** (attempt - 1))
}

export function createStagingSupervisor({
  runtimeDir,
  port = Number(process.env.PORT ?? 4173),
  host = process.env.HOST ?? '0.0.0.0',
  fallbackServerEntry = join(appRoot, 'server', 'index.mjs'),
  fallbackDistDir = join(appRoot, 'dist'),
  pollIntervalMs = 1000,
  stopTimeoutMs = 10_000,
  healthTimeoutMs = 12_000,
  healthPollMs = 250,
  stableWindowMs = 15_000,
  baseEnv = process.env,
  logger = console,
} = {}) {
  const resolvedRuntimeDir = resolve(runtimeDir)
  const resolvedDbPath = resolve(
    baseEnv.KARMA_DATA_FILE ?? join(appRoot, 'data', 'karma-loop.sqlite'),
  )
  const resolvedDataDir = dirname(resolvedDbPath)
  let child = null
  let childExitPromise = Promise.resolve()
  let activeKey = null
  let activeReleaseId = null
  let lastGoodTarget = null // { serverReleaseId: string | null }
  const rejectedKeys = new Set()
  let switching = false
  let stopping = false
  let pollTimer = null
  let backoffTimer = null
  let consecutiveCrashes = 0
  let startedAtMs = 0

  function log(event, fields = {}) {
    logger.info(JSON.stringify({ event, ...fields }))
  }

  async function stopChild() {
    if (!child) return
    const proc = child
    const exitWait = childExitPromise
    child = null
    if (proc.exitCode !== null || proc.signalCode !== null) {
      await exitWait
      return
    }
    proc.kill('SIGTERM')
    const killTimer = setTimeout(() => {
      if (proc.exitCode === null && proc.signalCode === null) {
        log('staging_child_force_kill', { pid: proc.pid })
        proc.kill('SIGKILL')
      }
    }, stopTimeoutMs)
    killTimer.unref()
    try {
      await exitWait
    } finally {
      clearTimeout(killTimer)
    }
  }

  async function waitForChildHealth(proc, expectedReleaseId) {
    const deadline = Date.now() + healthTimeoutMs
    const probeUrl = `http://127.0.0.1:${port}/api/health`
    while (Date.now() < deadline) {
      if (stopping) return false
      if (proc.exitCode !== null || proc.signalCode !== null) {
        return false
      }
      try {
        const res = await fetch(probeUrl)
        if (res.ok) {
          const body = await res.json()
          if (
            body?.code === 0 &&
            body?.data?.status === 'ok' &&
            body?.data?.stagingReleaseId === expectedReleaseId
          ) {
            return true
          }
        }
      } catch {
        // retry until deadline
      }
      await new Promise((r) => setTimeout(r, healthPollMs))
    }
    return false
  }

  async function launchTarget(serverReleaseId, key, pointerMeta = null) {
    const baseImageVersion = baseEnv.KARMA_IMAGE_VERSION ?? 'unversioned'
    const resolved = resolveServerEntry({
      runtimeDir: resolvedRuntimeDir,
      serverReleaseId,
      frontendReleaseId: pointerMeta?.frontendReleaseId ?? null,
      useReleaseDist: Boolean(pointerMeta?.useReleaseDist),
      appVersion: pointerMeta?.appVersion ?? null,
      mode: pointerMeta?.mode ?? null,
      baseImageVersion,
      fallbackServerEntry,
      fallbackDistDir,
    })

    await stopChild()
    if (stopping) return false

    log('staging_child_start', {
      releaseId: resolved.releaseId,
      appVersion: resolved.appVersion,
      entry: resolved.entry,
      distDir: resolved.distDir,
    })

    const proc = spawn(process.execPath, [resolved.entry], {
      cwd: appRoot,
      env: {
        ...baseEnv,
        HOST: host,
        PORT: String(port),
        KARMA_DIST_DIR: resolved.distDir,
        KARMA_STAGING_RELEASE_ID: resolved.releaseId,
        KARMA_BASE_IMAGE_VERSION: baseImageVersion,
        KARMA_IMAGE_VERSION: resolved.appVersion,
        KARMA_PROGRAM_RELEASES_DIR: resolvedRuntimeDir,
      },
      stdio: 'inherit',
    })

    child = proc
    startedAtMs = Date.now()
    childExitPromise = new Promise((resolveExit) => {
      proc.once('exit', (code, signal) => {
        if (child === proc) {
          child = null
          if (!stopping && !switching) {
            handleUnexpectedExit(code, signal)
          }
        }
        resolveExit({ code, signal })
      })
    })

    const healthy = await waitForChildHealth(proc, resolved.releaseId)
    if (!healthy) {
      log('staging_child_unhealthy', {
        releaseId: resolved.releaseId,
        exitCode: proc.exitCode,
        signal: proc.signalCode,
      })
      await stopChild()
      return false
    }

    activeKey = key
    activeReleaseId = resolved.releaseId
    lastGoodTarget = { serverReleaseId }
    consecutiveCrashes = 0
    log('staging_child_healthy', {
      releaseId: resolved.releaseId,
      pid: proc.pid,
    })
    return true
  }

  function handleUnexpectedExit(code, signal) {
    const uptimeMs = Date.now() - startedAtMs
    if (uptimeMs >= stableWindowMs) {
      consecutiveCrashes = 1
    } else {
      consecutiveCrashes += 1
    }
    const delayMs = computeCrashBackoffMs(consecutiveCrashes)
    log('staging_child_crashed', {
      releaseId: activeReleaseId,
      code,
      signal,
      consecutiveCrashes,
      retryInMs: delayMs,
    })
    if (backoffTimer) clearTimeout(backoffTimer)
    backoffTimer = setTimeout(() => {
      backoffTimer = null
      if (!stopping && !switching && !child) {
        void reconcile({ forceRestart: true })
      }
    }, delayMs)
    backoffTimer.unref()
  }

  function writeJsonAtomic(targetPath, data) {
    const tmpPath = `${targetPath}.tmp.${process.pid}.${randomBytes(4).toString('hex')}`
    writeFileSync(tmpPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
    renameSync(tmpPath, targetPath)
  }

  async function processIncomingDbRestore() {
    const reqPath = join(resolvedDataDir, '.incoming-restore.json')
    if (!existsSync(reqPath)) return false

    const resultPath = join(resolvedDataDir, '.incoming-restore-result.json')
    const incomingDbPath = join(resolvedDataDir, '.incoming-restore.sqlite')
    let request = null
    try {
      request = JSON.parse(readFileSync(reqPath, 'utf8'))
    } catch {
      return false
    }
    const requestId =
      typeof request?.requestId === 'string' ? request.requestId : null
    if (!requestId) return false

    switching = true
    try {
      if (!existsSync(incomingDbPath)) {
        throw new Error('缺少待切换的数据库文件 .incoming-restore.sqlite')
      }
      const rawBytes = readFileSync(incomingDbPath)
      const actualSha = createHash('sha256').update(rawBytes).digest('hex')
      if (
        request.sha256 &&
        actualSha.toLowerCase() !== String(request.sha256).toLowerCase()
      ) {
        throw new Error('待切换数据库 SHA-256 校验不匹配')
      }

      let userCount = 0
      let accountDataCount = 0
      const checkDb = new DatabaseSync(incomingDbPath, { readOnly: true })
      try {
        const ic = checkDb.prepare('PRAGMA integrity_check').get()
        if (!ic || ic.integrity_check !== 'ok') {
          throw new Error(`SQLite 完整性校验失败：${JSON.stringify(ic)}`)
        }
        userCount = Number(
          checkDb.prepare('SELECT COUNT(*) AS c FROM users').get()?.c ?? 0,
        )
        accountDataCount = Number(
          checkDb.prepare('SELECT COUNT(*) AS c FROM account_data').get()?.c ?? 0,
        )
      } finally {
        checkDb.close()
      }

      log('staging_db_swap_start', {
        requestId,
        archiveId: request.archiveId ?? null,
        userCount,
        accountDataCount,
      })

      // 1. Gracefully stop running app so SQLite file handles are fully closed
      await stopChild()

      // 2. Preserve previous staging DB copy and atomically swap new DB into place
      if (existsSync(resolvedDbPath)) {
        copyFileSync(resolvedDbPath, `${resolvedDbPath}.prev`)
      }
      rmSync(`${resolvedDbPath}-wal`, { force: true })
      rmSync(`${resolvedDbPath}-shm`, { force: true })
      rmSync(`${resolvedDbPath}-journal`, { force: true })
      renameSync(incomingDbPath, resolvedDbPath)
      rmSync(reqPath, { force: true })

      // 3. Restart active staging release & wait for /api/health
      const pointer = readRuntimePointer(resolvedRuntimeDir)
      const targetId =
        lastGoodTarget?.serverReleaseId ?? pointer?.serverReleaseId ?? null
      const targetKey =
        activeKey ?? `${pointer?.serverRev ?? 0}:${targetId ?? 'builtin'}`
      const healthy = await launchTarget(targetId, targetKey, pointer)
      if (!healthy) {
        throw new Error('数据库切换后 Staging 服务未能通过健康检查')
      }

      writeJsonAtomic(resultPath, {
        requestId,
        archiveId: request.archiveId ?? null,
        ok: true,
        userCount,
        accountDataCount,
        appliedAt: new Date().toISOString(),
      })
      log('staging_db_swap_complete', {
        requestId,
        archiveId: request.archiveId ?? null,
        userCount,
        accountDataCount,
      })
      return true
    } catch (error) {
      rmSync(reqPath, { force: true })
      rmSync(incomingDbPath, { force: true })
      const message = error instanceof Error ? error.message : String(error)
      writeJsonAtomic(resultPath, {
        requestId,
        archiveId: request?.archiveId ?? null,
        ok: false,
        error: message,
        appliedAt: new Date().toISOString(),
      })
      log('staging_db_swap_failed', { requestId, message })
      return true
    } finally {
      switching = false
    }
  }

  async function reconcile({ forceRestart = false } = {}) {
    if (stopping || switching) return
    if (await processIncomingDbRestore()) return
    const pointer = readRuntimePointer(resolvedRuntimeDir)
    const desiredServerReleaseId = pointer?.serverReleaseId ?? null
    const desiredKey = `${pointer?.serverRev ?? 0}:${desiredServerReleaseId ?? 'builtin'}`

    if (!forceRestart) {
      if (desiredKey === activeKey && child) return
      if (rejectedKeys.has(desiredKey)) return
    }

    switching = true
    try {
      if (backoffTimer) {
        clearTimeout(backoffTimer)
        backoffTimer = null
      }
      const targetId = forceRestart
        ? (lastGoodTarget?.serverReleaseId ?? desiredServerReleaseId)
        : desiredServerReleaseId
      const targetKey = forceRestart ? (activeKey ?? desiredKey) : desiredKey

      let ok = false
      try {
        ok = await launchTarget(targetId, targetKey, pointer)
      } catch (error) {
        log('staging_switch_error', {
          releaseId: targetId ?? 'builtin',
          message: error instanceof Error ? error.message : String(error),
        })
        ok = false
      }

      if (!ok && !stopping) {
        rejectedKeys.add(targetKey)
        log('staging_release_rejected', {
          rejectedKey: targetKey,
          fallbackReleaseId: lastGoodTarget?.serverReleaseId ?? 'builtin',
        })
        if (
          lastGoodTarget &&
          lastGoodTarget.serverReleaseId !== targetId
        ) {
          const fallbackKey = `rollback:${lastGoodTarget.serverReleaseId ?? 'builtin'}`
          const recovered = await launchTarget(
            lastGoodTarget.serverReleaseId,
            fallbackKey,
          )
          log('staging_auto_rollback', {
            recovered,
            releaseId: lastGoodTarget.serverReleaseId ?? 'builtin',
          })
        }
      }
    } finally {
      switching = false
    }
  }

  async function start() {
    await reconcile({ forceRestart: false })
    pollTimer = setInterval(() => {
      void reconcile()
    }, pollIntervalMs)
    pollTimer.unref()
  }

  async function stop() {
    if (stopping) return
    stopping = true
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
    if (backoffTimer) {
      clearTimeout(backoffTimer)
      backoffTimer = null
    }
    await stopChild()
  }

  return {
    start,
    stop,
    reconcile,
    getState: () => ({
      activeKey,
      activeReleaseId,
      lastGoodReleaseId: lastGoodTarget?.serverReleaseId ?? null,
      rejectedKeys: [...rejectedKeys],
      consecutiveCrashes,
    }),
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  if (
    process.env.KARMA_STAGING_HOT_RELOAD !== '1' &&
    process.env.KARMA_PROGRAM_MANAGER !== '1'
  ) {
    console.error(
      '错误：supervisor 仅允许在设置 KARMA_STAGING_HOT_RELOAD=1 或 KARMA_PROGRAM_MANAGER=1 时运行。',
    )
    process.exit(1)
  }

  const defaultDir =
    process.env.KARMA_PROGRAM_RELEASES_DIR ??
    process.env.KARMA_STAGING_RUNTIME_DIR ??
    join(
      dirname(resolve(process.env.KARMA_DATA_FILE ?? join(appRoot, 'data', 'karma-loop.sqlite'))),
      'program-releases',
    )
  const supervisor = createStagingSupervisor({ runtimeDir: defaultDir })

  let shuttingDown = false
  const shutdown = (signal) => {
    if (shuttingDown) return
    shuttingDown = true
    console.info(JSON.stringify({ event: 'staging_supervisor_shutdown', signal }))
    supervisor
      .stop()
      .then(() => process.exit(0))
      .catch((error) => {
        console.error(error)
        process.exit(1)
      })
  }
  process.on('SIGTERM', () => shutdown('SIGTERM'))
  process.on('SIGINT', () => shutdown('SIGINT'))

  await supervisor.start()
}
