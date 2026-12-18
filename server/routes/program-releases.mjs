import { timingSafeEqual } from 'node:crypto'
import { ApiError, ErrorCode, ok } from '../api.mjs'

const MIN_RELEASE_TOKEN_LENGTH = 32
const MAX_PROGRAM_BUNDLE_BYTES = 30 * 1024 * 1024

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

function mapProgramError(error) {
  if (error instanceof ApiError) return error
  if (error?.status === 400) {
    return new ApiError(400, ErrorCode.INVALID_REQUEST, error.message)
  }
  if (error?.status === 404) {
    return new ApiError(404, ErrorCode.NOT_FOUND, error.message)
  }
  if (error?.status === 409) {
    return new ApiError(409, ErrorCode.CONFLICT, error.message)
  }
  if (error?.status === 413) {
    return new ApiError(413, ErrorCode.PAYLOAD_TOO_LARGE, error.message)
  }
  return error
}

export function registerProgramReleaseRoutes(
  app,
  { accounts, programReleases, releaseApiToken = '' },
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

  for (const mime of ['application/gzip', 'application/octet-stream']) {
    if (!app.hasContentTypeParser(mime)) {
      app.addContentTypeParser(
        mime,
        { parseAs: 'buffer', bodyLimit: MAX_PROGRAM_BUNDLE_BYTES },
        (_request, payload, done) => done(null, payload),
      )
    }
  }

  app.get('/api/program-releases', (request, reply) => {
    requireReleaseAdmin(request)
    return ok(reply, programReleases.listReleases())
  })

  app.post(
    '/api/program-releases',
    { bodyLimit: MAX_PROGRAM_BUNDLE_BYTES },
    (request, reply) => {
      requireReleaseAdmin(request)
      try {
        const buffer = request.body
        if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
          throw new ApiError(400, ErrorCode.INVALID_REQUEST, '请上传有效的程序版本包')
        }
        const version = decodeHeaderText(request.headers['x-program-version'])
        let notes = ''
        if (typeof request.headers['x-program-notes-base64'] === 'string') {
          notes = Buffer.from(
            request.headers['x-program-notes-base64'],
            'base64',
          ).toString('utf8')
        } else if (typeof request.headers['x-program-notes'] === 'string') {
          notes = decodeHeaderText(request.headers['x-program-notes'])
        }
        const activate = request.headers['x-program-activate'] !== '0'
        const result = programReleases.uploadBundle(buffer, {
          version,
          notes,
          activate,
        })
        return ok(reply, result, 201)
      } catch (error) {
        throw mapProgramError(error)
      }
    },
  )

  app.post('/api/program-releases/:id/activate', (request, reply) => {
    requireReleaseAdmin(request)
    try {
      const id = decodeURIComponent(String(request.params?.id ?? ''))
      const result = programReleases.activateRelease(id)
      return ok(reply, result)
    } catch (error) {
      throw mapProgramError(error)
    }
  })

  app.delete('/api/program-releases/:id', (request, reply) => {
    requireReleaseAdmin(request)
    try {
      const id = decodeURIComponent(String(request.params?.id ?? ''))
      const result = programReleases.deleteRelease(id)
      return ok(reply, result)
    } catch (error) {
      throw mapProgramError(error)
    }
  })
}
