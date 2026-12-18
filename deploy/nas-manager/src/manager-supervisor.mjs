import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const managerRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const RELEASE_ID_RE = /^[A-Za-z0-9._-]+$/

function isSubPath(parentPath, childPath) {
  const rel = relative(resolve(parentPath), resolve(childPath))
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

export function readManagerRuntimePointer(runtimeDir) {
  if (!runtimeDir) return null
  const pointerPath = join(resolve(runtimeDir), 'current.json')
  if (!existsSync(pointerPath)) return null
  try {
    const parsed = JSON.parse(readFileSync(pointerPath, 'utf8'))
    if (!parsed || typeof parsed !== 'object') return null
    return {
      releaseId:
        typeof parsed.releaseId === 'string' &&
        RELEASE_ID_RE.test(parsed.releaseId)
          ? parsed.releaseId
          : null,
      rev: Number.isSafeInteger(parsed.rev) ? parsed.rev : 0,
    }
  } catch {
    return null
  }
}

export function resolveManagerEntry({
  runtimeDir,
  releaseId,
  fallbackServerEntry = join(managerRoot, 'src', 'server.mjs'),
}) {
  if (!releaseId || !runtimeDir) {
    return {
      entry: resolve(fallbackServerEntry),
      releaseId: 'builtin',
    }
  }
  if (!RELEASE_ID_RE.test(releaseId)) {
    throw new Error(`非法 Manager releaseId: ${releaseId}`)
  }
  const releasesRoot = join(resolve(runtimeDir), 'releases')
  const candidate = join(releasesRoot, releaseId, 'src', 'server.mjs')
  if (!isSubPath(releasesRoot, candidate) || !existsSync(candidate)) {
    throw new Error(`找不到 Manager 版本入口文件: ${candidate}`)
  }
  return {
    entry: candidate,
    releaseId,
  }
}

export function computeCrashBackoffMs(consecutiveCrashes, maxMs = 30_000) {
  const attempt = Math.max(1, consecutiveCrashes)
  return Math.min(maxMs, 1000 * 2 ** (attempt - 1))
}

export function createManagerSupervisor({
  runtimeDir = process.env.MANAGER_RUNTIME_DIR ?? '/app/manager-runtime',
  port = Number(process.env.PORT ?? 4280),
  host = process.env.HOST ?? '0.0.0.0',
  fallbackServerEntry = join(managerRoot, 'src', 'server.mjs'),
  pollIntervalMs = 1000,
  stopTimeoutMs = 10_000,
  healthTimeoutMs = 12_000,
  healthPollMs = 250,
  stableWindowMs = 15_000,
  baseEnv = process.env,
  logger = console,
} = {}) {
  const resolvedRuntimeDir = runtimeDir ? resolve(runtimeDir) : ''
  let child = null
  let childExitPromise = Promise.resolve()
  let activeKey = null
  let activeReleaseId = null
  let lastGoodTarget = null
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
        log('manager_child_force_kill', { pid: proc.pid })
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
    const probeUrl = `http://127.0.0.1:${port}/api/manager/health`
    while (Date.now() < deadline) {
      if (stopping) return false
      if (proc.exitCode !== null || proc.signalCode !== null) {
        return false
      }
      try {
        const res = await fetch(probeUrl)
        if (res.ok) {
          const body = await res.json()
          if (body?.ok === true && body?.releaseId === expectedReleaseId) {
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

  async function launchTarget(releaseId, key) {
    const resolved = resolveManagerEntry({
      runtimeDir: resolvedRuntimeDir,
      releaseId,
      fallbackServerEntry,
    })

    await stopChild()
    if (stopping) return false

    log('manager_child_start', {
      releaseId: resolved.releaseId,
      entry: resolved.entry,
    })

    const proc = spawn(process.execPath, [resolved.entry], {
      cwd: managerRoot,
      env: {
        ...baseEnv,
        HOST: host,
        PORT: String(port),
        MANAGER_RELEASE_ID: resolved.releaseId,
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
      log('manager_child_unhealthy', {
        releaseId: resolved.releaseId,
        exitCode: proc.exitCode,
        signal: proc.signalCode,
      })
      await stopChild()
      return false
    }

    activeKey = key
    activeReleaseId = resolved.releaseId
    lastGoodTarget = { releaseId, key }
    consecutiveCrashes = 0
    log('manager_child_ready', {
      releaseId: resolved.releaseId,
      pid: proc.pid,
    })
    return true
  }

  function handleUnexpectedExit(code, signal) {
    const uptimeMs = Date.now() - startedAtMs
    consecutiveCrashes = uptimeMs >= stableWindowMs ? 1 : consecutiveCrashes + 1
    const delayMs = computeCrashBackoffMs(consecutiveCrashes)
    log('manager_child_crashed', {
      releaseId: activeReleaseId,
      code,
      signal,
      consecutiveCrashes,
      restartInMs: delayMs,
    })
    if (backoffTimer) clearTimeout(backoffTimer)
    backoffTimer = setTimeout(() => {
      backoffTimer = null
      if (!stopping && !switching && !child) {
        void switchToTarget(
          lastGoodTarget?.releaseId ?? null,
          lastGoodTarget?.key ?? 'builtin:0',
          { allowRollback: false },
        )
      }
    }, delayMs)
    backoffTimer.unref()
  }

  async function switchToTarget(releaseId, key, { allowRollback = true } = {}) {
    if (switching || stopping) return false
    switching = true
    const previous = lastGoodTarget
    try {
      const ok = await launchTarget(releaseId, key)
      if (ok) return true
      rejectedKeys.add(key)
      if (allowRollback && previous) {
        log('manager_auto_rollback', {
          failedKey: key,
          rollbackTo: previous.releaseId ?? 'builtin',
        })
        await launchTarget(previous.releaseId, previous.key)
      }
      return false
    } catch (error) {
      rejectedKeys.add(key)
      log('manager_switch_error', {
        key,
        error: error instanceof Error ? error.message : String(error),
      })
      if (allowRollback && previous) {
        await launchTarget(previous.releaseId, previous.key)
      }
      return false
    } finally {
      switching = false
    }
  }

  function readDesiredTarget() {
    const pointer = readManagerRuntimePointer(resolvedRuntimeDir)
    const releaseId = pointer?.releaseId ?? null
    const rev = pointer?.rev ?? 0
    return {
      releaseId,
      key: `${releaseId ?? 'builtin'}:${rev}`,
    }
  }

  async function pollOnce() {
    if (stopping || switching) return
    const desired = readDesiredTarget()
    if (desired.key === activeKey || rejectedKeys.has(desired.key)) return
    log('manager_reload_detected', {
      from: activeKey,
      to: desired.key,
    })
    await switchToTarget(desired.releaseId, desired.key, {
      allowRollback: true,
    })
  }

  async function start() {
    stopping = false
    const desired = readDesiredTarget()
    const ok = await switchToTarget(desired.releaseId, desired.key, {
      allowRollback: false,
    })
    if (!ok && desired.releaseId) {
      log('manager_initial_fallback', { failedReleaseId: desired.releaseId })
      await switchToTarget(null, 'builtin:0', { allowRollback: false })
    }
    pollTimer = setInterval(() => {
      void pollOnce()
    }, pollIntervalMs)
    pollTimer.unref()
  }

  async function stop() {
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
    pollOnce,
    getState: () => ({
      activeKey,
      activeReleaseId,
      lastGoodTarget,
    }),
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const supervisor = createManagerSupervisor()

  let shuttingDown = false
  const shutdown = (signal) => {
    if (shuttingDown) return
    shuttingDown = true
    console.info(JSON.stringify({ event: 'manager_supervisor_shutdown', signal }))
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
