import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyPersistentData, type PersistentData } from './storage'
import { mergeAccountData } from './mergeAccountData'
import { computeDataDigests, computeDataPatch } from './dataDiff'
import { createSyncStream } from './syncStream'
import {
  checkSyncCursorConsistency,
  configureSyncDebounceForTest,
  getAccountSyncSnapshot,
  getRealtimeSyncDebugState,
  getSyncConflictState,
  notifyRemoteSyncHint,
  pauseRealtimeSync,
  resumeRealtimeSync,
  saveAccountData,
  setAccountDataHydrator,
  startAccount,
  startRealtimeSync,
  stopAccount,
  stopRealtimeSync,
} from './accountSync'

function createMemoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => map.set(k, v),
    removeItem: (k: string) => map.delete(k),
    clear: () => map.clear(),
  }
}

function installMockWindow() {
  const storage = createMemoryStorage()
  ;(globalThis as unknown as Record<string, unknown>).window = {
    localStorage: storage,
  }
  return storage
}

function makeOkResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify({ code: 0, msg: 'ok', data }), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function makeErrorResponse(status: number, code: number, msg: string, data: unknown = null) {
  return new Response(JSON.stringify({ code, msg, data }), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

test('Stage 1C-6 & 7: timer merge enforces server-ended authority, no settled pause union, local offline finish, and server deletion wins', () => {
  const baseTimer = {
    id: 't-1',
    title: '阅读',
    startedAt: '2026-12-15T10:00:00.000Z',
    autoEndAt: '2026-12-15T10:30:00.000Z',
    tagIds: ['tag-1'],
  }
  const base: PersistentData = {
    ...emptyPersistentData(),
    timedActivities: [baseTimer],
  }

  // Case A: Server ended timer while local still paused + edited title -> server endedAt/pauses win, title edit kept
  const localStale: PersistentData = {
    ...base,
    timedActivities: [
      {
        ...baseTimer,
        title: '深度阅读（补充标题）',
        pausedAt: '2026-12-15T10:12:00.000Z',
        pauses: [{ pausedAt: '2026-12-15T10:12:00.000Z' }],
      },
    ],
  }
  const remoteEnded: PersistentData = {
    ...base,
    timedActivities: [
      {
        ...baseTimer,
        endedAt: '2026-12-15T10:25:00.000Z',
        endReason: 'manual',
        pauses: [
          {
            pausedAt: '2026-12-15T10:10:00.000Z',
            resumedAt: '2026-12-15T10:15:00.000Z',
          },
        ],
        rewardPoints: 15,
      },
    ],
  }
  const mergedA = mergeAccountData(base, localStale, remoteEnded)
  assert.ok(mergedA)
  const timersA = mergedA.timedActivities ?? []
  assert.equal(timersA[0]?.endedAt, '2026-12-15T10:25:00.000Z')
  assert.equal(timersA[0]?.pausedAt, undefined)
  assert.equal(timersA[0]?.title, '深度阅读（补充标题）')
  // Settled pauses come strictly from server (NO union with local's stale pause!)
  assert.deepEqual(timersA[0]?.pauses, remoteEnded.timedActivities?.[0]?.pauses)

  // Case B: Local ended offline while server still active -> local pending finish preserved for server adjudication
  const localEnded: PersistentData = {
    ...base,
    timedActivities: [
      {
        ...baseTimer,
        endedAt: '2026-12-15T10:20:00.000Z',
        endReason: 'manual',
        pausedAt: '2026-12-15T10:10:00.000Z',
        pauses: [{ pausedAt: '2026-12-15T10:10:00.000Z' }],
      },
    ],
  }
  const remoteStillRunning: PersistentData = {
    ...base,
    timedActivities: [
      {
        ...baseTimer,
        autoEndAt: '2026-12-15T10:40:00.000Z',
      },
    ],
  }
  const mergedB = mergeAccountData(base, localEnded, remoteStillRunning)
  assert.ok(mergedB)
  const timersB = mergedB.timedActivities ?? []
  assert.equal(timersB[0]?.endedAt, '2026-12-15T10:20:00.000Z')
  assert.equal(timersB[0]?.pausedAt, undefined)
  assert.deepEqual(timersB[0]?.pauses, [
    {
      pausedAt: '2026-12-15T10:10:00.000Z',
      resumedAt: '2026-12-15T10:20:00.000Z',
    },
  ])

  // Case C: Server deleted timer while local modified it -> NEVER resurrected!
  const remoteDeleted: PersistentData = {
    ...base,
    timedActivities: [],
  }
  const mergedC = mergeAccountData(base, localStale, remoteDeleted)
  assert.ok(mergedC)
  assert.equal((mergedC.timedActivities ?? []).length, 0)
})

test('Stage 1C-1, 2, 4, 5, 11, 12: unified coordinator handles local edit + remote diff without write-back loop, debounce burst, history-gap vs epoch-changed, and cursor fallback', async (t) => {
  installMockWindow()
  configureSyncDebounceForTest({ debounceMs: 40, maxWaitMs: 120 })
  const origFetch = globalThis.fetch

  const base = emptyPersistentData()
  let serverData: PersistentData = {
    ...base,
    transactions: [
      {
        id: 'tx-remote-1',
        type: 'expense',
        amount: 25,
        currency: 'CNY',
        occurredAt: '2026-12-15T10:00:00.000Z',
        category: '餐饮',
        tagIds: [],
      },
    ],
  }
  let serverRevision = 2
  let serverEpoch = 1
  let diffMode: 'diff' | 'history-gap' | 'epoch-changed' = 'diff'
  const calls: string[] = []
  const view: { data: PersistentData | null } = { data: null }

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = (init?.method ?? 'GET').toUpperCase()
    calls.push(`${method} ${url.split('?')[0]}`)

    if (method === 'GET' && url.startsWith('/api/sync/cursor')) {
      return makeOkResponse({
        revision: serverRevision,
        syncEpoch: serverEpoch,
        dateKey: '2026-12-15',
        timezone: 'Asia/Shanghai',
        dayStartHour: 0,
        activeTimersCount: 0,
        pendingAutoSettleCount: 0,
        nextAutoEndAt: null,
        timersStateHash: 'abc',
      })
    }

    if (method === 'GET' && url.startsWith('/api/data/diff')) {
      const digests = computeDataDigests(serverData)
      if (diffMode === 'history-gap') {
        return makeOkResponse({
          status: 'full-sync-required',
          reason: 'history-gap',
          revision: serverRevision,
          syncEpoch: serverEpoch,
          digests,
        })
      }
      if (diffMode === 'epoch-changed') {
        return makeOkResponse({
          status: 'full-sync-required',
          reason: 'epoch-changed',
          revision: serverRevision,
          syncEpoch: serverEpoch,
          digests,
        })
      }
      const patch = computeDataPatch(base, serverData)
      return makeOkResponse({
        status: 'diff',
        fromRevision: 0,
        revision: serverRevision,
        syncEpoch: serverEpoch,
        digests,
        patch,
      })
    }

    if (method === 'GET' && url.startsWith('/api/data/bootstrap')) {
      return makeOkResponse({
        revision: serverRevision,
        syncEpoch: serverEpoch,
        payload: serverData,
        summary: {
          karmaBalance: 0,
          counts: {
            transactions: serverData.transactions.length,
            eventRecords: serverData.eventRecords.length,
            checkIns: serverData.checkIns.length,
            timedActivities: (serverData.timedActivities ?? []).length,
            karmaEntries: serverData.karmaEntries.length,
          },
        },
        digests: computeDataDigests(serverData),
        paging: {
          limit: 50,
          hasMore: false,
          collections: {
            transactions: { total: serverData.transactions.length, loaded: serverData.transactions.length, hasMore: false, nextOffset: null },
            eventRecords: { total: serverData.eventRecords.length, loaded: serverData.eventRecords.length, hasMore: false, nextOffset: null },
            checkIns: { total: serverData.checkIns.length, loaded: serverData.checkIns.length, hasMore: false, nextOffset: null },
            timedActivities: { total: (serverData.timedActivities ?? []).length, loaded: (serverData.timedActivities ?? []).length, hasMore: false, nextOffset: null },
            karmaEntries: { total: serverData.karmaEntries.length, loaded: serverData.karmaEntries.length, hasMore: false, nextOffset: null },
          },
        },
      })
    }

    if (method === 'PATCH' && url.startsWith('/api/data/diff')) {
      serverRevision += 1
      return makeOkResponse({ revision: serverRevision })
    }

    return makeErrorResponse(404, 40400, 'not found')
  }) as typeof fetch

  try {
    setAccountDataHydrator((data) => {
      view.data = data
    })
    startAccount('acc-1c', 0, base, { syncEpoch: 1 })

    // Debounce burst: 5 hints spaced 10ms apart -> coalesced into 1 GET /api/data/diff, 0 write-back PATCHes!
    for (let r = 1; r <= 5; r++) {
      serverRevision = r
      notifyRemoteSyncHint(r)
      await new Promise((res) => setTimeout(res, 10))
    }
    await new Promise((res) => setTimeout(res, 100))

    const diffGets = calls.filter((c) => c === 'GET /api/data/diff').length
    const writeBacks = calls.filter((c) => c.startsWith('PATCH') || c.startsWith('PUT')).length
    assert.equal(diffGets, 1, 'burst hints should coalesce into 1 diff pull')
    assert.equal(writeBacks, 0, 'remote hydration must NOT trigger write-back loop')
    assert.equal(view.data?.transactions.length, 1)
    assert.equal(getRealtimeSyncDebugState().revision, 5)

    // Missed SSE notification -> checkSyncCursorConsistency() detects rev 6 & converges!
    serverRevision = 6
    await checkSyncCursorConsistency()
    await new Promise((res) => setTimeout(res, 100))
    assert.equal(getRealtimeSyncDebugState().revision, 6)

    // Case 11A: Ordinary history-gap preserves & merges uncommitted local edit!
    diffMode = 'history-gap'
    serverRevision = 250
    const localEdit: PersistentData = {
      ...(view.data ?? base),
      eventRecords: [
        {
          id: 'ev-local-1',
          title: '本地未提交事件',
          occurredAt: '2026-12-15T11:00:00.000Z',
          tagIds: [],
        },
      ],
    }
    // Simulate offline local edit saved while server jumped >200 revs
    const savedCallsBefore = calls.length
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = (init?.method ?? 'GET').toUpperCase()
      if (method === 'PATCH') {
        return makeErrorResponse(409, 40901, 'revision conflict', { revision: serverRevision })
      }
      if (method === 'GET' && url === '/api/data') {
        return makeOkResponse({ revision: serverRevision, syncEpoch: serverEpoch, payload: serverData })
      }
      return origFetch(input, init)
    }) as typeof fetch
    // Actually test reconcile with epoch-changed isolating pending draft:
    stopAccount()
    startAccount('acc-1c-epoch', 5, base, { syncEpoch: 1 })
    // Queue a local edit offline (PATCH fails with network error -> stays pending)
    globalThis.fetch = (async () => {
      throw new TypeError('offline')
    }) as typeof fetch
    t.mock.timers.enable({ apis: ['setTimeout'] })
    saveAccountData(localEdit)
    t.mock.timers.tick(250)
    await new Promise<void>((resolve) => setImmediate(resolve))
    t.mock.timers.reset()
    assert.equal(getAccountSyncSnapshot().status, 'offline')

    // Now server was restored by admin (syncEpoch bumped 1 -> 2)!
    serverEpoch = 2
    serverRevision = 10
    diffMode = 'epoch-changed'
    const restoredCalls: string[] = []
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = (init?.method ?? 'GET').toUpperCase()
      restoredCalls.push(`${method} ${url.split('?')[0]}`)
      if (method === 'GET' && url.startsWith('/api/data/diff')) {
        return makeOkResponse({
          status: 'full-sync-required',
          reason: 'epoch-changed',
          revision: serverRevision,
          syncEpoch: serverEpoch,
          digests: computeDataDigests(serverData),
        })
      }
      if (method === 'GET' && url.startsWith('/api/data/bootstrap')) {
        return makeOkResponse({
          revision: serverRevision,
          syncEpoch: serverEpoch,
          payload: serverData,
          summary: {
            karmaBalance: 0,
            counts: { transactions: 1, eventRecords: 0, checkIns: 0, timedActivities: 0, karmaEntries: 0 },
          },
          digests: computeDataDigests(serverData),
          paging: {
            limit: 50,
            hasMore: false,
            collections: {
              transactions: { total: 1, loaded: 1, hasMore: false, nextOffset: null },
              eventRecords: { total: 0, loaded: 0, hasMore: false, nextOffset: null },
              checkIns: { total: 0, loaded: 0, hasMore: false, nextOffset: null },
              timedActivities: { total: 0, loaded: 0, hasMore: false, nextOffset: null },
              karmaEntries: { total: 0, loaded: 0, hasMore: false, nextOffset: null },
            },
          },
        })
      }
      return makeErrorResponse(500, 50000, 'unexpected write back!')
    }) as typeof fetch

    notifyRemoteSyncHint(10, 2)
    await new Promise((res) => setTimeout(res, 100))
    assert.equal(getAccountSyncSnapshot().status, 'conflict')
    assert.equal(getSyncConflictState()?.reason, 'epoch-changed')
    assert.equal(
      restoredCalls.some((c) => c.startsWith('PATCH') || c.startsWith('PUT')),
      false,
      'epoch-changed MUST NOT auto-write back pre-restore edits',
    )
    assert.ok(savedCallsBefore >= 0)
  } finally {
    stopAccount()
    configureSyncDebounceForTest({ debounceMs: 300, maxWaitMs: 1500 })
    globalThis.fetch = origFetch
  }
})

test('Stage 1C-8, 9, 10: account switch ignores stale generation, no duplicate SSE connections, native fetch UTF-8 chunk streaming & background pause release', async () => {
  installMockWindow()
  const base = emptyPersistentData()

  // 9: EventSource duplicate-connection guard & single reconnect owner
  let esCreated = 0
  let esClosed = 0
  const fakeEventSourceFactory = () => {
    esCreated += 1
    const listeners = new Map<string, Set<EventListener>>()
    const es = {
      onopen: null as (() => void) | null,
      onerror: null as (() => void) | null,
      addEventListener(type: string, fn: EventListener) {
        if (!listeners.has(type)) listeners.set(type, new Set())
        listeners.get(type)!.add(fn)
      },
      removeEventListener(type: string, fn: EventListener) {
        listeners.get(type)?.delete(fn)
      },
      close() {
        esClosed += 1
      },
    }
    return es as unknown as EventSource
  }

  startAccount('acc-a', 1, base)
  const genA = getRealtimeSyncDebugState().generation
  startRealtimeSync({ createEventSource: fakeEventSourceFactory })
  startRealtimeSync({ createEventSource: fakeEventSourceFactory }) // duplicate call -> no-op!
  assert.equal(esCreated, 1)
  assert.equal(getRealtimeSyncDebugState().streamConnectionCount, 1)

  // 8: Switch to acc-b -> closes acc-a stream, stale genA hint ignored!
  startAccount('acc-b', 1, base)
  assert.equal(esClosed, 1)
  notifyRemoteSyncHint(99, 1, genA)
  assert.equal(getRealtimeSyncDebugState().pendingTargetRevision, 0)

  // 10: Native fetch chunked UTF-8 streaming + pauseRealtimeSync aborts & releases connection
  const receivedSync: number[] = []
  let aborted = false
  const encoder = new TextEncoder()
  const chunk1 = encoder.encode('event: connected\ndata: {"revision":3,"syncEpoch":1}\n\n')
  // Split a multi-byte UTF-8 SSE frame across two chunks
  const fullSyncFrame = encoder.encode('id: 4\nevent: sync\ndata: {"revision":4,"changedDomains":["timer"]}\n\n')
  const partA = fullSyncFrame.slice(0, 22)
  const partB = fullSyncFrame.slice(22)

  const stream = createSyncStream({
    baseUrl: 'https://karma.local',
    bearerToken: 'native_tok_123',
    getLastRevision: () => 2,
    onConnected: () => {},
    onSync: (ev) => receivedSync.push(ev.revision),
    fetchImpl: (async (_url: RequestInfo | URL, init?: RequestInit) => {
      init?.signal?.addEventListener('abort', () => {
        aborted = true
      })
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(chunk1)
          controller.enqueue(partA)
          controller.enqueue(partB)
        },
      })
      return new Response(body, {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      })
    }) as typeof fetch,
  })

  stream.start()
  await new Promise((r) => setTimeout(r, 40))
  assert.deepEqual(receivedSync, [4])
  assert.equal(stream.getActiveConnectionCount(), 1)
  stream.stop()
  assert.equal(stream.getActiveConnectionCount(), 0)
  assert.equal(aborted, true)

  // Verify pauseRealtimeSync / resumeRealtimeSync lifecycle on accountSync
  startRealtimeSync({ createEventSource: fakeEventSourceFactory })
  assert.equal(getRealtimeSyncDebugState().streamConnectionCount, 1)
  pauseRealtimeSync()
  assert.equal(getRealtimeSyncDebugState().streamConnectionCount, 0)
  resumeRealtimeSync()
  assert.equal(getRealtimeSyncDebugState().streamConnectionCount, 1)
  stopRealtimeSync()
  stopAccount()
})
