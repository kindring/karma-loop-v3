/**
 * Realtime Sync Stream Client (KL-S01 Stage 1C)
 *
 * - Web: uses Cookie EventSource with native auto-reconnect explicitly disabled on error
 *   (es.close() -> single custom exponential backoff with ±25% jitter) so two reconnect
 *   mechanisms can never create duplicate connections.
 * - Native (Capacitor Android): uses fetch() streaming with Bearer Authorization,
 *   TextDecoder({ stream: true }) UTF-8 chunk assembly, and AbortController cancellation.
 * - Provides low-frequency Cursor fallback polling when SSE is unavailable and
 *   low-frequency consistency checks while connected.
 */

export interface SyncStreamConnectedEvent {
  revision: number
  syncEpoch?: number
}

export interface SyncStreamInvalidateEvent {
  revision: number
  changedDomains: string[]
}

export interface SyncStreamOptions {
  /** Base URL for native fetch transport (empty string for same-origin Web). */
  baseUrl?: string
  /** Bearer token for native Capacitor mode; omit for Web Cookie mode. */
  bearerToken?: string | null
  /** Last known revision sent as Last-Event-ID / sinceRevision on connect. */
  getLastRevision: () => number
  onConnected: (event: SyncStreamConnectedEvent) => void
  onSync: (event: SyncStreamInvalidateEvent) => void
  onAuthExpired?: () => void
  onCursorFallback?: () => void
  /** Backoff & timer tuning (overridable in tests). */
  baseReconnectMs?: number
  maxReconnectMs?: number
  fallbackPollMs?: number
  consistencyCheckMs?: number
  /** Injectable factories for unit tests. */
  createEventSource?: (url: string) => EventSource
  fetchImpl?: typeof fetch
  random?: () => number
}

export interface SyncStreamController {
  start(): void
  stop(): void
  isActive(): boolean
  getActiveConnectionCount(): number
}

export function parseSseBlock(
  rawBlock: string,
): { event: string; id: string | null; data: unknown } | null {
  const trimmed = rawBlock.trim()
  if (!trimmed || trimmed.startsWith(':')) return null
  let event = 'message'
  let id: string | null = null
  const dataLines: string[] = []
  for (const rawLine of rawBlock.split(/\r?\n/)) {
    if (rawLine.startsWith(':')) continue
    if (rawLine.startsWith('event:')) {
      event = rawLine.slice(6).trim()
    } else if (rawLine.startsWith('id:')) {
      id = rawLine.slice(3).trim()
    } else if (rawLine.startsWith('data:')) {
      dataLines.push(rawLine.slice(5).trimStart())
    }
  }
  if (dataLines.length === 0) return null
  const rawData = dataLines.join('\n')
  try {
    return { event, id, data: JSON.parse(rawData) }
  } catch {
    return { event, id, data: rawData }
  }
}

export function createSyncStream(options: SyncStreamOptions): SyncStreamController {
  const baseReconnectMs = options.baseReconnectMs ?? 1_000
  const maxReconnectMs = options.maxReconnectMs ?? 30_000
  const fallbackPollMs = options.fallbackPollMs ?? 30_000
  const consistencyCheckMs = options.consistencyCheckMs ?? 5 * 60_000
  const randomFn = options.random ?? Math.random
  const fetchFn = options.fetchImpl ?? globalThis.fetch

  let running = false
  let attempt = 0
  let activeEs: EventSource | null = null
  let activeAbort: AbortController | null = null
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null
  let fallbackTimer: ReturnType<typeof setInterval> | null = null
  let consistencyTimer: ReturnType<typeof setInterval> | null = null
  let connectionCount = 0

  function clearTimers() {
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
    if (fallbackTimer !== null) {
      clearInterval(fallbackTimer)
      fallbackTimer = null
    }
    if (consistencyTimer !== null) {
      clearInterval(consistencyTimer)
      consistencyTimer = null
    }
  }

  function closeTransport() {
    if (activeEs) {
      try {
        activeEs.onopen = null
        activeEs.onerror = null
        activeEs.close()
      } catch {
        // ignore
      }
      activeEs = null
      connectionCount = Math.max(0, connectionCount - 1)
    }
    if (activeAbort) {
      try {
        activeAbort.abort()
      } catch {
        // ignore
      }
      activeAbort = null
      connectionCount = Math.max(0, connectionCount - 1)
    }
  }

  function startConsistencyTimer() {
    if (fallbackTimer !== null) {
      clearInterval(fallbackTimer)
      fallbackTimer = null
    }
    if (consistencyTimer === null && options.onCursorFallback && consistencyCheckMs > 0) {
      consistencyTimer = setInterval(() => {
        if (running) options.onCursorFallback?.()
      }, consistencyCheckMs)
    }
  }

  function startFallbackTimer() {
    if (consistencyTimer !== null) {
      clearInterval(consistencyTimer)
      consistencyTimer = null
    }
    if (fallbackTimer === null && options.onCursorFallback && fallbackPollMs > 0) {
      fallbackTimer = setInterval(() => {
        if (running) options.onCursorFallback?.()
      }, fallbackPollMs)
    }
  }

  function handleParsedFrame(frame: { event: string; data: unknown } | null) {
    if (!running || !frame || !frame.data || typeof frame.data !== 'object') return
    const payload = frame.data as Record<string, unknown>
    if (frame.event === 'connected') {
      attempt = 0
      startConsistencyTimer()
      const rev = Number(payload.revision)
      const epoch =
        payload.syncEpoch !== undefined ? Number(payload.syncEpoch) : undefined
      if (Number.isSafeInteger(rev) && rev >= 0) {
        options.onConnected({
          revision: rev,
          ...(epoch !== undefined && Number.isSafeInteger(epoch)
            ? { syncEpoch: epoch }
            : {}),
        })
      }
      return
    }
    if (frame.event === 'sync') {
      const rev = Number(payload.revision)
      const domains = Array.isArray(payload.changedDomains)
        ? payload.changedDomains.filter((d): d is string => typeof d === 'string')
        : ['all']
      if (Number.isSafeInteger(rev) && rev >= 0) {
        options.onSync({ revision: rev, changedDomains: domains })
      }
    }
  }

  function scheduleReconnect() {
    if (!running) return
    if (reconnectTimer !== null) return
    startFallbackTimer()
    const exp = Math.min(maxReconnectMs, baseReconnectMs * Math.pow(2, attempt))
    attempt = Math.min(attempt + 1, 10)
    // ±25% jitter to avoid reconnect storms after server restart/hot-reload
    const jitterFactor = 0.75 + randomFn() * 0.5
    const delayMs = Math.max(50, Math.round(exp * jitterFactor))
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null
      if (running) connect()
    }, delayMs)
  }

  function buildUrl() {
    const base = (options.baseUrl ?? '').replace(/\/$/, '')
    const lastRev = options.getLastRevision()
    const qs =
      Number.isSafeInteger(lastRev) && lastRev >= 0
        ? `?sinceRevision=${encodeURIComponent(String(lastRev))}`
        : ''
    return `${base}/api/sync/events${qs}`
  }

  function connectWithEventSource() {
    const url = buildUrl()
    const esFactory =
      options.createEventSource ??
      ((targetUrl: string) =>
        new EventSource(targetUrl, { withCredentials: true }))
    const es = esFactory(url)
    activeEs = es
    connectionCount += 1

    const onConnectedEvent = (ev: MessageEvent) => {
      try {
        handleParsedFrame({ event: 'connected', data: JSON.parse(String(ev.data)) })
      } catch {
        // ignore malformed frame
      }
    }
    const onSyncEvent = (ev: MessageEvent) => {
      try {
        handleParsedFrame({ event: 'sync', data: JSON.parse(String(ev.data)) })
      } catch {
        // ignore malformed frame
      }
    }
    es.addEventListener('connected', onConnectedEvent as EventListener)
    es.addEventListener('sync', onSyncEvent as EventListener)

    es.onerror = () => {
      // Immediately disable native EventSource auto-reconnect so ONLY our backoff reconnects
      if (activeEs !== es) return
      closeTransport()
      scheduleReconnect()
    }
  }

  async function connectWithFetchStream() {
    const controller = new AbortController()
    activeAbort = controller
    connectionCount += 1
    const url = buildUrl()
    const headers: Record<string, string> = {
      Accept: 'text/event-stream',
    }
    if (options.bearerToken) {
      headers.Authorization = `Bearer ${options.bearerToken}`
    }
    const lastRev = options.getLastRevision()
    if (Number.isSafeInteger(lastRev) && lastRev >= 0) {
      headers['Last-Event-ID'] = String(lastRev)
    }

    try {
      const response = await fetchFn(url, {
        method: 'GET',
        headers,
        signal: controller.signal,
        cache: 'no-store',
      })
      if (!running || activeAbort !== controller) return
      if (response.status === 401) {
        closeTransport()
        running = false
        clearTimers()
        options.onAuthExpired?.()
        return
      }
      if (!response.ok || !response.body) {
        closeTransport()
        scheduleReconnect()
        return
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder('utf-8')
      let buffer = ''

      while (running && activeAbort === controller) {
        const { value, done } = await reader.read()
        if (done) break
        if (value) {
          buffer += decoder.decode(value, { stream: true })
          let boundaryIdx
          while ((boundaryIdx = buffer.indexOf('\n\n')) !== -1) {
            const rawBlock = buffer.slice(0, boundaryIdx)
            buffer = buffer.slice(boundaryIdx + 2)
            handleParsedFrame(parseSseBlock(rawBlock))
          }
        }
      }
      // Flush trailing bytes on clean close
      buffer += decoder.decode()
      if (buffer.trim()) {
        handleParsedFrame(parseSseBlock(buffer))
      }
      if (running && activeAbort === controller) {
        closeTransport()
        scheduleReconnect()
      }
    } catch {
      if (running && activeAbort === controller) {
        closeTransport()
        scheduleReconnect()
      }
    }
  }

  function connect() {
    if (!running) return
    // Guard against duplicate connections
    if (activeEs || activeAbort) return
    const useFetch =
      Boolean(options.bearerToken) ||
      typeof globalThis.EventSource !== 'function' && !options.createEventSource
    if (useFetch) {
      void connectWithFetchStream()
    } else {
      connectWithEventSource()
    }
  }

  return {
    start() {
      if (running) return
      running = true
      attempt = 0
      connect()
    },
    stop() {
      running = false
      clearTimers()
      closeTransport()
    },
    isActive() {
      return running
    },
    getActiveConnectionCount() {
      return connectionCount
    },
  }
}
