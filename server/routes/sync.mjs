import { createHash } from 'node:crypto'
import { ApiError, ErrorCode, ok } from '../api.mjs'
import { DEVICE_TOKEN_PREFIX } from '../device-service.mjs'
import { matchesIfNoneMatch } from '../http-cache.mjs'
import { DEFAULT_TIMEZONE } from '../../shared/habit-domain.mjs'

function readBearerToken(request) {
  const header = request?.headers?.authorization
  if (typeof header !== 'string') return null
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim())
  return match?.[1] ?? null
}

function readCookieToken(request) {
  const header = request?.headers?.cookie
  if (typeof header !== 'string') return null
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=')
    if (name === 'kl_session') return rest.join('=') || null
  }
  return null
}

function sha256Hex(value) {
  return createHash('sha256').update(String(value)).digest('hex')
}

export function registerSyncRoutes(
  app,
  { db, auth, devices, syncCursor, syncSse },
) {
  function resolveSyncPrincipal(request) {
    const bearer = readBearerToken(request)
    if (bearer && bearer.startsWith(DEVICE_TOKEN_PREFIX)) {
      const device = devices.requireDevice(request, 'device:read', 'read')
      const tokenRow = db
        .prepare('SELECT expires_at FROM device_tokens WHERE id = ?')
        .get(device.id)
      return {
        type: 'device',
        userId: device.userId,
        deviceId: device.id,
        defaultTimezone: device.timezone || DEFAULT_TIMEZONE,
        sessionTokenHash: null,
        expiresAt:
          typeof tokenRow?.expires_at === 'number' ? tokenRow.expires_at : null,
      }
    }

    const user = auth.sessionUser(request)
    if (!user) {
      throw new ApiError(401, ErrorCode.UNAUTHENTICATED, '请先登录')
    }
    const rawToken = bearer ?? readCookieToken(request)
    const tokenHash = rawToken ? sha256Hex(rawToken) : null
    let expiresAt = null
    if (tokenHash) {
      const sessRow = db
        .prepare('SELECT expires_at FROM sessions WHERE token_hash = ?')
        .get(tokenHash)
      if (typeof sessRow?.expires_at === 'number') {
        expiresAt = sessRow.expires_at
      }
    }
    return {
      type: 'user',
      userId: user.id,
      deviceId: null,
      defaultTimezone: DEFAULT_TIMEZONE,
      sessionTokenHash: tokenHash,
      expiresAt,
    }
  }

  app.get('/api/sync/cursor', (request, reply) => {
    const principal = resolveSyncPrincipal(request)
    const { etag, payload } = syncCursor.getCursor(principal.userId, {
      timezone: request.query?.timezone,
      defaultTimezone: principal.defaultTimezone,
      dayStartHour: request.query?.dayStartHour,
    })
    reply.header('Cache-Control', 'private, no-cache')
    reply.header('ETag', etag)
    if (matchesIfNoneMatch(request.headers['if-none-match'], etag)) {
      return reply.code(304).send()
    }
    return ok(reply, payload)
  })

  app.get('/api/sync/events', (request, reply) => {
    const principal = resolveSyncPrincipal(request)
    syncSse.handleSubscribe(request, reply, principal)
  })
}
