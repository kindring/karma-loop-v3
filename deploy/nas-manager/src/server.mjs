import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  hashPassword,
  readJsonSafe,
  verifyPassword,
  writeJsonAtomic,
} from './crypto-store.mjs'
import { createManagerCore } from './manager-core.mjs'

const managerRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const COOKIE_NAME = 'karma_mgr_session'
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000
const MAX_BODY_BYTES = 128 * 1024
const MAX_APK_UPLOAD_BYTES = 50 * 1024 * 1024

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  })
  res.end(body)
}

function parseCookies(cookieHeader) {
  const map = new Map()
  if (typeof cookieHeader !== 'string') return map
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=')
    if (eq < 0) continue
    const key = part.slice(0, eq).trim()
    const val = part.slice(eq + 1).trim()
    if (key) map.set(key, val)
  }
  return map
}

async function readJsonBody(req) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > MAX_BODY_BYTES) {
      throw Object.assign(new Error('请求体过大'), { status: 413 })
    }
    chunks.push(chunk)
  }
  if (total === 0) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw Object.assign(new Error('JSON 格式无效'), { status: 400 })
  }
}

async function readRawBody(req, maxBytes = MAX_APK_UPLOAD_BYTES) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > maxBytes) {
      throw Object.assign(new Error('上传文件超过 50 MB 上限'), { status: 413 })
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

function decodeHeaderValue(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return ''
  try {
    return decodeURIComponent(raw.trim())
  } catch {
    return raw.trim()
  }
}

export function createManagerServer({
  configDir = process.env.MANAGER_CONFIG_DIR ?? '/app/config',
  logsDir = process.env.MANAGER_LOGS_DIR ?? '/app/logs',
  archivesDir = process.env.MANAGER_ARCHIVES_DIR ?? '/app/archives',
  apksDir = process.env.MANAGER_APKS_DIR ?? '',
  programsDir = process.env.MANAGER_PROGRAMS_DIR ?? '',
  secret = process.env.MANAGER_SECRET ?? '',
  initialPassword = process.env.MANAGER_PASSWORD ?? '',
  initialTargetUrl = process.env.KARMA_TARGET_URL ?? '',
  initialBackupToken = process.env.KARMA_BACKUP_API_TOKEN ?? '',
  initialReleaseToken = process.env.KARMA_RELEASE_API_TOKEN ?? '',
  stagingDataDir = process.env.STAGING_DATA_DIR ?? '',
  stagingHealthUrl = process.env.STAGING_HEALTH_URL ?? '',
  stagingRuntimeDir = process.env.STAGING_RUNTIME_DIR ?? '',
  secureCookie = process.env.MANAGER_SECURE_COOKIE === '1',
  enableScheduler = true,
  fetchImpl = globalThis.fetch,
} = {}) {
  const resolvedConfigDir = resolve(configDir)
  const core = createManagerCore({
    configDir: resolvedConfigDir,
    logsDir,
    archivesDir,
    apksDir,
    programsDir,
    secret,
    initialTargetUrl,
    initialBackupToken,
    initialReleaseToken,
    stagingDataDir,
    stagingHealthUrl,
    stagingRuntimeDir,
    fetchImpl,
  })

  const authPath = join(resolvedConfigDir, 'auth.json')
  const sessions = new Map()
  const loginFailures = new Map()

  function loadAuth() {
    const existing = readJsonSafe(authPath, null)
    if (existing?.passwordHash) return existing
    const trimmed =
      typeof initialPassword === 'string' ? initialPassword.trim() : ''
    if (trimmed.length >= 8) {
      const seeded = {
        passwordHash: hashPassword(trimmed),
        updatedAt: new Date().toISOString(),
      }
      writeJsonAtomic(authPath, seeded, { mode: 0o600 })
      return seeded
    }
    return null
  }

  function isAuthenticated(req) {
    const cookies = parseCookies(req.headers.cookie)
    const token = cookies.get(COOKIE_NAME)
    if (!token) return false
    const exp = sessions.get(token)
    if (!exp || exp < Date.now()) {
      sessions.delete(token)
      return false
    }
    return true
  }

  function issueSessionCookie() {
    const token = randomBytes(32).toString('hex')
    sessions.set(token, Date.now() + SESSION_TTL_MS)
    return `${COOKIE_NAME}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${secureCookie ? '; Secure' : ''}`
  }

  function clearSessionCookie(req) {
    const cookies = parseCookies(req.headers.cookie)
    const token = cookies.get(COOKIE_NAME)
    if (token) sessions.delete(token)
    return `${COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secureCookie ? '; Secure' : ''}`
  }

  function checkRateLimit(clientKey) {
    const now = Date.now()
    const item = loginFailures.get(clientKey)
    if (item && now < item.blockedUntil) {
      throw Object.assign(new Error('密码尝试次数过多，请稍后再试'), {
        status: 429,
      })
    }
  }

  function recordLoginFailure(clientKey) {
    const now = Date.now()
    const item = loginFailures.get(clientKey) ?? { count: 0, blockedUntil: 0 }
    item.count += 1
    if (item.count >= 5) {
      item.blockedUntil = now + 5 * 60 * 1000
      item.count = 0
    }
    loginFailures.set(clientKey, item)
  }

  const indexHtmlPath = join(managerRoot, 'public', 'index.html')

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)
    const pathname = url.pathname
    const method = (req.method ?? 'GET').toUpperCase()

    try {
      // Unauthenticated container health check
      if (method === 'GET' && pathname === '/api/manager/health') {
        return sendJson(res, 200, {
          ok: true,
          service: 'karma-loop-manager',
          version: '1.2.0',
          releaseId: process.env.MANAGER_RELEASE_ID || 'builtin',
        })
      }

      // Same-host Origin check on mutating API calls
      if (
        pathname.startsWith('/api/') &&
        method !== 'GET' &&
        method !== 'HEAD' &&
        req.headers.origin
      ) {
        let sameHost = false
        try {
          sameHost = new URL(req.headers.origin).host === req.headers.host
        } catch {
          sameHost = false
        }
        if (!sameHost) {
          return sendJson(res, 403, { ok: false, error: '跨站请求已拒绝' })
        }
      }

      // Auth endpoints
      if (method === 'GET' && pathname === '/api/auth/status') {
        const auth = loadAuth()
        return sendJson(res, 200, {
          ok: true,
          needsSetup: !auth,
          authenticated: isAuthenticated(req),
        })
      }

      if (method === 'POST' && pathname === '/api/auth/setup') {
        if (loadAuth()) {
          return sendJson(res, 409, { ok: false, error: '管理员密码已初始化' })
        }
        const body = await readJsonBody(req)
        const password = typeof body.password === 'string' ? body.password : ''
        if (password.length < 8 || password.length > 128) {
          return sendJson(res, 400, {
            ok: false,
            error: '管理密码需为 8 至 128 个字符',
          })
        }
        writeJsonAtomic(
          authPath,
          {
            passwordHash: hashPassword(password),
            updatedAt: new Date().toISOString(),
          },
          { mode: 0o600 },
        )
        return sendJson(
          res,
          201,
          { ok: true, authenticated: true },
          { 'Set-Cookie': issueSessionCookie() },
        )
      }

      if (method === 'POST' && pathname === '/api/auth/login') {
        const auth = loadAuth()
        if (!auth) {
          return sendJson(res, 400, {
            ok: false,
            error: '尚未设置管理员密码，请先初始化',
          })
        }
        const clientKey = req.socket.remoteAddress ?? 'local'
        checkRateLimit(clientKey)
        const body = await readJsonBody(req)
        const password = typeof body.password === 'string' ? body.password : ''
        if (!verifyPassword(password, auth.passwordHash)) {
          recordLoginFailure(clientKey)
          return sendJson(res, 401, { ok: false, error: '密码错误' })
        }
        loginFailures.delete(clientKey)
        return sendJson(
          res,
          200,
          { ok: true, authenticated: true },
          { 'Set-Cookie': issueSessionCookie() },
        )
      }

      if (method === 'POST' && pathname === '/api/auth/logout') {
        return sendJson(
          res,
          200,
          { ok: true },
          { 'Set-Cookie': clearSessionCookie(req) },
        )
      }

      // Authenticated management API
      if (pathname.startsWith('/api/')) {
        if (!isAuthenticated(req)) {
          return sendJson(res, 401, { ok: false, error: '请先登录管理界面' })
        }

        if (method === 'GET' && pathname === '/api/overview') {
          return sendJson(res, 200, { ok: true, data: core.getOverview() })
        }

        if (method === 'PUT' && pathname === '/api/settings') {
          const body = await readJsonBody(req)
          const updated = core.updateSettings(body)
          return sendJson(res, 200, { ok: true, data: updated })
        }

        if (method === 'POST' && pathname === '/api/health-check') {
          const health = await core.checkHealth()
          return sendJson(res, 200, { ok: true, data: health })
        }

        if (method === 'POST' && pathname === '/api/backups/run') {
          const body = await readJsonBody(req)
          const trigger =
            body.trigger === 'pre-upgrade' ? 'pre-upgrade' : 'manual'
          const run = await core.runBackup({
            trigger,
            force: Boolean(body.force),
            note: typeof body.note === 'string' ? body.note : '',
            protect: Boolean(body.protect) || trigger === 'pre-upgrade',
          })
          return sendJson(res, 200, { ok: true, data: run })
        }

        if (method === 'GET' && pathname === '/api/staging/status') {
          const status = await core.getStagingStatus()
          return sendJson(res, 200, { ok: true, data: status })
        }

        if (method === 'POST' && pathname === '/api/staging/switch-release') {
          const body = await readJsonBody(req)
          const releaseId =
            typeof body.releaseId === 'string' ? body.releaseId.trim() : ''
          const result = await core.switchStagingRelease(releaseId)
          return sendJson(res, 200, { ok: true, data: result })
        }

        if (method === 'POST' && pathname === '/api/staging/sync') {
          const body = await readJsonBody(req)
          const archiveId =
            typeof body.archiveId === 'string' ? body.archiveId.trim() : ''
          const run = await core.syncArchiveToStaging(archiveId)
          return sendJson(res, 200, { ok: true, data: run })
        }

        if (method === 'POST' && pathname === '/api/staging/pull-and-sync') {
          const body = await readJsonBody(req)
          const result = await core.pullLatestAndSyncToStaging({
            force: Boolean(body.force),
            note: typeof body.note === 'string' ? body.note : '',
          })
          return sendJson(res, 200, { ok: true, data: result })
        }

        if (method === 'GET' && pathname === '/api/archives') {
          return sendJson(res, 200, { ok: true, data: core.listArchives() })
        }

        if (method === 'GET' && pathname === '/api/runs') {
          return sendJson(res, 200, { ok: true, data: core.loadRuns() })
        }

        const protectMatch = pathname.match(/^\/api\/archives\/([^/]+)\/protect$/)
        if (method === 'POST' && protectMatch) {
          const id = decodeURIComponent(protectMatch[1])
          const body = await readJsonBody(req)
          const updated = await core.toggleArchiveProtection(
            id,
            Boolean(body.protected),
          )
          return sendJson(res, 200, { ok: true, data: updated })
        }

        const downloadMatch = pathname.match(
          /^\/api\/archives\/([^/]+)\/download$/,
        )
        if (method === 'GET' && downloadMatch) {
          const id = decodeURIComponent(downloadMatch[1])
          const file = core.readArchiveForDownload(id)
          res.writeHead(200, {
            'Content-Type': 'application/gzip',
            'Content-Disposition': `attachment; filename="${file.filename}"`,
            'Cache-Control': 'no-store',
            'Content-Length': String(file.buffer.length),
          })
          return res.end(file.buffer)
        }

        const deleteMatch = pathname.match(/^\/api\/archives\/([^/]+)$/)
        if (method === 'DELETE' && deleteMatch) {
          const id = decodeURIComponent(deleteMatch[1])
          const result = await core.deleteArchive(id)
          return sendJson(res, 200, { ok: true, data: result })
        }

        if (method === 'GET' && pathname === '/api/local-programs') {
          return sendJson(res, 200, { ok: true, data: core.listLocalPrograms() })
        }

        if (method === 'POST' && pathname === '/api/local-programs') {
          const buffer = await readRawBody(req, 30 * 1024 * 1024)
          const fileName = decodeHeaderValue(req.headers['x-program-filename'])
          const version = decodeHeaderValue(req.headers['x-program-version'])
          let notes = ''
          if (typeof req.headers['x-program-notes-base64'] === 'string') {
            notes = Buffer.from(
              req.headers['x-program-notes-base64'],
              'base64',
            ).toString('utf8')
          }
          const saved = core.saveLocalProgram({
            buffer,
            fileName,
            version,
            notes,
          })
          return sendJson(res, 201, { ok: true, data: saved })
        }

        const localProgDeployMatch = pathname.match(
          /^\/api\/local-programs\/([^/]+)\/deploy$/,
        )
        if (method === 'POST' && localProgDeployMatch) {
          const fileName = decodeURIComponent(localProgDeployMatch[1])
          const body = await readJsonBody(req)
          const result = await core.deployLocalProgram({
            fileName,
            target: body.target === 'production' ? 'production' : 'staging',
            notes: typeof body.notes === 'string' ? body.notes : undefined,
            activate: body.activate !== false,
          })
          return sendJson(res, 200, { ok: true, data: result })
        }

        const localProgDelMatch = pathname.match(
          /^\/api\/local-programs\/([^/]+)$/,
        )
        if (method === 'DELETE' && localProgDelMatch) {
          const fileName = decodeURIComponent(localProgDelMatch[1])
          const result = core.deleteLocalProgram(fileName)
          return sendJson(res, 200, { ok: true, data: result })
        }

        if (method === 'GET' && pathname === '/api/cloud-updater/local-images') {
          return sendJson(res, 200, { ok: true, data: core.listLocalDockerImages() })
        }

        if (method === 'GET' && pathname === '/api/cloud-updater/status') {
          const data = await core.getCloudUpdaterStatus()
          return sendJson(res, 200, { ok: true, data })
        }

        if (method === 'POST' && pathname === '/api/cloud-updater/deploy') {
          const body = await readJsonBody(req)
          const data = await core.deployDockerImageToCloud({ folder: body.folder })
          return sendJson(res, 200, { ok: true, data })
        }

        if (method === 'POST' && pathname === '/api/cloud-updater/switch') {
          const body = await readJsonBody(req)
          const data = await core.switchCloudDockerImage({ version: body.version })
          return sendJson(res, 200, { ok: true, data })
        }

        if (method === 'POST' && pathname === '/api/cloud-updater/prune') {
          const body = await readJsonBody(req)
          const data = await core.pruneCloudDockerImages({ keepCount: body.keepCount })
          return sendJson(res, 200, { ok: true, data })
        }

        if (method === 'GET' && pathname === '/api/app-config') {
          const target = url.searchParams.get('target') || 'staging'
          const result = await core.getTargetAppConfig({ target })
          return sendJson(res, 200, { ok: true, data: result })
        }

        if (method === 'PUT' && pathname === '/api/app-config') {
          const body = await readJsonBody(req)
          const target = body.target === 'production' ? 'production' : 'staging'
          const result = await core.updateTargetAppConfig({
            target,
            feedbackEmail: body.feedbackEmail,
          })
          return sendJson(res, 200, { ok: true, data: result })
        }

        if (method === 'GET' && pathname === '/api/program-releases') {
          const target = url.searchParams.get('target') || 'production'
          const result = await core.listProgramReleases({ target })
          return sendJson(res, 200, { ok: true, data: result })
        }

        const progActivateMatch = pathname.match(
          /^\/api\/program-releases\/([^/]+)\/activate$/,
        )
        if (method === 'POST' && progActivateMatch) {
          const releaseId = decodeURIComponent(progActivateMatch[1])
          const target = url.searchParams.get('target') || 'production'
          const result = await core.activateProgramRelease({
            target,
            releaseId,
          })
          return sendJson(res, 200, { ok: true, data: result })
        }

        const progDelMatch = pathname.match(/^\/api\/program-releases\/([^/]+)$/)
        if (method === 'DELETE' && progDelMatch) {
          const releaseId = decodeURIComponent(progDelMatch[1])
          const target = url.searchParams.get('target') || 'production'
          const result = await core.deleteProgramRelease({ target, releaseId })
          return sendJson(res, 200, { ok: true, data: result })
        }

        if (method === 'GET' && pathname === '/api/local-apks') {
          return sendJson(res, 200, { ok: true, data: core.listLocalApks() })
        }

        if (method === 'POST' && pathname === '/api/local-apks') {
          const buffer = await readRawBody(req, MAX_APK_UPLOAD_BYTES)
          const fileName = decodeHeaderValue(req.headers['x-apk-filename'])
          const versionName = decodeHeaderValue(
            req.headers['x-release-version-name'],
          )
          const versionCode = Number(req.headers['x-release-version-code'])
          const channel =
            req.headers['x-release-channel'] === 'beta' ? 'beta' : 'stable'
          const buildType =
            req.headers['x-release-build-type'] === 'debug'
              ? 'debug'
              : 'release'
          let notes = ''
          if (typeof req.headers['x-release-notes-base64'] === 'string') {
            notes = Buffer.from(
              req.headers['x-release-notes-base64'],
              'base64',
            ).toString('utf8')
          } else if (typeof req.headers['x-release-notes'] === 'string') {
            notes = decodeHeaderValue(req.headers['x-release-notes'])
          }
          const saved = core.saveLocalApk({
            buffer,
            fileName,
            versionName,
            versionCode,
            channel,
            buildType,
            notes,
          })
          return sendJson(res, 201, { ok: true, data: saved })
        }

        const localApkPublishMatch = pathname.match(
          /^\/api\/local-apks\/([^/]+)\/publish$/,
        )
        if (method === 'POST' && localApkPublishMatch) {
          const fileName = decodeURIComponent(localApkPublishMatch[1])
          const body = await readJsonBody(req)
          const result = await core.publishLocalApk({
            fileName,
            target: body.target === 'staging' ? 'staging' : 'production',
            channel: body.channel,
            notes: typeof body.notes === 'string' ? body.notes : undefined,
            setLatest: body.setLatest !== false,
          })
          return sendJson(res, 200, { ok: true, data: result })
        }

        const localApkDownloadMatch = pathname.match(
          /^\/api\/local-apks\/([^/]+)\/download$/,
        )
        if (method === 'GET' && localApkDownloadMatch) {
          const fileName = decodeURIComponent(localApkDownloadMatch[1])
          const file = core.readLocalApkForDownload(fileName)
          res.writeHead(200, {
            'Content-Type': 'application/vnd.android.package-archive',
            'Content-Disposition': `attachment; filename="${file.fileName}"`,
            'X-Release-Sha256': file.sha256,
            'Cache-Control': 'no-store',
            'Content-Length': String(file.buffer.length),
          })
          return res.end(file.buffer)
        }

        const localApkDeleteMatch = pathname.match(/^\/api\/local-apks\/([^/]+)$/)
        if (method === 'DELETE' && localApkDeleteMatch) {
          const fileName = decodeURIComponent(localApkDeleteMatch[1])
          const result = core.deleteLocalApk(fileName)
          return sendJson(res, 200, { ok: true, data: result })
        }

        if (method === 'GET' && pathname === '/api/app-releases') {
          const target = url.searchParams.get('target') || 'production'
          const result = await core.listAppReleases({ target })
          return sendJson(res, 200, { ok: true, data: result })
        }

        if (method === 'POST' && pathname === '/api/app-releases') {
          const target = url.searchParams.get('target') || 'production'
          const buffer = await readRawBody(req, MAX_APK_UPLOAD_BYTES)
          const versionName = decodeHeaderValue(
            req.headers['x-release-version-name'],
          )
          const versionCode = Number(req.headers['x-release-version-code'])
          const channel =
            req.headers['x-release-channel'] === 'beta' ? 'beta' : 'stable'
          const setLatest = req.headers['x-release-set-latest'] !== '0'
          let notes = ''
          if (typeof req.headers['x-release-notes-base64'] === 'string') {
            notes = Buffer.from(
              req.headers['x-release-notes-base64'],
              'base64',
            ).toString('utf8')
          } else if (typeof req.headers['x-release-notes'] === 'string') {
            notes = decodeHeaderValue(req.headers['x-release-notes'])
          }
          const result = await core.uploadAppRelease({
            target,
            buffer,
            versionName,
            versionCode,
            channel,
            notes,
            setLatest,
          })
          return sendJson(res, 201, { ok: true, data: result })
        }

        const releaseLatestMatch = pathname.match(
          /^\/api\/app-releases\/([^/]+)\/set-latest$/,
        )
        if (method === 'POST' && releaseLatestMatch) {
          const releaseId = decodeURIComponent(releaseLatestMatch[1])
          const target = url.searchParams.get('target') || 'production'
          const result = await core.setLatestAppRelease({ target, releaseId })
          return sendJson(res, 200, { ok: true, data: result })
        }

        const releaseDownloadMatch = pathname.match(
          /^\/api\/app-releases\/([^/]+)\/download$/,
        )
        if (method === 'GET' && releaseDownloadMatch) {
          const releaseId = decodeURIComponent(releaseDownloadMatch[1])
          const target = url.searchParams.get('target') || 'production'
          const file = await core.downloadAppRelease({ target, releaseId })
          const headers = {
            'Content-Type': file.contentType,
            'Content-Disposition': file.contentDisposition,
            'Cache-Control': 'no-store',
            'Content-Length': String(file.buffer.length),
          }
          if (file.sha256) headers['X-Release-Sha256'] = file.sha256
          res.writeHead(200, headers)
          return res.end(file.buffer)
        }

        const releaseDeleteMatch = pathname.match(
          /^\/api\/app-releases\/([^/]+)$/,
        )
        if (method === 'DELETE' && releaseDeleteMatch) {
          const releaseId = decodeURIComponent(releaseDeleteMatch[1])
          const target = url.searchParams.get('target') || 'production'
          const result = await core.deleteAppRelease({ target, releaseId })
          return sendJson(res, 200, { ok: true, data: result })
        }

        return sendJson(res, 404, { ok: false, error: '接口不存在' })
      }

      // Serve single-page Web UI
      if (method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
        if (!existsSync(indexHtmlPath)) {
          res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
          return res.end('Manager UI missing')
        }
        const html = readFileSync(indexHtmlPath, 'utf8')
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache',
          'X-Content-Type-Options': 'nosniff',
        })
        return res.end(html)
      }

      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Not Found')
    } catch (error) {
      const status =
        typeof error?.status === 'number' && error.status >= 400
          ? error.status
          : 400
      return sendJson(res, status, {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      })
    }
  })

  if (enableScheduler) {
    core.startScheduler()
  }

  return {
    server,
    core,
    listen: (port, host = '0.0.0.0') =>
      new Promise((resolveListen, rejectListen) => {
        server.once('error', rejectListen)
        server.listen(port, host, () => resolveListen(server.address()))
      }),
    close: async () => {
      core.stopScheduler()
      await new Promise((resolveClose) => server.close(() => resolveClose()))
    },
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const host = process.env.HOST ?? '0.0.0.0'
  const port = Number(process.env.PORT ?? 4280)
  const app = createManagerServer()

  let shuttingDown = false
  const shutdown = (signal) => {
    if (shuttingDown) return
    shuttingDown = true
    console.info(JSON.stringify({ event: 'manager_shutdown', signal }))
    app
      .close()
      .then(() => process.exit(0))
      .catch((error) => {
        console.error(error)
        process.exit(1)
      })
  }
  process.on('SIGTERM', () => shutdown('SIGTERM'))
  process.on('SIGINT', () => shutdown('SIGINT'))

  await app.listen(port, host)
  console.log(`Karma Loop Manager V1: http://${host}:${port}`)
}
