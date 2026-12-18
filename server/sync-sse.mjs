/**
 * SSE Notification Adapter (KL-S01 Stage 1B)
 *
 * Rules: SYNC-SSE-001, SYNC-SEC-001
 * - Pure invalidation channel: sends only { revision, changedDomains }.
 * - Account-isolated via Sync Bus userId buckets.
 * - Enforces per-account limit (default 10, FIFO eviction) and configurable global limit (default 150).
 * - Single shared 25s heartbeat timer across all connections (low overhead at high concurrency).
 * - 64 KiB slow-client backpressure protection (drops slow clients before heap/event-loop degrades).
 * - Terminates connections on token expiry, device revocation, user logout, or server onClose.
 */

import { ApiError, ErrorCode } from './api.mjs'

export const DEFAULT_SSE_MAX_PER_USER = 10
export const DEFAULT_SSE_MAX_GLOBAL = 150
export const DEFAULT_SSE_HEARTBEAT_MS = 25_000
export const DEFAULT_SSE_MAX_BUFFER_BYTES = 64 * 1024

export function createSyncSseAdapter({
  db,
  syncBus,
  now = () => Date.now(),
  maxPerUser = Number(process.env.KARMA_SSE_MAX_PER_USER) ||
    DEFAULT_SSE_MAX_PER_USER,
  maxGlobal = Number(process.env.KARMA_SSE_MAX_GLOBAL) ||
    DEFAULT_SSE_MAX_GLOBAL,
  heartbeatMs = Number(process.env.KARMA_SSE_HEARTBEAT_MS) ||
    DEFAULT_SSE_HEARTBEAT_MS,
  maxBufferBytes = Number(process.env.KARMA_SSE_MAX_BUFFER_BYTES) ||
    DEFAULT_SSE_MAX_BUFFER_BYTES,
  allowedOrigins = new Set(),
} = {}) {
  const effectiveMaxPerUser =
    Number.isSafeInteger(maxPerUser) && maxPerUser >= 1
      ? maxPerUser
      : DEFAULT_SSE_MAX_PER_USER
  const effectiveMaxGlobal =
    Number.isSafeInteger(maxGlobal) && maxGlobal >= 1
      ? maxGlobal
      : DEFAULT_SSE_MAX_GLOBAL
  const effectiveHeartbeatMs =
    Number.isSafeInteger(heartbeatMs) && heartbeatMs >= 100
      ? heartbeatMs
      : DEFAULT_SSE_HEARTBEAT_MS
  const effectiveMaxBufferBytes =
    Number.isSafeInteger(maxBufferBytes) && maxBufferBytes >= 1024
      ? maxBufferBytes
      : DEFAULT_SSE_MAX_BUFFER_BYTES

  const selectRevisionStmt = db.prepare(
    'SELECT revision, sync_epoch FROM account_data WHERE user_id = ?',
  )

  /** @type {Set<object>} */
  const allConnections = new Set()
  /** @type {Map<string, Set<object>>} */
  const userConnections = new Map()

  let closed = false
  let totalAccepted = 0
  let totalRejectedGlobalLimit = 0
  let totalEvictedPerUser = 0
  let totalDroppedSlowClient = 0
  let totalDisconnectedAuth = 0
  let totalEventsSent = 0

  function cleanupConnection(conn) {
    if (conn.cleaned) return
    conn.cleaned = true
    try {
      conn.unsubscribe?.()
    } catch {
      // ignore
    }
    allConnections.delete(conn)
    const bucket = userConnections.get(conn.userId)
    if (bucket) {
      bucket.delete(conn)
      if (bucket.size === 0) {
        userConnections.delete(conn.userId)
      }
    }
    try {
      if (!conn.raw.destroyed && !conn.raw.writableEnded) {
        conn.raw.end()
      }
    } catch {
      // ignore
    }
  }

  function safeWriteFrame(conn, frame) {
    if (conn.cleaned) return false
    const raw = conn.raw
    if (raw.destroyed || raw.writableEnded) {
      cleanupConnection(conn)
      return false
    }
    if ((raw.writableLength ?? 0) + Buffer.byteLength(frame) > effectiveMaxBufferBytes) {
      totalDroppedSlowClient += 1
      try {
        raw.destroy()
      } catch {
        // ignore
      }
      cleanupConnection(conn)
      return false
    }
    try {
      const ok = raw.write(frame)
      if (!ok && (raw.writableLength ?? 0) > effectiveMaxBufferBytes) {
        totalDroppedSlowClient += 1
        try {
          raw.destroy()
        } catch {
          // ignore
        }
        cleanupConnection(conn)
        return false
      }
      return true
    } catch {
      cleanupConnection(conn)
      return false
    }
  }

  function sendSyncEvent(conn, event) {
    const payload = JSON.stringify({
      revision: event.revision,
      changedDomains: event.changedDomains,
    })
    const frame = `id: ${event.revision}\nevent: sync\ndata: ${payload}\n\n`
    if (safeWriteFrame(conn, frame)) {
      totalEventsSent += 1
    }
  }

  // Single shared heartbeat & token-expiry sweep timer
  const heartbeatTimer = setInterval(() => {
    if (closed || allConnections.size === 0) return
    const nowMs = now()
    for (const conn of [...allConnections]) {
      if (conn.expiresAt !== null && nowMs >= conn.expiresAt) {
        totalDisconnectedAuth += 1
        cleanupConnection(conn)
        continue
      }
      safeWriteFrame(conn, ': ping\n\n')
    }
  }, effectiveHeartbeatMs)
  if (typeof heartbeatTimer.unref === 'function') {
    heartbeatTimer.unref()
  }

  function handleSubscribe(request, reply, principal) {
    if (closed) {
      reply.header('Retry-After', '2')
      throw new ApiError(503, ErrorCode.INTERNAL_ERROR, '服务正在重启，请稍后重连')
    }

    const userId = principal.userId
    let bucket = userConnections.get(userId)

    // Enforce global limit (allow if this user will evict one of their own connections)
    const willEvictOwn = bucket && bucket.size >= effectiveMaxPerUser
    if (!willEvictOwn && allConnections.size >= effectiveMaxGlobal) {
      totalRejectedGlobalLimit += 1
      reply.header('Retry-After', '5')
      throw new ApiError(
        503,
        ErrorCode.INTERNAL_ERROR,
        '同步通知通道繁忙，请稍后重试',
      )
    }

    // Evict oldest connection for this user if at per-user limit
    if (willEvictOwn) {
      const oldest = bucket.values().next().value
      if (oldest) {
        totalEvictedPerUser += 1
        cleanupConnection(oldest)
      }
      bucket = userConnections.get(userId)
    }

    const rawSince =
      request.headers['last-event-id'] ?? request.query?.sinceRevision
    const parsedSince =
      rawSince !== undefined && rawSince !== null && rawSince !== ''
        ? Number(rawSince)
        : null

    // Step 1: Prepare headers & hijack reply
    const headers = {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    }
    const origin = request.headers.origin
    if (typeof origin === 'string' && allowedOrigins.has(origin)) {
      headers['Access-Control-Allow-Origin'] = origin
      headers['Vary'] = 'Origin'
    }

    reply.hijack()
    const raw = reply.raw
    raw.writeHead(200, headers)
    if (typeof raw.flushHeaders === 'function') {
      raw.flushHeaders()
    }

    // Step 2: Subscribe to Sync Bus BEFORE reading current revision to eliminate initial race
    const bufferedEvents = []
    let initialized = false

    const conn = {
      userId,
      principalType: principal.type,
      deviceId: principal.deviceId ?? null,
      sessionTokenHash: principal.sessionTokenHash ?? null,
      expiresAt: principal.expiresAt ?? null,
      raw,
      cleaned: false,
      unsubscribe: null,
    }

    conn.unsubscribe = syncBus.subscribe(userId, (event) => {
      if (!initialized) {
        bufferedEvents.push(event)
        return
      }
      sendSyncEvent(conn, event)
    })

    if (!bucket) {
      bucket = new Set()
      userConnections.set(userId, bucket)
    }
    bucket.add(conn)
    allConnections.add(conn)
    totalAccepted += 1

    const onDisconnect = () => cleanupConnection(conn)
    request.raw.on('close', onDisconnect)
    request.raw.on('aborted', onDisconnect)
    request.raw.on('error', onDisconnect)
    raw.on('close', onDisconnect)
    raw.on('error', onDisconnect)

    // Step 3: Read current revision & syncEpoch after subscribing and flush connected + any missed/raced events
    const revRow = selectRevisionStmt.get(userId)
    const currentRevision = Number(revRow?.revision ?? 0)
    const currentSyncEpoch = Number(revRow?.sync_epoch ?? 1)
    safeWriteFrame(
      conn,
      `event: connected\ndata: ${JSON.stringify({ revision: currentRevision, syncEpoch: currentSyncEpoch })}\n\n`,
    )

    if (
      parsedSince !== null &&
      Number.isSafeInteger(parsedSince) &&
      parsedSince >= 0 &&
      currentRevision > parsedSince
    ) {
      sendSyncEvent(conn, {
        revision: currentRevision,
        changedDomains: ['all'],
      })
    }

    initialized = true
    for (const evt of bufferedEvents) {
      if (evt.revision > currentRevision) {
        sendSyncEvent(conn, evt)
      }
    }
    bufferedEvents.length = 0
  }

  function disconnectDevice(deviceId) {
    if (!deviceId) return 0
    let count = 0
    for (const conn of [...allConnections]) {
      if (conn.deviceId === deviceId) {
        totalDisconnectedAuth += 1
        cleanupConnection(conn)
        count += 1
      }
    }
    return count
  }

  function disconnectSession(sessionTokenHash) {
    if (!sessionTokenHash) return 0
    let count = 0
    for (const conn of [...allConnections]) {
      if (conn.sessionTokenHash === sessionTokenHash) {
        totalDisconnectedAuth += 1
        cleanupConnection(conn)
        count += 1
      }
    }
    return count
  }

  function disconnectUser(userId) {
    if (!userId) return 0
    const bucket = userConnections.get(userId)
    if (!bucket) return 0
    let count = 0
    for (const conn of [...bucket]) {
      totalDisconnectedAuth += 1
      cleanupConnection(conn)
      count += 1
    }
    return count
  }

  function closeAll() {
    closed = true
    clearInterval(heartbeatTimer)
    for (const conn of [...allConnections]) {
      cleanupConnection(conn)
    }
    allConnections.clear()
    userConnections.clear()
  }

  function stats() {
    return {
      activeConnections: allConnections.size,
      activeUsers: userConnections.size,
      maxPerUser: effectiveMaxPerUser,
      maxGlobal: effectiveMaxGlobal,
      heartbeatMs: effectiveHeartbeatMs,
      maxBufferBytes: effectiveMaxBufferBytes,
      totalAccepted,
      totalRejectedGlobalLimit,
      totalEvictedPerUser,
      totalDroppedSlowClient,
      totalDisconnectedAuth,
      totalEventsSent,
    }
  }

  return {
    handleSubscribe,
    disconnectDevice,
    disconnectSession,
    disconnectUser,
    closeAll,
    stats,
  }
}
