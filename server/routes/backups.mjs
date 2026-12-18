import { timingSafeEqual } from 'node:crypto'
import { ApiError, ErrorCode, ok } from '../api.mjs'

const MIN_BACKUP_API_TOKEN_LENGTH = 32

function isValidBackupApiToken(request, expectedToken) {
  if (
    typeof expectedToken !== 'string' ||
    expectedToken.length < MIN_BACKUP_API_TOKEN_LENGTH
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

function mapBackupError(error) {
  if (error instanceof ApiError) return error
  if (error?.status === 400) {
    return new ApiError(400, ErrorCode.INVALID_REQUEST, error.message)
  }
  if (error?.status === 404) {
    return new ApiError(404, ErrorCode.NOT_FOUND, error.message)
  }
  if (
    error instanceof Error &&
    (error.message.includes('校验失败') ||
      error.message.includes('缺失') ||
      error.message.includes('断裂') ||
      error.message.includes('损坏'))
  ) {
    return new ApiError(409, ErrorCode.CONFLICT, error.message)
  }
  return error
}

export function registerBackupRoutes(
  app,
  { accounts, backups, backupApiToken = '' },
) {
  const normalizedToken =
    typeof backupApiToken === 'string' ? backupApiToken.trim() : ''

  // Least-privilege helper: allows either the read/create/download machine token
  // or a human primary backup admin. Never used on restore/delete/prune.
  function requireBackupReadOrCreate(request) {
    if (isValidBackupApiToken(request, normalizedToken)) {
      return { principal: 'api-token' }
    }
    accounts.requireBackupAdmin(request)
    return { principal: 'admin' }
  }

  app.get('/api/backups', (request, reply) => {
    requireBackupReadOrCreate(request)
    return ok(reply, backups.status())
  })

  app.post('/api/backups', async (request, reply) => {
    const actor = requireBackupReadOrCreate(request)
    const body = request.body ?? {}
    const mode = body.mode === 'full' ? 'full' : 'auto'
    const force =
      body.force === undefined ? mode === 'full' : Boolean(body.force)
    const note = typeof body.note === 'string' ? body.note : ''
    try {
      const result = await backups.createBackup({
        mode,
        trigger: actor.principal === 'api-token' ? 'api-token' : 'manual',
        note,
        force,
      })
      return ok(reply, result, result.skipped ? 200 : 201)
    } catch (error) {
      throw mapBackupError(error)
    }
  })

  app.get('/api/backups/:id/download', async (request, reply) => {
    requireBackupReadOrCreate(request)
    try {
      const exported = await backups.exportVersionSnapshot(request.params.id)
      reply.header('Content-Type', 'application/gzip')
      reply.header(
        'Content-Disposition',
        `attachment; filename="${exported.filename}"`,
      )
      reply.header('Cache-Control', 'no-store')
      reply.header('X-Backup-Id', exported.id)
      reply.header('X-Backup-Sha256', exported.sha256)
      reply.header('X-Backup-State-Digest', exported.stateDigest)
      reply.header('Content-Length', String(exported.sizeBytes))
      return reply.code(200).send(exported.buffer)
    } catch (error) {
      throw mapBackupError(error)
    }
  })

  app.post('/api/backups/:id/restore', async (request, reply) => {
    accounts.requireBackupAdmin(request)
    try {
      const result = await backups.restoreVersion(request.params.id, {
        createSafetyBackup: true,
      })
      return ok(reply, result)
    } catch (error) {
      throw mapBackupError(error)
    }
  })

  app.delete('/api/backups/:id', async (request, reply) => {
    accounts.requireBackupAdmin(request)
    try {
      const result = await backups.deleteVersion(request.params.id)
      return ok(reply, result)
    } catch (error) {
      throw mapBackupError(error)
    }
  })

  app.post('/api/backups/prune', async (request, reply) => {
    accounts.requireBackupAdmin(request)
    const keepCount = Number(request.body?.keepCount)
    try {
      const result = await backups.pruneVersions({ keepCount })
      return ok(reply, result)
    } catch (error) {
      throw mapBackupError(error)
    }
  })
}
