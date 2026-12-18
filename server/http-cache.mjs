import { relative } from 'node:path'
import { Readable } from 'node:stream'
import { brotliCompressSync, constants, gzipSync } from 'node:zlib'

const MIN_COMPRESS_BYTES = 1024
const MAX_STATIC_CACHE_ENTRIES = 48

const MEDIA_EXT_RE = /\.(webp|png|svg|ico|woff2?|jpg|jpeg|gif)$/i
const COMPRESSIBLE_CONTENT_TYPE_RE =
  /^(text\/|application\/(javascript|json|manifest\+json|xml)|image\/svg\+xml)/i

export function cacheControlForStaticPath(distRoot, filePath) {
  const rel = relative(distRoot, filePath).replace(/\\/g, '/').toLowerCase()
  if (rel === 'index.html' || rel === 'push-sw.js') {
    return 'no-cache'
  }
  if (rel.startsWith('assets/')) {
    return 'public, max-age=31536000, immutable'
  }
  if (rel === 'manifest.webmanifest' || rel.endsWith('/manifest.json')) {
    return 'public, max-age=300, stale-while-revalidate=86400'
  }
  if (
    rel.startsWith('art-packs/') ||
    rel.startsWith('karma-assets/') ||
    MEDIA_EXT_RE.test(rel)
  ) {
    return 'public, max-age=604800, stale-while-revalidate=2592000'
  }
  return 'public, max-age=3600'
}

function stripWeakPrefix(tag) {
  const trimmed = tag.trim()
  return trimmed.startsWith('W/') ? trimmed.slice(2).trim() : trimmed
}

export function matchesIfNoneMatch(ifNoneMatchHeader, etag) {
  if (!ifNoneMatchHeader || !etag) return false
  const raw = Array.isArray(ifNoneMatchHeader)
    ? ifNoneMatchHeader.join(',')
    : String(ifNoneMatchHeader)
  const target = stripWeakPrefix(etag)
  return raw
    .split(',')
    .map((part) => part.trim())
    .some((part) => part === '*' || stripWeakPrefix(part) === target)
}

function pickEncoding(acceptEncodingHeader) {
  if (!acceptEncodingHeader) return null
  const raw = Array.isArray(acceptEncodingHeader)
    ? acceptEncodingHeader.join(',')
    : String(acceptEncodingHeader)
  const parsed = new Map()
  for (const token of raw.split(',')) {
    const [namePart, ...params] = token.trim().toLowerCase().split(';')
    if (!namePart) continue
    let q = 1
    for (const param of params) {
      const [k, v] = param.trim().split('=')
      if (k === 'q' && v !== undefined) {
        const num = Number(v)
        if (Number.isFinite(num)) q = num
      }
    }
    parsed.set(namePart, q)
  }
  if ((parsed.get('br') ?? 0) > 0) return 'br'
  if ((parsed.get('gzip') ?? 0) > 0) return 'gzip'
  return null
}

function appendVary(reply, headerName) {
  const existing = reply.getHeader('vary')
  if (!existing) {
    reply.header('Vary', headerName)
    return
  }
  const list = String(existing)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
  if (!list.some((item) => item.toLowerCase() === headerName.toLowerCase())) {
    list.push(headerName)
    reply.header('Vary', list.join(', '))
  }
}

async function toBuffer(payload) {
  if (Buffer.isBuffer(payload)) return payload
  if (typeof payload === 'string') return Buffer.from(payload, 'utf8')
  if (payload instanceof Uint8Array) return Buffer.from(payload)
  if (payload instanceof Readable) {
    const chunks = []
    for await (const chunk of payload) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
    }
    return Buffer.concat(chunks)
  }
  return null
}

function compressBuffer(buffer, encoding, isStatic) {
  if (encoding === 'br') {
    return brotliCompressSync(buffer, {
      params: {
        [constants.BROTLI_PARAM_QUALITY]: isStatic ? 5 : 4,
      },
    })
  }
  return gzipSync(buffer, { level: 6 })
}

export function installHttpCacheAndCompression(app) {
  const staticCompressedCache = new Map()

  app.addHook('onSend', async (request, reply, payload) => {
    const isApi = request.url.startsWith('/api/')
    if (isApi && !reply.getHeader('cache-control')) {
      reply.header('Cache-Control', 'private, no-store')
    }

    if (
      payload == null ||
      request.method === 'HEAD' ||
      reply.statusCode === 204 ||
      reply.statusCode === 304 ||
      reply.getHeader('content-encoding')
    ) {
      return payload
    }

    const contentType = String(reply.getHeader('content-type') ?? '')
    if (!COMPRESSIBLE_CONTENT_TYPE_RE.test(contentType)) {
      return payload
    }

    appendVary(reply, 'Accept-Encoding')

    const encoding = pickEncoding(request.headers['accept-encoding'])
    if (!encoding) {
      return payload
    }

    const etagHeader = reply.getHeader('etag')
    const staticCacheKey =
      !isApi && typeof etagHeader === 'string' && etagHeader
        ? `${etagHeader}|${encoding}`
        : null

    if (staticCacheKey && staticCompressedCache.has(staticCacheKey)) {
      if (payload instanceof Readable) {
        payload.destroy()
      }
      const cached = staticCompressedCache.get(staticCacheKey)
      reply.header('Content-Encoding', encoding)
      reply.header('Content-Length', cached.length)
      return cached
    }

    const raw = await toBuffer(payload)
    if (!raw || raw.length < MIN_COMPRESS_BYTES) {
      return raw ?? payload
    }

    const compressed = compressBuffer(raw, encoding, !isApi)
    if (compressed.length >= raw.length) {
      return raw
    }

    if (staticCacheKey) {
      if (staticCompressedCache.size >= MAX_STATIC_CACHE_ENTRIES) {
        const oldestKey = staticCompressedCache.keys().next().value
        if (oldestKey !== undefined) staticCompressedCache.delete(oldestKey)
      }
      staticCompressedCache.set(staticCacheKey, compressed)
    }

    if (typeof etagHeader === 'string' && etagHeader && !etagHeader.startsWith('W/')) {
      reply.header('ETag', `W/${etagHeader}`)
    }
    reply.header('Content-Encoding', encoding)
    reply.header('Content-Length', compressed.length)
    return compressed
  })
}
