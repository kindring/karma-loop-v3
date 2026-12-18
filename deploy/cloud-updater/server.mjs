import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { createCloudUpdaterCore, tokenEquals } from './updater-core.mjs'

const MAX_FAILS = 5
const LOCKOUT_MS = 15 * 60 * 1000

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  res.end(JSON.stringify(payload))
}

async function readJsonBody(req, maxBytes = 64 * 1024) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > maxBytes) {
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

export function createCloudUpdaterServer({
  updaterToken = process.env.KARMA_UPDATER_TOKEN ?? '',
  composeDir = process.env.KARMA_COMPOSE_DIR ?? '/srv/karma-loop',
  keepImages = Number(process.env.UPDATER_KEEP_IMAGES ?? 3),
  coreOptions = {},
} = {}) {
  const cleanToken = String(updaterToken ?? '').trim()
  if (cleanToken.length < 32) {
    throw new Error('KARMA_UPDATER_TOKEN 必须至少 32 个字符')
  }

  const core = createCloudUpdaterCore({
    composeDir,
    keepImages,
    ...coreOptions,
  })
  const authFailures = new Map()

  function clientKey(req) {
    const fwd = req.headers['x-real-ip'] || req.headers['x-forwarded-for']
    if (typeof fwd === 'string' && fwd.trim()) {
      return fwd.split(',')[0].trim()
    }
    return req.socket?.remoteAddress || 'unknown'
  }

  function checkAuth(req) {
    const key = clientKey(req)
    const fail = authFailures.get(key)
    if (fail && fail.lockedUntil > Date.now()) {
      throw Object.assign(new Error('鉴权失败次数过多，请 15 分钟后再试'), {
        status: 429,
      })
    }
    const header = String(req.headers.authorization ?? '')
    const match = header.match(/^Bearer\s+(.+)$/i)
    const provided = match ? match[1].trim() : ''
    if (!tokenEquals(provided, cleanToken)) {
      const nextCount = (fail?.count ?? 0) + 1
      authFailures.set(key, {
        count: nextCount,
        lockedUntil: nextCount >= MAX_FAILS ? Date.now() + LOCKOUT_MS : 0,
      })
      throw Object.assign(new Error('未授权：Updater 令牌无效'), { status: 401 })
    }
    authFailures.delete(key)
  }

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      const pathname = url.pathname.replace(/^\/_updater(?=\/|$)/, '') || '/'
      const method = (req.method ?? 'GET').toUpperCase()

      if (method === 'GET' && pathname === '/health') {
        return sendJson(res, 200, { ok: true, service: 'karma-loop-updater' })
      }

      checkAuth(req)

      if (method === 'GET' && pathname === '/status') {
        const data = await core.getStatus()
        return sendJson(res, 200, { ok: true, data })
      }

      if (method === 'POST' && pathname === '/deploy') {
        const version = decodeURIComponent(
          String(req.headers['x-image-version'] ?? '').trim(),
        )
        const expectedSha256 = String(req.headers['x-image-sha256'] ?? '').trim()
        const data = await core.deployStream({
          version,
          expectedSha256,
          readableStream: req,
        })
        return sendJson(res, 200, { ok: true, data })
      }

      if (method === 'POST' && pathname === '/switch') {
        const body = await readJsonBody(req)
        const data = await core.switchVersion(body.version)
        return sendJson(res, 200, { ok: true, data })
      }

      if (method === 'POST' && pathname === '/prune') {
        const body = await readJsonBody(req)
        const data = await core.pruneImages({
          keepCount: body.keepCount ?? keepImages,
        })
        return sendJson(res, 200, { ok: true, data })
      }

      return sendJson(res, 404, { ok: false, error: '接口不存在' })
    } catch (err) {
      const status =
        typeof err?.status === 'number' && err.status >= 400 ? err.status : 500
      return sendJson(res, status, {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      })
    }
  })

  return {
    server,
    core,
    listen: (port = 4290, host = '127.0.0.1') =>
      new Promise((resolveListen, rejectListen) => {
        server.once('error', rejectListen)
        server.listen(port, host, () => resolveListen(server.address()))
      }),
    close: () => new Promise((resolveClose) => server.close(() => resolveClose())),
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const port = Number(process.env.UPDATER_PORT ?? 4290)
  const host = process.env.UPDATER_HOST ?? '127.0.0.1'
  const app = createCloudUpdaterServer()
  await app.listen(port, host)
  console.log(`Karma Loop Cloud Updater listening on http://${host}:${port}`)
}
