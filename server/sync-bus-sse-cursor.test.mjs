import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createAppServer } from './index.mjs'
import {
  emptyData,
  getData,
  listActiveTimerTombstoneIds,
  recordTimerTombstones,
  updateData,
} from './db.mjs'
import { computeDataPatch } from './data-diff.mjs'

async function createTestEnv(extra = {}) {
  const root = mkdtempSync(join(tmpdir(), 'karma-sync-1b-'))
  const dbPath = join(root, 'data', 'karma.sqlite')
  const codes = new Map()
  const server = await createAppServer({
    dbPath,
    backupDir: join(root, 'backups'),
    releasesDir: join(root, 'releases'),
    programReleasesDir: join(root, 'program-releases'),
    backupIntervalMs: 0,
    logVerificationCode: (email, code) => codes.set(email, code),
    ...extra,
  })
  const baseUrl = await server.listen({ port: 0, host: '127.0.0.1' })

  async function req({ method = 'GET', url, headers = {}, payload } = {}) {
    const reqHeaders = { ...headers }
    let body
    if (payload !== undefined) {
      reqHeaders['content-type'] = 'application/json'
      body = JSON.stringify(payload)
    }
    const res = await fetch(`${baseUrl}${url}`, {
      method,
      headers: reqHeaders,
      body,
    })
    const text = await res.text()
    const resHeaders = {}
    res.headers.forEach((v, k) => {
      resHeaders[k.toLowerCase()] = v
    })
    return {
      statusCode: res.status,
      headers: resHeaders,
      body: text,
      json() {
        return JSON.parse(text)
      },
    }
  }

  return {
    root,
    dbPath,
    baseUrl,
    server,
    db: server.db,
    codes,
    req,
    async close() {
      await server.close()
      rmSync(root, { recursive: true, force: true })
    },
  }
}

async function setupOwner(env, email = 'owner@example.com') {
  const c = await env.req({
    method: 'POST',
    url: '/api/setup/code',
    payload: { email },
  })
  assert.equal(c.statusCode, 200)
  const res = await env.req({
    method: 'POST',
    url: '/api/setup',
    payload: { email, password: 'Password123!', code: env.codes.get(email) },
  })
  assert.equal(res.statusCode, 201)
  const cookie = res.headers['set-cookie'].split(';')[0]
  const body = res.json().data
  return { cookie, userId: body?.user?.id ?? body?.id }
}

async function createChild(env, ownerCookie, email = 'child@example.com') {
  const c = await env.req({
    method: 'POST',
    url: '/api/subaccounts/code',
    headers: { cookie: ownerCookie },
    payload: { email },
  })
  assert.equal(c.statusCode, 200)
  const created = await env.req({
    method: 'POST',
    url: '/api/subaccounts',
    headers: { cookie: ownerCookie },
    payload: { email, password: 'Password123!', code: env.codes.get(email) },
  })
  assert.equal(created.statusCode, 201)
  const login = await env.req({
    method: 'POST',
    url: '/api/login',
    payload: { email, password: 'Password123!' },
  })
  assert.equal(login.statusCode, 200)
  const cookie = login.headers['set-cookie'].split(';')[0]
  const body = login.json().data
  return { cookie, userId: body?.user?.id ?? body?.id }
}

async function pairDevice(env, cookie, name = 'Hub-86') {
  const codeRes = await env.req({
    method: 'POST',
    url: '/api/device/pair/code',
    headers: { cookie },
    payload: {
      deviceName: name,
      scopes: ['device:read', 'device:checkin', 'device:timer'],
    },
  })
  assert.equal(codeRes.statusCode, 201)
  const claimRes = await env.req({
    method: 'POST',
    url: '/api/device/pair/claim',
    payload: { pairCode: codeRes.json().data.pairCode, deviceName: name },
  })
  assert.equal(claimRes.statusCode, 201)
  return {
    token: claimRes.json().data.deviceToken,
    deviceId: claimRes.json().data.deviceId,
  }
}

function openSseClient(baseUrl, { headers = {}, path = '/api/sync/events' } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${baseUrl}${path}`)
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: `${url.pathname}${url.search}`,
        method: 'GET',
        headers,
      },
      (res) => {
        const events = []
        const waiters = []
        let buf = ''
        let ended = false
        let endResolve
        const endedPromise = new Promise((r) => {
          endResolve = r
        })

        function notifyWaiters() {
          for (let i = waiters.length - 1; i >= 0; i--) {
            if (waiters[i].pred(events)) {
              const w = waiters.splice(i, 1)[0]
              clearTimeout(w.timer)
              w.resolve(events)
            }
          }
        }

        res.setEncoding('utf8')
        res.on('data', (chunk) => {
          buf += chunk
          let idx
          while ((idx = buf.indexOf('\n\n')) !== -1) {
            const rawBlock = buf.slice(0, idx)
            buf = buf.slice(idx + 2)
            if (!rawBlock.trim() || rawBlock.startsWith(':')) continue
            const evt = { id: null, event: 'message', data: null }
            for (const line of rawBlock.split('\n')) {
              if (line.startsWith('id:')) evt.id = line.slice(3).trim()
              else if (line.startsWith('event:')) evt.event = line.slice(6).trim()
              else if (line.startsWith('data:')) {
                const rawData = line.slice(5).trim()
                try {
                  evt.data = JSON.parse(rawData)
                } catch {
                  evt.data = rawData
                }
              }
            }
            events.push(evt)
            notifyWaiters()
          }
        })
        res.on('end', () => {
          ended = true
          endResolve()
        })
        res.on('close', () => {
          ended = true
          endResolve()
        })

        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          events,
          isEnded: () => ended,
          endedPromise,
          waitFor(pred, timeoutMs = 2500) {
            if (pred(events)) return Promise.resolve(events)
            return new Promise((resW, rejW) => {
              const timer = setTimeout(
                () => rejW(new Error(`SSE waitFor timeout (${events.length} events)`)),
                timeoutMs,
              )
              waiters.push({ pred, resolve: resW, timer })
            })
          },
          close() {
            req.destroy()
            res.destroy()
          },
        })
      },
    )
    req.on('error', reject)
    req.end()
  })
}

test('Stage 1B (1, 2, 3, 4, 5, 6): Sync Bus post-commit publish, rollback silence, error isolation, account isolation, race & reconnect', async () => {
  const env = await createTestEnv()
  try {
    const owner = await setupOwner(env, 'parent@example.com')
    const child = await createChild(env, owner.cookie, 'child@example.com')

    // Unauthenticated access returns uniform 401
    const unauth = await env.req({ url: '/api/sync/cursor' })
    assert.equal(unauth.statusCode, 401)

    // Register a throwing subscriber on Sync Bus -> must NOT fail committed business writes
    env.server.syncBus.subscribe(owner.userId, () => {
      throw new Error('simulated_subscriber_crash')
    })

    // Open SSE for owner and child
    const sseOwner = await openSseClient(env.baseUrl, {
      headers: { cookie: owner.cookie },
    })
    const sseChild = await openSseClient(env.baseUrl, {
      headers: { cookie: child.cookie },
    })
    assert.equal(sseOwner.statusCode, 200)
    assert.equal(sseChild.statusCode, 200)

    await sseOwner.waitFor((evts) => evts.some((e) => e.event === 'connected'))
    await sseChild.waitFor((evts) => evts.some((e) => e.event === 'connected'))

    // 1 & 3: Owner PATCH commits -> publishes minimal { revision, changedDomains } despite throwing subscriber
    const baseSnap = getData(env.db, owner.userId)
    const nextData = {
      ...baseSnap.data,
      transactions: [
        {
          id: 'tx-1',
          amount: 42,
          occurredAt: '2026-12-15T12:00:00.000Z',
          category: '餐饮',
          note: '私密备注绝不出现在SSE中',
          tagIds: [],
        },
      ],
    }
    const patch = computeDataPatch(baseSnap.data, nextData)
    const patchRes = await env.req({
      method: 'PATCH',
      url: '/api/data/diff',
      headers: { cookie: owner.cookie },
      payload: { baseRevision: baseSnap.revision, patch },
    })
    assert.equal(patchRes.statusCode, 200)
    assert.ok(env.server.syncBus.stats().subscriberErrors >= 1)

    await sseOwner.waitFor((evts) =>
      evts.some((e) => e.event === 'sync' && e.data?.revision === 1),
    )
    const syncEvt = sseOwner.events.find((e) => e.event === 'sync')
    assert.deepEqual(Object.keys(syncEvt.data).sort(), ['changedDomains', 'revision'])
    assert.ok(syncEvt.data.changedDomains.includes('transaction'))
    assert.equal(JSON.stringify(syncEvt).includes('私密备注'), false)

    // 4: Child SSE received ZERO sync events from owner's write
    await new Promise((r) => setTimeout(r, 80))
    assert.equal(sseChild.events.filter((e) => e.event === 'sync').length, 0)

    // 2: Failed transaction (stale baseRevision 0) produces NO sync event
    const beforePubCount = env.server.syncBus.stats().publishedCount
    const conflictRes = await env.req({
      method: 'PATCH',
      url: '/api/data/diff',
      headers: { cookie: owner.cookie },
      payload: { baseRevision: 0, patch },
    })
    assert.equal(conflictRes.statusCode, 409)
    assert.equal(env.server.syncBus.stats().publishedCount, beforePubCount)

    // 6: Disconnect & reconnect with Last-Event-ID: 0 -> receives connected(1) + immediate sync(1)
    sseOwner.close()
    await new Promise((r) => setTimeout(r, 50))
    const sseReconnected = await openSseClient(env.baseUrl, {
      headers: { cookie: owner.cookie, 'last-event-id': '0' },
    })
    await sseReconnected.waitFor((evts) =>
      evts.some((e) => e.event === 'sync' && e.data?.revision === 1),
    )
    assert.equal(
      sseReconnected.events.find((e) => e.event === 'connected')?.data?.revision,
      1,
    )

    sseReconnected.close()
    sseChild.close()
  } finally {
    await env.close()
  }
})

test('Stage 1B (7, 8, 9, 16): SSE revocation/logout/expiry, per-user & global limits, slow-client backpressure, and graceful onClose', async () => {
  let fakeNow = Date.now()
  const env = await createTestEnv({
    syncOptions: {
      now: () => fakeNow,
      sseMaxPerUser: 2,
      sseMaxGlobal: 3,
      sseHeartbeatMs: 120,
      sseMaxBufferBytes: 1024,
    },
  })
  try {
    const owner = await setupOwner(env, 'limits@example.com')
    const child = await createChild(env, owner.cookie, 'child-limits@example.com')
    const dev = await pairDevice(env, owner.cookie, 'Hub-SSE')

    // 9: Per-user limit (2) evicts oldest on 3rd connection
    const c1 = await openSseClient(env.baseUrl, { headers: { cookie: owner.cookie } })
    await c1.waitFor((e) => e.some((x) => x.event === 'connected'))
    const c2 = await openSseClient(env.baseUrl, { headers: { cookie: owner.cookie } })
    await c2.waitFor((e) => e.some((x) => x.event === 'connected'))
    const c3 = await openSseClient(env.baseUrl, { headers: { cookie: owner.cookie } })
    await c3.waitFor((e) => e.some((x) => x.event === 'connected'))
    await c1.endedPromise
    assert.equal(c1.isEnded(), true)
    assert.equal(env.server.syncSse.stats().totalEvictedPerUser, 1)

    // 9: Global limit (3): child opens 1 (total=3), then 2nd child connection gets 503 + Retry-After
    const childConn1 = await openSseClient(env.baseUrl, {
      headers: { cookie: child.cookie },
    })
    await childConn1.waitFor((e) => e.some((x) => x.event === 'connected'))
    const rejected = await env.req({
      url: '/api/sync/events',
      headers: { cookie: child.cookie },
    })
    assert.equal(rejected.statusCode, 503)
    assert.ok(rejected.headers['retry-after'])

    // 7: Logout disconnects user session SSE immediately
    const logoutRes = await env.req({
      method: 'POST',
      url: '/api/logout',
      headers: { cookie: child.cookie },
    })
    assert.equal(logoutRes.statusCode, 200)
    await childConn1.endedPromise
    assert.equal(childConn1.isEnded(), true)

    // 7: Device token revocation disconnects device SSE immediately
    c2.close()
    c3.close()
    await new Promise((r) => setTimeout(r, 50))
    const devSse = await openSseClient(env.baseUrl, {
      headers: { authorization: `Bearer ${dev.token}` },
    })
    await devSse.waitFor((e) => e.some((x) => x.event === 'connected'))
    const revokeRes = await env.req({
      method: 'DELETE',
      url: `/api/device/bindings/${encodeURIComponent(dev.deviceId)}`,
      headers: { cookie: owner.cookie },
    })
    assert.equal(revokeRes.statusCode, 200)
    await devSse.endedPromise
    assert.equal(devSse.isEnded(), true)

    // 7: Token expiry swept on heartbeat tick
    const dev2 = await pairDevice(env, owner.cookie, 'Hub-Expire')
    fakeNow = Date.now()
    env.db
      .prepare('UPDATE device_tokens SET expires_at = ? WHERE id = ?')
      .run(fakeNow + 10_000, dev2.deviceId)
    const expSse = await openSseClient(env.baseUrl, {
      headers: { authorization: `Bearer ${dev2.token}` },
    })
    await expSse.waitFor((e) => e.some((x) => x.event === 'connected'))
    fakeNow += 20_000
    await expSse.endedPromise
    assert.equal(expSse.isEnded(), true)

    // 16: Graceful shutdown closes active SSE connections cleanly without hanging
    const liveConn = await openSseClient(env.baseUrl, {
      headers: { cookie: owner.cookie },
    })
    await liveConn.waitFor((e) => e.some((x) => x.event === 'connected'))
    const t0 = Date.now()
    await env.server.close()
    const closeMs = Date.now() - t0
    assert.ok(closeMs < 2000, `server.close took too long: ${closeMs}ms`)
    assert.equal(env.server.syncSse.stats().activeConnections, 0)
    await liveConn.endedPromise
    rmSync(env.root, { recursive: true, force: true })
  } catch (err) {
    await env.close().catch(() => {})
    throw err
  }
})

test('Stage 1B (8): slow client exceeding 64KiB/configured buffer limit is dropped without blocking server', async () => {
  const env = await createTestEnv({
    syncOptions: { sseMaxBufferBytes: 1024 },
  })
  try {
    const owner = await setupOwner(env, 'slow@example.com')
    // Use a raw HTTP request that pauses reading (simulates stalled TCP receiver)
    const url = new URL(`${env.baseUrl}/api/sync/events`)
    const stalled = await new Promise((resolve, reject) => {
      const req = http.request(
        {
          hostname: url.hostname,
          port: url.port,
          path: url.pathname,
          headers: { cookie: owner.cookie },
        },
        (res) => {
          res.pause() // Stop draining socket!
          resolve({ req, res })
        },
      )
      req.on('error', reject)
      req.end()
    })

    // Wait briefly for server subscription to register
    await new Promise((r) => setTimeout(r, 50))
    assert.equal(env.server.syncSse.stats().activeConnections, 1)

    // Publish enough large domain arrays to fill TCP + Node writable buffer past 1024B
    const bigDomains = Array.from({ length: 40 }, (_, i) => `domain_${i}_padding_text`)
    for (let rev = 1; rev <= 200; rev++) {
      env.server.syncBus.publish(owner.userId, {
        revision: rev,
        changedDomains: bigDomains,
      })
      if (env.server.syncSse.stats().totalDroppedSlowClient > 0) break
    }

    assert.ok(
      env.server.syncSse.stats().totalDroppedSlowClient >= 1 ||
        env.server.syncSse.stats().activeConnections === 0,
      'slow client should be dropped when buffer exceeds limit',
    )
    stalled.req.destroy()
  } finally {
    await env.close()
  }
})

test('Stage 1B (10, 11, 12, 13, 14, 15, CASCADE): Cursor cache hit/miss/eviction/restart, cross-day & autoEndAt ETag, 304 without serverTime, admin restore, and tombstone CASCADE', async () => {
  let fakeNow = Date.parse('2026-12-15T15:59:30.000Z') // 23:59:30 Asia/Shanghai
  const env = await createTestEnv({
    backupAdminEmail: 'owner@example.com',
    syncOptions: {
      now: () => fakeNow,
      cursorMaxEntries: 1, // Force LRU eviction between owner & child
    },
  })
  try {
    const owner = await setupOwner(env, 'owner@example.com')
    const child = await createChild(env, owner.cookie, 'child@example.com')

    // Seed an active timer whose autoEndAt is 2026-12-15T16:10:00.000Z
    const base = emptyData()
    base.timedActivities = [
      {
        id: 't-auto-1',
        title: '阅读',
        startedAt: '2026-12-15T15:40:00.000Z',
        autoEndAt: '2026-12-15T16:10:00.000Z',
        tagIds: [],
      },
    ]
    updateData(env.db, owner.userId, 0, base)

    // 10 & 13: First Cursor call -> cache miss (1 parse), returns 200 with activeTimersCount=1
    const cur1 = await env.req({
      url: '/api/sync/cursor?timezone=Asia/Shanghai',
      headers: { cookie: owner.cookie },
    })
    assert.equal(cur1.statusCode, 200)
    const etag1 = cur1.headers.etag
    assert.ok(etag1)
    assert.equal(cur1.json().data.dateKey, '2026-12-15')
    assert.equal(cur1.json().data.activeTimersCount, 1)
    assert.equal(cur1.json().data.pendingAutoSettleCount, 0)
    assert.equal(env.server.syncCursor.stats().payloadParseCount, 1)

    // 13: Advance clock by 10s (still 2026-12-15, still before autoEndAt) -> 304 Not Modified, 0 extra parses!
    fakeNow += 10_000
    const cur304 = await env.req({
      url: '/api/sync/cursor?timezone=Asia/Shanghai',
      headers: { cookie: owner.cookie, 'if-none-match': etag1 },
    })
    assert.equal(cur304.statusCode, 304)
    assert.equal(cur304.body, '')
    assert.equal(env.server.syncCursor.stats().cacheHits, 1)
    assert.equal(env.server.syncCursor.stats().payloadParseCount, 1)

    // 11: Advance clock past Shanghai midnight (00:00:10 on 2026-12-16), SAME revision -> ETag changes, 200!
    fakeNow = Date.parse('2026-12-15T16:00:10.000Z')
    const curNextDay = await env.req({
      url: '/api/sync/cursor?timezone=Asia/Shanghai',
      headers: { cookie: owner.cookie, 'if-none-match': etag1 },
    })
    assert.equal(curNextDay.statusCode, 200)
    assert.equal(curNextDay.json().data.dateKey, '2026-12-16')
    assert.notEqual(curNextDay.headers.etag, etag1)
    const etagNextDay = curNextDay.headers.etag

    // 12: Advance clock past autoEndAt (16:10:05Z), SAME revision -> pendingAutoSettleCount=1, activeTimersCount=0, DB untouched!
    fakeNow = Date.parse('2026-12-15T16:10:05.000Z')
    const curExpired = await env.req({
      url: '/api/sync/cursor?timezone=Asia/Shanghai',
      headers: { cookie: owner.cookie, 'if-none-match': etagNextDay },
    })
    assert.equal(curExpired.statusCode, 200)
    assert.equal(curExpired.json().data.activeTimersCount, 0)
    assert.equal(curExpired.json().data.pendingAutoSettleCount, 1)
    assert.notEqual(curExpired.headers.etag, etagNextDay)
    // Verify Cursor did NOT mutate DB (read-only!)
    assert.equal(getData(env.db, owner.userId).revision, 1)
    assert.equal(getData(env.db, owner.userId).data.timedActivities[0].endedAt, undefined)

    // 14: LRU eviction (cursorMaxEntries=1): child accesses Cursor -> evicts owner; owner re-access reloads accurately!
    const childCur = await env.req({
      url: '/api/sync/cursor',
      headers: { cookie: child.cookie },
    })
    assert.equal(childCur.statusCode, 200)
    assert.equal(env.server.syncCursor.stats().cacheEvictions, 1)

    const ownerAfterEvict = await env.req({
      url: '/api/sync/cursor?timezone=Asia/Shanghai',
      headers: { cookie: owner.cookie },
    })
    assert.equal(ownerAfterEvict.statusCode, 200)
    assert.equal(ownerAfterEvict.json().data.pendingAutoSettleCount, 1) // Reloaded accurately, NOT 0!

    // 15: Admin backup & restore clears cursor cache + clears revision diffs (forces full-sync-required) + emits SSE 'all'
    const bkRes = await env.req({
      method: 'POST',
      url: '/api/backups',
      headers: { cookie: owner.cookie },
      payload: { mode: 'full', force: true },
    })
    assert.equal(bkRes.statusCode, 201)
    const bkId = bkRes.json().data.version.id

    const sse = await openSseClient(env.baseUrl, { headers: { cookie: owner.cookie } })
    await sse.waitFor((e) => e.some((x) => x.event === 'connected'))

    const restoreRes = await env.req({
      method: 'POST',
      url: `/api/backups/${encodeURIComponent(bkId)}/restore`,
      headers: { cookie: owner.cookie },
    })
    assert.equal(restoreRes.statusCode, 200)
    assert.equal(env.server.syncCursor.stats().size, 0)
    await sse.waitFor((e) =>
      e.some((x) => x.event === 'sync' && x.data?.changedDomains?.includes('all')),
    )
    const diffAfterRestore = await env.req({
      url: '/api/data/diff?sinceRevision=1&sinceEpoch=1',
      headers: { cookie: owner.cookie },
    })
    assert.equal(diffAfterRestore.json().data.status, 'full-sync-required')
    assert.equal(diffAfterRestore.json().data.reason, 'epoch-changed')
    assert.equal(diffAfterRestore.json().data.syncEpoch, 2)
    sse.close()

    // Stage 1A closure item #2: deleting a user cascades & cleans up timer_tombstones
    recordTimerTombstones(env.db, child.userId, ['t-cascade-1'], { deletedRevision: 1 })
    assert.equal(listActiveTimerTombstoneIds(env.db, child.userId).size, 1)
    env.db.prepare('DELETE FROM users WHERE id = ?').run(child.userId)
    const remaining = env.db
      .prepare('SELECT COUNT(*) AS c FROM timer_tombstones WHERE user_id = ?')
      .get(child.userId).c
    assert.equal(remaining, 0)

    // 10: Simulate server restart on same SQLite DB -> rebuilds Cursor cache cleanly on first query
    const savedDbPath = env.dbPath
    await env.server.close()
    const restarted = await createAppServer({
      dbPath: savedDbPath,
      backupDir: join(env.root, 'backups'),
      releasesDir: join(env.root, 'releases'),
      programReleasesDir: join(env.root, 'program-releases'),
      backupIntervalMs: 0,
      syncOptions: { now: () => fakeNow },
    })
    try {
      const restartedCur = restarted.syncCursor.getCursor(owner.userId, {
        timezone: 'Asia/Shanghai',
      })
      assert.equal(restartedCur.payload.pendingAutoSettleCount, 1)
      assert.equal(restarted.syncCursor.stats().payloadParseCount, 1)
      restarted.syncCursor.getCursor(owner.userId, { timezone: 'Asia/Shanghai' })
      assert.equal(restarted.syncCursor.stats().payloadParseCount, 1) // 2nd call = cache hit!
    } finally {
      await restarted.close()
      rmSync(env.root, { recursive: true, force: true })
    }
  } catch (err) {
    await env.close().catch(() => {})
    throw err
  }
})
