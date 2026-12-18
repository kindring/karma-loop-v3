import {
  randomBytes,
  randomInt,
  createHash,
  createHmac,
  scrypt,
  timingSafeEqual,
} from 'node:crypto'
import { promisify } from 'node:util'
import { ApiError, ErrorCode } from './api.mjs'
import { randomUUID } from 'node:crypto'
import {
  addSession,
  claimRegistrationCode,
  deleteSession,
  loginUser,
  reserveMailAttempt,
  finishMailAttempt,
  cleanMailAttempts,
  sessionUser as findSessionUser,
  userExists,
} from './db.mjs'

const scryptAsync = promisify(scrypt)
const SESSION_SECONDS = 7 * 24 * 60 * 60
const COOKIE_NAME = 'kl_session'
const CODE_LIFETIME_MS = 10 * 60 * 1000

async function hashPassword(password) {
  const salt = randomBytes(16)
  const hash = await scryptAsync(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024,
  })
  return `scrypt$32768$8$3$${salt.toString('hex')}$${hash.toString('hex')}`
}

async function verifyPassword(password, encoded) {
  const [algorithm, n, r, p, saltHex, hashHex] = encoded.split('$')
  if (algorithm !== 'scrypt' || !saltHex || !hashHex) return false
  const expected = Buffer.from(hashHex, 'hex')
  const actual = await scryptAsync(
    password,
    Buffer.from(saltHex, 'hex'),
    expected.length,
    {
      N: Number(n),
      r: Number(r),
      p: Number(p),
      maxmem: 64 * 1024 * 1024,
    },
  )
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex')
}

function readToken(request) {
  const authHeader = request.headers.authorization
  if (typeof authHeader === 'string') {
    const match = /^Bearer\s+(\S+)$/i.exec(authHeader.trim())
    if (match?.[1]) return match[1]
  }
  return (
    request.headers.cookie
      ?.split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${COOKIE_NAME}=`))
      ?.slice(COOKIE_NAME.length + 1) ?? null
  )
}

/**
 * Response protocol negotiation flag ONLY (never treated as a trusted client identity
 * or used to bypass authentication, authorization, or rate limiting).
 */
export function isNativeClientRequest(request) {
  const value = request?.headers?.['x-karma-client']
  return typeof value === 'string' && value.trim().toLowerCase() === 'native-app'
}

export function emailFrom(body) {
  const email = String(body?.email ?? '')
    .trim()
    .toLowerCase()
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new ApiError(400, ErrorCode.INVALID_REQUEST, '邮箱格式无效')
  return email
}

export function validRegistration(body) {
  const email = emailFrom(body)
  const password = body?.password
  if (
    typeof password !== 'string' ||
    password.length < 10 ||
    password.length > 128
  )
    throw new ApiError(400, ErrorCode.INVALID_REQUEST, '密码需为 10–128 个字符')
  if (typeof body?.code !== 'string' || !/^\d{6}$/.test(body.code))
    throw new ApiError(400, ErrorCode.INVALID_REQUEST, '请输入 6 位验证码')
  return { email, password, code: body.code }
}

export function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    isOwner: user.parent_user_id === null,
  }
}

export function isLocalSetupRequest(request) {
  const local = (value) =>
    ['localhost', '127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(value ?? '')
  const hostname = new URL(`http://${request.headers.host ?? 'localhost'}`)
    .hostname
  return local(hostname) && local(request.raw.socket.remoteAddress)
}

function maskedEmail(email) {
  const [local, domain] = email.split('@')
  return `${local.slice(0, 1)}***@${domain}`
}

export function createAuthService(
  db,
  { secureCookie, mailProvider, codeSecret, onSessionRevoked },
) {
  const loginAttempts = new Map()

  function sessionUser(request) {
    const token = readToken(request)
    if (!token || token.startsWith('kl_dev_')) return null
    return findSessionUser(db, tokenHash(token), Date.now())
  }

  function issueSession(reply, userId) {
    const token = randomBytes(32).toString('hex')
    addSession(
      db,
      tokenHash(token),
      userId,
      Date.now() + SESSION_SECONDS * 1000,
    )
    reply.header(
      'Set-Cookie',
      `${COOKIE_NAME}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_SECONDS}${secureCookie ? '; Secure' : ''}`,
    )
    return token
  }

  function logout(request, reply) {
    const token = readToken(request)
    if (token) {
      const hash = tokenHash(token)
      deleteSession(db, hash)
      onSessionRevoked?.(hash)
    }
    reply.header(
      'Set-Cookie',
      `${COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secureCookie ? '; Secure' : ''}`,
    )
  }

  function codeDigest(email, purpose, requesterId, code) {
    return `hmac$${createHmac('sha256', codeSecret)
      .update(JSON.stringify([email, purpose, requesterId, code]))
      .digest('hex')}`
  }

  async function matchesCode(email, purpose, requesterId, code, encoded) {
    if (encoded.startsWith('hmac$')) {
      const expected = Buffer.from(encoded.slice(5), 'hex')
      const actual = Buffer.from(
        codeDigest(email, purpose, requesterId, code).slice(5),
        'hex',
      )
      return (
        expected.length === actual.length && timingSafeEqual(expected, actual)
      )
    }
    return verifyPassword(code, encoded)
  }

  async function requestCode(
    email,
    purpose,
    requesterId,
    clientIp = 'unknown',
    diagnostic = null,
    { requireExistingUser = false } = {},
  ) {
    const logMail = (status, extra = {}) =>
      diagnostic?.logger?.info({
        event: 'mail_send',
        requestId: diagnostic.requestId,
        purpose,
        email: maskedEmail(email),
        status,
        ...extra,
      })
    if (mailProvider.enabled === false) {
      logMail('disabled')
      throw new ApiError(503, ErrorCode.MAIL_UNAVAILABLE, '邮件服务未配置，请联系管理员')
    }
    const now = Date.now()
    cleanMailAttempts(db, now)
    if (requireExistingUser) {
      if (!loginUser(db, email))
        throw new ApiError(404, ErrorCode.NOT_FOUND, '未找到该邮箱对应的可用账号')
    } else if (userExists(db, email)) {
      throw new ApiError(409, ErrorCode.CONFLICT, '邮箱已被使用')
    }
    const id = randomUUID()
    const reservation = reserveMailAttempt(db, {
      id,
      email,
      purpose,
      requesterId,
      clientIp,
      now,
    })
    if (!reservation.allowed) {
      logMail('rate_limited')
      throw new ApiError(
        429,
        ErrorCode.RATE_LIMITED,
        '发送过于频繁，请稍后再试',
        {
          nextAllowedAt: reservation.nextAllowedAt,
          retryAfter: Math.ceil((reservation.nextAllowedAt - now) / 1000),
        },
      )
    }
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
    const codeHash = codeDigest(email, purpose, requesterId, code)
    let result
    try {
      result = await mailProvider.sendVerificationCode(email, code, purpose)
      if (!result?.messageId)
        throw Object.assign(new Error('missing message id'), {
          unknown: true,
          category: 'unknown',
          providerCode: 'MISSING_MESSAGE_ID',
        })
    } catch (error) {
      const status = error.unknown ? 'unknown' : 'failed'
      finishMailAttempt(db, {
        id,
        email,
        purpose,
        requesterId,
        status,
        errorCategory: error.category ?? 'unknown',
      })
      logMail(status, {
        errorCategory: error.category ?? 'unknown',
        providerCode: error.providerCode ?? 'UNCLASSIFIED_ERROR',
      })
      throw new ApiError(
        503,
        ErrorCode.MAIL_UNAVAILABLE,
        '邮件服务暂时不可用，请稍后重试',
        { nextAllowedAt: reservation.nextAllowedAt },
      )
    }
    finishMailAttempt(db, {
      id,
      email,
      purpose,
      requesterId,
      codeHash,
      now,
      expiresAt: now + CODE_LIFETIME_MS,
      status: 'accepted',
      messageId: result.messageId,
    })
    logMail('accepted', { messageId: result.messageId })
    return { nextAllowedAt: reservation.nextAllowedAt }
  }

  async function verifyCode(email, purpose, requesterId, code) {
    const challenge = claimRegistrationCode(
      db,
      email,
      purpose,
      requesterId,
      Date.now(),
    )
    if (
      !challenge ||
      !(await matchesCode(
        email,
        purpose,
        requesterId,
        code,
        challenge.code_hash,
      ))
    )
      throw new ApiError(400, ErrorCode.INVALID_CODE, '验证码错误或已过期')
    return { purpose, hash: challenge.code_hash }
  }

  async function login(request, reply) {
    const body = request.body
    const username = String(body?.email ?? body?.username ?? '')
      .trim()
      .toLowerCase()
    const attemptKey = `${request.raw.socket.remoteAddress}:${username.slice(0, 32)}`
    const previous = loginAttempts.get(attemptKey)
    if (previous?.until > Date.now() && previous.count >= 5)
      throw new ApiError(429, ErrorCode.RATE_LIMITED, '尝试过多，请稍后再试')
    const user = loginUser(db, username)
    if (
      !user ||
      typeof body?.password !== 'string' ||
      !(await verifyPassword(body.password, user.password_hash))
    ) {
      loginAttempts.set(attemptKey, {
        count: (previous?.until > Date.now() ? previous.count : 0) + 1,
        until: Date.now() + 10 * 60 * 1000,
      })
      throw new ApiError(401, ErrorCode.INVALID_CREDENTIALS, '邮箱或密码错误')
    }
    loginAttempts.delete(attemptKey)
    const sessionToken = issueSession(reply, user.id)
    return isNativeClientRequest(request)
      ? { ...publicUser(user), sessionToken }
      : publicUser(user)
  }

  function clearLoginAttempts(username) {
    const suffix = `:${String(username ?? '').trim().toLowerCase().slice(0, 32)}`
    for (const key of loginAttempts.keys()) {
      if (key.endsWith(suffix)) loginAttempts.delete(key)
    }
  }

  return {
    sessionUser,
    issueSession,
    logout,
    requestCode,
    verifyCode,
    login,
    clearLoginAttempts,
    hashPassword,
  }
}
