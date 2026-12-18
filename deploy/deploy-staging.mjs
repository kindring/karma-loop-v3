import { spawnSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))

function sha256Text(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

function sha256File(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex')
}

function writeFileAtomic(targetPath, content) {
  mkdirSync(dirname(targetPath), { recursive: true })
  const tmpPath = `${targetPath}.tmp.${process.pid}.${randomBytes(4).toString('hex')}`
  writeFileSync(tmpPath, content)
  renameSync(tmpPath, targetPath)
}

function copyFileAtomic(srcPath, destPath) {
  mkdirSync(dirname(destPath), { recursive: true })
  const tmpPath = `${destPath}.tmp.${process.pid}.${randomBytes(4).toString('hex')}`
  copyFileSync(srcPath, tmpPath)
  renameSync(tmpPath, destPath)
}

function listFilesRecursive(dirPath, filterFn = () => true) {
  if (!existsSync(dirPath)) return []
  const out = []
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name)
      if (entry.isDirectory()) {
        walk(full)
      } else if (entry.isFile() && filterFn(full, entry.name)) {
        out.push(full)
      }
    }
  }
  walk(dirPath)
  out.sort((a, b) => a.localeCompare(b))
  return out
}

function hashFileList(rootDir, files) {
  const hash = createHash('sha256')
  for (const file of files) {
    const rel = relative(rootDir, file).replace(/\\/g, '/')
    hash.update(`${rel}:${sha256File(file)}\n`)
  }
  return hash.digest('hex')
}

export function computeRuntimeEnvironmentFingerprint(root = repoRoot) {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const pkgRuntimeSpec = JSON.stringify({
    dependencies: pkg.dependencies ?? {},
    engines: pkg.engines ?? {},
    packageManager: pkg.packageManager ?? null,
    type: pkg.type ?? null,
  })
  const parts = {
    packageRuntime: sha256Text(pkgRuntimeSpec),
    pnpmLock: existsSync(join(root, 'pnpm-lock.yaml'))
      ? sha256File(join(root, 'pnpm-lock.yaml'))
      : null,
    dockerfile: existsSync(join(root, 'Dockerfile'))
      ? sha256File(join(root, 'Dockerfile'))
      : null,
    supervisor: existsSync(join(root, 'server', 'staging-supervisor.mjs'))
      ? sha256File(join(root, 'server', 'staging-supervisor.mjs'))
      : null,
  }
  return {
    hash: sha256Text(JSON.stringify(parts)),
    parts,
  }
}

export function computeDatabaseSchemaFingerprint(root = repoRoot) {
  const dbSource = readFileSync(join(root, 'server', 'db.mjs'), 'utf8')
  const schemaVerMatch = dbSource.match(
    /export\s+const\s+DATA_SCHEMA_VERSION\s*=\s*([^\r\n;]+)/,
  )
  const ddlMatches = dbSource.match(
    /(CREATE\s+TABLE[\s\S]*?;|CREATE\s+INDEX[\s\S]*?;|ALTER\s+TABLE[\s\S]*?;)/gi,
  )
  const normalized = [
    `DATA_SCHEMA_VERSION=${schemaVerMatch ? schemaVerMatch[1].trim() : 'unknown'}`,
    ...(ddlMatches ?? []).map((block) => block.replace(/\s+/g, ' ').trim()),
  ].join('\n')
  return sha256Text(normalized)
}

export function computeServerFilesFingerprint(root = repoRoot) {
  const serverDir = join(root, 'server')
  const files = listFilesRecursive(
    serverDir,
    (_full, name) =>
      name.endsWith('.mjs') &&
      !name.endsWith('.test.mjs') &&
      name !== 'staging-supervisor.mjs',
  )
  return hashFileList(root, files)
}

export function computeFrontendFilesFingerprint(root = repoRoot) {
  const rootConfigFiles = [
    'index.html',
    'vite.config.ts',
    'tsconfig.json',
    'tsconfig.app.json',
    'tsconfig.node.json',
  ]
    .map((name) => join(root, name))
    .filter((file) => existsSync(file))

  const srcFiles = listFilesRecursive(
    join(root, 'src'),
    (_full, name) => !/\.test\.[cm]?[jt]sx?$/.test(name),
  )
  const publicFiles = listFilesRecursive(join(root, 'public'))
  return hashFileList(root, [...rootConfigFiles, ...srcFiles, ...publicFiles])
}

export function evaluateFastUpdateGuards({
  previousState,
  currentEnv,
  currentSchemaHash,
}) {
  if (!previousState) return { allowed: true, reasons: [] }
  const reasons = []

  if (previousState.envFingerprint && previousState.envFingerprint.hash !== currentEnv.hash) {
    const changed = []
    for (const key of Object.keys(currentEnv.parts)) {
      if (previousState.envFingerprint.parts?.[key] !== currentEnv.parts[key]) {
        changed.push(key)
      }
    }
    reasons.push(
      `检测到依赖或运行环境变更（${changed.join(', ')}），禁止快速更新，请执行完整镜像构建：node deploy/build-and-archive.mjs`,
    )
  }

  if (
    previousState.dbSchemaHash &&
    previousState.dbSchemaHash !== currentSchemaHash
  ) {
    reasons.push(
      '检测到数据库 Schema / DATA_SCHEMA_VERSION 变更（server/db.mjs），禁止直接热更新，请先完成一致性备份并按迁移流程更新镜像。',
    )
  }

  return {
    allowed: reasons.length === 0,
    reasons,
  }
}

export function detectAutoUpdateMode({
  previousState,
  currentFrontendHash,
  currentServerHash,
}) {
  if (!previousState) return 'all'
  const frontendChanged = previousState.frontendHash !== currentFrontendHash
  const serverChanged = previousState.serverHash !== currentServerHash
  if (frontendChanged && serverChanged) return 'all'
  if (frontendChanged) return 'frontend'
  if (serverChanged) return 'server'
  return 'none'
}

export function assertSafeStagingTarget(targetDir) {
  const resolved = resolve(targetDir)
  const name = basename(resolved).toLowerCase()
  if (name === 'karma-loop' || name === 'karma-loop-prod' || name === 'production') {
    throw new Error(
      `安全拦截：拒绝将快速更新目标指向疑似生产目录（${resolved}）。请指定独立的 staging 目录。`,
    )
  }
  return resolved
}

function readJsonIfExists(filePath) {
  if (!existsSync(filePath)) return null
  return JSON.parse(readFileSync(filePath, 'utf8'))
}

function readGitShortCommit(root = repoRoot) {
  const res = spawnSync('git', ['rev-parse', '--short', 'HEAD'], {
    cwd: root,
    encoding: 'utf8',
  })
  return res.status === 0 && res.stdout.trim() ? res.stdout.trim() : 'nogit'
}

function makeReleaseId(gitCommit) {
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  const stamp = [
    now.getUTCFullYear(),
    pad(now.getUTCMonth() + 1),
    pad(now.getUTCDate()),
    '-',
    pad(now.getUTCHours()),
    pad(now.getUTCMinutes()),
    pad(now.getUTCSeconds()),
  ].join('')
  return `stg-${stamp}-${gitCommit}-${randomBytes(2).toString('hex')}`
}

function copyDirectoryClean(srcDir, destDir, filterFn = () => true) {
  rmSync(destDir, { recursive: true, force: true })
  mkdirSync(destDir, { recursive: true })
  const files = listFilesRecursive(srcDir, filterFn)
  for (const srcFile of files) {
    const rel = relative(srcDir, srcFile)
    const destFile = join(destDir, rel)
    mkdirSync(dirname(destFile), { recursive: true })
    copyFileSync(srcFile, destFile)
  }
  return files.length
}

/**
 * Syncs `sourceDistDir` into `distLiveDir` without restarting Node:
 *   phase 'assets-only': additively copies `assets/*` (safe while old index.html is served)
 *   phase 'full': copies remaining files atomically (`index.html` last) and prunes obsolete files
 */
export function syncDistLive(sourceDistDir, distLiveDir, { phase = 'full' } = {}) {
  mkdirSync(distLiveDir, { recursive: true })
  const srcFiles = listFilesRecursive(sourceDistDir)
  const expectedRelSet = new Set(
    srcFiles.map((file) => relative(sourceDistDir, file).replace(/\\/g, '/')),
  )

  const assetFiles = []
  const otherFiles = []
  let indexFile = null

  for (const file of srcFiles) {
    const rel = relative(sourceDistDir, file).replace(/\\/g, '/')
    if (rel === 'index.html') {
      indexFile = { file, rel }
    } else if (rel.startsWith('assets/')) {
      assetFiles.push({ file, rel })
    } else {
      otherFiles.push({ file, rel })
    }
  }

  for (const item of assetFiles) {
    const dest = join(distLiveDir, item.rel)
    if (!existsSync(dest)) {
      copyFileAtomic(item.file, dest)
    }
  }

  if (phase === 'assets-only') {
    return
  }

  for (const item of otherFiles) {
    copyFileAtomic(item.file, join(distLiveDir, item.rel))
  }
  if (indexFile) {
    copyFileAtomic(indexFile.file, join(distLiveDir, indexFile.rel))
  }

  // Prune obsolete files left over from previous releases
  const liveFiles = listFilesRecursive(distLiveDir)
  for (const liveFile of liveFiles) {
    const rel = relative(distLiveDir, liveFile).replace(/\\/g, '/')
    if (!expectedRelSet.has(rel)) {
      rmSync(liveFile, { force: true })
    }
  }
}

async function waitForHealth(baseUrl, { expectedReleaseId = null, timeoutMs = 15_000 } = {}) {
  const deadline = Date.now() + timeoutMs
  let lastBody = null
  let lastError = null
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl.replace(/\/+$/, '')}/api/health`)
      if (res.ok) {
        const body = await res.json()
        lastBody = body
        if (
          body?.code === 0 &&
          body?.data?.status === 'ok' &&
          (!expectedReleaseId || body?.data?.stagingReleaseId === expectedReleaseId)
        ) {
          return body.data
        }
      } else {
        lastError = `HTTP ${res.status}`
      }
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error)
    }
    await new Promise((r) => setTimeout(r, 300))
  }
  throw new Error(
    `健康检查未通过（url=${baseUrl}/api/health, expectedReleaseId=${expectedReleaseId ?? 'any'}, lastBody=${JSON.stringify(lastBody)}, lastError=${lastError}）`,
  )
}

function pruneOldReleases(releasesDir, keepIds, maxKeep = 5) {
  if (!existsSync(releasesDir)) return
  const entries = readdirSync(releasesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const full = join(releasesDir, entry.name)
      return { name: entry.name, full, mtimeMs: statSync(full).mtimeMs }
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs)

  for (let i = 0; i < entries.length; i += 1) {
    const item = entries[i]
    if (i < maxKeep || keepIds.has(item.name)) continue
    rmSync(item.full, { recursive: true, force: true })
  }
}

function parseEnvPort(targetDir) {
  for (const envPath of [join(targetDir, '.env'), join(dirname(targetDir), '.env')]) {
    if (!existsSync(envPath)) continue
    const text = readFileSync(envPath, 'utf8')
    const match = text.match(/^\s*(?:STAGING_HOST_PORT|KARMA_HOST_PORT)\s*=\s*(\d+)/m)
    if (match) return Number(match[1])
  }
  return 4273
}

function defaultStagingTargetDir() {
  const unified = 'X:\\docker\\karma-loop-ops\\staging'
  if (existsSync(unified)) return unified
  return 'X:\\docker\\karma-loop-staging'
}

function flagValue(args, name) {
  const idx = args.indexOf(name)
  if (idx < 0 || idx + 1 >= args.length) return null
  return args[idx + 1]
}

function runPnpmBuild(root) {
  const cmd = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
  const res = spawnSync(cmd, ['build'], {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  })
  if (res.error) throw res.error
  if (res.status !== 0) {
    throw new Error(`前端构建 pnpm build 失败（exit ${res.status}）`)
  }
}

export async function runDeployStaging(argv = process.argv.slice(2), options = {}) {
  const root = resolve(options.repoRoot ?? repoRoot)
  const explicitFrontend = argv.includes('--frontend')
  const explicitServer = argv.includes('--server')
  const explicitAll = argv.includes('--all')
  const isRollback = argv.includes('--rollback')
  const skipBuild = argv.includes('--skip-build')
  const skipHealth = argv.includes('--skip-health')
  const keepCount = Number(flagValue(argv, '--keep') ?? 5) || 5
  const rollbackTargetId = flagValue(argv, '--to')

  const modeCount = [explicitFrontend, explicitServer, explicitAll, isRollback].filter(Boolean).length
  if (modeCount > 1) {
    throw new Error('不能同时指定多个更新模式（--frontend / --server / --all / --rollback）')
  }

  const targetDir = assertSafeStagingTarget(
    flagValue(argv, '--target') ??
      options.targetDir ??
      process.env.KARMA_STAGING_DIR ??
      defaultStagingTargetDir(),
  )
  const healthUrl =
    flagValue(argv, '--url') ??
    options.url ??
    process.env.KARMA_STAGING_URL ??
    `http://127.0.0.1:${parseEnvPort(targetDir)}`

  const runtimeDir = join(targetDir, 'runtime')
  const releasesDir = join(runtimeDir, 'releases')
  const distLiveDir = join(runtimeDir, 'dist-live')
  const pointerPath = join(runtimeDir, 'current.json')
  const statePath = join(runtimeDir, 'deploy-state.json')

  mkdirSync(releasesDir, { recursive: true })
  const previousPointer = readJsonIfExists(pointerPath) ?? {
    releaseId: null,
    serverReleaseId: null,
    frontendReleaseId: null,
    serverRev: 0,
    frontendRev: 0,
  }
  const previousState = readJsonIfExists(statePath)

  // --- ROLLBACK FLOW (never touches SQLite DB, .env, backups, or logs) ---
  if (isRollback) {
    const history = Array.isArray(previousState?.history)
      ? previousState.history
      : []
    const targetEntry = rollbackTargetId
      ? history.find((item) => item.releaseId === rollbackTargetId)
      : history
          .slice()
          .reverse()
          .find(
            (item) =>
              item.releaseId !== previousPointer.releaseId &&
              (!item.serverReleaseId ||
                existsSync(join(releasesDir, item.serverReleaseId, 'server', 'index.mjs'))) &&
              (!item.frontendReleaseId ||
                existsSync(join(releasesDir, item.frontendReleaseId, 'dist', 'index.html'))),
          )

    if (!targetEntry) {
      throw new Error('没有找到可回滚的历史版本（runtime/releases 中缺少上一可用版本）')
    }

    const serverChanged =
      targetEntry.serverReleaseId &&
      targetEntry.serverReleaseId !== previousPointer.serverReleaseId
    const nextPointer = {
      releaseId: targetEntry.releaseId,
      serverReleaseId: targetEntry.serverReleaseId ?? previousPointer.serverReleaseId,
      frontendReleaseId:
        targetEntry.frontendReleaseId ?? previousPointer.frontendReleaseId,
      serverRev: serverChanged
        ? (previousPointer.serverRev ?? 0) + 1
        : (previousPointer.serverRev ?? 0),
      frontendRev: (previousPointer.frontendRev ?? 0) + 1,
      mode: 'rollback',
      updatedAt: new Date().toISOString(),
    }

    if (serverChanged) {
      writeFileAtomic(pointerPath, `${JSON.stringify(nextPointer, null, 2)}\n`)
      if (!skipHealth) {
        await waitForHealth(healthUrl, {
          expectedReleaseId: nextPointer.serverReleaseId,
        })
      }
    }

    if (nextPointer.frontendReleaseId) {
      const prevDist = join(releasesDir, nextPointer.frontendReleaseId, 'dist')
      if (existsSync(join(prevDist, 'index.html'))) {
        syncDistLive(prevDist, distLiveDir, { phase: 'full' })
      }
    }

    if (!serverChanged) {
      writeFileAtomic(pointerPath, `${JSON.stringify(nextPointer, null, 2)}\n`)
      if (!skipHealth) {
        await waitForHealth(healthUrl)
      }
    }

    const updatedState = {
      ...(previousState ?? {}),
      activeReleaseId: nextPointer.releaseId,
      lastRollbackAt: nextPointer.updatedAt,
    }
    writeFileAtomic(statePath, `${JSON.stringify(updatedState, null, 2)}\n`)
    console.log(
      `[Rollback] 已回滚至版本 ${nextPointer.releaseId}（server=${nextPointer.serverReleaseId}, frontend=${nextPointer.frontendReleaseId}；数据库与备份未改动）`,
    )
    return { mode: 'rollback', pointer: nextPointer }
  }

  // --- FAST UPDATE SAFETY GUARDS ---
  const currentEnv = computeRuntimeEnvironmentFingerprint(root)
  const currentSchemaHash = computeDatabaseSchemaFingerprint(root)
  const currentServerHash = computeServerFilesFingerprint(root)
  const currentFrontendHash = computeFrontendFilesFingerprint(root)

  const guard = evaluateFastUpdateGuards({
    previousState,
    currentEnv,
    currentSchemaHash,
  })
  if (!guard.allowed) {
    for (const reason of guard.reasons) {
      console.error(`[Guard Blocked] ${reason}`)
    }
    throw new Error(guard.reasons.join(' | '))
  }

  const mode = explicitAll
    ? 'all'
    : explicitFrontend
      ? 'frontend'
      : explicitServer
        ? 'server'
        : detectAutoUpdateMode({
            previousState,
            currentFrontendHash,
            currentServerHash,
          })

  if (mode === 'none') {
    console.log('[Staging] 前后端代码相对上次部署无变更，已跳过更新。')
    return { mode: 'none', skipped: true }
  }

  const gitCommit = readGitShortCommit(root)
  const releaseId = makeReleaseId(gitCommit)
  const releaseDir = join(releasesDir, releaseId)
  mkdirSync(releaseDir, { recursive: true })

  const includeFrontend = mode === 'frontend' || mode === 'all'
  const includeServer = mode === 'server' || mode === 'all'
  const needsInitialServerBootOnDistLive =
    includeFrontend && !existsSync(join(distLiveDir, 'index.html'))

  console.log(
    `[Staging] 准备快速更新 mode=${mode} releaseId=${releaseId} target=${targetDir}`,
  )

  // Step 1: Prepare immutable release directory completely BEFORE touching live pointer
  if (includeFrontend) {
    if (!skipBuild) {
      runPnpmBuild(root)
    }
    const distSource = join(root, 'dist')
    if (!existsSync(join(distSource, 'index.html'))) {
      throw new Error(`找不到前端构建产物：${distSource}`)
    }
    copyDirectoryClean(distSource, join(releaseDir, 'dist'))
    if (existsSync(join(targetDir, 'app'))) {
      copyDirectoryClean(distSource, join(targetDir, 'app', 'dist'))
    }
  }

  if (includeServer) {
    copyDirectoryClean(
      join(root, 'server'),
      join(releaseDir, 'server'),
      (_full, name) =>
        name.endsWith('.mjs') &&
        !name.endsWith('.test.mjs') &&
        name !== 'staging-supervisor.mjs',
    )
    if (existsSync(join(targetDir, 'app'))) {
      copyDirectoryClean(
        join(root, 'server'),
        join(targetDir, 'app', 'server'),
        (_full, name) => name.endsWith('.mjs') && !name.endsWith('.test.mjs'),
      )
    }
  }

  const nextServerReleaseId = includeServer
    ? releaseId
    : previousPointer.serverReleaseId
  const nextFrontendReleaseId = includeFrontend
    ? releaseId
    : previousPointer.frontendReleaseId
  const triggerServerRestart = includeServer || needsInitialServerBootOnDistLive

  const nextPointer = {
    releaseId,
    serverReleaseId: nextServerReleaseId,
    frontendReleaseId: nextFrontendReleaseId,
    serverRev: triggerServerRestart
      ? (previousPointer.serverRev ?? 0) + 1
      : (previousPointer.serverRev ?? 0),
    frontendRev: includeFrontend
      ? (previousPointer.frontendRev ?? 0) + 1
      : (previousPointer.frontendRev ?? 0),
    mode,
    updatedAt: new Date().toISOString(),
  }

  writeFileAtomic(
    join(releaseDir, 'release.json'),
    `${JSON.stringify(
      {
        releaseId,
        mode,
        gitCommit,
        includeFrontend,
        includeServer,
        frontendHash: currentFrontendHash,
        serverHash: currentServerHash,
        envHash: currentEnv.hash,
        dbSchemaHash: currentSchemaHash,
        createdAt: nextPointer.updatedAt,
      },
      null,
      2,
    )}\n`,
  )

  // Step 2: Coordinated cutover
  if (mode === 'frontend') {
    syncDistLive(join(releaseDir, 'dist'), distLiveDir, { phase: 'full' })
    writeFileAtomic(pointerPath, `${JSON.stringify(nextPointer, null, 2)}\n`)
    if (!skipHealth) {
      const health = await waitForHealth(healthUrl)
      console.log(
        `[Staging] 前端免重启更新完成（serverRev 未变，health=${health.status}，release=${releaseId}）`,
      )
    }
  } else if (mode === 'server') {
    writeFileAtomic(pointerPath, `${JSON.stringify(nextPointer, null, 2)}\n`)
    if (!skipHealth) {
      try {
        const health = await waitForHealth(healthUrl, {
          expectedReleaseId: releaseId,
        })
        console.log(
          `[Staging] 后端更新并重启健康检查通过（stagingReleaseId=${health.stagingReleaseId}）`,
        )
      } catch (error) {
        // Restore pointer to previous good release so disk pointer matches auto-rolled-back supervisor
        writeFileAtomic(
          pointerPath,
          `${JSON.stringify(previousPointer, null, 2)}\n`,
        )
        throw new Error(
          `后端新版本 ${releaseId} 启动失败，已恢复指针至上一版本（${previousPointer.serverReleaseId ?? 'builtin'}）：${error instanceof Error ? error.message : String(error)}`,
        )
      }
    }
  } else {
    // Joint frontend + backend cutover:
    // 1) Add new hashed assets first (old index.html remains valid)
    syncDistLive(join(releaseDir, 'dist'), distLiveDir, { phase: 'assets-only' })
    // 2) Flip backend pointer and wait for new backend health check
    const serverOnlyPointer = {
      ...nextPointer,
      frontendReleaseId: previousPointer.frontendReleaseId,
      frontendRev: previousPointer.frontendRev ?? 0,
    }
    writeFileAtomic(pointerPath, `${JSON.stringify(serverOnlyPointer, null, 2)}\n`)
    if (!skipHealth) {
      try {
        await waitForHealth(healthUrl, { expectedReleaseId: releaseId })
      } catch (error) {
        writeFileAtomic(
          pointerPath,
          `${JSON.stringify(previousPointer, null, 2)}\n`,
        )
        throw new Error(
          `联合更新后端启动失败，已中止前端切换并恢复上一版本（${previousPointer.serverReleaseId ?? 'builtin'}）：${error instanceof Error ? error.message : String(error)}`,
        )
      }
    }
    // 3) Backend confirmed healthy -> atomically flip frontend index.html & prune stale assets
    syncDistLive(join(releaseDir, 'dist'), distLiveDir, { phase: 'full' })
    writeFileAtomic(pointerPath, `${JSON.stringify(nextPointer, null, 2)}\n`)
    console.log(`[Staging] 前后端联合更新完成并通过健康检查（release=${releaseId}）`)
  }

  // Step 3: Persist deploy-state & prune old releases safely
  const history = Array.isArray(previousState?.history)
    ? [...previousState.history]
    : []
  history.push({
    releaseId,
    serverReleaseId: nextPointer.serverReleaseId,
    frontendReleaseId: nextPointer.frontendReleaseId,
    mode,
    gitCommit,
    updatedAt: nextPointer.updatedAt,
  })
  const trimmedHistory = history.slice(-Math.max(keepCount + 2, 10))

  writeFileAtomic(
    statePath,
    `${JSON.stringify(
      {
        schemaVersion: 1,
        activeReleaseId: releaseId,
        frontendHash: currentFrontendHash,
        serverHash: currentServerHash,
        envFingerprint: currentEnv,
        dbSchemaHash: currentSchemaHash,
        updatedAt: nextPointer.updatedAt,
        history: trimmedHistory,
      },
      null,
      2,
    )}\n`,
  )

  const keepIds = new Set(
    [
      releaseId,
      nextPointer.serverReleaseId,
      nextPointer.frontendReleaseId,
      previousPointer.serverReleaseId,
      previousPointer.frontendReleaseId,
    ].filter(Boolean),
  )
  pruneOldReleases(releasesDir, keepIds, keepCount)

  return { mode, releaseId, pointer: nextPointer }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  runDeployStaging().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  })
}
