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
  writeFileSync,
} from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const managerSrcRoot = join(repoRoot, 'deploy', 'nas-manager')
const KEEP_RELEASES = 5

function flagValue(args, name) {
  const idx = args.indexOf(name)
  if (idx < 0 || idx + 1 >= args.length) return null
  return args[idx + 1]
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

function syncDirFiles(srcDir, destDir, filterFn = () => true) {
  const files = listFilesRecursive(srcDir, filterFn)
  for (const file of files) {
    const rel = relative(srcDir, file)
    copyFileAtomic(file, join(destDir, rel))
  }
  return files.length
}

function readGitShortCommit() {
  const res = spawnSync('git', ['rev-parse', '--short', 'HEAD'], {
    cwd: repoRoot,
    encoding: 'utf8',
  })
  return res.status === 0 ? res.stdout.trim() : 'nogit'
}

function makeReleaseId() {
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
  return `mgr-${stamp}-${readGitShortCommit()}-${randomBytes(2).toString('hex')}`
}

export function computeManagerFilesFingerprint(srcRoot = managerSrcRoot) {
  const files = [
    ...listFilesRecursive(
      join(srcRoot, 'src'),
      (_full, name) => name.endsWith('.mjs') && !name.endsWith('.test.mjs'),
    ),
    ...listFilesRecursive(join(srcRoot, 'public')),
  ]
  const pkgPath = join(srcRoot, 'package.json')
  if (existsSync(pkgPath)) files.push(pkgPath)
  files.sort((a, b) => a.localeCompare(b))

  const hash = createHash('sha256')
  for (const file of files) {
    const rel = relative(srcRoot, file).replace(/\\/g, '/')
    const fileHash = createHash('sha256')
      .update(readFileSync(file))
      .digest('hex')
    hash.update(`${rel}:${fileHash}\n`)
  }
  return hash.digest('hex')
}

export function deployManagerBundle({
  targetDir,
  srcRoot = managerSrcRoot,
  force = false,
} = {}) {
  const resolvedTarget = resolve(targetDir)
  const appDir = join(resolvedTarget, 'app')
  const runtimeDir = join(resolvedTarget, 'runtime')
  const releasesDir = join(runtimeDir, 'releases')
  const statePath = join(runtimeDir, 'deploy-state.json')
  const pointerPath = join(runtimeDir, 'current.json')

  mkdirSync(appDir, { recursive: true })
  mkdirSync(releasesDir, { recursive: true })

  let prevState = null
  if (existsSync(statePath)) {
    try {
      prevState = JSON.parse(readFileSync(statePath, 'utf8'))
    } catch {
      prevState = null
    }
  }

  const contentHash = computeManagerFilesFingerprint(srcRoot)
  if (!force && prevState?.contentHash === contentHash && prevState?.activeReleaseId) {
    return {
      skipped: true,
      releaseId: prevState.activeReleaseId,
      rev: prevState.rev ?? 1,
      contentHash,
    }
  }

  const releaseId = makeReleaseId()
  const releaseDest = join(releasesDir, releaseId)
  const srcFilter = (_full, name) => !name.endsWith('.test.mjs')

  // 1. Sync cold-boot local program copy (<target>/app)
  syncDirFiles(join(srcRoot, 'src'), join(appDir, 'src'), srcFilter)
  syncDirFiles(join(srcRoot, 'public'), join(appDir, 'public'))
  if (existsSync(join(srcRoot, 'package.json'))) {
    copyFileAtomic(join(srcRoot, 'package.json'), join(appDir, 'package.json'))
  }

  // 2. Stage immutable hot-reload release slot (<target>/runtime/releases/<id>)
  syncDirFiles(join(srcRoot, 'src'), join(releaseDest, 'src'), srcFilter)
  syncDirFiles(join(srcRoot, 'public'), join(releaseDest, 'public'))
  if (existsSync(join(srcRoot, 'package.json'))) {
    copyFileAtomic(
      join(srcRoot, 'package.json'),
      join(releaseDest, 'package.json'),
    )
  }

  const nextRev = (Number(prevState?.rev) || 0) + 1
  const nowIso = new Date().toISOString()

  // 3. Atomic pointer switch
  writeFileAtomic(
    pointerPath,
    `${JSON.stringify({ releaseId, rev: nextRev, updatedAt: nowIso }, null, 2)}\n`,
  )

  const history = Array.isArray(prevState?.history) ? [...prevState.history] : []
  history.push({
    releaseId,
    rev: nextRev,
    contentHash,
    gitCommit: readGitShortCommit(),
    updatedAt: nowIso,
  })
  const trimmedHistory = history.slice(-20)

  writeFileAtomic(
    statePath,
    `${JSON.stringify(
      {
        schemaVersion: 1,
        activeReleaseId: releaseId,
        rev: nextRev,
        contentHash,
        updatedAt: nowIso,
        history: trimmedHistory,
      },
      null,
      2,
    )}\n`,
  )

  // 4. Prune old release directories beyond last KEEP_RELEASES
  const keepIds = new Set(
    trimmedHistory.slice(-KEEP_RELEASES).map((entry) => entry.releaseId),
  )
  keepIds.add(releaseId)
  for (const entry of readdirSync(releasesDir, { withFileTypes: true })) {
    if (entry.isDirectory() && !keepIds.has(entry.name)) {
      rmSync(join(releasesDir, entry.name), { recursive: true, force: true })
    }
  }

  return {
    skipped: false,
    releaseId,
    rev: nextRev,
    contentHash,
  }
}

export function rollbackManagerBundle({ targetDir } = {}) {
  const resolvedTarget = resolve(targetDir)
  const runtimeDir = join(resolvedTarget, 'runtime')
  const releasesDir = join(runtimeDir, 'releases')
  const statePath = join(runtimeDir, 'deploy-state.json')
  const pointerPath = join(runtimeDir, 'current.json')

  if (!existsSync(statePath)) {
    throw new Error(`找不到 Manager 部署状态文件：${statePath}`)
  }
  const state = JSON.parse(readFileSync(statePath, 'utf8'))
  const history = Array.isArray(state.history) ? state.history : []
  const previous = [...history]
    .reverse()
    .find(
      (item) =>
        item.releaseId !== state.activeReleaseId &&
        existsSync(join(releasesDir, item.releaseId, 'src', 'server.mjs')),
    )

  if (!previous) {
    throw new Error('没有可回滚的 Manager 历史版本')
  }

  const nextRev = (Number(state.rev) || 0) + 1
  const nowIso = new Date().toISOString()
  writeFileAtomic(
    pointerPath,
    `${JSON.stringify({ releaseId: previous.releaseId, rev: nextRev, updatedAt: nowIso }, null, 2)}\n`,
  )
  state.activeReleaseId = previous.releaseId
  state.rev = nextRev
  state.contentHash = previous.contentHash ?? null
  state.updatedAt = nowIso
  writeFileAtomic(statePath, `${JSON.stringify(state, null, 2)}\n`)

  return { releaseId: previous.releaseId, rev: nextRev }
}

async function waitForManagerHealth(baseUrl, expectedReleaseId, timeoutMs = 15_000) {
  const cleanUrl = baseUrl.replace(/\/+$/, '')
  const deadline = Date.now() + timeoutMs
  let lastError = ''
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${cleanUrl}/api/manager/health`, {
        signal: AbortSignal.timeout(3000),
      })
      if (res.ok) {
        const body = await res.json()
        if (body?.ok === true && body?.releaseId === expectedReleaseId) {
          return body
        }
        lastError = `当前 releaseId=${body?.releaseId ?? 'unknown'}，等待 ${expectedReleaseId}`
      } else {
        lastError = `HTTP ${res.status}`
      }
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error)
    }
    await new Promise((r) => setTimeout(r, 400))
  }
  throw new Error(
    `等待 Manager 热更新健康检查超时（${cleanUrl}/api/manager/health）：${lastError}`,
  )
}

async function main() {
  const args = process.argv.slice(2)
  if (args.includes('--help') || args.includes('-h')) {
    console.log(`Karma Loop NAS Manager 秒级热更新工具

用法：
  pnpm deploy:manager [--target X:\\docker\\karma-loop-ops\\manager]
                      [--url http://192.168.2.5:4280]
                      [--force] [--skip-health] [--rollback]`)
    return
  }

  const targetDir =
    flagValue(args, '--target') ??
    process.env.KARMA_MANAGER_TARGET_DIR ??
    'X:\\docker\\karma-loop-ops\\manager'
  const url =
    flagValue(args, '--url') ??
    process.env.KARMA_MANAGER_URL ??
    'http://192.168.2.5:4280'
  const skipHealth = args.includes('--skip-health')
  const force = args.includes('--force')

  if (args.includes('--rollback')) {
    const rolled = rollbackManagerBundle({ targetDir })
    console.log(
      `[Manager] 已切换回滚版本 -> releaseId=${rolled.releaseId} (rev=${rolled.rev})`,
    )
    if (!skipHealth) {
      const health = await waitForManagerHealth(url, rolled.releaseId)
      console.log(`[Manager] 健康检查通过：${JSON.stringify(health)}`)
    }
    return
  }

  const result = deployManagerBundle({ targetDir, force })
  if (result.skipped) {
    console.log(
      `[Manager] 源码与界面无变化，跳过重复发布（当前 releaseId=${result.releaseId}，加 --force 可强制刷新）`,
    )
    return
  }

  console.log(
    `[Manager] 已写入本地热更新版本 -> releaseId=${result.releaseId} (rev=${result.rev})`,
  )
  if (!skipHealth) {
    const health = await waitForManagerHealth(url, result.releaseId)
    console.log(`[Manager] 热更新生效并通过健康检查：${JSON.stringify(health)}`)
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  })
}
