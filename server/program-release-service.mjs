import { createHash, randomBytes } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'

const RELEASE_ID_RE = /^[A-Za-z0-9._-]+$/
const VERSION_RE = /^v?[0-9A-Za-z._-]{1,40}$/
const MAX_BUNDLE_BYTES = 30 * 1024 * 1024
const MAX_BUNDLE_FILES = 2000

function sha256Text(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

function sha256Buffer(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

function isSubPath(parentPath, childPath) {
  const rel = relative(resolve(parentPath), resolve(childPath))
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

function writeFileAtomic(targetPath, data) {
  mkdirSync(dirname(targetPath), { recursive: true })
  const tmpPath = `${targetPath}.tmp.${process.pid}.${randomBytes(4).toString('hex')}`
  writeFileSync(tmpPath, data)
  renameSync(tmpPath, targetPath)
}

function readJsonSafe(filePath, fallback) {
  if (!existsSync(filePath)) return fallback
  try {
    return JSON.parse(readFileSync(filePath, 'utf8'))
  } catch {
    return fallback
  }
}

export function computePackageRuntimeHash(rootDir) {
  const pkgPath = join(resolve(rootDir), 'package.json')
  if (!existsSync(pkgPath)) return null
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
  const spec = JSON.stringify({
    dependencies: pkg.dependencies ?? {},
    engines: pkg.engines ?? {},
    packageManager: pkg.packageManager ?? null,
    type: pkg.type ?? null,
  })
  return sha256Text(spec)
}

export function computeDbSchemaHash(rootDir) {
  const dbPath = join(resolve(rootDir), 'server', 'db.mjs')
  if (!existsSync(dbPath)) return null
  const dbSource = readFileSync(dbPath, 'utf8')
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

export function defaultProgramReleasesDirFor(dbPath, rootDir) {
  const envDir =
    process.env.KARMA_PROGRAM_RELEASES_DIR ||
    process.env.KARMA_STAGING_RUNTIME_DIR
  if (typeof envDir === 'string' && envDir.trim()) {
    return resolve(envDir.trim())
  }
  if (dbPath && dbPath !== ':memory:') {
    return join(dirname(resolve(dbPath)), 'program-releases')
  }
  return join(resolve(rootDir), 'data', 'program-releases')
}

function isAllowedBundleFilePath(relPath) {
  if (typeof relPath !== 'string' || !relPath.trim()) return false
  const normalized = relPath.replace(/\\/g, '/')
  if (normalized.startsWith('/') || normalized.includes('..') || normalized.includes('\0')) {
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

export function createProgramReleaseService({
  runtimeDir,
  rootDir,
  baseImageVersion = process.env.KARMA_BASE_IMAGE_VERSION ??
    process.env.KARMA_IMAGE_VERSION ??
    'unversioned',
  activeImageVersion = process.env.KARMA_IMAGE_VERSION ?? 'unversioned',
  activeReleaseId = process.env.KARMA_STAGING_RELEASE_ID ?? null,
} = {}) {
  const resolvedRuntimeDir = resolve(runtimeDir)
  const resolvedRootDir = resolve(rootDir)
  const releasesDir = join(resolvedRuntimeDir, 'releases')
  const pointerPath = join(resolvedRuntimeDir, 'current.json')
  const manifestPath = join(resolvedRuntimeDir, 'program-manifest.json')
  const runtimePackageHash = computePackageRuntimeHash(resolvedRootDir)
  const runtimeSchemaHash = computeDbSchemaHash(resolvedRootDir)

  function readPointer() {
    const parsed = readJsonSafe(pointerPath, null)
    return parsed && typeof parsed === 'object' ? parsed : null
  }

  function loadManifestEntries() {
    const data = readJsonSafe(manifestPath, null)
    const list = Array.isArray(data?.releases) ? data.releases : []
    const byId = new Map()
    for (const item of list) {
      if (item && typeof item.id === 'string' && RELEASE_ID_RE.test(item.id)) {
        byId.set(item.id, item)
      }
    }

    // Also discover releases written by deploy-staging.mjs (release.json)
    if (existsSync(releasesDir)) {
      for (const ent of readdirSync(releasesDir, { withFileTypes: true })) {
        if (!ent.isDirectory() || !RELEASE_ID_RE.test(ent.name)) continue
        if (byId.has(ent.name)) continue
        const relDir = join(releasesDir, ent.name)
        const hasServer = existsSync(join(relDir, 'server', 'index.mjs'))
        const hasDist = existsSync(join(relDir, 'dist', 'index.html'))
        if (!hasServer && !hasDist) continue
        const meta = readJsonSafe(join(relDir, 'release.json'), null)
        byId.set(ent.name, {
          id: ent.name,
          version:
            typeof meta?.appVersion === 'string' && meta.appVersion
              ? meta.appVersion
              : typeof meta?.version === 'string' && meta.version
                ? meta.version
                : ent.name,
          notes: typeof meta?.notes === 'string' ? meta.notes : '',
          gitCommit: typeof meta?.gitCommit === 'string' ? meta.gitCommit : '',
          mode: typeof meta?.mode === 'string' ? meta.mode : 'all',
          sha256: typeof meta?.sha256 === 'string' ? meta.sha256 : '',
          sizeBytes: Number(meta?.sizeBytes) || 0,
          hasServer,
          hasDist,
          createdAt:
            typeof meta?.createdAt === 'string'
              ? meta.createdAt
              : new Date().toISOString(),
        })
      }
    }

    // Filter out directories that were manually removed on disk
    const valid = []
    for (const item of byId.values()) {
      const relDir = join(releasesDir, item.id)
      const hasServer = existsSync(join(relDir, 'server', 'index.mjs'))
      const hasDist = existsSync(join(relDir, 'dist', 'index.html'))
      if (!hasServer && !hasDist) continue
      valid.push({ ...item, hasServer, hasDist })
    }
    valid.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    return valid
  }

  function saveManifestEntries(entries) {
    writeFileAtomic(
      manifestPath,
      `${JSON.stringify({ schemaVersion: 1, releases: entries }, null, 2)}\n`,
    )
  }

  function listReleases() {
    const pointer = readPointer()
    const currentId = pointer?.releaseId || activeReleaseId || 'builtin'
    const currentVersion =
      pointer?.appVersion || activeImageVersion || baseImageVersion
    const entries = loadManifestEntries()

    const releases = entries.map((item) => ({
      ...item,
      isBuiltin: false,
      isActive: currentId === item.id,
    }))

    releases.push({
      id: 'builtin',
      version: baseImageVersion,
      notes: '容器基础镜像内置版本',
      gitCommit: '',
      mode: 'builtin',
      sha256: '',
      sizeBytes: 0,
      hasServer: true,
      hasDist: true,
      createdAt: null,
      isBuiltin: true,
      isActive: !pointer?.serverReleaseId || currentId === 'builtin',
    })

    return {
      activeVersion: currentVersion,
      activeReleaseId: currentId,
      baseImageVersion,
      supervisorActive: Boolean(activeReleaseId),
      packageRuntimeHash: runtimePackageHash,
      dbSchemaHash: runtimeSchemaHash,
      releases,
    }
  }

  function activateRelease(releaseId) {
    if (releaseId !== 'builtin' && (!releaseId || !RELEASE_ID_RE.test(releaseId))) {
      throw Object.assign(new Error('目标版本 ID 格式无效'), { status: 400 })
    }
    mkdirSync(resolvedRuntimeDir, { recursive: true })
    const prev = readPointer() ?? {}
    const nowIso = new Date().toISOString()

    if (releaseId === 'builtin') {
      const nextPointer = {
        releaseId: 'builtin',
        appVersion: baseImageVersion,
        serverReleaseId: null,
        frontendReleaseId: null,
        useReleaseDist: false,
        serverRev: (Number(prev.serverRev) || 0) + 1,
        frontendRev: (Number(prev.frontendRev) || 0) + 1,
        mode: 'program-release',
        updatedAt: nowIso,
      }
      writeFileAtomic(pointerPath, `${JSON.stringify(nextPointer, null, 2)}\n`)
      return {
        id: 'builtin',
        version: baseImageVersion,
        pointer: nextPointer,
      }
    }

    const relDir = join(releasesDir, releaseId)
    const serverEntry = join(relDir, 'server', 'index.mjs')
    const distEntry = join(relDir, 'dist', 'index.html')
    if (!isSubPath(releasesDir, serverEntry) || !existsSync(serverEntry)) {
      throw Object.assign(new Error(`找不到程序版本 ${releaseId} 的后端入口文件`), {
        status: 404,
      })
    }

    const entries = loadManifestEntries()
    const target = entries.find((item) => item.id === releaseId)
    const version = target?.version ?? releaseId
    const hasDist = isSubPath(releasesDir, distEntry) && existsSync(distEntry)

    const nextPointer = {
      releaseId,
      appVersion: version,
      serverReleaseId: releaseId,
      frontendReleaseId: hasDist ? releaseId : (prev.frontendReleaseId ?? null),
      useReleaseDist: hasDist,
      serverRev: (Number(prev.serverRev) || 0) + 1,
      frontendRev: (Number(prev.frontendRev) || 0) + 1,
      mode: 'program-release',
      updatedAt: nowIso,
    }
    writeFileAtomic(pointerPath, `${JSON.stringify(nextPointer, null, 2)}\n`)
    return {
      id: releaseId,
      version,
      pointer: nextPointer,
    }
  }

  function uploadBundle(
    gzBuffer,
    { version = '', notes = '', activate = true } = {},
  ) {
    if (!Buffer.isBuffer(gzBuffer) || gzBuffer.length === 0) {
      throw Object.assign(new Error('程序包内容为空'), { status: 400 })
    }
    if (gzBuffer.length > MAX_BUNDLE_BYTES) {
      throw Object.assign(new Error('程序包超过 30 MB 上限'), { status: 413 })
    }

    let parsed
    try {
      const jsonText = gunzipSync(gzBuffer).toString('utf8')
      parsed = JSON.parse(jsonText)
    } catch {
      throw Object.assign(new Error('程序包格式无效，无法解压或解析'), {
        status: 400,
      })
    }

    if (
      !parsed ||
      parsed.format !== 'karma-program-v1' ||
      !Array.isArray(parsed.files) ||
      parsed.files.length === 0 ||
      parsed.files.length > MAX_BUNDLE_FILES
    ) {
      throw Object.assign(new Error('程序包元数据或文件清单无效'), {
        status: 400,
      })
    }

    const resolvedVersion = String(version || parsed.version || '').trim()
    if (!resolvedVersion || !VERSION_RE.test(resolvedVersion)) {
      throw Object.assign(new Error('版本号格式无效（例如 v0.1.6）'), {
        status: 400,
      })
    }

    // Compatibility guard: refuse hot-switch when runtime npm dependencies or SQLite schema changed
    if (
      runtimePackageHash &&
      parsed.packageRuntimeHash &&
      parsed.packageRuntimeHash !== runtimePackageHash
    ) {
      throw Object.assign(
        new Error('程序包生产依赖（package.json）与当前容器基础镜像不一致，禁止热切换，请重建 Docker 镜像'),
        { status: 409 },
      )
    }
    if (
      runtimeSchemaHash &&
      parsed.dbSchemaHash &&
      parsed.dbSchemaHash !== runtimeSchemaHash
    ) {
      throw Object.assign(
        new Error('程序包数据库结构（server/db.mjs Schema）与当前运行环境不一致，禁止热切换，请先备份并升级镜像'),
        { status: 409 },
      )
    }

    const hasServerIndex = parsed.files.some(
      (f) => f?.path === 'server/index.mjs',
    )
    const hasDistIndex = parsed.files.some((f) => f?.path === 'dist/index.html')
    if (!hasServerIndex || !hasDistIndex) {
      throw Object.assign(
        new Error('程序包缺少必需的 server/index.mjs 或 dist/index.html'),
        { status: 400 },
      )
    }

    for (const file of parsed.files) {
      if (
        !file ||
        !isAllowedBundleFilePath(file.path) ||
        typeof file.contentBase64 !== 'string'
      ) {
        throw Object.assign(
          new Error(`程序包含非法路径或损坏内容：${String(file?.path ?? '')}`),
          { status: 400 },
        )
      }
    }

    const stamp = new Date()
      .toISOString()
      .replace(/[-:T.Z]/g, '')
      .slice(0, 14)
    const safeVer = resolvedVersion.replace(/[^A-Za-z0-9._-]/g, '_')
    const id = `prg-${safeVer}-${stamp}-${randomBytes(2).toString('hex')}`
    const relDir = join(releasesDir, id)
    const tmpDir = join(releasesDir, `.tmp-${id}`)
    mkdirSync(tmpDir, { recursive: true })

    try {
      for (const file of parsed.files) {
        const dest = join(tmpDir, file.path)
        if (!isSubPath(tmpDir, dest)) {
          throw Object.assign(new Error(`非法文件路径：${file.path}`), {
            status: 400,
          })
        }
        mkdirSync(dirname(dest), { recursive: true })
        writeFileSync(dest, Buffer.from(file.contentBase64, 'base64'))
      }

      const bundleSha = sha256Buffer(gzBuffer)
      const resolvedNotes = String(notes || parsed.notes || '').trim()
      const createdAt = new Date().toISOString()
      const entry = {
        id,
        version: resolvedVersion,
        notes: resolvedNotes,
        gitCommit: typeof parsed.gitCommit === 'string' ? parsed.gitCommit : '',
        mode: 'program-release',
        sha256: bundleSha,
        sizeBytes: gzBuffer.length,
        hasServer: true,
        hasDist: true,
        createdAt,
      }

      writeFileSync(
        join(tmpDir, 'release.json'),
        `${JSON.stringify({ ...entry, appVersion: resolvedVersion }, null, 2)}\n`,
        'utf8',
      )
      renameSync(tmpDir, relDir)

      const existing = loadManifestEntries().filter((item) => item.id !== id)
      existing.unshift(entry)
      saveManifestEntries(existing)

      let activated = null
      if (activate) {
        activated = activateRelease(id)
      }

      return {
        release: {
          ...entry,
          isBuiltin: false,
          isActive: Boolean(activated),
        },
        activated: Boolean(activated),
      }
    } catch (error) {
      rmSync(tmpDir, { recursive: true, force: true })
      throw error
    }
  }

  function deleteRelease(releaseId) {
    if (releaseId === 'builtin') {
      throw Object.assign(new Error('容器基础内置版本不可删除'), { status: 400 })
    }
    if (!releaseId || !RELEASE_ID_RE.test(releaseId)) {
      throw Object.assign(new Error('版本 ID 格式无效'), { status: 400 })
    }
    const pointer = readPointer()
    if (
      pointer?.releaseId === releaseId ||
      pointer?.serverReleaseId === releaseId ||
      activeReleaseId === releaseId
    ) {
      throw Object.assign(new Error('不能删除当前正在运行的程序版本，请先切换到其他版本'), {
        status: 409,
      })
    }
    const relDir = join(releasesDir, releaseId)
    if (!isSubPath(releasesDir, relDir) || !existsSync(relDir)) {
      throw Object.assign(new Error('找不到指定的程序版本'), { status: 404 })
    }
    rmSync(relDir, { recursive: true, force: true })
    const remaining = loadManifestEntries().filter((item) => item.id !== releaseId)
    saveManifestEntries(remaining)
    return { deletedId: releaseId }
  }

  return {
    listReleases,
    uploadBundle,
    activateRelease,
    deleteRelease,
    runtimeDir: resolvedRuntimeDir,
  }
}
