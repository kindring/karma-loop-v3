import { createHash, createHmac, randomBytes, randomInt, randomUUID } from 'node:crypto'
import { ApiError, ErrorCode } from './api.mjs'
import {
  claimDevicePairCode,
  createDevicePairCode,
  findActiveDeviceByTokenHash,
  getData,
  getDeviceMutation,
  getOrCreateAccountFingerprint,
  listUserDevices,
  normalizeData,
  purgeExpiredDeviceMutations,
  revokeUserDevice,
  saveDeviceMutation,
  touchDeviceLastUsed,
  updateData,
  withImmediateTransaction,
} from './db.mjs'
import {
  applyCreateCheckIn,
  applyUndoCheckIn,
  calculateHabitProgress,
  calculateHabitStreak,
  classifyHabitType,
  computeKarmaSummary,
  DEFAULT_TIMEZONE,
  findHabitContext,
  getDateKeyInTimeZone,
  getTimeZoneOffsetMinutes,
  isValidTimeZone,
  listAllHabitsWithPlan,
  normalizeTimeZone,
} from '../shared/habit-domain.mjs'

export const DEVICE_API_VERSION = 'kl-d01.v1'
export const DEVICE_TOKEN_PREFIX = 'kl_dev_'
export const ALLOWED_DEVICE_SCOPES = Object.freeze([
  'device:read',
  'device:checkin',
  'device:timer',
])
export const DEFAULT_DEVICE_SCOPES = Object.freeze([...ALLOWED_DEVICE_SCOPES])

const PAIR_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
const PAIR_CODE_TTL_MS = 5 * 60 * 1000
const DEVICE_TOKEN_TTL_MS = 365 * 24 * 60 * 60 * 1000
const OFFLINE_PAST_WINDOW_MS = 14 * 24 * 60 * 60 * 1000
const OFFLINE_FUTURE_SKEW_MS = 5 * 60 * 1000
const MUTATION_RETENTION_MS = 30 * 24 * 60 * 60 * 1000
const MAX_BATCH_MUTATIONS = 50
const MUTATION_ID_RE = /^[A-Za-z0-9._:-]{8,64}$/

function sha256Hex(value) {
  return createHash('sha256').update(String(value)).digest('hex')
}

function generatePairCode() {
  let out = ''
  for (let i = 0; i < 6; i += 1) {
    out += PAIR_ALPHABET[randomInt(0, PAIR_ALPHABET.length)]
  }
  return out
}

function readBearerToken(request) {
  const header = request?.headers?.authorization
  if (typeof header !== 'string') return null
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim())
  return match?.[1] ?? null
}

function sanitizeScopes(rawScopes) {
  if (rawScopes === undefined || rawScopes === null) {
    return [...DEFAULT_DEVICE_SCOPES]
  }
  if (!Array.isArray(rawScopes) || rawScopes.length === 0) {
    throw new ApiError(400, ErrorCode.INVALID_REQUEST, '设备权限 scopes 无效')
  }
  const unique = []
  for (const item of rawScopes) {
    if (typeof item !== 'string' || !ALLOWED_DEVICE_SCOPES.includes(item)) {
      throw new ApiError(400, ErrorCode.INVALID_REQUEST, `不支持的设备权限：${String(item)}`)
    }
    if (!unique.includes(item)) unique.push(item)
  }
  return unique
}

function sanitizeDeviceName(raw, fallback = 'Karma Hub') {
  if (raw === undefined || raw === null || raw === '') return fallback
  if (typeof raw !== 'string') {
    throw new ApiError(400, ErrorCode.INVALID_REQUEST, '设备名称格式无效')
  }
  const clean = raw.trim()
  if (clean.length < 1 || clean.length > 40) {
    throw new ApiError(400, ErrorCode.INVALID_REQUEST, '设备名称需为 1–40 个字符')
  }
  return clean
}

function resolveTimezone(explicitTz, deviceTz) {
  if (explicitTz !== undefined && explicitTz !== null && explicitTz !== '') {
    if (!isValidTimeZone(String(explicitTz))) {
      throw new ApiError(400, ErrorCode.INVALID_REQUEST, '时区格式无效，请使用标准 IANA 时区（如 Asia/Shanghai）')
    }
    return String(explicitTz).trim()
  }
  return normalizeTimeZone(deviceTz, DEFAULT_TIMEZONE)
}

function validateMutationId(raw) {
  if (typeof raw !== 'string' || !MUTATION_ID_RE.test(raw)) {
    throw new ApiError(
      400,
      ErrorCode.INVALID_REQUEST,
      'clientMutationId 须为 8–64 位字母、数字或 . _ : -',
    )
  }
  return raw
}

function resolveAndValidateOccurredAt(rawOccurredAt, nowMs) {
  if (rawOccurredAt === undefined || rawOccurredAt === null || rawOccurredAt === '') {
    return { ok: true, iso: new Date(nowMs).toISOString() }
  }
  if (typeof rawOccurredAt !== 'string') {
    return { ok: false, code: ErrorCode.INVALID_REQUEST, message: '打卡时间格式无效' }
  }
  const parsed = Date.parse(rawOccurredAt)
  if (!Number.isFinite(parsed)) {
    return { ok: false, code: ErrorCode.INVALID_REQUEST, message: '打卡时间格式无效' }
  }
  if (parsed < nowMs - OFFLINE_PAST_WINDOW_MS) {
    return {
      ok: false,
      code: ErrorCode.INVALID_REQUEST,
      message: '离线事件超出允许的 14 天有效期',
    }
  }
  if (parsed > nowMs + OFFLINE_FUTURE_SKEW_MS) {
    return {
      ok: false,
      code: ErrorCode.INVALID_REQUEST,
      message: '设备时间异常（晚于服务端时间超过 5 分钟）',
    }
  }
  return { ok: true, iso: new Date(parsed).toISOString() }
}

function buildDeviceTodayHabit(entry, data, nowDate, timeZone) {
  const { habit, planId, effectiveSchedule } = entry
  const checkIns = Array.isArray(data?.checkIns) ? data.checkIns : []
  const timedActivities = Array.isArray(data?.timedActivities)
    ? data.timedActivities
    : []
  const progress = calculateHabitProgress(
    habit,
    checkIns,
    nowDate,
    effectiveSchedule,
    timeZone,
  )
  const streak = calculateHabitStreak(
    habit,
    checkIns,
    nowDate,
    effectiveSchedule,
    timeZone,
  )
  const habitType = classifyHabitType(habit)
  const activeTimer =
    timedActivities.find((t) => t?.habitId === habit.id && !t.endedAt) ?? null
  return {
    id: habit.id,
    name: habit.name,
    planId,
    iconId: habit.iconId ?? null,
    habitType,
    allowMultipleCheckInsPerDay: Boolean(habit.allowMultipleCheckInsPerDay),
    schedule: {
      period: effectiveSchedule?.period ?? habit.schedule?.period ?? 'day',
      interval: effectiveSchedule?.interval ?? habit.schedule?.interval ?? 1,
    },
    todayCount: progress.todayCount,
    isCompletedToday: progress.isCompletedToday,
    periodProgress: progress.periodProgress,
    periodTarget: progress.periodTarget,
    unit: progress.unit,
    canCheckIn: habitType === 'timed' ? false : progress.canCheckIn,
    streak: {
      completedStreak: streak.completedStreak,
      bonusPoints: streak.bonusPoints,
      effectiveKarmaPoints: streak.effectiveKarmaPoints,
    },
    todayCheckInIds: progress.todayCheckInIds,
    activeTimer: activeTimer
      ? {
          id: activeTimer.id,
          title: activeTimer.title,
          habitId: activeTimer.habitId ?? null,
          visionId: activeTimer.visionId ?? null,
          startedAt: activeTimer.startedAt,
          autoEndAt: activeTimer.autoEndAt ?? null,
          expectedDurationMinutes: habit.expectedDurationMinutes ?? null,
        }
      : null,
  }
}

export function isPrivateLanIp(rawIp) {
  if (typeof rawIp !== 'string' || !rawIp.trim()) return false
  let ip = rawIp.trim().toLowerCase()
  if (ip.startsWith('::ffff:')) ip = ip.slice(7)
  if (ip === '::1' || ip === 'localhost') return true
  if (/^(fc|fd)[0-9a-f]{2}:/.test(ip)) return true
  if (/^fe[89ab][0-9a-f]:/.test(ip)) return true
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip)
  if (!v4) return false
  const a = Number(v4[1])
  const b = Number(v4[2])
  const c = Number(v4[3])
  const d = Number(v4[4])
  if ([a, b, c, d].some((n) => n < 0 || n > 255)) return false
  if (a === 127 || a === 10) return true
  if (a === 192 && b === 168) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 169 && b === 254) return true
  return false
}

export function isLanPairRequest(request) {
  const socketIp = request?.raw?.socket?.remoteAddress ?? ''
  if (!isPrivateLanIp(socketIp)) return false
  const xRealIp = request?.headers?.['x-real-ip']
  if (typeof xRealIp === 'string' && xRealIp.trim() && !isPrivateLanIp(xRealIp.trim())) {
    return false
  }
  const xff = request?.headers?.['x-forwarded-for']
  if (typeof xff === 'string' && xff.trim()) {
    const firstIp = xff.split(',')[0]?.trim() ?? ''
    if (firstIp && !isPrivateLanIp(firstIp)) {
      return false
    }
  }
  return true
}

export function createDeviceService(
  db,
  {
    codeSecret,
    now = () => Date.now(),
    lanOnlyPairing = process.env.KARMA_DEVICE_PAIR_LAN_ONLY !== '0',
    onDataCommitted,
    onDeviceRevoked,
  } = {},
) {
  const secret = codeSecret || randomBytes(32).toString('hex')

  // In-memory sliding window rate limiters
  const pairCodeLimits = new Map() // userId -> number[] timestamps
  const claimFailLimits = new Map() // ip -> { fails: number[], lockUntil: number }
  const deviceReadLimits = new Map() // deviceId -> number[]
  const deviceWriteLimits = new Map() // deviceId -> number[]

  function checkSlidingLimit(store, key, maxCount, windowMs, nowMs) {
    const arr = (store.get(key) ?? []).filter((ts) => ts > nowMs - windowMs)
    if (arr.length >= maxCount) {
      store.set(key, arr)
      const retryAfter = Math.max(1, Math.ceil((arr[0] + windowMs - nowMs) / 1000))
      throw new ApiError(429, ErrorCode.RATE_LIMITED, '请求过于频繁，请稍后再试', {
        retryAfter,
      })
    }
    arr.push(nowMs)
    store.set(key, arr)
  }

  function pairCodeHash(rawCode) {
    return createHmac('sha256', secret)
      .update(`device-pair:${String(rawCode).trim().toUpperCase()}`)
      .digest('hex')
  }

  function issuePairCode(userId, body = {}) {
    const nowMs = now()
    checkSlidingLimit(pairCodeLimits, userId, 10, 10 * 60_000, nowMs)
    const deviceName = sanitizeDeviceName(body?.deviceName, 'Karma Hub')
    const scopes = sanitizeScopes(body?.scopes)
    const timezone = resolveTimezone(body?.timezone, DEFAULT_TIMEZONE)
    const pairCode = generatePairCode()
    const expiresAt = nowMs + PAIR_CODE_TTL_MS
    createDevicePairCode(db, {
      codeHash: pairCodeHash(pairCode),
      userId,
      deviceName,
      scopes,
      timezone,
      expiresAt,
      nowMs,
    })
    return {
      pairCode,
      expiresAt: new Date(expiresAt).toISOString(),
      expiresInSeconds: Math.floor(PAIR_CODE_TTL_MS / 1000),
      deviceName,
      scopes,
      timezone,
    }
  }

  function claimPairCode(body = {}, clientIp = 'unknown', request = null) {
    if (lanOnlyPairing && request && !isLanPairRequest(request)) {
      throw new ApiError(
        403,
        ErrorCode.FORBIDDEN,
        '仅允许局域网内设备发起配对连接',
      )
    }
    const nowMs = now()
    const ipState = claimFailLimits.get(clientIp) ?? { fails: [], lockUntil: 0 }
    if (ipState.lockUntil > nowMs) {
      const retryAfter = Math.max(1, Math.ceil((ipState.lockUntil - nowMs) / 1000))
      throw new ApiError(429, ErrorCode.RATE_LIMITED, '配对失败次数过多，请稍后再试', {
        retryAfter,
      })
    }
    const recent1m = ipState.fails.filter((ts) => ts > nowMs - 60_000)
    if (recent1m.length >= 5) {
      const retryAfter = Math.max(1, Math.ceil((recent1m[0] + 60_000 - nowMs) / 1000))
      throw new ApiError(429, ErrorCode.RATE_LIMITED, '配对请求过于频繁，请稍后再试', {
        retryAfter,
      })
    }

    const rawCode = String(body?.pairCode ?? '').trim().toUpperCase()
    const recordFailure = () => {
      const fails = [...ipState.fails.filter((ts) => ts > nowMs - 10 * 60_000), nowMs]
      const lockUntil = fails.length >= 10 ? nowMs + 15 * 60_000 : 0
      claimFailLimits.set(clientIp, { fails, lockUntil })
    }

    if (!/^[23456789A-HJ-NP-Z]{6}$/.test(rawCode)) {
      recordFailure()
      throw new ApiError(400, ErrorCode.INVALID_CODE, '配对码无效或已过期')
    }

    const deviceNameOverride =
      body?.deviceName !== undefined && body?.deviceName !== ''
        ? sanitizeDeviceName(body.deviceName)
        : null
    const hardwareId =
      typeof body?.hardwareId === 'string' && body.hardwareId.trim()
        ? body.hardwareId.trim().slice(0, 64)
        : null
    const firmwareVersion =
      typeof body?.firmwareVersion === 'string' && body.firmwareVersion.trim()
        ? body.firmwareVersion.trim().slice(0, 32)
        : null

    const rawToken = `${DEVICE_TOKEN_PREFIX}${randomBytes(32).toString('hex')}`
    const deviceId = `dev-${randomUUID()}`
    const claimed = claimDevicePairCode(db, {
      codeHash: pairCodeHash(rawCode),
      deviceId,
      tokenHash: sha256Hex(rawToken),
      deviceNameOverride,
      hardwareId,
      firmwareVersion,
      nowMs,
      tokenExpiresAt: nowMs + DEVICE_TOKEN_TTL_MS,
    })

    if (!claimed) {
      recordFailure()
      throw new ApiError(400, ErrorCode.INVALID_CODE, '配对码无效、已过期或已被使用')
    }

    claimFailLimits.delete(clientIp)
    return {
      deviceId: claimed.deviceId,
      deviceName: claimed.deviceName,
      deviceToken: rawToken,
      accountFingerprint: getOrCreateAccountFingerprint(db, claimed.userId),
      scopes: claimed.scopes,
      timezone: claimed.timezone,
      tzOffsetMinutes: getTimeZoneOffsetMinutes(new Date(nowMs), claimed.timezone),
      pairedAt: claimed.pairedAt,
      expiresAt: claimed.expiresAt,
    }
  }

  function listBindings(userId) {
    return { devices: listUserDevices(db, userId) }
  }

  function revokeBinding(userId, deviceId) {
    const revoked = revokeUserDevice(db, userId, deviceId, new Date(now()).toISOString())
    if (!revoked) {
      throw new ApiError(404, ErrorCode.NOT_FOUND, '设备绑定不存在')
    }
    onDeviceRevoked?.(deviceId)
    return revoked
  }

  function requireDevice(request, requiredScope, kind = 'read') {
    const rawToken = readBearerToken(request)
    if (!rawToken || !rawToken.startsWith(DEVICE_TOKEN_PREFIX)) {
      throw new ApiError(401, ErrorCode.UNAUTHENTICATED, '设备凭证无效或缺失')
    }
    const nowMs = now()
    const device = findActiveDeviceByTokenHash(db, sha256Hex(rawToken), nowMs)
    if (!device) {
      throw new ApiError(401, ErrorCode.UNAUTHENTICATED, '设备凭证无效、已过期或已吊销')
    }
    if (requiredScope && !device.scopes.includes(requiredScope)) {
      throw new ApiError(403, ErrorCode.FORBIDDEN, '设备缺少所需操作权限')
    }
    if (kind === 'write') {
      checkSlidingLimit(deviceWriteLimits, device.id, 30, 60_000, nowMs)
    } else {
      checkSlidingLimit(deviceReadLimits, device.id, 60, 60_000, nowMs)
    }
    touchDeviceLastUsed(db, device.id, new Date(nowMs).toISOString())
    request.deviceId = device.id
    return device
  }

  function getToday(device, query = {}) {
    const nowMs = now()
    const nowDate = new Date(nowMs)
    const timezone = resolveTimezone(query?.timezone, device.timezone)
    const snapshot = getData(db, device.userId)
    if (!snapshot) {
      throw new ApiError(404, ErrorCode.NOT_FOUND, '账号数据不存在')
    }
    const data = normalizeData(snapshot.data) ?? snapshot.data
    const dateKey = getDateKeyInTimeZone(nowDate, timezone)
    const tzOffsetMinutes = getTimeZoneOffsetMinutes(nowDate, timezone)
    const karma = computeKarmaSummary(data, nowDate, timezone)

    const filterPlanId =
      typeof query?.planId === 'string' && query.planId.trim()
        ? query.planId.trim()
        : null
    const allEntries = listAllHabitsWithPlan(data)
    const filteredEntries = filterPlanId
      ? allEntries.filter((entry) => entry.planId === filterPlanId)
      : allEntries

    const total = filteredEntries.length
    const hasExplicitLimit =
      query?.limit !== undefined && query?.limit !== null && query?.limit !== ''
    const safeOffset = Math.max(0, Math.floor(Number(query?.offset) || 0))
    const safeLimit = hasExplicitLimit
      ? Math.max(1, Math.min(200, Math.floor(Number(query.limit) || 50)))
      : total || 1
    const slicedEntries = hasExplicitLimit
      ? filteredEntries.slice(safeOffset, safeOffset + safeLimit)
      : filteredEntries.slice(safeOffset)
    const hasMore = safeOffset + slicedEntries.length < total

    const habits = slicedEntries.map((entry) =>
      buildDeviceTodayHabit(entry, data, nowDate, timezone),
    )

    const timedActivities = Array.isArray(data.timedActivities)
      ? data.timedActivities
      : []
    const activeTimers = timedActivities
      .filter((t) => t && !t.endedAt)
      .map((t) => ({
        id: t.id,
        title: t.title,
        habitId: t.habitId ?? null,
        visionId: t.visionId ?? null,
        startedAt: t.startedAt,
        autoEndAt: t.autoEndAt ?? null,
      }))

    const plans = (Array.isArray(data.habitPlans) ? data.habitPlans : []).map(
      (plan) => ({
        id: plan.id,
        name: plan.name,
        ...(plan.schedule ? { schedule: plan.schedule } : {}),
      }),
    )

    const etag = `W/"dev-u${device.userId}-r${snapshot.revision}-d${dateKey}-tz${timezone}-p${filterPlanId ?? 'all'}-o${safeOffset}-l${hasExplicitLimit ? safeLimit : 'all'}"`

    return {
      etag,
      payload: {
        apiVersion: DEVICE_API_VERSION,
        serverTime: nowDate.toISOString(),
        dateKey,
        timezone,
        tzOffsetMinutes,
        revision: snapshot.revision,
        karma,
        activePlanId: data.activePlanId ?? '',
        plans,
        habits,
        paging: {
          total,
          offset: safeOffset,
          limit: hasExplicitLimit ? safeLimit : total,
          hasMore,
          nextOffset: hasMore ? safeOffset + slicedEntries.length : null,
        },
        activeTimers,
      },
    }
  }

  function createCheckIn(device, body = {}) {
    const nowMs = now()
    const clientMutationId = validateMutationId(body?.clientMutationId)
    const habitId = typeof body?.habitId === 'string' ? body.habitId.trim() : ''
    if (!habitId) {
      throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'habitId 不能为空')
    }
    const timezone = resolveTimezone(body?.timezone, device.timezone)
    const note =
      typeof body?.note === 'string' && body.note.trim()
        ? body.note.trim().slice(0, 200)
        : undefined
    const canonicalRequest = {
      type: 'checkin.create',
      habitId,
      occurredAt: body?.occurredAt ?? null,
      timezone,
      note: note ?? null,
    }
    const requestHash = sha256Hex(JSON.stringify(canonicalRequest))

    const txOut = withImmediateTransaction(db, () => {
      purgeExpiredDeviceMutations(db, nowMs)
      const existing = getDeviceMutation(db, device.userId, clientMutationId, nowMs)
      if (existing) {
        if (existing.requestHash !== requestHash) {
          throw new ApiError(
            409,
            ErrorCode.CONFLICT,
            '幂等键冲突：相同 clientMutationId 对应不同请求内容',
          )
        }
        return {
          statusCode: 200,
          payload: {
            ...existing.result,
            status: 'duplicate',
            idempotentReplay: true,
          },
        }
      }

      const timeCheck = resolveAndValidateOccurredAt(body?.occurredAt, nowMs)
      if (!timeCheck.ok) {
        throw new ApiError(400, timeCheck.code, timeCheck.message)
      }

      const snapshot = getData(db, device.userId)
      if (!snapshot) {
        throw new ApiError(404, ErrorCode.NOT_FOUND, '账号数据不存在')
      }
      const data = normalizeData(snapshot.data) ?? snapshot.data
      const checkInId = `dev-ci-${randomUUID()}`
      const applied = applyCreateCheckIn(data, {
        habitId,
        checkInId,
        occurredAt: timeCheck.iso,
        note,
        timeZone: timezone,
      })
      if (!applied.ok) {
        throw new ApiError(applied.status, applied.code, applied.message)
      }

      const nextRevision = updateData(
        db,
        device.userId,
        snapshot.revision,
        applied.nextData,
      )
      if (nextRevision === null) {
        throw new ApiError(409, ErrorCode.REVISION_CONFLICT, '数据版本冲突，请重试')
      }

      const nowDate = new Date(nowMs)
      const ctx = findHabitContext(applied.nextData, habitId)
      const habitProgress = ctx
        ? buildDeviceTodayHabit(ctx, applied.nextData, nowDate, timezone)
        : null
      const karma = computeKarmaSummary(applied.nextData, nowDate, timezone)

      const result = {
        status: 'applied',
        idempotentReplay: false,
        revision: nextRevision,
        checkIn: applied.checkIn,
        habitProgress,
        karma,
      }
      saveDeviceMutation(db, {
        userId: device.userId,
        deviceId: device.id,
        clientMutationId,
        mutationType: 'checkin.create',
        requestHash,
        result,
        nowMs,
        expiresAt: nowMs + MUTATION_RETENTION_MS,
      })
      return { statusCode: 201, payload: result }
    })
    if (!txOut.payload.idempotentReplay && Number.isSafeInteger(txOut.payload.revision)) {
      onDataCommitted?.(device.userId, {
        revision: txOut.payload.revision,
        changedDomains: ['habit', 'karma'],
      })
    }
    return txOut
  }

  function deleteCheckIn(device, { checkInId, clientMutationId, timezone: rawTz }) {
    const nowMs = now()
    const cleanId = typeof checkInId === 'string' ? checkInId.trim() : ''
    if (!cleanId) {
      throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'checkInId 无效')
    }
    const timezone = resolveTimezone(rawTz, device.timezone)
    const mutationId =
      clientMutationId !== undefined && clientMutationId !== null && clientMutationId !== ''
        ? validateMutationId(String(clientMutationId))
        : null
    const requestHash = sha256Hex(
      JSON.stringify({ type: 'checkin.delete', checkInId: cleanId }),
    )

    const txOut = withImmediateTransaction(db, () => {
      purgeExpiredDeviceMutations(db, nowMs)
      if (mutationId) {
        const existing = getDeviceMutation(db, device.userId, mutationId, nowMs)
        if (existing) {
          if (existing.requestHash !== requestHash) {
            throw new ApiError(
              409,
              ErrorCode.CONFLICT,
              '幂等键冲突：相同 clientMutationId 对应不同请求内容',
            )
          }
          return {
            statusCode: 200,
            payload: {
              ...existing.result,
              status: 'duplicate',
              idempotentReplay: true,
            },
          }
        }
      }

      const snapshot = getData(db, device.userId)
      if (!snapshot) {
        throw new ApiError(404, ErrorCode.NOT_FOUND, '账号数据不存在')
      }
      const data = normalizeData(snapshot.data) ?? snapshot.data
      const undone = applyUndoCheckIn(data, cleanId)
      if (!undone.ok) {
        throw new ApiError(undone.status, undone.code, undone.message)
      }

      const nextRevision = updateData(
        db,
        device.userId,
        snapshot.revision,
        undone.nextData,
      )
      if (nextRevision === null) {
        throw new ApiError(409, ErrorCode.REVISION_CONFLICT, '数据版本冲突，请重试')
      }

      const karma = computeKarmaSummary(undone.nextData, new Date(nowMs), timezone)
      const result = {
        status: 'applied',
        idempotentReplay: false,
        revision: nextRevision,
        deletedCheckInId: cleanId,
        karma,
      }
      if (mutationId) {
        saveDeviceMutation(db, {
          userId: device.userId,
          deviceId: device.id,
          clientMutationId: mutationId,
          mutationType: 'checkin.delete',
          requestHash,
          result,
          nowMs,
          expiresAt: nowMs + MUTATION_RETENTION_MS,
        })
      }
      return { statusCode: 200, payload: result }
    })
    if (!txOut.payload.idempotentReplay && Number.isSafeInteger(txOut.payload.revision)) {
      onDataCommitted?.(device.userId, {
        revision: txOut.payload.revision,
        changedDomains: ['habit', 'karma'],
      })
    }
    return txOut
  }

  function syncBatch(device, body = {}) {
    const nowMs = now()
    const mutations = body?.mutations
    if (!Array.isArray(mutations) || mutations.length === 0) {
      throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'mutations 不能为空')
    }
    if (mutations.length > MAX_BATCH_MUTATIONS) {
      throw new ApiError(
        400,
        ErrorCode.INVALID_REQUEST,
        `单次批量同步最多支持 ${MAX_BATCH_MUTATIONS} 条操作`,
      )
    }
    const timezone = resolveTimezone(body?.timezone, device.timezone)

    const txOut = withImmediateTransaction(db, () => {
      purgeExpiredDeviceMutations(db, nowMs)
      const snapshot = getData(db, device.userId)
      if (!snapshot) {
        throw new ApiError(404, ErrorCode.NOT_FOUND, '账号数据不存在')
      }
      let workingData = normalizeData(snapshot.data) ?? snapshot.data
      let appliedCount = 0
      let duplicateCount = 0
      let rejectedCount = 0
      const results = []
      const pendingMutationRows = []

      for (const item of mutations) {
        const rawMid = item?.clientMutationId
        if (typeof rawMid !== 'string' || !MUTATION_ID_RE.test(rawMid)) {
          rejectedCount += 1
          results.push({
            clientMutationId: typeof rawMid === 'string' ? rawMid : '',
            status: 'rejected',
            checkInId: null,
            errorCode: ErrorCode.INVALID_REQUEST,
            reason: 'clientMutationId 格式无效',
          })
          continue
        }

        const type = item?.type
        if (type !== 'checkin.create' && type !== 'checkin.delete') {
          rejectedCount += 1
          results.push({
            clientMutationId: rawMid,
            status: 'rejected',
            checkInId: null,
            errorCode: ErrorCode.INVALID_REQUEST,
            reason: `不支持的操作类型：${String(type)}`,
          })
          continue
        }

        const canonical =
          type === 'checkin.create'
            ? {
                type,
                habitId: typeof item.habitId === 'string' ? item.habitId.trim() : '',
                occurredAt: item.occurredAt ?? null,
                timezone,
                note:
                  typeof item.note === 'string' && item.note.trim()
                    ? item.note.trim().slice(0, 200)
                    : null,
              }
            : {
                type,
                checkInId:
                  typeof item.checkInId === 'string' ? item.checkInId.trim() : '',
              }
        const requestHash = sha256Hex(JSON.stringify(canonical))

        // Check both persisted DB mutations and earlier items in the same batch
        const inBatchPrev = pendingMutationRows.find(
          (row) => row.clientMutationId === rawMid,
        )
        const existing =
          inBatchPrev ?? getDeviceMutation(db, device.userId, rawMid, nowMs)
        if (existing) {
          if (existing.requestHash !== requestHash) {
            rejectedCount += 1
            results.push({
              clientMutationId: rawMid,
              status: 'rejected',
              checkInId: null,
              errorCode: ErrorCode.CONFLICT,
              reason: '幂等键冲突：相同 clientMutationId 对应不同请求内容',
            })
            continue
          }
          duplicateCount += 1
          results.push({
            clientMutationId: rawMid,
            status: 'duplicate',
            checkInId:
              existing.result?.checkIn?.id ??
              existing.result?.deletedCheckInId ??
              null,
            errorCode: null,
            reason: null,
          })
          continue
        }

        if (type === 'checkin.create') {
          if (!canonical.habitId) {
            rejectedCount += 1
            results.push({
              clientMutationId: rawMid,
              status: 'rejected',
              checkInId: null,
              errorCode: ErrorCode.INVALID_REQUEST,
              reason: 'habitId 不能为空',
            })
            continue
          }
          const timeCheck = resolveAndValidateOccurredAt(item.occurredAt, nowMs)
          if (!timeCheck.ok) {
            rejectedCount += 1
            results.push({
              clientMutationId: rawMid,
              status: 'rejected',
              checkInId: null,
              errorCode: timeCheck.code,
              reason: timeCheck.message,
            })
            continue
          }
          const checkInId = `dev-ci-${randomUUID()}`
          const applied = applyCreateCheckIn(workingData, {
            habitId: canonical.habitId,
            checkInId,
            occurredAt: timeCheck.iso,
            note: canonical.note ?? undefined,
            timeZone: timezone,
          })
          if (!applied.ok) {
            rejectedCount += 1
            results.push({
              clientMutationId: rawMid,
              status: 'rejected',
              checkInId: null,
              errorCode: applied.code,
              reason: applied.message,
            })
            continue
          }
          workingData = applied.nextData
          appliedCount += 1
          pendingMutationRows.push({
            clientMutationId: rawMid,
            mutationType: type,
            requestHash,
            result: {
              status: 'applied',
              checkIn: applied.checkIn,
            },
          })
          results.push({
            clientMutationId: rawMid,
            status: 'applied',
            checkInId,
            errorCode: null,
            reason: null,
          })
        } else {
          if (!canonical.checkInId) {
            rejectedCount += 1
            results.push({
              clientMutationId: rawMid,
              status: 'rejected',
              checkInId: null,
              errorCode: ErrorCode.INVALID_REQUEST,
              reason: 'checkInId 不能为空',
            })
            continue
          }
          const undone = applyUndoCheckIn(workingData, canonical.checkInId)
          if (!undone.ok) {
            rejectedCount += 1
            results.push({
              clientMutationId: rawMid,
              status: 'rejected',
              checkInId: null,
              errorCode: undone.code,
              reason: undone.message,
            })
            continue
          }
          workingData = undone.nextData
          appliedCount += 1
          pendingMutationRows.push({
            clientMutationId: rawMid,
            mutationType: type,
            requestHash,
            result: {
              status: 'applied',
              deletedCheckInId: canonical.checkInId,
            },
          })
          results.push({
            clientMutationId: rawMid,
            status: 'applied',
            checkInId: canonical.checkInId,
            errorCode: null,
            reason: null,
          })
        }
      }

      let finalRevision = snapshot.revision
      if (appliedCount > 0) {
        const nextRevision = updateData(
          db,
          device.userId,
          snapshot.revision,
          workingData,
        )
        if (nextRevision === null) {
          throw new ApiError(409, ErrorCode.REVISION_CONFLICT, '数据版本冲突，请重试')
        }
        finalRevision = nextRevision
        for (const row of pendingMutationRows) {
          saveDeviceMutation(db, {
            userId: device.userId,
            deviceId: device.id,
            clientMutationId: row.clientMutationId,
            mutationType: row.mutationType,
            requestHash: row.requestHash,
            result: { ...row.result, revision: finalRevision },
            nowMs,
            expiresAt: nowMs + MUTATION_RETENTION_MS,
          })
        }
      }

      const karma = computeKarmaSummary(workingData, new Date(nowMs), timezone)
      return {
        revision: finalRevision,
        summary: {
          applied: appliedCount,
          duplicate: duplicateCount,
          rejected: rejectedCount,
        },
        results,
        karma,
      }
    })
    if (txOut.summary.applied > 0 && Number.isSafeInteger(txOut.revision)) {
      onDataCommitted?.(device.userId, {
        revision: txOut.revision,
        changedDomains: ['habit', 'karma'],
      })
    }
    return txOut
  }

  return {
    issuePairCode,
    claimPairCode,
    listBindings,
    revokeBinding,
    requireDevice,
    getToday,
    createCheckIn,
    deleteCheckIn,
    syncBatch,
  }
}
