import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { brotliDecompressSync, gunzipSync } from 'node:zlib'
import { createAppServer } from './index.mjs'
import { cacheControlForStaticPath, matchesIfNoneMatch } from './http-cache.mjs'

function rawRequest(port, path, { method = 'GET', headers = {}, body = null } = {}) {
  return new Promise((resolvePromise, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, path, method, headers },
      (res) => {
        const chunks = []
        res.on('data', (chunk) => chunks.push(chunk))
        res.on('end', () =>
          resolvePromise({
            status: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks),
          }),
        )
      },
    )
    req.on('error', reject)
    if (body) req.write(body)
    req.end()
  })
}

test('CACHE-001..004: static cacheControlForStaticPath maps all asset tiers accurately', () => {
  const dist = resolve('dist')
  assert.equal(
    cacheControlForStaticPath(dist, resolve(dist, 'assets', 'index-abc123.js')),
    'public, max-age=31536000, immutable',
  )
  assert.equal(
    cacheControlForStaticPath(dist, resolve(dist, 'art-packs', 'c2-minimal-doodle', 'assets', 'book.webp')),
    'public, max-age=604800, stale-while-revalidate=2592000',
  )
  assert.equal(
    cacheControlForStaticPath(dist, resolve(dist, 'art-packs', 'c2-minimal-doodle', 'manifest.json')),
    'public, max-age=300, stale-while-revalidate=86400',
  )
  assert.equal(
    cacheControlForStaticPath(dist, resolve(dist, 'manifest.webmanifest')),
    'public, max-age=300, stale-while-revalidate=86400',
  )
  assert.equal(cacheControlForStaticPath(dist, resolve(dist, 'index.html')), 'no-cache')
  assert.equal(cacheControlForStaticPath(dist, resolve(dist, 'push-sw.js')), 'no-cache')
  assert.equal(matchesIfNoneMatch('W/"u1-r3"', 'W/"u1-r3"'), true)
  assert.equal(matchesIfNoneMatch('"u1-r2", "u1-r3"', 'W/"u1-r3"'), true)
  assert.equal(matchesIfNoneMatch('"u1-r2"', 'W/"u1-r3"'), false)
})

test('AC-CACHE-01 & AC-CACHE-02: production server sends tiered Cache-Control and Brotli/Gzip compression', async () => {
  const app = await createAppServer({ dbPath: ':memory:' })
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done))
  const port = app.server.address().port
  const distAssets = readdirSync(resolve('dist', 'assets'))
  const jsFile = distAssets.find((name) => name.startsWith('index-') && name.endsWith('.js'))
  assert.ok(jsFile, 'Expected built dist/assets/index-*.js')

  try {
    // 1. Hashed JS bundle: 1 year immutable + Brotli compression + Vary
    const brRes = await rawRequest(port, `/assets/${jsFile}`, {
      headers: { 'accept-encoding': 'br, gzip' },
    })
    assert.equal(brRes.status, 200)
    assert.equal(brRes.headers['cache-control'], 'public, max-age=31536000, immutable')
    assert.equal(brRes.headers['content-encoding'], 'br')
    assert.match(String(brRes.headers.vary), /Accept-Encoding/i)
    const decodedBr = brotliDecompressSync(brRes.body)
    assert.ok(brRes.body.length < decodedBr.length * 0.4, 'Brotli should reduce JS size by >60%')

    // Second request hits static compressed cache cleanly with identical bytes
    const brRes2 = await rawRequest(port, `/assets/${jsFile}`, {
      headers: { 'accept-encoding': 'br' },
    })
    assert.equal(brRes2.status, 200)
    assert.equal(brRes2.body.length, brRes.body.length)

    // Gzip fallback
    const gzRes = await rawRequest(port, `/assets/${jsFile}`, {
      headers: { 'accept-encoding': 'gzip' },
    })
    assert.equal(gzRes.status, 200)
    assert.equal(gzRes.headers['content-encoding'], 'gzip')
    assert.equal(gunzipSync(gzRes.body).length, decodedBr.length)

    // 2. WebP art asset: 7d + 30d SWR, NOT re-compressed
    const webpAssets = readdirSync(resolve('dist', 'art-packs', 'c2-minimal-doodle', 'assets')).filter(
      (name) => name.endsWith('.webp'),
    )
    assert.ok(webpAssets.length > 0)
    const webpRes = await rawRequest(
      port,
      `/art-packs/c2-minimal-doodle/assets/${webpAssets[0]}`,
      { headers: { 'accept-encoding': 'br, gzip' } },
    )
    assert.equal(webpRes.status, 200)
    assert.equal(
      webpRes.headers['cache-control'],
      'public, max-age=604800, stale-while-revalidate=2592000',
    )
    assert.equal(webpRes.headers['content-encoding'], undefined)

    // 3. Manifest JSON: 5m + 24h SWR + compressed
    const manifestRes = await rawRequest(port, '/art-packs/c2-minimal-doodle/manifest.json', {
      headers: { 'accept-encoding': 'br, gzip' },
    })
    assert.equal(manifestRes.status, 200)
    assert.equal(
      manifestRes.headers['cache-control'],
      'public, max-age=300, stale-while-revalidate=86400',
    )
    assert.equal(manifestRes.headers['content-encoding'], 'br')

    // 4. Entry HTML, SPA fallback, and push-sw.js: no-cache
    const htmlRes = await rawRequest(port, '/')
    assert.equal(htmlRes.status, 200)
    assert.equal(htmlRes.headers['cache-control'], 'no-cache')

    const spaRes = await rawRequest(port, '/records')
    assert.equal(spaRes.status, 200)
    assert.equal(spaRes.headers['cache-control'], 'no-cache')

    const swRes = await rawRequest(port, '/push-sw.js')
    assert.equal(swRes.status, 200)
    assert.equal(swRes.headers['cache-control'], 'no-cache')
  } finally {
    await app.close()
  }
})

test('AC-CACHE-03: GET /api/data supports private ETag 304 and compression while auth APIs stay no-store', async () => {
  let latestCode = ''
  const app = await createAppServer({
    dbPath: ':memory:',
    logVerificationCode: (_email, code) => {
      latestCode = code
    },
  })
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done))
  const port = app.server.address().port

  try {
    // Send code & register account
    const codeRes = await rawRequest(port, '/api/register/code', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'cache@example.com' }),
    })
    assert.equal(codeRes.status, 200)
    assert.equal(codeRes.headers['cache-control'], 'private, no-store')

    const regRes = await rawRequest(port, '/api/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'cache@example.com',
        password: 'CachePassword123!',
        code: latestCode,
      }),
    })
    assert.equal(regRes.status, 201)
    assert.equal(regRes.headers['cache-control'], 'private, no-store')
    const cookie = String(regRes.headers['set-cookie']?.[0] ?? '').split(';')[0]
    assert.ok(cookie.startsWith('kl_session='))

    // Session endpoint stays private, no-store
    const sessRes = await rawRequest(port, '/api/session', {
      headers: { cookie },
    })
    assert.equal(sessRes.status, 200)
    assert.equal(sessRes.headers['cache-control'], 'private, no-store')

    // First GET /api/data returns 200 + private, no-cache + ETag
    const data1 = await rawRequest(port, '/api/data', {
      headers: { cookie, 'accept-encoding': 'br, gzip' },
    })
    assert.equal(data1.status, 200)
    assert.equal(data1.headers['cache-control'], 'private, no-cache')
    assert.ok(data1.headers.etag)
    const etag1 = String(data1.headers.etag)

    // Repeat GET /api/data with matching If-None-Match returns 304 + 0-byte body
    const data304 = await rawRequest(port, '/api/data', {
      headers: { cookie, 'if-none-match': etag1, 'accept-encoding': 'br, gzip' },
    })
    assert.equal(data304.status, 304)
    assert.equal(data304.body.length, 0)

    // Write large payload (> 1KB) to bump revision -> old ETag returns 200 + compressed JSON
    const parsed1 = JSON.parse(
      data1.headers['content-encoding'] === 'br'
        ? brotliDecompressSync(data1.body).toString('utf8')
        : data1.body.toString('utf8'),
    )
    const paddedNote = '重复文本测试带宽压缩效果。'.repeat(120)
    const putBody = JSON.stringify({
      revision: parsed1.data.revision,
      payload: {
        ...parsed1.data.payload,
        eventRecords: [
          {
            id: 'evt-cache-1',
            title: '压缩验证事件',
            note: paddedNote,
            occurredAt: '2026-12-07T08:00:00.000Z',
            tagIds: [],
          },
        ],
      },
    })
    const putRes = await rawRequest(port, '/api/data', {
      method: 'PUT',
      headers: { cookie, 'content-type': 'application/json' },
      body: putBody,
    })
    assert.equal(putRes.status, 200)

    const data2 = await rawRequest(port, '/api/data', {
      headers: { cookie, 'if-none-match': etag1, 'accept-encoding': 'br, gzip' },
    })
    assert.equal(data2.status, 200)
    assert.notEqual(data2.headers.etag, etag1)
    assert.equal(data2.headers['content-encoding'], 'br')
    const decoded2 = brotliDecompressSync(data2.body)
    assert.ok(data2.body.length < decoded2.length * 0.4, 'API JSON should compress significantly')
  } finally {
    await app.close()
  }
})
