import { randomUUID } from 'node:crypto'
import {
  childAccount,
  countUsers,
  createUser,
  deleteUserSessions,
  listChildAccounts,
  loginUser,
  primaryOwnerId,
  resetUserPassword,
  setChildEnabled,
  setChildPassword,
  userExists,
} from './db.mjs'
import { ApiError, ErrorCode } from './api.mjs'
import {
  emailFrom,
  isLocalSetupRequest,
  isNativeClientRequest,
  publicUser,
  validRegistration,
} from './auth-service.mjs'

export function createAccountService(
  db,
  auth,
  { backupAdminEmail = null, onUserDisconnected } = {},
) {
  const normalizedBackupAdmin =
    typeof backupAdminEmail === 'string' && backupAdminEmail.trim()
      ? backupAdminEmail.trim().toLowerCase()
      : null
  function persistUser(options) {
    try {
      createUser(db, options)
    } catch (error) {
      if (error.status === 400)
        throw new ApiError(400, ErrorCode.INVALID_CODE, error.message)
      if (
        error.message === '主账号已创建' ||
        error.code?.startsWith('SQLITE_CONSTRAINT')
      )
        throw new ApiError(409, ErrorCode.CONFLICT, '账号已存在')
      throw error
    }
  }

  function requireUser(request) {
    const user = auth.sessionUser(request)
    if (!user) throw new ApiError(401, ErrorCode.UNAUTHENTICATED, '请先登录')
    return user
  }

  function requireOwner(request) {
    const user = requireUser(request)
    if (user.parent_user_id !== null)
      throw new ApiError(403, ErrorCode.FORBIDDEN, '无管理权限')
    return user
  }

  function canManageBackups(user) {
    if (!user || user.parent_user_id !== null) return false
    if (normalizedBackupAdmin) {
      return user.username.toLowerCase() === normalizedBackupAdmin
    }
    return primaryOwnerId(db) === user.id
  }

  function requireBackupAdmin(request) {
    const user = requireOwner(request)
    if (!canManageBackups(user)) {
      throw new ApiError(403, ErrorCode.FORBIDDEN, '仅服务器主管理员可管理服务端备份')
    }
    return user
  }

  function toSessionUser(user) {
    return {
      ...publicUser(user),
      canManageBackups: canManageBackups(user),
    }
  }

  function requireLocalSetup(request) {
    if (!isLocalSetupRequest(request))
      throw new ApiError(403, ErrorCode.FORBIDDEN, '请先在服务器本机创建主账号')
    if (countUsers(db))
      throw new ApiError(409, ErrorCode.CONFLICT, '主账号已创建')
  }

  async function createOwner(request, reply) {
    requireLocalSetup(request)
    const { email, password, code } = validRegistration(request.body)
    const verification = await auth.verifyCode(email, 'setup', null, code)
    const id = randomUUID()
    persistUser({
      id,
      username: email,
      passwordHash: await auth.hashPassword(password),
      requireEmpty: true,
      verification,
    })
    const sessionToken = auth.issueSession(reply, id)
    const sessionUser = toSessionUser({ id, username: email, parent_user_id: null })
    return isNativeClientRequest(request)
      ? { ...sessionUser, sessionToken }
      : sessionUser
  }

  async function registerUser(request, reply) {
    const { email, password, code } = validRegistration(request.body)
    if (userExists(db, email))
      throw new ApiError(409, ErrorCode.CONFLICT, '邮箱已被使用')
    const verification = await auth.verifyCode(email, 'register', null, code)
    const id = randomUUID()
    persistUser({
      id,
      username: email,
      passwordHash: await auth.hashPassword(password),
      verification,
    })
    const sessionToken = auth.issueSession(reply, id)
    const sessionUser = toSessionUser({ id, username: email, parent_user_id: null })
    return isNativeClientRequest(request)
      ? { ...sessionUser, sessionToken }
      : sessionUser
  }

  async function createChild(request) {
    const owner = requireOwner(request)
    const { email, password, code } = validRegistration(request.body)
    if (userExists(db, email))
      throw new ApiError(409, ErrorCode.CONFLICT, '邮箱已被使用')
    const verification = await auth.verifyCode(email, 'child', owner.id, code)
    const id = randomUUID()
    persistUser({
      id,
      username: email,
      passwordHash: await auth.hashPassword(password),
      parentUserId: owner.id,
      verification,
    })
    return { id, username: email, enabled: true }
  }

  async function updateChild(request) {
    const owner = requireOwner(request)
    const target = childAccount(db, request.params.id, owner.id)
    if (!target) throw new ApiError(404, ErrorCode.NOT_FOUND, '子账号不存在')
    const body = request.body
    if (typeof body?.enabled === 'boolean') {
      setChildEnabled(db, target.id, body.enabled)
      if (!body.enabled) {
        deleteUserSessions(db, target.id)
        onUserDisconnected?.(target.id)
      }
    } else if (
      typeof body?.password === 'string' &&
      body.password.length >= 10 &&
      body.password.length <= 128
    ) {
      setChildPassword(db, target.id, await auth.hashPassword(body.password))
      deleteUserSessions(db, target.id)
      onUserDisconnected?.(target.id)
    } else {
      throw new ApiError(400, ErrorCode.INVALID_REQUEST, '账号变更无效')
    }
  }

  async function resetPassword(request) {
    const { email, password, code } = validRegistration(request.body)
    const user = loginUser(db, email)
    if (!user)
      throw new ApiError(404, ErrorCode.NOT_FOUND, '未找到该邮箱对应的可用账号')
    const verification = await auth.verifyCode(email, 'password_reset', null, code)
    try {
      resetUserPassword(db, {
        userId: user.id,
        email,
        passwordHash: await auth.hashPassword(password),
        verification,
      })
    } catch (error) {
      if (error.status === 400)
        throw new ApiError(400, ErrorCode.INVALID_CODE, error.message)
      if (error.status === 404)
        throw new ApiError(404, ErrorCode.NOT_FOUND, error.message)
      throw error
    }
    auth.clearLoginAttempts?.(email)
    onUserDisconnected?.(user.id)
    return { reset: true }
  }

  return {
    requireUser,
    requireOwner,
    requireBackupAdmin,
    canManageBackups,
    needsSetup: () => countUsers(db) === 0,
    requestSetupCode: async (request) => {
      requireLocalSetup(request)
      return auth.requestCode(
        emailFrom(request.body),
        'setup',
        null,
        request.raw.socket.remoteAddress ?? 'unknown',
        { logger: request.log, requestId: request.id },
      )
    },
    createOwner,
    requestRegistrationCode: async (request) => {
      return auth.requestCode(
        emailFrom(request.body),
        'register',
        null,
        request.raw.socket.remoteAddress ?? 'unknown',
        { logger: request.log, requestId: request.id },
      )
    },
    registerUser,
    requestPasswordResetCode: async (request) => {
      return auth.requestCode(
        emailFrom(request.body),
        'password_reset',
        null,
        request.raw.socket.remoteAddress ?? 'unknown',
        { logger: request.log, requestId: request.id },
        { requireExistingUser: true },
      )
    },
    resetPassword,
    requestChildCode: async (request) => {
      const owner = requireOwner(request)
      return auth.requestCode(
        emailFrom(request.body),
        'child',
        owner.id,
        request.raw.socket.remoteAddress ?? 'unknown',
        { logger: request.log, requestId: request.id },
      )
    },
    createChild,
    updateChild,
    listChildren: (request) => {
      const owner = requireOwner(request)
      return listChildAccounts(db, owner.id).map((item) => ({
        ...item,
        enabled: Boolean(item.enabled),
      }))
    },
    session: (request) => toSessionUser(requireUser(request)),
    login: async (request, reply) => {
      const user = await auth.login(request, reply)
      const sessionUser = toSessionUser({
        id: user.id,
        username: user.username,
        parent_user_id: user.isOwner ? null : 'child',
      })
      return user.sessionToken
        ? { ...sessionUser, sessionToken: user.sessionToken }
        : sessionUser
    },
  }
}
