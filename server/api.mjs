export const ErrorCode = Object.freeze({
  OK: 0,
  INVALID_REQUEST: 40000,
  INVALID_CODE: 40001,
  UNAUTHENTICATED: 40100,
  INVALID_CREDENTIALS: 40101,
  FORBIDDEN: 40300,
  NOT_FOUND: 40400,
  CONFLICT: 40900,
  REVISION_CONFLICT: 40901,
  PAYLOAD_TOO_LARGE: 41300,
  RATE_LIMITED: 42900,
  MAIL_UNAVAILABLE: 50300,
  INTERNAL_ERROR: 50000,
})

export class ApiError extends Error {
  constructor(status, code, msg, data = null) {
    super(msg)
    this.status = status
    this.code = code
    this.data = data
  }
}

export function ok(reply, data = {}, status = 200, pagination) {
  reply.apiCode = ErrorCode.OK
  return reply.code(status).send({
    code: ErrorCode.OK,
    msg: 'ok',
    data,
    ...(pagination ?? {}),
  })
}

export function installApiErrors(app, { allowedOrigins = new Set() } = {}) {
  app.addHook('onRequest', async (request) => {
    if (!request.url.startsWith('/api/')) return
    if (request.method === 'GET' || request.method === 'HEAD') return
    const origin = request.headers.origin
    if (origin) {
      let sameHost = false
      try {
        sameHost = new URL(origin).host === request.headers.host
      } catch {
        sameHost = false
      }
      if (!sameHost && !allowedOrigins.has(origin))
        throw new ApiError(403, ErrorCode.FORBIDDEN, '跨站请求已拒绝')
    }
    if (request.method === 'OPTIONS') return
    const hasBody =
      Number(request.headers['content-length'] ?? 0) > 0 ||
      Boolean(request.headers['transfer-encoding'])
    const contentType =
      request.headers['content-type']?.split(';')[0].trim().toLowerCase() ?? ''
    const isBinaryReleaseUpload =
      request.method === 'POST' &&
      ((request.url.split('?')[0] === '/api/app-releases' &&
        (contentType === 'application/vnd.android.package-archive' ||
          contentType === 'application/octet-stream')) ||
        (request.url.split('?')[0] === '/api/program-releases' &&
          (contentType === 'application/gzip' ||
            contentType === 'application/octet-stream')))
    if (hasBody && contentType !== 'application/json' && !isBinaryReleaseUpload)
      throw new ApiError(400, ErrorCode.INVALID_REQUEST, '请求格式无效')
  })

  app.setErrorHandler((error, request, reply) => {
    if (!request.url.startsWith('/api/')) {
      request.log.error({
        event: 'server_error',
        requestId: request.id,
        err: error,
      })
      reply.code(error.statusCode ?? 500).send(error)
      return
    }
    if (error instanceof ApiError) {
      reply.apiCode = error.code
      if (
        error.status === 429 &&
        Number.isFinite(error.data?.retryAfter) &&
        error.data.retryAfter > 0
      ) {
        reply.header('Retry-After', String(Math.ceil(error.data.retryAfter)))
      }
      reply.code(error.status).send({
        code: error.code,
        msg: error.message,
        data: error.data,
      })
      return
    }
    if (
      error.validation ||
      error.code === 'FST_ERR_CTP_INVALID_JSON_BODY' ||
      error.statusCode === 415
    ) {
      reply.apiCode = ErrorCode.INVALID_REQUEST
      reply.code(400).send({
        code: ErrorCode.INVALID_REQUEST,
        msg: '请求格式无效',
        data: null,
      })
      return
    }
    if (error.statusCode === 413) {
      reply.apiCode = ErrorCode.PAYLOAD_TOO_LARGE
      reply.code(413).send({
        code: ErrorCode.PAYLOAD_TOO_LARGE,
        msg: '请求内容过大',
        data: null,
      })
      return
    }
    request.log.error({ event: 'api_error', requestId: request.id, err: error })
    reply.apiCode = ErrorCode.INTERNAL_ERROR
    reply.code(500).send({
      code: ErrorCode.INTERNAL_ERROR,
      msg: '服务器错误',
      data: null,
    })
  })
}
