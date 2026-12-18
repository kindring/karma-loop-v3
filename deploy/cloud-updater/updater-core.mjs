import { execFile as execFileCb, spawn } from 'node:child_process'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import {
  copyFileSync,
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statfsSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { promisify } from 'node:util'
import { createGunzip } from 'node:zlib'

const execFileAsync = promisify(execFileCb)

export const VERSION_TAG_RE = /^v[0-9A-Za-z._-]{1,40}$/
export const MIN_FREE_DISK_BYTES = 3 * 1024 * 1024 * 1024 // 3 GB

export function isValidImageVersion(version) {
  return typeof version === 'string' && VERSION_TAG_RE.test(version.trim())
}

export function tokenEquals(provided, expected) {
  if (!provided || !expected) return false
  const a = Buffer.from(provided, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

/**
 * UPD-DISK-001: Select unprotected older `karma-loop:*` images to prune.
 * Always keeps activeVersion, previousVersion, and at least keepCount (>=2) newest tags.
 */
export function selectImagesToPrune({
  images,
  activeVersion,
  previousVersion,
  keepCount = 3,
} = {}) {
  const safeKeep = Math.max(2, Number(keepCount) || 3)
  const protectedTags = new Set(
    [activeVersion, previousVersion].filter(
      (v) => typeof v === 'string' && v.trim(),
    ),
  )

  const candidates = (Array.isArray(images) ? images : [])
    .filter(
      (img) =>
        img &&
        img.repository === 'karma-loop' &&
        typeof img.tag === 'string' &&
        img.tag.trim() !== '' &&
        img.tag !== '<none>',
    )
    .sort((a, b) => {
      const ta = Date.parse(a.createdAt || '') || 0
      const tb = Date.parse(b.createdAt || '') || 0
      return tb - ta
    })

  const kept = new Set(protectedTags)
  for (const img of candidates) {
    if (kept.size >= safeKeep) break
    kept.add(img.tag)
  }

  return candidates.filter((img) => !kept.has(img.tag))
}

export function replaceEnvImageVersion(envContent, nextVersion) {
  const line = `KARMA_IMAGE_VERSION=${nextVersion}`
  const lines = String(envContent ?? '').split(/\r?\n/)
  let replaced = false
  const nextLines = lines.map((item) => {
    if (/^\s*KARMA_IMAGE_VERSION=/.test(item)) {
      replaced = true
      return line
    }
    return item
  })
  if (!replaced) {
    nextLines.push(line)
  }
  return `${nextLines.join('\n').replace(/\n+$/, '')}\n`
}

export function readEnvImageVersion(envContent) {
  const match = String(envContent ?? '').match(
    /^\s*KARMA_IMAGE_VERSION=([^\r\n#]+)/m,
  )
  return match ? match[1].trim().replace(/^['"]|['"]$/g, '') : ''
}

function writeFileAtomic(filePath, content, mode = 0o600) {
  mkdirSync(dirname(filePath), { recursive: true })
  const tmp = `${filePath}.tmp.${process.pid}.${randomBytes(4).toString('hex')}`
  writeFileSync(tmp, content, { encoding: 'utf8', mode })
  renameSync(tmp, filePath)
}

export function createCloudUpdaterCore({
  composeDir = '/srv/karma-loop',
  serviceName = 'karma-loop',
  containerName = 'karma-loop',
  imageRepo = 'karma-loop',
  healthUrl = 'http://127.0.0.1:4173/api/health',
  tmpDir = '/srv/karma-loop/updater-tmp',
  keepImages = 3,
  minFreeDiskBytes = MIN_FREE_DISK_BYTES,
  execCmd = async (file, args, options = {}) => {
    const res = await execFileAsync(file, args, {
      maxBuffer: 10 * 1024 * 1024,
      ...options,
    })
    return { stdout: String(res.stdout ?? ''), stderr: String(res.stderr ?? '') }
  },
  loadTarGz = async (gzFilePath) => {
    await new Promise((resolveLoad, rejectLoad) => {
      const docker = spawn('docker', ['load'], { stdio: ['pipe', 'pipe', 'pipe'] })
      let stderr = ''
      let stdout = ''
      docker.stdout.on('data', (chunk) => {
        stdout += String(chunk)
      })
      docker.stderr.on('data', (chunk) => {
        stderr += String(chunk)
      })
      docker.on('error', rejectLoad)
      docker.on('close', (code) => {
        if (code === 0) resolveLoad({ stdout, stderr })
        else rejectLoad(new Error(`docker load 失败 (exit ${code}): ${stderr || stdout}`))
      })
      pipeline(createReadStream(gzFilePath), createGunzip(), docker.stdin).catch(
        (err) => {
          docker.kill()
          rejectLoad(err)
        },
      )
    })
  },
  fetchImpl = globalThis.fetch,
  getDiskStats = () => {
    try {
      const st = statfsSync(composeDir)
      const totalBytes = Number(st.blocks) * Number(st.bsize)
      const freeBytes = Number(st.bavail) * Number(st.bsize)
      const usedBytes = Math.max(0, totalBytes - freeBytes)
      return {
        path: composeDir,
        totalBytes,
        usedBytes,
        freeBytes,
        usedPercent: totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 100) : 0,
      }
    } catch {
      return { path: composeDir, totalBytes: 0, usedBytes: 0, freeBytes: 0, usedPercent: 0 }
    }
  },
} = {}) {
  const resolvedComposeDir = resolve(composeDir)
  const envPath = join(resolvedComposeDir, '.env')
  const statePath = join(resolvedComposeDir, '.updater-state.json')
  const resolvedTmpDir = resolve(tmpDir)

  let busy = false
  let activeJob = null

  function readState() {
    if (!existsSync(statePath)) return { previousVersion: null, lastDeploy: null }
    try {
      return JSON.parse(readFileSync(statePath, 'utf8'))
    } catch {
      return { previousVersion: null, lastDeploy: null }
    }
  }

  function saveState(next) {
    writeFileAtomic(statePath, JSON.stringify(next, null, 2), 0o600)
  }

  async function listKarmaImages() {
    const { stdout } = await execCmd('docker', [
      'images',
      imageRepo,
      '--format',
      '{{.Repository}}\t{{.Tag}}\t{{.ID}}\t{{.Size}}\t{{.CreatedAt}}',
    ])
    const items = []
    for (const rawLine of stdout.split(/\r?\n/)) {
      const line = rawLine.trim()
      if (!line) continue
      const [repository, tag, id, size, createdAt] = line.split('\t')
      if (!tag || tag === '<none>') continue
      items.push({ repository, tag, id, size, createdAt })
    }
    return items
  }

  async function readDockerDf() {
    try {
      const { stdout } = await execCmd('docker', ['system', 'df', '--format', '{{json .}}'])
      const rows = stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => {
          try {
            return JSON.parse(l)
          } catch {
            return null
          }
        })
        .filter(Boolean)
      return rows
    } catch {
      return []
    }
  }

  async function checkHealthOnce() {
    try {
      const res = await fetchImpl(healthUrl, { signal: AbortSignal.timeout(4000) })
      if (!res.ok) return { ok: false, status: res.status }
      const json = await res.json().catch(() => null)
      if (json?.code === 0 && json?.data?.status === 'ok') {
        return {
          ok: true,
          imageVersion: json.data.imageVersion ?? null,
          version: json.data.version ?? null,
        }
      }
      return { ok: false, status: res.status }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  }

  async function waitForHealthVersion(expectedVersion, timeoutMs = 35_000) {
    const deadline = Date.now() + timeoutMs
    let last = null
    while (Date.now() < deadline) {
      last = await checkHealthOnce()
      if (last.ok && (!expectedVersion || last.imageVersion === expectedVersion)) {
        return last
      }
      await new Promise((r) => setTimeout(r, 800))
    }
    return last
  }

  async function getStatus() {
    const envVersion = existsSync(envPath)
      ? readEnvImageVersion(readFileSync(envPath, 'utf8'))
      : ''
    const state = readState()
    const [health, images, dockerDf] = await Promise.all([
      checkHealthOnce(),
      listKarmaImages(),
      readDockerDf(),
    ])
    const activeVersion = health.ok && health.imageVersion ? health.imageVersion : envVersion
    const previousVersion =
      state.previousVersion && state.previousVersion !== activeVersion
        ? state.previousVersion
        : null

    const annotatedImages = images.map((img) => ({
      ...img,
      isActive: img.tag === activeVersion,
      isRollbackTarget: img.tag === previousVersion,
    }))

    return {
      busy,
      activeJob,
      activeVersion,
      previousVersion,
      envVersion,
      health,
      keepImages: Math.max(2, Number(keepImages) || 3),
      disk: getDiskStats(),
      dockerDf,
      images: annotatedImages,
      lastDeploy: state.lastDeploy ?? null,
    }
  }

  async function pruneImages({ keepCount = keepImages } = {}) {
    const status = await getStatus()
    const toRemove = selectImagesToPrune({
      images: status.images,
      activeVersion: status.activeVersion,
      previousVersion: status.previousVersion,
      keepCount,
    })

    const removed = []
    const errors = []
    for (const img of toRemove) {
      try {
        await execCmd('docker', ['rmi', `${imageRepo}:${img.tag}`])
        removed.push(`${imageRepo}:${img.tag}`)
      } catch (err) {
        errors.push({
          image: `${imageRepo}:${img.tag}`,
          error: err instanceof Error ? err.message : String(err),
        })
      }
    }

    try {
      await execCmd('docker', ['image', 'prune', '-f'])
    } catch {
      /* Non-fatal dangling prune failure */
    }

    const after = await getStatus()
    return {
      removed,
      errors,
      remainingImages: after.images.length,
      disk: after.disk,
      dockerDf: after.dockerDf,
    }
  }

  async function runPreUpgradeBackup(targetVersion) {
    try {
      await execCmd('docker', [
        'exec',
        containerName,
        'node',
        'server/backup.mjs',
        'create',
        '--full',
        '--note',
        `pre-upgrade-${targetVersion}`,
      ])
    } catch (err) {
      throw Object.assign(
        new Error(
          `升级前全量备份失败，已中止更新：${err instanceof Error ? err.message : String(err)}`,
        ),
        { status: 500 },
      )
    }
  }

  async function switchContainerToVersion(targetVersion, { skipBackup = false } = {}) {
    if (!existsSync(envPath)) {
      throw Object.assign(new Error(`找不到生产配置文件：${envPath}`), { status: 500 })
    }
    const prevEnvContent = readFileSync(envPath, 'utf8')
    const prevVersion = readEnvImageVersion(prevEnvContent) || null

    if (!skipBackup) {
      await runPreUpgradeBackup(targetVersion)
    }

    if (prevVersion) {
      copyFileSync(envPath, join(resolvedComposeDir, `.env.bak.${prevVersion}`))
    }

    const nextEnvContent = replaceEnvImageVersion(prevEnvContent, targetVersion)
    writeFileAtomic(envPath, nextEnvContent, 0o600)

    // Clear any stale program-release pointer so the new Docker image runs its own builtin code
    const staleProgramPointer = join(
      resolvedComposeDir,
      'data',
      'program-releases',
      'current.json',
    )
    if (existsSync(staleProgramPointer)) {
      rmSync(staleProgramPointer, { force: true })
    }

    try {
      await execCmd('docker', ['compose', 'up', '-d', serviceName], {
        cwd: resolvedComposeDir,
      })
      const health = await waitForHealthVersion(targetVersion, 35_000)
      if (!health?.ok || health.imageVersion !== targetVersion) {
        throw new Error(
          `新版本健康检查未通过（当前状态：${JSON.stringify(health)}）`,
        )
      }

      const prevState = readState()
      const nextPrevious =
        prevVersion && prevVersion !== targetVersion
          ? prevVersion
          : prevState.previousVersion
      saveState({
        previousVersion: nextPrevious,
        lastDeploy: {
          version: targetVersion,
          previousVersion: nextPrevious,
          deployedAt: new Date().toISOString(),
          status: 'ok',
        },
      })

      const pruneResult = await pruneImages({ keepCount: keepImages })
      return {
        switched: true,
        version: targetVersion,
        previousVersion: nextPrevious,
        health,
        pruneResult,
      }
    } catch (err) {
      // Auto rollback to previous .env version
      let rollbackHealth = null
      if (prevVersion && prevVersion !== targetVersion) {
        try {
          writeFileAtomic(envPath, prevEnvContent, 0o600)
          await execCmd('docker', ['compose', 'up', '-d', serviceName], {
            cwd: resolvedComposeDir,
          })
          rollbackHealth = await waitForHealthVersion(prevVersion, 25_000)
        } catch {
          /* Best-effort rollback */
        }
      }
      throw Object.assign(
        new Error(
          `切换至 ${targetVersion} 失败并已尝试回滚至 ${prevVersion ?? '上一版本'}：${err instanceof Error ? err.message : String(err)}${rollbackHealth?.ok ? '（回滚健康检查已恢复）' : ''}`,
        ),
        { status: 500 },
      )
    }
  }

  async function deployStream({
    version,
    expectedSha256 = '',
    readableStream,
    maxBytes = 160 * 1024 * 1024,
  }) {
    const cleanVersion = String(version ?? '').trim()
    if (!isValidImageVersion(cleanVersion)) {
      throw Object.assign(new Error('镜像版本号格式无效（需以 v 开头，例如 v0.1.20）'), {
        status: 400,
      })
    }
    if (busy) {
      throw Object.assign(new Error('当前已有更新任务正在执行，请稍后再试'), {
        status: 409,
      })
    }

    const disk = getDiskStats()
    if (disk.totalBytes > 0 && disk.freeBytes < minFreeDiskBytes) {
      throw Object.assign(
        new Error(
          `宿主机可用磁盘不足（当前剩余 ${(disk.freeBytes / (1024 ** 3)).toFixed(2)} GB，要求 >= ${(minFreeDiskBytes / (1024 ** 3)).toFixed(1)} GB），请先清理旧镜像`,
        ),
        { status: 507 },
      )
    }

    busy = true
    activeJob = { type: 'deploy', version: cleanVersion, startedAt: new Date().toISOString() }
    mkdirSync(resolvedTmpDir, { recursive: true })
    const tmpFile = join(
      resolvedTmpDir,
      `upload-${cleanVersion}-${randomBytes(4).toString('hex')}.tar.gz`,
    )

    try {
      const hash = createHash('sha256')
      let received = 0
      const out = createWriteStream(tmpFile, { mode: 0o600 })
      await new Promise((resolvePipe, rejectPipe) => {
        readableStream.on('data', (chunk) => {
          received += chunk.length
          if (received > maxBytes) {
            readableStream.destroy(
              Object.assign(new Error('镜像包超过 160 MB 上限'), { status: 413 }),
            )
            return
          }
          hash.update(chunk)
        })
        readableStream.on('error', rejectPipe)
        out.on('error', rejectPipe)
        out.on('finish', resolvePipe)
        readableStream.pipe(out)
      })

      if (received === 0) {
        throw Object.assign(new Error('上传的镜像归档为空'), { status: 400 })
      }
      const actualSha = hash.digest('hex')
      if (
        expectedSha256 &&
        expectedSha256.trim().toLowerCase() !== actualSha.toLowerCase()
      ) {
        throw Object.assign(new Error('镜像归档 SHA-256 校验失败，已中止导入'), {
          status: 400,
        })
      }

      // 1. Pre-upgrade backup BEFORE loading/switching
      await runPreUpgradeBackup(cleanVersion)

      // 2. Load Docker image and immediately delete temp tarball
      await loadTarGz(tmpFile)
      rmSync(tmpFile, { force: true })

      // 3. Verify image tag exists
      const images = await listKarmaImages()
      if (!images.some((img) => img.tag === cleanVersion)) {
        throw Object.assign(
          new Error(`镜像导入完成但未找到标签 ${imageRepo}:${cleanVersion}`),
          { status: 400 },
        )
      }

      // 4. Switch container + verify health + auto-prune
      const result = await switchContainerToVersion(cleanVersion, {
        skipBackup: true,
      })
      return { ...result, sha256: actualSha, uploadedBytes: received }
    } finally {
      rmSync(tmpFile, { force: true })
      busy = false
      activeJob = null
    }
  }

  async function switchVersion(targetVersion) {
    const cleanVersion = String(targetVersion ?? '').trim()
    if (!isValidImageVersion(cleanVersion)) {
      throw Object.assign(new Error('目标镜像版本号格式无效'), { status: 400 })
    }
    if (busy) {
      throw Object.assign(new Error('当前已有更新任务正在执行，请稍后再试'), {
        status: 409,
      })
    }
    const images = await listKarmaImages()
    if (!images.some((img) => img.tag === cleanVersion)) {
      throw Object.assign(
        new Error(`云端尚未加载镜像 ${imageRepo}:${cleanVersion}`),
        { status: 404 },
      )
    }

    busy = true
    activeJob = { type: 'switch', version: cleanVersion, startedAt: new Date().toISOString() }
    try {
      return await switchContainerToVersion(cleanVersion, { skipBackup: false })
    } finally {
      busy = false
      activeJob = null
    }
  }

  return {
    getStatus,
    deployStream,
    switchVersion,
    pruneImages,
  }
}
