import { randomBytes, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { ApiError, ErrorCode, ok } from '../api.mjs'

export const DEFAULT_FEEDBACK_EMAIL =
  (process.env.KARMA_FEEDBACK_EMAIL ?? '').trim() || '2460131004@qq.com'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function isValidEmail(value) {
  return typeof value === 'string' && value.length <= 254 && EMAIL_RE.test(value)
}

function tokenMatches(provided, expected) {
  if (!provided || !expected) return false
  const a = Buffer.from(provided, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

function extractBearerToken(header) {
  if (typeof header !== 'string') return ''
  const match = header.match(/^Bearer\s+(.+)$/i)
  return match ? match[1].trim() : ''
}

function writeJsonAtomic(filePath, data) {
  mkdirSync(dirname(filePath), { recursive: true })
  const tmp = `${filePath}.tmp.${process.pid}.${randomBytes(4).toString('hex')}`
  writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8')
  renameSync(tmp, filePath)
}

export function registerAppConfigRoutes(
  app,
  { dbPath, accounts, releaseApiToken = '' },
) {
  const isMemory = !dbPath || dbPath === ':memory:'
  const configPath = isMemory
    ? null
    : join(dirname(resolve(dbPath)), 'app-config.json')
  let memoryConfig = { feedbackEmail: DEFAULT_FEEDBACK_EMAIL }

  function readConfig() {
    if (!configPath) return { ...memoryConfig }
    if (!existsSync(configPath)) {
      return { feedbackEmail: DEFAULT_FEEDBACK_EMAIL }
    }
    try {
      const parsed = JSON.parse(readFileSync(configPath, 'utf8'))
      const email =
        typeof parsed?.feedbackEmail === 'string' && isValidEmail(parsed.feedbackEmail.trim())
          ? parsed.feedbackEmail.trim()
          : DEFAULT_FEEDBACK_EMAIL
      return { feedbackEmail: email }
    } catch {
      return { feedbackEmail: DEFAULT_FEEDBACK_EMAIL }
    }
  }

  function saveConfig(next) {
    if (!configPath) {
      memoryConfig = { ...next }
      return memoryConfig
    }
    writeJsonAtomic(configPath, next)
    return next
  }

  app.get('/api/app-config', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store')
    return ok(reply, readConfig())
  })

  app.put('/api/app-config', async (request, reply) => {
    const bearer = extractBearerToken(request.headers.authorization)
    const tokenOk =
      releaseApiToken.length >= 32 && tokenMatches(bearer, releaseApiToken)

    if (!tokenOk) {
      const user = accounts.requireSession(request)
      if (!user.isOwner) {
        throw new ApiError(403, ErrorCode.FORBIDDEN, '仅主账号管理员可修改反馈邮箱')
      }
    }

    const body = request.body ?? {}
    const rawEmail =
      typeof body.feedbackEmail === 'string' ? body.feedbackEmail.trim() : ''
    if (!rawEmail) {
      const saved = saveConfig({ feedbackEmail: DEFAULT_FEEDBACK_EMAIL })
      reply.header('Cache-Control', 'no-store')
      return ok(reply, saved)
    }
    if (!isValidEmail(rawEmail)) {
      throw new ApiError(400, ErrorCode.INVALID_REQUEST, '请输入有效的邮箱地址')
    }
    const saved = saveConfig({ feedbackEmail: rawEmail })
    reply.header('Cache-Control', 'no-store')
    return ok(reply, saved)
  })
}
