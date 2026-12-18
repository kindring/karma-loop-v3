import { createHash, randomUUID } from 'node:crypto'
import { ApiError, ErrorCode } from './api.mjs'
import { isNativeClientRequest } from './auth-service.mjs'
import { DEVICE_TOKEN_PREFIX } from './device-service.mjs'
import {
  getActionExecutionById,
  getActionExecutionByIdempotencyKey,
  markActionExecutionUndone,
  purgeExpiredActionExecutions,
  saveActionExecution,
  withImmediateTransaction,
} from './db.mjs'
import { resolveActionTimezone } from './habit-service.mjs'
import { createActivityService } from './activity-service.mjs'
import { DEFAULT_TIMEZONE } from '../shared/habit-domain.mjs'

export const ACTION_API_VERSION = 'kl-a01.v1'

const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9._:-]{8,64}$/
const EXECUTION_RETENTION_MS = 30 * 24 * 60 * 60 * 1000
const MAX_INCREMENT_DELTA = 20

const DEVICE_SCOPE_TO_ACTION_SCOPE = Object.freeze({
  'device:read': 'actions:read',
  'device:checkin': 'actions:habit:write',
  'device:timer': 'actions:timer:write',
})

const USER_DEFAULT_ACTION_SCOPES = Object.freeze([
  'actions:read',
  'actions:habit:write',
  'actions:timer:write',
])

function sha256Hex(value) {
  return createHash('sha256').update(String(value)).digest('hex')
}

function readBearerToken(request) {
  const header = request?.headers?.authorization
  if (typeof header !== 'string') return null
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim())
  return match?.[1] ?? null
}

function mapDeviceScopesToActionScopes(deviceScopes) {
  const mapped = []
  for (const scope of Array.isArray(deviceScopes) ? deviceScopes : []) {
    const target = DEVICE_SCOPE_TO_ACTION_SCOPE[scope]
    if (target && !mapped.includes(target)) mapped.push(target)
  }
  return mapped
}

function hasAllScopes(grantedScopes, requiredScopes) {
  return requiredScopes.every((scope) => grantedScopes.includes(scope))
}

function assertObject(value, label = 'input') {
  if (value === undefined || value === null) return {}
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new ApiError(400, ErrorCode.INVALID_REQUEST, `${label} 必须是对象`)
  }
  return value
}

function validateIdempotencyKey(raw) {
  if (typeof raw !== 'string' || !IDEMPOTENCY_KEY_RE.test(raw)) {
    throw new ApiError(
      400,
      ErrorCode.INVALID_REQUEST,
      'idempotencyKey 须为 8–64 位字母、数字或 . _ : -',
    )
  }
  return raw
}

function requireNonEmptyString(value, fieldName, maxLen = 128) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new ApiError(400, ErrorCode.INVALID_REQUEST, `${fieldName} 不能为空`)
  }
  const clean = value.trim()
  if (clean.length > maxLen) {
    throw new ApiError(
      400,
      ErrorCode.INVALID_REQUEST,
      `${fieldName} 长度不能超过 ${maxLen}`,
    )
  }
  return clean
}

function optionalNote(value) {
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value !== 'string') {
    throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'note 必须是字符串')
  }
  const clean = value.trim()
  if (!clean) return undefined
  if (clean.length > 200) {
    throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'note 长度不能超过 200 字符')
  }
  return clean
}

function optionalTimezoneString(value) {
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value !== 'string') {
    throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'timezone 必须是字符串')
  }
  return value.trim()
}

function optionalDateKeyString(value) {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'dateKey 须为 YYYY-MM-DD 格式')
  }
  return value.trim()
}

function optionalStringArray(value, fieldName, maxItems = 20) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value) || value.length > maxItems) {
    throw new ApiError(400, ErrorCode.INVALID_REQUEST, `${fieldName} 须为数组且最多 ${maxItems} 项`)
  }
  return value.filter((item) => typeof item === 'string' && item.trim()).map((s) => s.trim())
}

function optionalPaging(obj) {
  let limit = null
  if (obj.limit !== undefined && obj.limit !== null && obj.limit !== '') {
    if (
      typeof obj.limit !== 'number' ||
      !Number.isInteger(obj.limit) ||
      obj.limit < 1 ||
      obj.limit > 200
    ) {
      throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'limit 须为 1–200 的整数')
    }
    limit = obj.limit
  }
  let offset = 0
  if (obj.offset !== undefined && obj.offset !== null && obj.offset !== '') {
    if (
      typeof obj.offset !== 'number' ||
      !Number.isInteger(obj.offset) ||
      obj.offset < 0
    ) {
      throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'offset 须为非负整数')
    }
    offset = obj.offset
  }
  return { limit, offset }
}

function formatSignedPoints(points) {
  return points >= 0 ? `+${points}` : String(points)
}

function buildActionRegistry(habits, activities) {
  const definitions = [
    {
      actionId: 'habit.listToday',
      version: 1,
      title: '查看今日习惯',
      description: '获取当日习惯列表、周期进度、计划总进度与活跃计时状态',
      kind: 'query',
      executionTarget: 'server',
      requiredScopes: ['actions:read'],
      idempotency: 'none',
      confirmation: 'none',
      undoable: false,
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          planId: { type: 'string' },
          limit: { type: 'integer', minimum: 1, maximum: 200 },
          offset: { type: 'integer', minimum: 0 },
          timezone: { type: 'string' },
        },
      },
      outputSchema: {
        type: 'object',
        required: [
          'serverTime',
          'dateKey',
          'timezone',
          'tzOffsetMinutes',
          'revision',
          'karma',
          'activePlanId',
          'plans',
          'planProgress',
          'habits',
          'paging',
          'activeTimers',
        ],
      },
      validateInput(raw) {
        const obj = assertObject(raw)
        const planId =
          obj.planId === undefined || obj.planId === null || obj.planId === ''
            ? null
            : requireNonEmptyString(obj.planId, 'planId')
        let limit = null
        if (obj.limit !== undefined && obj.limit !== null && obj.limit !== '') {
          if (
            typeof obj.limit !== 'number' ||
            !Number.isInteger(obj.limit) ||
            obj.limit < 1 ||
            obj.limit > 200
          ) {
            throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'limit 须为 1–200 的整数')
          }
          limit = obj.limit
        }
        let offset = 0
        if (obj.offset !== undefined && obj.offset !== null && obj.offset !== '') {
          if (
            typeof obj.offset !== 'number' ||
            !Number.isInteger(obj.offset) ||
            obj.offset < 0
          ) {
            throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'offset 须为非负整数')
          }
          offset = obj.offset
        }
        const timezone = optionalTimezoneString(obj.timezone)
        return { planId, limit, offset, timezone }
      },
      execute({ principal, input, timezone }) {
        const { revision, result } = habits.listToday(principal.userId, {
          timezone,
          planId: input.planId,
          limit: input.limit,
          offset: input.offset,
        })
        const completedTodayCount = result.habits.filter(
          (item) => item.isCompletedToday,
        ).length
        return {
          revision,
          result,
          feedback: {
            level: 'info',
            title: '今日习惯',
            message: `共 ${result.paging.total} 个习惯，当前页已完成 ${completedTodayCount} 个`,
            karmaDelta: null,
            undoable: false,
            undoExecutionId: null,
          },
        }
      },
    },
    {
      actionId: 'habit.getProgress',
      version: 1,
      title: '查看习惯进度',
      description: '获取单个习惯的当日状态、周期进度、连胜加成与所属计划摘要',
      kind: 'query',
      executionTarget: 'server',
      requiredScopes: ['actions:read'],
      idempotency: 'none',
      confirmation: 'none',
      undoable: false,
      inputSchema: {
        type: 'object',
        required: ['habitId'],
        additionalProperties: false,
        properties: {
          habitId: { type: 'string', minLength: 1 },
          timezone: { type: 'string' },
        },
      },
      outputSchema: {
        type: 'object',
        required: [
          'serverTime',
          'dateKey',
          'timezone',
          'tzOffsetMinutes',
          'revision',
          'habit',
          'planSummary',
          'karma',
        ],
      },
      validateInput(raw) {
        const obj = assertObject(raw)
        return {
          habitId: requireNonEmptyString(obj.habitId, 'habitId'),
          timezone: optionalTimezoneString(obj.timezone),
        }
      },
      execute({ principal, input, timezone }) {
        const { revision, result } = habits.getProgress(principal.userId, {
          habitId: input.habitId,
          timezone,
        })
        const h = result.habit
        return {
          revision,
          result,
          feedback: {
            level: 'info',
            title: h.name,
            message: `当前周期进度 ${h.periodProgress}/${h.periodTarget} ${h.unit}`,
            karmaDelta: null,
            undoable: false,
            undoExecutionId: null,
          },
        }
      },
    },
    {
      actionId: 'habit.checkIn',
      version: 1,
      title: '完成习惯打卡',
      description: '完成一次普通习惯打卡，由服务端计算权威连胜积分',
      kind: 'mutation',
      executionTarget: 'server',
      requiredScopes: ['actions:habit:write'],
      idempotency: 'required',
      confirmation: 'none',
      undoable: true,
      inputSchema: {
        type: 'object',
        required: ['habitId'],
        additionalProperties: false,
        properties: {
          habitId: { type: 'string', minLength: 1 },
          occurredAt: { type: 'string', format: 'date-time' },
          note: { type: 'string', maxLength: 200 },
          timezone: { type: 'string' },
        },
      },
      outputSchema: {
        type: 'object',
        required: ['checkIn', 'habitProgress', 'karma'],
      },
      validateInput(raw) {
        const obj = assertObject(raw)
        if (
          obj.occurredAt !== undefined &&
          obj.occurredAt !== null &&
          typeof obj.occurredAt !== 'string'
        ) {
          throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'occurredAt 必须是 ISO 时间字符串')
        }
        return {
          habitId: requireNonEmptyString(obj.habitId, 'habitId'),
          occurredAt: obj.occurredAt ?? null,
          note: optionalNote(obj.note) ?? null,
          timezone: optionalTimezoneString(obj.timezone),
        }
      },
      execute({ principal, input, timezone, executionId }) {
        const out = habits.checkInInTx(principal.userId, {
          habitId: input.habitId,
          occurredAt: input.occurredAt,
          note: input.note ?? undefined,
          timezone,
          expectedHabitType: 'single',
        })
        const bonusSuffix =
          out.streak.bonusPoints > 0 ? `（含连胜 +${out.streak.bonusPoints}）` : ''
        const progressSuffix = out.habitProgress
          ? `，当前进度 ${out.habitProgress.periodProgress}/${out.habitProgress.periodTarget} ${out.habitProgress.unit}`
          : ''
        return {
          revision: out.revision,
          result: {
            checkIn: out.checkIn,
            habitProgress: out.habitProgress,
            karma: out.karma,
          },
          undoPayload: {
            type: 'checkins.remove',
            checkInIds: [out.checkIn.id],
          },
          feedback: {
            level: 'success',
            title: `${out.habit.name}已打卡`,
            message: `Karma ${formatSignedPoints(out.checkIn.karmaPoints)}${bonusSuffix}${progressSuffix}`,
            karmaDelta: out.checkIn.karmaPoints,
            undoable: true,
            undoExecutionId: executionId,
          },
        }
      },
    },
    {
      actionId: 'habit.increment',
      version: 1,
      title: '增加习惯计数',
      description: '为每日多次计数习惯正向增加指定次数（默认 +1，单次上限 20）',
      kind: 'mutation',
      executionTarget: 'server',
      requiredScopes: ['actions:habit:write'],
      idempotency: 'required',
      confirmation: 'none',
      undoable: true,
      inputSchema: {
        type: 'object',
        required: ['habitId'],
        additionalProperties: false,
        properties: {
          habitId: { type: 'string', minLength: 1 },
          delta: { type: 'integer', minimum: 1, maximum: MAX_INCREMENT_DELTA, default: 1 },
          occurredAt: { type: 'string', format: 'date-time' },
          note: { type: 'string', maxLength: 200 },
          timezone: { type: 'string' },
        },
      },
      outputSchema: {
        type: 'object',
        required: ['delta', 'checkIns', 'habitProgress', 'karma'],
      },
      validateInput(raw) {
        const obj = assertObject(raw)
        let delta = 1
        if (obj.delta !== undefined && obj.delta !== null) {
          if (
            typeof obj.delta !== 'number' ||
            !Number.isInteger(obj.delta) ||
            obj.delta < 1 ||
            obj.delta > MAX_INCREMENT_DELTA
          ) {
            throw new ApiError(
              400,
              ErrorCode.INVALID_REQUEST,
              `delta 须为 1–${MAX_INCREMENT_DELTA} 的整数`,
            )
          }
          delta = obj.delta
        }
        if (
          obj.occurredAt !== undefined &&
          obj.occurredAt !== null &&
          typeof obj.occurredAt !== 'string'
        ) {
          throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'occurredAt 必须是 ISO 时间字符串')
        }
        return {
          habitId: requireNonEmptyString(obj.habitId, 'habitId'),
          delta,
          occurredAt: obj.occurredAt ?? null,
          note: optionalNote(obj.note) ?? null,
          timezone: optionalTimezoneString(obj.timezone),
        }
      },
      execute({ principal, input, timezone, executionId }) {
        const out = habits.incrementInTx(principal.userId, {
          habitId: input.habitId,
          delta: input.delta,
          occurredAt: input.occurredAt,
          note: input.note ?? undefined,
          timezone,
        })
        const todayText = out.habitProgress
          ? `，今日已完成 ${out.habitProgress.todayCount} 次`
          : ''
        return {
          revision: out.revision,
          result: {
            delta: out.delta,
            checkIns: out.checkIns,
            habitProgress: out.habitProgress,
            karma: out.karma,
          },
          undoPayload: {
            type: 'checkins.remove',
            checkInIds: out.checkIns.map((item) => item.id),
          },
          feedback: {
            level: 'success',
            title: `${out.habit.name} +${out.delta}`,
            message: `Karma ${formatSignedPoints(out.karmaDelta)}${todayText}`,
            karmaDelta: out.karmaDelta,
            undoable: true,
            undoExecutionId: executionId,
          },
        }
      },
    },
    {
      actionId: 'habit.undoCheckIn',
      version: 1,
      title: '撤销指定打卡',
      description: '按明确 checkInId 精确撤销单条打卡记录并回退对应积分',
      kind: 'mutation',
      executionTarget: 'server',
      requiredScopes: ['actions:habit:write'],
      idempotency: 'required',
      confirmation: 'none',
      undoable: false,
      inputSchema: {
        type: 'object',
        required: ['checkInId'],
        additionalProperties: false,
        properties: {
          checkInId: { type: 'string', minLength: 1 },
          timezone: { type: 'string' },
        },
      },
      outputSchema: {
        type: 'object',
        required: ['deletedCheckInId', 'habitId', 'karmaDelta', 'habitProgress', 'karma'],
      },
      validateInput(raw) {
        const obj = assertObject(raw)
        return {
          checkInId: requireNonEmptyString(obj.checkInId, 'checkInId'),
          timezone: optionalTimezoneString(obj.timezone),
        }
      },
      execute({ principal, input, timezone }) {
        const out = habits.undoCheckInInTx(principal.userId, {
          checkInId: input.checkInId,
          timezone,
        })
        return {
          revision: out.revision,
          result: {
            deletedCheckInId: out.deletedCheckInId,
            habitId: out.habitId,
            karmaDelta: out.karmaDelta,
            habitProgress: out.habitProgress,
            karma: out.karma,
          },
          undoPayload: null,
          feedback: {
            level: 'info',
            title: '打卡已撤销',
            message: `Karma ${formatSignedPoints(out.karmaDelta)}`,
            karmaDelta: out.karmaDelta,
            undoable: false,
            undoExecutionId: null,
          },
        }
      },
    },
    // ================= KL-A02 Phase 2: Timers, Events, Transactions, Tags, Stats =================
    {
      actionId: 'timer.listActive',
      version: 1,
      title: '查看活跃计时器',
      description: '获取当前进行中的习惯与事件计时器（自动过滤已到期项）',
      kind: 'query',
      executionTarget: 'server',
      requiredScopes: ['actions:read'],
      idempotency: 'none',
      confirmation: 'none',
      undoable: false,
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: { timezone: { type: 'string' } },
      },
      outputSchema: {
        type: 'object',
        required: ['serverTime', 'dateKey', 'timezone', 'revision', 'activeTimers', 'karma'],
      },
      validateInput(raw) {
        const obj = assertObject(raw)
        return { timezone: optionalTimezoneString(obj.timezone) }
      },
      execute({ principal, timezone }) {
        const { revision, result } = activities.listActiveTimers(principal.userId, { timezone })
        return {
          revision,
          result,
          feedback: {
            level: 'info',
            title: '活跃计时器',
            message: `当前有 ${result.activeTimers.length} 个进行中的计时器`,
            karmaDelta: null,
            undoable: false,
            undoExecutionId: null,
          },
        }
      },
    },
    {
      actionId: 'habit.startTimer',
      version: 1,
      title: '开始习惯计时',
      description: '为计时习惯启动跨设备计时器（仅限 timed 习惯）',
      kind: 'mutation',
      executionTarget: 'server',
      requiredScopes: ['actions:timer:write'],
      idempotency: 'required',
      confirmation: 'none',
      undoable: true,
      inputSchema: {
        type: 'object',
        required: ['habitId'],
        additionalProperties: false,
        properties: {
          habitId: { type: 'string', minLength: 1 },
          durationMinutes: { type: 'integer', minimum: 1, maximum: 720 },
          startedAt: { type: 'string', format: 'date-time' },
          autoEndAt: { type: 'string', format: 'date-time' },
          timezone: { type: 'string' },
        },
      },
      outputSchema: {
        type: 'object',
        required: ['timer', 'karmaDelta', 'karma'],
      },
      validateInput(raw) {
        const obj = assertObject(raw)
        let durationMinutes = null
        if (obj.durationMinutes !== undefined && obj.durationMinutes !== null) {
          if (
            typeof obj.durationMinutes !== 'number' ||
            !Number.isInteger(obj.durationMinutes) ||
            obj.durationMinutes < 1 ||
            obj.durationMinutes > 720
          ) {
            throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'durationMinutes 须为 1–720 的整数')
          }
          durationMinutes = obj.durationMinutes
        }
        if (obj.startedAt !== undefined && obj.startedAt !== null && typeof obj.startedAt !== 'string') {
          throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'startedAt 必须是 ISO 时间字符串')
        }
        if (obj.autoEndAt !== undefined && obj.autoEndAt !== null && typeof obj.autoEndAt !== 'string') {
          throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'autoEndAt 必须是 ISO 时间字符串')
        }
        return {
          habitId: requireNonEmptyString(obj.habitId, 'habitId'),
          durationMinutes,
          startedAt: obj.startedAt ?? null,
          autoEndAt: obj.autoEndAt ?? null,
          timezone: optionalTimezoneString(obj.timezone),
        }
      },
      execute({ principal, input, timezone, executionId }) {
        const out = activities.startHabitTimerInTx(principal.userId, {
          habitId: input.habitId,
          durationMinutes: input.durationMinutes,
          startedAt: input.startedAt,
          autoEndAt: input.autoEndAt,
          timezone,
        })
        return {
          revision: out.revision,
          result: {
            timer: out.timer,
            karmaDelta: out.karmaDelta,
            karma: out.karma,
          },
          undoPayload: { type: 'timer.remove', timerId: out.timer.id },
          feedback: {
            level: 'success',
            title: `${out.habitName}计时已开始`,
            message:
              out.karmaDelta > 0
                ? `已预先发放 Karma ${formatSignedPoints(out.karmaDelta)}`
                : '计时进行中，完成后自动记录打卡',
            karmaDelta: out.karmaDelta,
            undoable: true,
            undoExecutionId: executionId,
          },
        }
      },
    },
    {
      actionId: 'event.startTimer',
      version: 1,
      title: '开始事件计时',
      description: '启动自由生活事件计时器（title 可省略，默认“未命名计时”，方便设备先单纯计时、结束后或后续再补标题）',
      kind: 'mutation',
      executionTarget: 'server',
      requiredScopes: ['actions:timer:write'],
      idempotency: 'required',
      confirmation: 'none',
      undoable: true,
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          title: { type: 'string', maxLength: 80 },
          tagIds: { type: 'array', items: { type: 'string' } },
          durationMinutes: { type: ['integer', 'null'], minimum: 1, maximum: 720, default: 30 },
          startedAt: { type: 'string', format: 'date-time' },
          autoEndAt: { type: 'string', format: 'date-time' },
          timezone: { type: 'string' },
        },
      },
      outputSchema: {
        type: 'object',
        required: ['timer', 'karma'],
      },
      validateInput(raw) {
        const obj = assertObject(raw)
        let title = ''
        if (obj.title !== undefined && obj.title !== null) {
          if (typeof obj.title !== 'string') {
            throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'title 必须是字符串')
          }
          title = obj.title.trim()
          if (title.length > 80) {
            throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'title 长度不能超过 80')
          }
        }
        let durationMinutes = 30
        if (obj.durationMinutes === null) {
          durationMinutes = null
        } else if (obj.durationMinutes !== undefined) {
          if (
            typeof obj.durationMinutes !== 'number' ||
            !Number.isInteger(obj.durationMinutes) ||
            obj.durationMinutes < 1 ||
            obj.durationMinutes > 720
          ) {
            throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'durationMinutes 须为 1–720 的整数或 null')
          }
          durationMinutes = obj.durationMinutes
        }
        if (obj.startedAt !== undefined && obj.startedAt !== null && typeof obj.startedAt !== 'string') {
          throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'startedAt 必须是 ISO 时间字符串')
        }
        if (obj.autoEndAt !== undefined && obj.autoEndAt !== null && typeof obj.autoEndAt !== 'string') {
          throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'autoEndAt 必须是 ISO 时间字符串')
        }
        return {
          title,
          tagIds: optionalStringArray(obj.tagIds, 'tagIds'),
          durationMinutes,
          startedAt: obj.startedAt ?? null,
          autoEndAt: obj.autoEndAt ?? null,
          timezone: optionalTimezoneString(obj.timezone),
        }
      },
      execute({ principal, input, timezone, executionId }) {
        const out = activities.startEventTimerInTx(principal.userId, {
          title: input.title,
          tagIds: input.tagIds,
          durationMinutes: input.durationMinutes,
          startedAt: input.startedAt,
          autoEndAt: input.autoEndAt,
          timezone,
        })
        return {
          revision: out.revision,
          result: { timer: out.timer, karma: out.karma },
          undoPayload: { type: 'timer.remove', timerId: out.timer.id },
          feedback: {
            level: 'success',
            title: `${out.timer.title}计时已开始`,
            message: '计时进行中',
            karmaDelta: 0,
            undoable: true,
            undoExecutionId: executionId,
          },
        }
      },
    },
    {
      actionId: 'timer.finish',
      version: 1,
      title: '结束计时器',
      description: '手动结束或按到期时间结算计时器并生成对应打卡或事件记录',
      kind: 'mutation',
      executionTarget: 'server',
      requiredScopes: ['actions:timer:write'],
      idempotency: 'required',
      confirmation: 'none',
      undoable: false,
      inputSchema: {
        type: 'object',
        required: ['timerId'],
        additionalProperties: false,
        properties: {
          timerId: { type: 'string', minLength: 1 },
          title: { type: 'string', maxLength: 80 },
          timezone: { type: 'string' },
        },
      },
      outputSchema: {
        type: 'object',
        required: ['timer', 'createdCheckIn', 'createdEvent', 'karmaDelta', 'karma'],
      },
      validateInput(raw) {
        const obj = assertObject(raw)
        let title = null
        if (obj.title !== undefined && obj.title !== null && obj.title !== '') {
          if (typeof obj.title !== 'string') {
            throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'title 必须是字符串')
          }
          const clean = obj.title.trim()
          if (clean.length > 80) {
            throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'title 长度不能超过 80')
          }
          title = clean || null
        }
        return {
          timerId: requireNonEmptyString(obj.timerId, 'timerId'),
          title,
          timezone: optionalTimezoneString(obj.timezone),
        }
      },
      execute({ principal, input, timezone }) {
        const out = activities.finishTimerInTx(principal.userId, {
          timerId: input.timerId,
          title: input.title,
          timezone,
        })
        return {
          revision: out.revision,
          result: {
            timer: out.timer,
            createdCheckIn: out.createdCheckIn,
            createdEvent: out.createdEvent,
            karmaDelta: out.karmaDelta,
            karma: out.karma,
          },
          undoPayload: null,
          feedback: {
            level: 'success',
            title: `${out.timer.title}${out.timer.endReason === 'auto' ? '已自动结束' : '已结束'}`,
            message: `Karma ${formatSignedPoints(out.karmaDelta)}`,
            karmaDelta: out.karmaDelta,
            undoable: false,
            undoExecutionId: null,
          },
        }
      },
    },
    {
      actionId: 'timer.pause',
      version: 1,
      title: '暂停计时器',
      description: '暂停进行中的计时器并记录暂停起点（暂停计入总耗时统计，暂停期间不自动结束）',
      kind: 'mutation',
      executionTarget: 'server',
      requiredScopes: ['actions:timer:write'],
      idempotency: 'required',
      confirmation: 'none',
      undoable: false,
      inputSchema: {
        type: 'object',
        required: ['timerId'],
        additionalProperties: false,
        properties: {
          timerId: { type: 'string', minLength: 1 },
          timezone: { type: 'string' },
        },
      },
      outputSchema: {
        type: 'object',
        required: ['timer', 'karma'],
      },
      validateInput(raw) {
        const obj = assertObject(raw)
        return {
          timerId: requireNonEmptyString(obj.timerId, 'timerId'),
          timezone: optionalTimezoneString(obj.timezone),
        }
      },
      execute({ principal, input, timezone }) {
        const out = activities.pauseTimerInTx(principal.userId, {
          timerId: input.timerId,
          timezone,
        })
        return {
          revision: out.revision,
          result: { timer: out.timer, karma: out.karma },
          undoPayload: null,
          feedback: {
            level: 'info',
            title: `${out.timer.title}已暂停`,
            message: '暂停时间将计入最终统计',
            karmaDelta: 0,
            undoable: false,
            undoExecutionId: null,
          },
        }
      },
    },
    {
      actionId: 'timer.resume',
      version: 1,
      title: '继续计时器',
      description: '恢复已暂停的计时器并顺延自动结束时间',
      kind: 'mutation',
      executionTarget: 'server',
      requiredScopes: ['actions:timer:write'],
      idempotency: 'required',
      confirmation: 'none',
      undoable: false,
      inputSchema: {
        type: 'object',
        required: ['timerId'],
        additionalProperties: false,
        properties: {
          timerId: { type: 'string', minLength: 1 },
          timezone: { type: 'string' },
        },
      },
      outputSchema: {
        type: 'object',
        required: ['timer', 'resumedPauseSeconds', 'karma'],
      },
      validateInput(raw) {
        const obj = assertObject(raw)
        return {
          timerId: requireNonEmptyString(obj.timerId, 'timerId'),
          timezone: optionalTimezoneString(obj.timezone),
        }
      },
      execute({ principal, input, timezone }) {
        const out = activities.resumeTimerInTx(principal.userId, {
          timerId: input.timerId,
          timezone,
        })
        return {
          revision: out.revision,
          result: {
            timer: out.timer,
            resumedPauseSeconds: out.resumedPauseSeconds,
            karma: out.karma,
          },
          undoPayload: null,
          feedback: {
            level: 'success',
            title: `${out.timer.title}已继续`,
            message: `本次暂停 ${out.resumedPauseSeconds} 秒，累计暂停 ${out.timer.pausedSeconds} 秒`,
            karmaDelta: 0,
            undoable: false,
            undoExecutionId: null,
          },
        }
      },
    },
    {
      actionId: 'timer.postpone',
      version: 1,
      title: '延后计时结束时间',
      description: '将进行中计时器的自动结束时间延后至当前时间起指定分钟后',
      kind: 'mutation',
      executionTarget: 'server',
      requiredScopes: ['actions:timer:write'],
      idempotency: 'required',
      confirmation: 'none',
      undoable: false,
      inputSchema: {
        type: 'object',
        required: ['timerId'],
        additionalProperties: false,
        properties: {
          timerId: { type: 'string', minLength: 1 },
          minutes: { type: 'integer', minimum: 1, maximum: 240, default: 10 },
          timezone: { type: 'string' },
        },
      },
      outputSchema: {
        type: 'object',
        required: ['timer', 'minutes', 'karma'],
      },
      validateInput(raw) {
        const obj = assertObject(raw)
        let minutes = 10
        if (obj.minutes !== undefined && obj.minutes !== null) {
          if (
            typeof obj.minutes !== 'number' ||
            !Number.isInteger(obj.minutes) ||
            obj.minutes < 1 ||
            obj.minutes > 240
          ) {
            throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'minutes 须为 1–240 的整数')
          }
          minutes = obj.minutes
        }
        return {
          timerId: requireNonEmptyString(obj.timerId, 'timerId'),
          minutes,
          timezone: optionalTimezoneString(obj.timezone),
        }
      },
      execute({ principal, input, timezone }) {
        const out = activities.postponeTimerInTx(principal.userId, {
          timerId: input.timerId,
          minutes: input.minutes,
          timezone,
        })
        return {
          revision: out.revision,
          result: { timer: out.timer, minutes: out.minutes, karma: out.karma },
          undoPayload: null,
          feedback: {
            level: 'info',
            title: `${out.timer.title}已延后`,
            message: `将在 ${out.minutes} 分钟后自动结束`,
            karmaDelta: 0,
            undoable: false,
            undoExecutionId: null,
          },
        }
      },
    },
    {
      actionId: 'timer.cancel',
      version: 1,
      title: '取消计时器',
      description: '取消未到期的计时器并回退起始奖励；若已过自动结束时间则按自动结束结算',
      kind: 'mutation',
      executionTarget: 'server',
      requiredScopes: ['actions:timer:write'],
      idempotency: 'required',
      confirmation: 'none',
      undoable: false,
      inputSchema: {
        type: 'object',
        required: ['timerId'],
        additionalProperties: false,
        properties: {
          timerId: { type: 'string', minLength: 1 },
          timezone: { type: 'string' },
        },
      },
      outputSchema: {
        type: 'object',
        required: ['outcome', 'timer', 'karmaDelta', 'karma'],
      },
      validateInput(raw) {
        const obj = assertObject(raw)
        return {
          timerId: requireNonEmptyString(obj.timerId, 'timerId'),
          timezone: optionalTimezoneString(obj.timezone),
        }
      },
      execute({ principal, input, timezone }) {
        const out = activities.cancelTimerInTx(principal.userId, {
          timerId: input.timerId,
          timezone,
        })
        return {
          revision: out.revision,
          result: {
            outcome: out.outcome,
            timer: out.timer,
            karmaDelta: out.karmaDelta,
            karma: out.karma,
          },
          undoPayload: null,
          feedback: {
            level: 'info',
            title:
              out.outcome === 'auto-finished'
                ? `${out.timer.title}已自动结束`
                : `${out.timer.title}计时已取消`,
            message: `Karma ${formatSignedPoints(out.karmaDelta)}`,
            karmaDelta: out.karmaDelta,
            undoable: false,
            undoExecutionId: null,
          },
        }
      },
    },
    {
      actionId: 'event.create',
      version: 1,
      title: '记录生活事件',
      description: '快速记录一条生活事件并按关联标签计算 Karma',
      kind: 'mutation',
      executionTarget: 'server',
      requiredScopes: ['actions:habit:write'],
      idempotency: 'required',
      confirmation: 'none',
      undoable: true,
      inputSchema: {
        type: 'object',
        required: ['title'],
        additionalProperties: false,
        properties: {
          title: { type: 'string', minLength: 1, maxLength: 80 },
          occurredAt: { type: 'string', format: 'date-time' },
          startedAt: { type: 'string', format: 'date-time' },
          note: { type: 'string', maxLength: 200 },
          tagIds: { type: 'array', items: { type: 'string' } },
          timezone: { type: 'string' },
        },
      },
      outputSchema: {
        type: 'object',
        required: ['eventRecord', 'karmaDelta', 'karma'],
      },
      validateInput(raw) {
        const obj = assertObject(raw)
        if (obj.occurredAt !== undefined && obj.occurredAt !== null && typeof obj.occurredAt !== 'string') {
          throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'occurredAt 必须是 ISO 时间字符串')
        }
        if (obj.startedAt !== undefined && obj.startedAt !== null && typeof obj.startedAt !== 'string') {
          throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'startedAt 必须是 ISO 时间字符串')
        }
        return {
          title: requireNonEmptyString(obj.title, 'title', 80),
          occurredAt: obj.occurredAt ?? null,
          startedAt: obj.startedAt ?? null,
          note: optionalNote(obj.note) ?? null,
          tagIds: optionalStringArray(obj.tagIds, 'tagIds'),
          timezone: optionalTimezoneString(obj.timezone),
        }
      },
      execute({ principal, input, timezone, executionId }) {
        const out = activities.createEventInTx(principal.userId, {
          title: input.title,
          occurredAt: input.occurredAt,
          startedAt: input.startedAt,
          note: input.note ?? undefined,
          tagIds: input.tagIds,
          timezone,
        })
        return {
          revision: out.revision,
          result: {
            eventRecord: out.eventRecord,
            karmaDelta: out.karmaDelta,
            karma: out.karma,
          },
          undoPayload: { type: 'events.remove', eventIds: [out.eventRecord.id] },
          feedback: {
            level: 'success',
            title: `事件「${out.eventRecord.title}」已记录`,
            message: `Karma ${formatSignedPoints(out.karmaDelta)}`,
            karmaDelta: out.karmaDelta,
            undoable: true,
            undoExecutionId: executionId,
          },
        }
      },
    },
    {
      actionId: 'event.listToday',
      version: 1,
      title: '查看今日事件',
      description: '获取今日（或指定日期）的生活事件记录列表',
      kind: 'query',
      executionTarget: 'server',
      requiredScopes: ['actions:read'],
      idempotency: 'none',
      confirmation: 'none',
      undoable: false,
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          dateKey: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
          limit: { type: 'integer', minimum: 1, maximum: 200 },
          offset: { type: 'integer', minimum: 0 },
          timezone: { type: 'string' },
        },
      },
      outputSchema: {
        type: 'object',
        required: ['serverTime', 'dateKey', 'timezone', 'revision', 'events', 'paging', 'karma'],
      },
      validateInput(raw) {
        const obj = assertObject(raw)
        return {
          dateKey: optionalDateKeyString(obj.dateKey),
          ...optionalPaging(obj),
          timezone: optionalTimezoneString(obj.timezone),
        }
      },
      execute({ principal, input, timezone }) {
        const { revision, result } = activities.listEventsToday(principal.userId, {
          dateKey: input.dateKey,
          limit: input.limit,
          offset: input.offset,
          timezone,
        })
        return {
          revision,
          result,
          feedback: {
            level: 'info',
            title: '生活事件',
            message: `共 ${result.paging.total} 条记录`,
            karmaDelta: null,
            undoable: false,
            undoExecutionId: null,
          },
        }
      },
    },
    {
      actionId: 'event.delete',
      version: 1,
      title: '删除指定事件',
      description: '按明确 eventId 删除生活事件及其关联 Karma 与计时记录',
      kind: 'mutation',
      executionTarget: 'server',
      requiredScopes: ['actions:habit:write'],
      idempotency: 'required',
      confirmation: 'none',
      undoable: false,
      inputSchema: {
        type: 'object',
        required: ['eventId'],
        additionalProperties: false,
        properties: {
          eventId: { type: 'string', minLength: 1 },
          timezone: { type: 'string' },
        },
      },
      outputSchema: {
        type: 'object',
        required: ['deletedEventId', 'karmaDelta', 'karma'],
      },
      validateInput(raw) {
        const obj = assertObject(raw)
        return {
          eventId: requireNonEmptyString(obj.eventId, 'eventId'),
          timezone: optionalTimezoneString(obj.timezone),
        }
      },
      execute({ principal, input, timezone }) {
        const out = activities.deleteEventInTx(principal.userId, {
          eventId: input.eventId,
          timezone,
        })
        return {
          revision: out.revision,
          result: {
            deletedEventId: out.deletedEventId,
            karmaDelta: out.karmaDelta,
            karma: out.karma,
          },
          undoPayload: null,
          feedback: {
            level: 'info',
            title: '事件记录已删除',
            message: `Karma ${formatSignedPoints(out.karmaDelta)}`,
            karmaDelta: out.karmaDelta,
            undoable: false,
            undoExecutionId: null,
          },
        }
      },
    },
    {
      actionId: 'transaction.create',
      version: 1,
      title: '快速记一笔',
      description: '仅输入合法金额即可记账，分类、标签与备注均可选，标签计分',
      kind: 'mutation',
      executionTarget: 'server',
      requiredScopes: ['actions:habit:write'],
      idempotency: 'required',
      confirmation: 'none',
      undoable: true,
      inputSchema: {
        type: 'object',
        required: ['amount'],
        additionalProperties: false,
        properties: {
          amount: { type: 'number', exclusiveMinimum: 0, maximum: 1000000 },
          category: { type: 'string', maxLength: 40 },
          subcategory: { type: 'string', maxLength: 40 },
          occurredAt: { type: 'string', format: 'date-time' },
          note: { type: 'string', maxLength: 200 },
          tagIds: { type: 'array', items: { type: 'string' } },
          timezone: { type: 'string' },
        },
      },
      outputSchema: {
        type: 'object',
        required: ['transaction', 'karmaDelta', 'karma'],
      },
      validateInput(raw) {
        const obj = assertObject(raw)
        if (
          typeof obj.amount !== 'number' ||
          !Number.isFinite(obj.amount) ||
          obj.amount <= 0 ||
          obj.amount > 1_000_000
        ) {
          throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'amount 须为大于 0 的合法数字')
        }
        if (obj.occurredAt !== undefined && obj.occurredAt !== null && typeof obj.occurredAt !== 'string') {
          throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'occurredAt 必须是 ISO 时间字符串')
        }
        const category =
          typeof obj.category === 'string' && obj.category.trim()
            ? obj.category.trim().slice(0, 40)
            : null
        const subcategory =
          typeof obj.subcategory === 'string' && obj.subcategory.trim()
            ? obj.subcategory.trim().slice(0, 40)
            : null
        return {
          amount: Math.round(obj.amount * 100) / 100,
          category,
          subcategory,
          occurredAt: obj.occurredAt ?? null,
          note: optionalNote(obj.note) ?? null,
          tagIds: optionalStringArray(obj.tagIds, 'tagIds'),
          timezone: optionalTimezoneString(obj.timezone),
        }
      },
      execute({ principal, input, timezone, executionId }) {
        const out = activities.createTransactionInTx(principal.userId, {
          amount: input.amount,
          category: input.category ?? undefined,
          subcategory: input.subcategory ?? undefined,
          occurredAt: input.occurredAt,
          note: input.note ?? undefined,
          tagIds: input.tagIds,
          timezone,
        })
        return {
          revision: out.revision,
          result: {
            transaction: out.transaction,
            karmaDelta: out.karmaDelta,
            karma: out.karma,
          },
          undoPayload: {
            type: 'transactions.remove',
            transactionIds: [out.transaction.id],
          },
          feedback: {
            level: 'success',
            title: `记账 ¥${out.transaction.amount}`,
            message: `${out.transaction.category} · Karma ${formatSignedPoints(out.karmaDelta)}`,
            karmaDelta: out.karmaDelta,
            undoable: true,
            undoExecutionId: executionId,
          },
        }
      },
    },
    {
      actionId: 'transaction.listToday',
      version: 1,
      title: '查看今日记账',
      description: '获取今日（或指定日期）的消费记录与消费总额',
      kind: 'query',
      executionTarget: 'server',
      requiredScopes: ['actions:read'],
      idempotency: 'none',
      confirmation: 'none',
      undoable: false,
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          dateKey: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
          limit: { type: 'integer', minimum: 1, maximum: 200 },
          offset: { type: 'integer', minimum: 0 },
          timezone: { type: 'string' },
        },
      },
      outputSchema: {
        type: 'object',
        required: ['serverTime', 'dateKey', 'timezone', 'revision', 'expenseTotal', 'transactions', 'paging', 'karma'],
      },
      validateInput(raw) {
        const obj = assertObject(raw)
        return {
          dateKey: optionalDateKeyString(obj.dateKey),
          ...optionalPaging(obj),
          timezone: optionalTimezoneString(obj.timezone),
        }
      },
      execute({ principal, input, timezone }) {
        const { revision, result } = activities.listTransactionsToday(principal.userId, {
          dateKey: input.dateKey,
          limit: input.limit,
          offset: input.offset,
          timezone,
        })
        return {
          revision,
          result,
          feedback: {
            level: 'info',
            title: '今日消费',
            message: `共 ${result.paging.total} 笔，合计 ¥${result.expenseTotal}`,
            karmaDelta: null,
            undoable: false,
            undoExecutionId: null,
          },
        }
      },
    },
    {
      actionId: 'tag.list',
      version: 1,
      title: '查看标签列表',
      description: '获取账号可用标签与分组（置顶标签优先），供事件与记账选择',
      kind: 'query',
      executionTarget: 'server',
      requiredScopes: ['actions:read'],
      idempotency: 'none',
      confirmation: 'none',
      undoable: false,
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          includeArchived: { type: 'boolean', default: false },
        },
      },
      outputSchema: {
        type: 'object',
        required: ['revision', 'tags', 'tagGroups'],
      },
      validateInput(raw) {
        const obj = assertObject(raw)
        return { includeArchived: Boolean(obj.includeArchived) }
      },
      execute({ principal, input }) {
        const { revision, result } = activities.listTags(principal.userId, {
          includeArchived: input.includeArchived,
        })
        return {
          revision,
          result,
          feedback: {
            level: 'info',
            title: '标签列表',
            message: `共 ${result.tags.length} 个标签`,
            karmaDelta: null,
            undoable: false,
            undoExecutionId: null,
          },
        }
      },
    },
    {
      actionId: 'stats.summary',
      version: 1,
      title: '今日与本周概览',
      description: '获取今日与本周的 Karma、习惯完成、事件、消费与活跃计时统计',
      kind: 'query',
      executionTarget: 'server',
      requiredScopes: ['actions:read'],
      idempotency: 'none',
      confirmation: 'none',
      undoable: false,
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: { timezone: { type: 'string' } },
      },
      outputSchema: {
        type: 'object',
        required: ['serverTime', 'dateKey', 'timezone', 'weekWindow', 'revision', 'karma', 'today', 'week'],
      },
      validateInput(raw) {
        const obj = assertObject(raw)
        return { timezone: optionalTimezoneString(obj.timezone) }
      },
      execute({ principal, timezone }) {
        const { revision, result } = activities.getStatsSummary(principal.userId, { timezone })
        return {
          revision,
          result,
          feedback: {
            level: 'info',
            title: '统计概览',
            message: `今日 Karma ${formatSignedPoints(result.karma.today)}，完成 ${result.today.completedHabits}/${result.today.totalHabits} 个习惯`,
            karmaDelta: null,
            undoable: false,
            undoExecutionId: null,
          },
        }
      },
    },
  ]

  const map = new Map()
  for (const def of definitions) {
    map.set(def.actionId, def)
  }
  return { list: definitions, byId: map }
}

function serializeDescriptor(def, authorized = true) {
  return {
    actionId: def.actionId,
    version: def.version,
    title: def.title,
    description: def.description,
    kind: def.kind,
    executionTarget: def.executionTarget,
    requiredScopes: [...def.requiredScopes],
    idempotency: def.idempotency,
    confirmation: def.confirmation,
    undoable: def.undoable,
    authorized,
    inputSchema: def.inputSchema,
    outputSchema: def.outputSchema,
  }
}

function domainsForActionId(actionId) {
  if (typeof actionId !== 'string') return ['all']
  if (actionId.startsWith('timer.')) return ['timer', 'habit', 'event', 'karma']
  if (actionId === 'habit.startTimer') return ['timer', 'habit', 'karma']
  if (actionId === 'event.startTimer') return ['timer', 'event']
  if (actionId.startsWith('habit.')) return ['habit', 'karma']
  if (actionId.startsWith('event.')) return ['event', 'karma']
  if (actionId.startsWith('transaction.')) return ['transaction', 'karma']
  return ['all']
}

export function createActionService(
  db,
  { auth, devices, habits, activities = null, now = () => Date.now(), onDataCommitted },
) {
  const activityService = activities ?? createActivityService(db, { now })
  const registry = buildActionRegistry(habits, activityService)
  const userReadLimits = new Map()
  const userWriteLimits = new Map()

  function checkUserSlidingLimit(store, key, maxCount, windowMs, nowMs) {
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

  function resolvePrincipal(request, kind = 'read') {
    const bearer = readBearerToken(request)
    if (bearer && bearer.startsWith(DEVICE_TOKEN_PREFIX)) {
      const device = devices.requireDevice(request, null, kind)
      const principal = {
        actorType: 'device',
        actorId: device.id,
        userId: device.userId,
        deviceId: device.id,
        source: 'device',
        scopes: mapDeviceScopesToActionScopes(device.scopes),
        defaultTimezone: device.timezone || DEFAULT_TIMEZONE,
      }
      request.actionActorType = principal.actorType
      return principal
    }

    const user = auth.sessionUser(request)
    if (!user) {
      throw new ApiError(
        401,
        ErrorCode.UNAUTHENTICATED,
        '请先登录或提供有效的设备凭证',
      )
    }
    const nowMs = now()
    if (kind === 'write') {
      checkUserSlidingLimit(userWriteLimits, user.id, 30, 60_000, nowMs)
    } else {
      checkUserSlidingLimit(userReadLimits, user.id, 60, 60_000, nowMs)
    }
    const principal = {
      actorType: 'user',
      actorId: user.id,
      userId: user.id,
      deviceId: null,
      source: isNativeClientRequest(request) ? 'native-app' : 'web',
      scopes: [...USER_DEFAULT_ACTION_SCOPES],
      defaultTimezone: DEFAULT_TIMEZONE,
    }
    request.actionActorType = principal.actorType
    return principal
  }

  function requireScopes(principal, requiredScopes) {
    for (const scope of requiredScopes) {
      if (!principal.scopes.includes(scope)) {
        throw new ApiError(
          403,
          ErrorCode.FORBIDDEN,
          `缺少所需操作权限：${scope}`,
        )
      }
    }
  }

  function listActions(request) {
    const principal = resolvePrincipal(request, 'read')
    requireScopes(principal, ['actions:read'])
    const authorizedActions = registry.list
      .filter((def) => hasAllScopes(principal.scopes, def.requiredScopes))
      .map((def) => serializeDescriptor(def, true))
    return {
      apiVersion: ACTION_API_VERSION,
      actions: authorizedActions,
    }
  }

  function getAction(request, actionId) {
    const principal = resolvePrincipal(request, 'read')
    requireScopes(principal, ['actions:read'])
    const def = registry.byId.get(String(actionId ?? '').trim())
    if (!def) {
      throw new ApiError(404, ErrorCode.NOT_FOUND, '动作不存在')
    }
    requireScopes(principal, def.requiredScopes)
    return {
      apiVersion: ACTION_API_VERSION,
      action: serializeDescriptor(def, true),
    }
  }

  function execute(request, rawBody = {}) {
    const body = assertObject(rawBody, 'body')
    const actionId = typeof body.actionId === 'string' ? body.actionId.trim() : ''
    if (!actionId) {
      throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'actionId 不能为空')
    }
    // 1. Action lookup
    const def = registry.byId.get(actionId)
    if (!def) {
      throw new ApiError(404, ErrorCode.NOT_FOUND, `动作不存在：${actionId}`)
    }
    // 2. Version validation
    const version = body.version === undefined ? def.version : body.version
    if (typeof version !== 'number' || !Number.isInteger(version) || version !== def.version) {
      throw new ApiError(
        400,
        ErrorCode.INVALID_REQUEST,
        `不支持的动作版本：${actionId}@${String(version)}`,
      )
    }
    // 3. Trusted principal & scope validation
    const principal = resolvePrincipal(
      request,
      def.kind === 'mutation' ? 'write' : 'read',
    )
    request.actionId = def.actionId
    requireScopes(principal, def.requiredScopes)

    // 4. Input & context validation
    const normalizedInput = def.validateInput(body.input)
    const context = assertObject(body.context, 'context')
    const contextTimezone = optionalTimezoneString(context.timezone)
    const effectiveTimezone = resolveActionTimezone(
      normalizedInput.timezone ?? contextTimezone,
      principal.defaultTimezone,
    )

    const nowMs = now()
    const executedAt = new Date(nowMs).toISOString()

    // Query path (no action_executions write)
    if (def.kind === 'query') {
      const outcome = def.execute({
        principal,
        input: normalizedInput,
        timezone: effectiveTimezone,
        nowMs,
      })
      return {
        statusCode: 200,
        payload: {
          executionId: null,
          actionId: def.actionId,
          version: def.version,
          kind: def.kind,
          status: 'succeeded',
          idempotentReplay: false,
          revision: outcome.revision,
          result: outcome.result,
          feedback: outcome.feedback,
          executedAt,
        },
      }
    }

    // Mutation path: enforce idempotencyKey
    const rawIdempotencyKey =
      body.idempotencyKey ?? request?.headers?.['idempotency-key'] ?? null
    const idempotencyKey = validateIdempotencyKey(rawIdempotencyKey)

    const canonicalForHash = {
      actionId: def.actionId,
      version: def.version,
      input: { ...normalizedInput, timezone: effectiveTimezone },
    }
    const requestHash = sha256Hex(JSON.stringify(canonicalForHash))

    // 5-8. Idempotency check -> domain service -> persist execution -> feedback (single transaction)
    const txOut = withImmediateTransaction(db, () => {
      purgeExpiredActionExecutions(db, nowMs)
      const existing = getActionExecutionByIdempotencyKey(
        db,
        principal.userId,
        idempotencyKey,
        nowMs,
      )
      if (existing) {
        if (existing.requestHash !== requestHash) {
          throw new ApiError(
            409,
            ErrorCode.CONFLICT,
            '幂等键冲突：相同 idempotencyKey 对应不同请求参数',
          )
        }
        return {
          statusCode: 200,
          payload: {
            ...existing.response,
            status: 'replayed',
            idempotentReplay: true,
          },
        }
      }

      const executionId = `act_exec_${randomUUID()}`
      const outcome = def.execute({
        principal,
        input: normalizedInput,
        timezone: effectiveTimezone,
        nowMs,
        executionId,
      })

      const responsePayload = {
        executionId,
        actionId: def.actionId,
        version: def.version,
        kind: def.kind,
        status: 'applied',
        idempotentReplay: false,
        revision: outcome.revision,
        result: outcome.result,
        feedback: outcome.feedback,
        executedAt,
      }

      saveActionExecution(db, {
        id: executionId,
        userId: principal.userId,
        actorType: principal.actorType,
        actorId: principal.actorId,
        source: principal.source,
        actionId: def.actionId,
        actionVersion: def.version,
        idempotencyKey,
        requestHash,
        status: 'applied',
        revision: outcome.revision,
        response: responsePayload,
        undoable: def.undoable && Boolean(outcome.undoPayload),
        undoPayload: outcome.undoPayload ?? null,
        nowMs,
        expiresAt: nowMs + EXECUTION_RETENTION_MS,
      })

      return { statusCode: 201, payload: responsePayload }
    })

    if (!txOut.payload.idempotentReplay && Number.isSafeInteger(txOut.payload.revision)) {
      onDataCommitted?.(principal.userId, {
        revision: txOut.payload.revision,
        changedDomains: domainsForActionId(def.actionId),
      })
    }
    return txOut
  }

  function getExecution(request, executionId) {
    const principal = resolvePrincipal(request, 'read')
    requireScopes(principal, ['actions:read'])
    const cleanId = typeof executionId === 'string' ? executionId.trim() : ''
    if (!cleanId) {
      throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'executionId 无效')
    }
    const row = getActionExecutionById(db, principal.userId, cleanId, now())
    if (!row) {
      throw new ApiError(404, ErrorCode.NOT_FOUND, '执行记录不存在')
    }
    return {
      executionId: row.id,
      actionId: row.actionId,
      version: row.actionVersion,
      actorType: row.actorType,
      source: row.source,
      status: row.status,
      revision: row.revision,
      undoable: row.undoable && !row.undoneAt,
      undoneAt: row.undoneAt,
      undoneByExecutionId: row.undoneByExecutionId,
      result: row.response?.result ?? {},
      feedback: row.response?.feedback ?? null,
      createdAt: new Date(row.createdAt).toISOString(),
      expiresAt: new Date(row.expiresAt).toISOString(),
    }
  }

  function undoExecution(request, targetExecutionId, rawBody = {}) {
    const principal = resolvePrincipal(request, 'write')
    request.actionId = 'action.undo'
    if (
      !principal.scopes.includes('actions:habit:write') &&
      !principal.scopes.includes('actions:timer:write')
    ) {
      throw new ApiError(
        403,
        ErrorCode.FORBIDDEN,
        '缺少所需操作权限：actions:habit:write',
      )
    }

    const cleanTargetId =
      typeof targetExecutionId === 'string' ? targetExecutionId.trim() : ''
    if (!cleanTargetId) {
      throw new ApiError(400, ErrorCode.INVALID_REQUEST, 'executionId 无效')
    }

    const body = assertObject(rawBody, 'body')
    const rawKey = body.idempotencyKey ?? request?.headers?.['idempotency-key'] ?? null
    const explicitKey = rawKey !== null && rawKey !== undefined && rawKey !== ''
      ? validateIdempotencyKey(String(rawKey))
      : null
    const timezone = resolveActionTimezone(
      optionalTimezoneString(body.timezone),
      principal.defaultTimezone,
    )
    const requestHash = sha256Hex(
      JSON.stringify({
        actionId: 'action.undo',
        version: 1,
        targetExecutionId: cleanTargetId,
      }),
    )

    const nowMs = now()
    const executedAt = new Date(nowMs).toISOString()

    const txOut = withImmediateTransaction(db, () => {
      purgeExpiredActionExecutions(db, nowMs)
      if (explicitKey) {
        const existingUndo = getActionExecutionByIdempotencyKey(
          db,
          principal.userId,
          explicitKey,
          nowMs,
        )
        if (existingUndo) {
          if (existingUndo.requestHash !== requestHash) {
            throw new ApiError(
              409,
              ErrorCode.CONFLICT,
              '幂等键冲突：相同 idempotencyKey 对应不同请求参数',
            )
          }
          return {
            statusCode: 200,
            payload: {
              ...existingUndo.response,
              status: 'replayed',
              idempotentReplay: true,
            },
          }
        }
      }

      const target = getActionExecutionById(
        db,
        principal.userId,
        cleanTargetId,
        nowMs,
      )
      if (!target) {
        throw new ApiError(404, ErrorCode.NOT_FOUND, '执行记录不存在')
      }
      if (!target.undoable || !target.undoPayload) {
        throw new ApiError(409, ErrorCode.CONFLICT, '该执行记录不支持撤销')
      }
      if (target.undoneAt) {
        throw new ApiError(409, ErrorCode.CONFLICT, '该执行记录已撤销')
      }

      const payloadType = target.undoPayload.type
      let undone
      let deletedCheckInIds = []
      let deletedIds = []
      let undoLabel = '记录'

      if (
        payloadType === 'checkins.remove' &&
        Array.isArray(target.undoPayload.checkInIds) &&
        target.undoPayload.checkInIds.length > 0
      ) {
        requireScopes(principal, ['actions:habit:write'])
        undone = habits.undoCheckInsInTx(principal.userId, {
          checkInIds: target.undoPayload.checkInIds,
          timezone,
        })
        deletedCheckInIds = undone.deletedCheckInIds
        deletedIds = undone.deletedCheckInIds
        undoLabel = '打卡记录'
      } else if (payloadType === 'timer.remove' && target.undoPayload.timerId) {
        requireScopes(principal, ['actions:timer:write'])
        undone = activityService.undoTimerInTx(principal.userId, {
          timerId: target.undoPayload.timerId,
          timezone,
        })
        deletedIds = undone.deletedIds
        undoLabel = '计时记录'
      } else if (
        payloadType === 'events.remove' &&
        Array.isArray(target.undoPayload.eventIds) &&
        target.undoPayload.eventIds.length > 0
      ) {
        requireScopes(principal, ['actions:habit:write'])
        undone = activityService.undoEventsInTx(principal.userId, {
          eventIds: target.undoPayload.eventIds,
          timezone,
        })
        deletedIds = undone.deletedIds
        undoLabel = '事件记录'
      } else if (
        payloadType === 'transactions.remove' &&
        Array.isArray(target.undoPayload.transactionIds) &&
        target.undoPayload.transactionIds.length > 0
      ) {
        requireScopes(principal, ['actions:habit:write'])
        undone = activityService.undoTransactionsInTx(principal.userId, {
          transactionIds: target.undoPayload.transactionIds,
          timezone,
        })
        deletedIds = undone.deletedIds
        undoLabel = '记账记录'
      } else {
        throw new ApiError(409, ErrorCode.CONFLICT, '无可撤销的目标记录')
      }

      const undoExecutionId = `act_exec_${randomUUID()}`
      const marked = markActionExecutionUndone(
        db,
        principal.userId,
        target.id,
        executedAt,
        undoExecutionId,
      )
      if (!marked) {
        throw new ApiError(409, ErrorCode.CONFLICT, '该执行记录已撤销')
      }

      const responsePayload = {
        executionId: undoExecutionId,
        targetExecutionId: target.id,
        status: 'applied',
        idempotentReplay: false,
        revision: undone.revision,
        deletedCheckInIds,
        deletedIds,
        karmaDelta: undone.karmaDelta,
        karma: undone.karma,
        feedback: {
          level: 'info',
          title: '已撤销操作',
          message: `已回退 ${deletedIds.length} 条${undoLabel}，Karma ${formatSignedPoints(undone.karmaDelta)}`,
          karmaDelta: undone.karmaDelta,
          undoable: false,
          undoExecutionId: null,
        },
        executedAt,
      }

      saveActionExecution(db, {
        id: undoExecutionId,
        userId: principal.userId,
        actorType: principal.actorType,
        actorId: principal.actorId,
        source: principal.source,
        actionId: 'action.undo',
        actionVersion: 1,
        idempotencyKey: explicitKey ?? `auto-undo-${randomUUID()}`,
        requestHash,
        status: 'applied',
        revision: undone.revision,
        response: responsePayload,
        undoable: false,
        undoPayload: null,
        nowMs,
        expiresAt: nowMs + EXECUTION_RETENTION_MS,
      })

      return { statusCode: 200, payload: responsePayload }
    })

    if (!txOut.payload.idempotentReplay && Number.isSafeInteger(txOut.payload.revision)) {
      onDataCommitted?.(principal.userId, {
        revision: txOut.payload.revision,
        changedDomains: ['habit', 'timer', 'event', 'transaction', 'karma'],
      })
    }
    return txOut
  }

  return {
    listActions,
    getAction,
    execute,
    getExecution,
    undoExecution,
  }
}
