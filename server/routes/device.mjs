import { ok } from '../api.mjs'
import { matchesIfNoneMatch } from '../http-cache.mjs'

export function registerDeviceRoutes(app, { accounts, devices }) {
  // User-authenticated pairing & binding management (Device Tokens rejected by accounts.requireUser)
  app.post('/api/device/pair/code', (request, reply) => {
    const user = accounts.requireUser(request)
    return ok(reply, devices.issuePairCode(user.id, request.body ?? {}), 201)
  })

  app.get('/api/device/bindings', (request, reply) => {
    const user = accounts.requireUser(request)
    reply.header('Cache-Control', 'private, no-store')
    return ok(reply, devices.listBindings(user.id))
  })

  app.delete('/api/device/bindings/:deviceId', (request, reply) => {
    const user = accounts.requireUser(request)
    return ok(reply, devices.revokeBinding(user.id, request.params.deviceId))
  })

  // Public pair claim endpoint (strictly LAN-only by default + IP rate-limited, single-use code)
  app.post('/api/device/pair/claim', (request, reply) => {
    const clientIp = request.raw.socket.remoteAddress ?? 'unknown'
    reply.header('Cache-Control', 'no-store')
    return ok(reply, devices.claimPairCode(request.body ?? {}, clientIp, request), 201)
  })

  // Device-authenticated minimal endpoints
  app.get('/api/device/today', (request, reply) => {
    const device = devices.requireDevice(request, 'device:read', 'read')
    const { etag, payload } = devices.getToday(device, request.query ?? {})
    reply.header('Cache-Control', 'private, no-cache')
    reply.header('ETag', etag)
    if (matchesIfNoneMatch(request.headers['if-none-match'], etag)) {
      return reply.code(304).send()
    }
    return ok(reply, payload)
  })

  app.post('/api/device/checkins', (request, reply) => {
    const device = devices.requireDevice(request, 'device:checkin', 'write')
    reply.header('Cache-Control', 'private, no-store')
    const { statusCode, payload } = devices.createCheckIn(
      device,
      request.body ?? {},
    )
    return ok(reply, payload, statusCode)
  })

  app.delete('/api/device/checkins/:id', (request, reply) => {
    const device = devices.requireDevice(request, 'device:checkin', 'write')
    reply.header('Cache-Control', 'private, no-store')
    const clientMutationId =
      request.query?.clientMutationId ??
      request.headers['idempotency-key'] ??
      null
    const { statusCode, payload } = devices.deleteCheckIn(device, {
      checkInId: request.params.id,
      clientMutationId,
      timezone: request.query?.timezone,
    })
    return ok(reply, payload, statusCode)
  })

  app.post('/api/device/sync/batch', (request, reply) => {
    const device = devices.requireDevice(request, 'device:checkin', 'write')
    reply.header('Cache-Control', 'private, no-store')
    return ok(reply, devices.syncBatch(device, request.body ?? {}))
  })
}
