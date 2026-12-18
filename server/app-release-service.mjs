import { createHash, randomBytes } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'

const MANIFEST_SCHEMA_VERSION = 1
const RELEASE_ID_RE = /^[A-Za-z0-9._-]+$/
const VERSION_NAME_RE = /^[0-9A-Za-z._-]{1,40}$/
const ALLOWED_CHANNELS = new Set(['stable', 'beta'])
const MAX_APK_BYTES = 50 * 1024 * 1024

function isSubPath(parentPath, childPath) {
  const rel = relative(resolve(parentPath), resolve(childPath))
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

function sha256Buffer(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

function writeFileAtomic(targetPath, data) {
  mkdirSync(dirname(targetPath), { recursive: true })
  const tmpPath = `${targetPath}.tmp.${process.pid}.${randomBytes(4).toString('hex')}`
  writeFileSync(tmpPath, data)
  renameSync(tmpPath, targetPath)
}

export function defaultReleasesDirFor(dbPath, rootDir) {
  if (!dbPath || dbPath === ':memory:') {
    return resolve(rootDir, 'data', 'releases')
  }
  return join(dirname(resolve(dbPath)), 'releases')
}

export function isZipMagic(buffer) {
  return (
    Buffer.isBuffer(buffer) &&
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  )
}

function publicReleaseEntry(entry) {
  return {
    id: entry.id,
    versionName: entry.versionName,
    versionCode: entry.versionCode,
    channel: entry.channel,
    fileName: entry.fileName,
    sizeBytes: entry.sizeBytes,
    sha256: entry.sha256,
    releaseNotes: entry.releaseNotes ?? '',
    publishedAt: entry.publishedAt,
    isLatest: Boolean(entry.isLatest),
    downloadUrl: `/api/app-releases/${encodeURIComponent(entry.id)}/download`,
  }
}

export function createAppReleaseService({ releasesDir }) {
  const resolvedDir = resolve(releasesDir)
  const filesDir = join(resolvedDir, 'files')
  const manifestPath = join(resolvedDir, 'manifest.json')

  let queue = Promise.resolve()
  function runExclusive(task) {
    const next = queue.then(task, task)
    queue = next.catch(() => {})
    return next
  }

  function loadManifest() {
    if (!existsSync(manifestPath)) {
      return { schemaVersion: MANIFEST_SCHEMA_VERSION, releases: [] }
    }
    const parsed = JSON.parse(readFileSync(manifestPath, 'utf8'))
    if (!parsed || !Array.isArray(parsed.releases)) {
      throw new Error('APK 发布索引文件 manifest.json 格式损坏')
    }
    return parsed
  }

  function saveManifest(manifest) {
    writeFileAtomic(
      manifestPath,
      `${JSON.stringify(
        {
          schemaVersion: MANIFEST_SCHEMA_VERSION,
          releases: manifest.releases,
        },
        null,
        2,
      )}\n`,
    )
  }

  function apkFilePathFor(entry) {
    const full = resolve(filesDir, entry.storedFile)
    if (!isSubPath(filesDir, full)) {
      throw Object.assign(new Error('非法 APK 文件路径'), { status: 400 })
    }
    return full
  }

  function listReleases() {
    const manifest = loadManifest()
    const valid = manifest.releases.filter((item) => {
      try {
        return existsSync(apkFilePathFor(item))
      } catch {
        return false
      }
    })
    return [...valid].reverse().map(publicReleaseEntry)
  }

  function getLatest({ channel = null } = {}) {
    const all = listReleases()
    const filtered =
      channel && ALLOWED_CHANNELS.has(channel)
        ? all.filter((item) => item.channel === channel)
        : all
    if (!filtered.length) return null
    return filtered.find((item) => item.isLatest) ?? filtered[0]
  }

  function publishRelease({
    apkBuffer,
    versionName,
    versionCode,
    channel = 'stable',
    releaseNotes = '',
    setLatest = true,
  }) {
    return runExclusive(async () => {
      if (!Buffer.isBuffer(apkBuffer) || apkBuffer.length === 0) {
        throw Object.assign(new Error('请上传有效的 APK 文件'), { status: 400 })
      }
      if (apkBuffer.length > MAX_APK_BYTES) {
        throw Object.assign(new Error('APK 文件超过 50 MB 上限'), { status: 413 })
      }
      if (!isZipMagic(apkBuffer)) {
        throw Object.assign(new Error('文件格式无效，仅支持标准 Android APK 安装包'), {
          status: 400,
        })
      }

      const cleanVersionName = String(versionName ?? '').trim()
      if (!VERSION_NAME_RE.test(cleanVersionName)) {
        throw Object.assign(
          new Error('版本号格式无效（例如 1.0.0 或 1.0.1-beta）'),
          { status: 400 },
        )
      }
      const parsedCode = Number(versionCode)
      if (!Number.isSafeInteger(parsedCode) || parsedCode < 1) {
        throw Object.assign(new Error('versionCode 须为大于 0 的整数'), {
          status: 400,
        })
      }
      const cleanChannel = ALLOWED_CHANNELS.has(channel) ? channel : 'stable'
      const cleanNotes = String(releaseNotes ?? '').trim().slice(0, 1000)

      const manifest = loadManifest()
      const stamp = new Date()
        .toISOString()
        .replace(/[-:T.Z]/g, '')
        .slice(0, 14)
      const safeVer = cleanVersionName.replace(/[^A-Za-z0-9._-]/g, '_')
      const id = `apk-${safeVer}-c${parsedCode}-${stamp}-${randomBytes(2).toString('hex')}`
      const storedFile = `${id}.apk`
      const downloadName = `karma-loop-v${safeVer.replace(/^v/i, '')}.apk`
      const sha256 = sha256Buffer(apkBuffer)

      mkdirSync(filesDir, { recursive: true })
      writeFileAtomic(join(filesDir, storedFile), apkBuffer)

      const shouldMarkLatest =
        Boolean(setLatest) || !manifest.releases.some((item) => item.isLatest)
      if (shouldMarkLatest) {
        for (const item of manifest.releases) {
          if (item.channel === cleanChannel) {
            item.isLatest = false
          }
        }
      }

      const entry = {
        id,
        versionName: cleanVersionName,
        versionCode: parsedCode,
        channel: cleanChannel,
        fileName: downloadName,
        storedFile,
        sizeBytes: apkBuffer.length,
        sha256,
        releaseNotes: cleanNotes,
        publishedAt: new Date().toISOString(),
        isLatest: shouldMarkLatest,
      }
      manifest.releases.push(entry)
      saveManifest(manifest)
      return publicReleaseEntry(entry)
    })
  }

  function setLatestRelease(releaseId) {
    return runExclusive(async () => {
      if (!releaseId || !RELEASE_ID_RE.test(releaseId)) {
        throw Object.assign(new Error('版本 ID 无效'), { status: 400 })
      }
      const manifest = loadManifest()
      const target = manifest.releases.find((item) => item.id === releaseId)
      if (!target || !existsSync(apkFilePathFor(target))) {
        throw Object.assign(new Error('目标 APK 版本不存在'), { status: 404 })
      }
      for (const item of manifest.releases) {
        if (item.channel === target.channel) {
          item.isLatest = item.id === target.id
        }
      }
      saveManifest(manifest)
      return publicReleaseEntry(target)
    })
  }

  function deleteRelease(releaseId) {
    return runExclusive(async () => {
      if (!releaseId || !RELEASE_ID_RE.test(releaseId)) {
        throw Object.assign(new Error('版本 ID 无效'), { status: 400 })
      }
      const manifest = loadManifest()
      const idx = manifest.releases.findIndex((item) => item.id === releaseId)
      if (idx < 0) {
        throw Object.assign(new Error('目标 APK 版本不存在'), { status: 404 })
      }
      const [removed] = manifest.releases.splice(idx, 1)
      if (removed.isLatest) {
        const fallback = [...manifest.releases]
          .reverse()
          .find((item) => item.channel === removed.channel)
        if (fallback) fallback.isLatest = true
      }
      saveManifest(manifest)
      try {
        rmSync(apkFilePathFor(removed), { force: true })
      } catch {
        // ignore missing file
      }
      return { deletedId: releaseId, remainingCount: manifest.releases.length }
    })
  }

  function readReleaseForDownload(releaseId) {
    if (!releaseId || !RELEASE_ID_RE.test(releaseId)) {
      throw Object.assign(new Error('版本 ID 无效'), { status: 400 })
    }
    const manifest = loadManifest()
    const target = manifest.releases.find((item) => item.id === releaseId)
    if (!target) {
      throw Object.assign(new Error('目标 APK 版本不存在'), { status: 404 })
    }
    const fullPath = apkFilePathFor(target)
    if (!existsSync(fullPath)) {
      throw Object.assign(new Error('APK 安装包文件缺失'), { status: 404 })
    }
    const buffer = readFileSync(fullPath)
    return {
      entry: publicReleaseEntry(target),
      buffer,
    }
  }

  return {
    releasesDir: resolvedDir,
    listReleases,
    getLatest,
    publishRelease,
    setLatestRelease,
    deleteRelease,
    readReleaseForDownload,
  }
}
