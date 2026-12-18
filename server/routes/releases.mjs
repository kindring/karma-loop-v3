import { timingSafeEqual } from 'node:crypto'
import { ApiError, ErrorCode, ok } from '../api.mjs'

const MIN_RELEASE_TOKEN_LENGTH = 32
const MAX_APK_UPLOAD_BYTES = 50 * 1024 * 1024

function isValidReleaseToken(request, expectedToken) {
  if (
    typeof expectedToken !== 'string' ||
    expectedToken.length < MIN_RELEASE_TOKEN_LENGTH
  ) {
    return false
  }
  const header = request.headers.authorization
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) {
    return false
  }
  const provided = header.slice('Bearer '.length).trim()
  if (!provided) return false
  const expectedBuf = Buffer.from(expectedToken, 'utf8')
  const providedBuf = Buffer.from(provided, 'utf8')
  if (expectedBuf.length !== providedBuf.length) return false
  return timingSafeEqual(expectedBuf, providedBuf)
}

function decodeHeaderText(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return ''
  try {
    return decodeURIComponent(raw.trim())
  } catch {
    return raw.trim()
  }
}

function mapReleaseError(error) {
  if (error instanceof ApiError) return error
  if (error?.status === 400) {
    return new ApiError(400, ErrorCode.INVALID_REQUEST, error.message)
  }
  if (error?.status === 404) {
    return new ApiError(404, ErrorCode.NOT_FOUND, error.message)
  }
  if (error?.status === 413) {
    return new ApiError(413, ErrorCode.PAYLOAD_TOO_LARGE, error.message)
  }
  return error
}

export function registerReleaseRoutes(
  app,
  { accounts, releases, releaseApiToken = '' },
) {
  const normalizedToken =
    typeof releaseApiToken === 'string' ? releaseApiToken.trim() : ''

  function requireReleaseAdmin(request) {
    if (isValidReleaseToken(request, normalizedToken)) {
      return { principal: 'release-token' }
    }
    accounts.requireBackupAdmin(request)
    return { principal: 'admin' }
  }

  // Accept raw APK binary uploads without adding multipart dependencies
  for (const mime of [
    'application/vnd.android.package-archive',
    'application/octet-stream',
  ]) {
    if (!app.hasContentTypeParser(mime)) {
      app.addContentTypeParser(
        mime,
        { parseAs: 'buffer', bodyLimit: MAX_APK_UPLOAD_BYTES },
        (_request, payload, done) => done(null, payload),
      )
    }
  }

  // Public read-only endpoints for Web download & in-app update check
  app.get('/api/app-releases/latest', (request, reply) => {
    const channel =
      typeof request.query?.channel === 'string' ? request.query.channel : null
    return ok(reply, { latest: releases.getLatest({ channel }) })
  })

  app.get('/api/app-releases', (_request, reply) => {
    return ok(reply, { releases: releases.listReleases() })
  })

  app.get('/api/app-releases/:id/download', (request, reply) => {
    try {
      const { entry, buffer } = releases.readReleaseForDownload(
        request.params.id,
      )
      reply.header('Content-Type', 'application/vnd.android.package-archive')
      reply.header(
        'Content-Disposition',
        `attachment; filename="${entry.fileName}"`,
      )
      reply.header('Cache-Control', 'public, max-age=3600')
      reply.header('X-Release-Id', entry.id)
      reply.header('X-Release-Version', entry.versionName)
      reply.header('X-Release-Sha256', entry.sha256)
      reply.header('Content-Length', String(buffer.length))
      return reply.code(200).send(buffer)
    } catch (error) {
      throw mapReleaseError(error)
    }
  })

  // Admin / Release Token management endpoints
  app.post(
    '/api/app-releases',
    { bodyLimit: MAX_APK_UPLOAD_BYTES },
    async (request, reply) => {
      requireReleaseAdmin(request)
      try {
        const apkBuffer = Buffer.isBuffer(request.body) ? request.body : null
        const versionName = decodeHeaderText(
          request.headers['x-release-version-name'],
        )
        const versionCode = Number(request.headers['x-release-version-code'])
        const channel =
          decodeHeaderText(request.headers['x-release-channel']) || 'stable'
        const notesB64 = request.headers['x-release-notes-base64']
        const releaseNotes =
          typeof notesB64 === 'string' && notesB64.trim()
            ? Buffer.from(notesB64.trim(), 'base64').toString('utf8')
            : decodeHeaderText(request.headers['x-release-notes'])
        const setLatest = request.headers['x-release-set-latest'] !== '0'

        const created = await releases.publishRelease({
          apkBuffer,
          versionName,
          versionCode,
          channel,
          releaseNotes,
          setLatest,
        })
        return ok(reply, { release: created }, 201)
      } catch (error) {
        throw mapReleaseError(error)
      }
    },
  )

  app.post('/api/app-releases/:id/set-latest', async (request, reply) => {
    requireReleaseAdmin(request)
    try {
      const updated = await releases.setLatestRelease(request.params.id)
      return ok(reply, { release: updated })
    } catch (error) {
      throw mapReleaseError(error)
    }
  })

  app.delete('/api/app-releases/:id', async (request, reply) => {
    requireReleaseAdmin(request)
    try {
      const result = await releases.deleteRelease(request.params.id)
      return ok(reply, result)
    } catch (error) {
      throw mapReleaseError(error)
    }
  })
}
