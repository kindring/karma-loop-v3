#!/usr/bin/env node
/**
 * KL-S01 Stage 1B Resource & Load Benchmark Tool
 *
 * Usage:
 *   1. Cursor history-scale benchmark (100 / 1,000 / 10,000 / 50,000 transactions):
 *      node scripts/sync-load-test.mjs --mode=cursor
 *
 *   2. SSE concurrency gradient benchmark (10 / 50 / 100 / 500 clients):
 *      node scripts/sync-load-test.mjs --mode=sse --counts=10,50,100,500
 *
 *   3. Run both locally against an isolated ephemeral server:
 *      node scripts/sync-load-test.mjs --mode=all
 */

import http from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { monitorEventLoopDelay, performance } from 'node:perf_hooks'
import { createAppServer } from '../server/index.mjs'
import { emptyData, updateData } from '../server/db.mjs'

function parseArgs(argv) {
  const args = { mode: 'all', counts: [10, 50, 100, 500], iterations: 50 }
  for (const raw of argv) {
    if (raw.startsWith('--mode=')) args.mode = raw.slice('--mode='.length)
    else if (raw.startsWith('--counts=')) {
      args.counts = raw
        .slice('--counts='.length)
        .split(',')
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0)
    } else if (raw.startsWith('--iterations=')) {
      const n = Number(raw.slice('--iterations='.length))
      if (Number.isInteger(n) && n > 0) args.iterations = n
    }
  }
  return args
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))
  return Number(sorted[idx].toFixed(3))
}

function buildLargeAccountData(txCount) {
  const data = emptyData()
  const baseMs = Date.parse('2026-01-01T00:00:00.000Z')
  const txs = new Array(txCount)
  for (let i = 0; i < txCount; i++) {
    txs[i] = {
      id: `tx-bench-${i}`,
      amount: Number(((i % 200) + 1.5).toFixed(2)),
      occurredAt: new Date(baseMs + i * 60_000).toISOString(),
      category: '餐饮',
      subcategory: '午餐',
      note: `历史账单模拟记录 #${i}`,
      tagIds: [],
    }
  }
  data.transactions = txs
  data.timedActivities = [
    {
      id: 'timer-bench-1',
      title: '专注阅读',
      startedAt: '2026-12-15T10:00:00.000Z',
      autoEndAt: '2026-12-15T11:00:00.000Z',
      tagIds: [],
    },
  ]
  return data
}

async function runCursorScaleBenchmark(iterations = 50) {
  const scales = [100, 1_000, 10_000, 50_000]
  const results = []
  for (const txCount of scales) {
    const root = mkdtempSync(join(tmpdir(), `karma-bench-cur-${txCount}-`))
    const dbPath = join(root, 'data', 'karma.sqlite')
    const codes = new Map()
    const server = await createAppServer({
      dbPath,
      backupDir: join(root, 'backups'),
      releasesDir: join(root, 'releases'),
      programReleasesDir: join(root, 'program-releases'),
      backupIntervalMs: 0,
      logVerificationCode: (email, code) => codes.set(email, code),
    })
    const baseUrl = await server.listen({ port: 0, host: '127.0.0.1' })
    try {
      await fetch(`${baseUrl}/api/setup/code`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'bench@example.com' }),
      })
      const setupRes = await fetch(`${baseUrl}/api/setup`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'bench@example.com',
          password: 'Password123!',
          code: codes.get('bench@example.com'),
        }),
      })
      const cookie = setupRes.headers.get('set-cookie').split(';')[0]
      const setupJson = await setupRes.json()
      const userId = setupJson.data?.user?.id ?? setupJson.data?.id

      const largeData = buildLargeAccountData(txCount)
      const payloadBytes = Buffer.byteLength(JSON.stringify(largeData))
      updateData(server.db, userId, 0, largeData)

      // 1. Cold cache miss (forces full payload JSON.parse)
      server.syncCursor.clear()
      const tMiss0 = performance.now()
      const missRes = await fetch(`${baseUrl}/api/sync/cursor?timezone=Asia/Shanghai`, {
        headers: { cookie },
      })
      const missMs = Number((performance.now() - tMiss0).toFixed(3))
      const etag = missRes.headers.get('etag')
      await missRes.text()
      const parsesAfterMiss = server.syncCursor.stats().payloadParseCount

      // 2. Warm cache hits (304 with If-None-Match)
      const hitLatencies = []
      for (let i = 0; i < iterations; i++) {
        const t0 = performance.now()
        const r = await fetch(`${baseUrl}/api/sync/cursor?timezone=Asia/Shanghai`, {
          headers: { cookie, 'if-none-match': etag },
        })
        await r.text()
        hitLatencies.push(performance.now() - t0)
      }
      hitLatencies.sort((a, b) => a - b)
      const parsesAfterHits = server.syncCursor.stats().payloadParseCount
      const mem = process.memoryUsage()

      results.push({
        txCount,
        payloadKB: Number((payloadBytes / 1024).toFixed(1)),
        coldMissMs: missMs,
        warmHitP50Ms: percentile(hitLatencies, 50),
        warmHitP95Ms: percentile(hitLatencies, 95),
        warmHitP99Ms: percentile(hitLatencies, 99),
        payloadParsesCold: parsesAfterMiss,
        payloadParsesDuringWarmHits: parsesAfterHits - parsesAfterMiss,
        rssMB: Number((mem.rss / 1024 / 1024).toFixed(1)),
        heapUsedMB: Number((mem.heapUsed / 1024 / 1024).toFixed(1)),
      })
    } finally {
      await server.close()
      rmSync(root, { recursive: true, force: true })
    }
  }
  return results
}

function connectSse(baseUrl, cookie) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${baseUrl}/api/sync/events`)
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname,
        headers: { cookie },
      },
      (res) => {
        let resolved = false
        let syncResolve = null
        let buf = ''
        res.setEncoding('utf8')
        res.on('data', (chunk) => {
          buf += chunk
          let idx
          while ((idx = buf.indexOf('\n\n')) !== -1) {
            const block = buf.slice(0, idx)
            buf = buf.slice(idx + 2)
            if (!resolved && block.includes('event: connected')) {
              resolved = true
              resolve({
                waitSync: () =>
                  new Promise((r) => {
                    syncResolve = r
                  }),
                close: () => {
                  req.destroy()
                  res.destroy()
                },
              })
            } else if (syncResolve && block.includes('event: sync')) {
              const fn = syncResolve
              syncResolve = null
              fn(performance.now())
            }
          }
        })
        res.on('error', () => {})
      },
    )
    req.on('error', reject)
    req.end()
  })
}

async function runSseGradientBenchmark(counts) {
  const results = []
  for (const clientCount of counts) {
    const root = mkdtempSync(join(tmpdir(), `karma-bench-sse-${clientCount}-`))
    const dbPath = join(root, 'data', 'karma.sqlite')
    const codes = new Map()
    const server = await createAppServer({
      dbPath,
      backupDir: join(root, 'backups'),
      releasesDir: join(root, 'releases'),
      programReleasesDir: join(root, 'program-releases'),
      backupIntervalMs: 0,
      logVerificationCode: (email, code) => codes.set(email, code),
      syncOptions: {
        sseMaxPerUser: Math.max(10, clientCount),
        sseMaxGlobal: Math.max(200, clientCount + 50),
      },
    })
    const baseUrl = await server.listen({ port: 0, host: '127.0.0.1' })
    const elMonitor = monitorEventLoopDelay({ resolution: 10 })
    elMonitor.enable()
    const clients = []
    try {
      await fetch(`${baseUrl}/api/setup/code`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'sse@example.com' }),
      })
      const setupRes = await fetch(`${baseUrl}/api/setup`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'sse@example.com',
          password: 'Password123!',
          code: codes.get('sse@example.com'),
        }),
      })
      const cookie = setupRes.headers.get('set-cookie').split(';')[0]
      const setupJson = await setupRes.json()
      const userId = setupJson.data?.user?.id ?? setupJson.data?.id

      const tConn0 = performance.now()
      // Open in batches of 50 to avoid ephemeral port burst drops on Windows
      for (let i = 0; i < clientCount; i += 50) {
        const batchSize = Math.min(50, clientCount - i)
        const batch = await Promise.all(
          Array.from({ length: batchSize }, () => connectSse(baseUrl, cookie)),
        )
        clients.push(...batch)
      }
      const connectMs = Number((performance.now() - tConn0).toFixed(1))

      // Measure broadcast fan-out latency
      const waitPromises = clients.map((c) => c.waitSync())
      const tPub0 = performance.now()
      server.syncBus.publish(userId, { revision: 1, changedDomains: ['timer'] })
      const publishSyncMs = Number((performance.now() - tPub0).toFixed(3))
      const recvTimes = await Promise.all(waitPromises)
      const deliveryLatencies = recvTimes
        .map((t) => Math.max(0, t - tPub0))
        .sort((a, b) => a - b)

      const mem = process.memoryUsage()
      elMonitor.disable()

      results.push({
        clients: clientCount,
        connectTotalMs: connectMs,
        publishCallMs: publishSyncMs,
        deliveryP50Ms: percentile(deliveryLatencies, 50),
        deliveryP95Ms: percentile(deliveryLatencies, 95),
        deliveryP99Ms: percentile(deliveryLatencies, 99),
        eventLoopP99Ms: Number((elMonitor.percentile(99) / 1e6).toFixed(2)),
        rssMB: Number((mem.rss / 1024 / 1024).toFixed(1)),
        heapUsedMB: Number((mem.heapUsed / 1024 / 1024).toFixed(1)),
        activeConnections: server.syncSse.stats().activeConnections,
      })
    } finally {
      for (const c of clients) c.close()
      await server.close()
      rmSync(root, { recursive: true, force: true })
    }
  }
  return results
}

const args = parseArgs(process.argv.slice(2))
const output = {}
if (args.mode === 'cursor' || args.mode === 'all') {
  output.cursorScaleBenchmark = await runCursorScaleBenchmark(args.iterations)
}
if (args.mode === 'sse' || args.mode === 'all') {
  output.sseGradientBenchmark = await runSseGradientBenchmark(args.counts)
}
console.log(JSON.stringify(output, null, 2))
