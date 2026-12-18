import Fastify from 'fastify'
import fastifyStatic from '@fastify/static'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRotatingLog } from './rotating-log.mjs'
import { openDatabase } from './db.mjs'
import { createAuthService } from './auth-service.mjs'
import { TencentSesMailProvider, MockMailProvider } from './mail-provider.mjs'
import { randomBytes } from 'node:crypto'
import { createAccountService } from './account-service.mjs'
import { createDataService } from './data-service.mjs'
import { ErrorCode, installApiErrors, ok } from './api.mjs'
import { registerAccountRoutes } from './routes/accounts.mjs'
import { registerBackupRoutes } from './routes/backups.mjs'
import { registerDataRoutes } from './routes/data.mjs'
import { registerPushRoutes } from './routes/push.mjs'
import { registerReleaseRoutes } from './routes/releases.mjs'
import { registerProgramReleaseRoutes } from './routes/program-releases.mjs'
import { registerDeviceRoutes } from './routes/device.mjs'
import { createDeviceService } from './device-service.mjs'
import { createHabitService } from './habit-service.mjs'
import { createActivityService } from './activity-service.mjs'
import { createActionService } from './action-service.mjs'
import { registerActionRoutes } from './routes/actions.mjs'
import { createSyncBus } from './sync-bus.mjs'
import { createSyncCursorService } from './sync-cursor.mjs'
import { createSyncSseAdapter } from './sync-sse.mjs'
import { registerSyncRoutes } from './routes/sync.mjs'
import { registerAppConfigRoutes } from './routes/app-config.mjs'
import {
  createAppReleaseService,
  defaultReleasesDirFor,
} from './app-release-service.mjs'
import {
  createProgramReleaseService,
  defaultProgramReleasesDirFor,
} from './program-release-service.mjs'
import { createBackupService, defaultBackupDirFor } from './backup-service.mjs'
import { createPushService } from './push-service.mjs'
import {
  cacheControlForStaticPath,
  installHttpCacheAndCompression,
} from './http-cache.mjs'

const rootDir = resolve(fileURLToPath(new URL('..', import.meta.url)))
const CODE_VERSION = 'ses-20261127.3'

export async function createAppServer({
  dbPath = resolve(rootDir, 'data', 'karma-loop.sqlite'),
  backupDir,
  backupIntervalMs = 60 * 60 * 1000,
  backupMaxChainLength = 12,
  backupAdminEmail = process.env.KARMA_BACKUP_ADMIN_EMAIL ?? null,
  backupApiToken = process.env.KARMA_BACKUP_API_TOKEN ?? '',
  releasesDir,
  programReleasesDir,
  releaseApiToken = process.env.KARMA_RELEASE_API_TOKEN ?? '',
  dev = false,
  secureCookie = false,
  logFile = null,
  logVerificationCode,
  mailProvider,
  codeSecret = process.env.MAIL_CODE_SECRET,
  startupDiagnostics = null,
  pushOptions = {},
  corsOrigins = process.env.KARMA_CORS_ORIGINS ?? '',
  imageVersion = process.env.KARMA_IMAGE_VERSION ?? 'unversioned',
  distDir = process.env.KARMA_DIST_DIR ?? null,
  stagingReleaseId = process.env.KARMA_STAGING_RELEASE_ID ?? null,
  syncOptions = {},
} = {}) {
  const db = openDatabase(dbPath)
  const allowedOrigins = new Set([
    'https://localhost',
    'http://localhost',
    'capacitor://localhost',
    ...String(corsOrigins)
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  ])
  const syncBus = createSyncBus({ onError: syncOptions.onBusError })
  const syncCursor = createSyncCursorService(db, {
    now: syncOptions.now,
    maxEntries: syncOptions.cursorMaxEntries,
    idleTtlMs: syncOptions.cursorIdleTtlMs,
  })
  const syncSse = createSyncSseAdapter({
    db,
    syncBus,
    now: syncOptions.now,
    maxPerUser: syncOptions.sseMaxPerUser,
    maxGlobal: syncOptions.sseMaxGlobal,
    heartbeatMs: syncOptions.sseHeartbeatMs,
    maxBufferBytes: syncOptions.sseMaxBufferBytes,
    allowedOrigins,
  })
  const onDataCommitted = (userId, { revision, data = null, changedDomains = ['all'] }) => {
    if (data) {
      syncCursor.updateFromData(userId, revision, data)
    } else {
      syncCursor.invalidate(userId)
    }
    syncBus.publish(userId, { revision, changedDomains })
  }
  const onRestoreCommitted = (restoredRevisions) => {
    syncCursor.clear()
    for (const entry of restoredRevisions) {
      syncBus.publish(entry.userId, {
        revision: entry.revision,
        changedDomains: ['all'],
      })
    }
  }
  const resolvedBackupDir = backupDir ?? defaultBackupDirFor(dbPath, rootDir)
  const resolvedReleasesDir =
    releasesDir ??
    process.env.KARMA_RELEASES_DIR ??
    defaultReleasesDirFor(dbPath, rootDir)
  const resolvedProgramReleasesDir =
    programReleasesDir ?? defaultProgramReleasesDirFor(dbPath, rootDir)
  const backups = createBackupService({
    db,
    dbPath,
    backupDir: resolvedBackupDir,
    intervalMs: backupIntervalMs,
    maxChainLength: backupMaxChainLength,
    onRestoreCommitted,
  })
  const releases = createAppReleaseService({
    releasesDir: resolvedReleasesDir,
  })
  const programReleases = createProgramReleaseService({
    runtimeDir: resolvedProgramReleasesDir,
    rootDir,
    baseImageVersion:
      process.env.KARMA_BASE_IMAGE_VERSION ?? imageVersion,
    activeImageVersion: imageVersion,
    activeReleaseId: stagingReleaseId,
  })
  const app = Fastify({
    bodyLimit: 10 * 1024 * 1024,
    logController: new Fastify.LogController({ disableRequestLogging: true }),
    logger: logFile
      ? { stream: createRotatingLog(logFile), level: 'info' }
      : false,
  })
  if (startupDiagnostics) app.log.info(startupDiagnostics)
  const provider =
    mailProvider ??
    (logVerificationCode
      ? new MockMailProvider(async (email, code) => {
          logVerificationCode(email, code)
          return { messageId: 'test-message' }
        })
      : { enabled: false })
  const effectiveCodeSecret = codeSecret ?? randomBytes(32).toString('hex')
  const auth = createAuthService(db, {
    secureCookie,
    mailProvider: provider,
    codeSecret: effectiveCodeSecret,
    onSessionRevoked: (tokenHash) => syncSse.disconnectSession(tokenHash),
  })
  const devices = createDeviceService(db, {
    codeSecret: effectiveCodeSecret,
    onDataCommitted,
    onDeviceRevoked: (deviceId) => syncSse.disconnectDevice(deviceId),
  })
  const habits = createHabitService(db)
  const activities = createActivityService(db)
  const actions = createActionService(db, {
    auth,
    devices,
    habits,
    activities,
    onDataCommitted,
  })
  app.log.info({
    event: 'mail_provider_status',
    provider: provider.enabled === false ? 'disabled' : provider instanceof TencentSesMailProvider ? 'tencent-ses' : 'mock',
    status: provider.enabled === false ? 'disabled' : 'configured',
  })
  const accounts = createAccountService(db, auth, {
    backupAdminEmail,
    onUserDisconnected: (userId) => {
      syncSse.disconnectUser(userId)
      syncCursor.invalidate(userId)
    },
  })
  const data = createDataService(db, { onDataCommitted })
  const push = createPushService(db, pushOptions)
  installApiErrors(app, { allowedOrigins })
  installHttpCacheAndCompression(app)

  app.addHook('onRequest', async (request, reply) => {
    if (!request.url.startsWith('/api/')) return
    const origin = request.headers.origin
    if (typeof origin === 'string' && allowedOrigins.has(origin)) {
      reply.header('Access-Control-Allow-Origin', origin)
      reply.header('Vary', 'Origin')
      reply.header(
        'Access-Control-Allow-Methods',
        'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      )
      reply.header(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Karma-Client, If-None-Match, Idempotency-Key, Last-Event-ID',
      )
      reply.header('Access-Control-Expose-Headers', 'ETag')
      if (request.method === 'OPTIONS') {
        return reply.code(204).send()
      }
    }
  })

  app.get('/api/health', (_, reply) => {
    const releaseMeta = stagingReleaseId ? { stagingReleaseId } : {}
    try {
      db.prepare('SELECT 1 AS ok').get()
    } catch {
      reply.apiCode = ErrorCode.INTERNAL_ERROR
      return reply.code(503).send({
        code: ErrorCode.INTERNAL_ERROR,
        msg: '数据库不可用',
        data: { status: 'error', version: CODE_VERSION, imageVersion, ...releaseMeta },
      })
    }
    return ok(reply, { status: 'ok', version: CODE_VERSION, imageVersion, ...releaseMeta })
  })
  app.addHook('onResponse', (request, reply, done) => {
    if (request.url.startsWith('/api/'))
      request.log.info({
        event: 'api_request',
        requestId: request.id,
        method: request.method,
        path: request.url.split('?')[0],
        ...(request.deviceId ? { deviceId: request.deviceId } : {}),
        ...(request.actionActorType ? { actorType: request.actionActorType } : {}),
        ...(request.actionId ? { actionId: request.actionId } : {}),
        status: reply.statusCode,
        code:
          reply.apiCode ??
          (reply.statusCode < 400 ? ErrorCode.OK : ErrorCode.INTERNAL_ERROR),
        durationMs: Math.round(reply.elapsedTime),
      })
    done()
  })
  registerAccountRoutes(app, { auth, accounts })
  registerDataRoutes(app, { accounts, data })
  registerPushRoutes(app, { accounts, push })
  registerBackupRoutes(app, { accounts, backups, backupApiToken })
  registerReleaseRoutes(app, { accounts, releases, releaseApiToken })
  registerProgramReleaseRoutes(app, {
    accounts,
    programReleases,
    releaseApiToken,
  })
  registerDeviceRoutes(app, { accounts, devices })
  registerActionRoutes(app, { actions })
  registerSyncRoutes(app, { db, auth, devices, syncCursor, syncSse })
  registerAppConfigRoutes(app, { dbPath, accounts, releaseApiToken })
  let autoBackupRun = Promise.resolve()
  let backupRunning = false
  const backupTimer =
    Number.isFinite(backupIntervalMs) && backupIntervalMs > 0
      ? setInterval(() => {
          if (backupRunning) return
          backupRunning = true
          autoBackupRun = backups
            .createBackup({ mode: 'auto', trigger: 'auto', force: false })
            .then((result) => {
              if (!result.skipped) {
                app.log.info({
                  event: 'auto_backup_created',
                  versionId: result.version.id,
                  kind: result.version.kind,
                  sizeBytes: result.version.sizeBytes,
                })
              }
            })
            .catch((error) => app.log.error(error))
            .finally(() => {
              backupRunning = false
            })
        }, backupIntervalMs)
      : null
  backupTimer?.unref()
  let pushScan = Promise.resolve()
  let scanning = false
  const pushInterval = setInterval(() => {
    if (scanning) return
    scanning = true
    pushScan = push
      .scan()
      .catch((error) => app.log.error(error))
      .finally(() => {
        scanning = false
      })
  }, 15_000)
  pushInterval.unref()

  const vite = dev
    ? await import('vite').then(({ createServer }) =>
        createServer({ server: { middlewareMode: true }, appType: 'spa' }),
      )
    : null
  const distRoot = distDir ? resolve(distDir) : resolve(rootDir, 'dist')
  if (!vite) {
    await app.register(fastifyStatic, {
      root: distRoot,
      prefix: '/',
      cacheControl: false,
      etag: true,
      lastModified: true,
      setHeaders: (reply, filePath) => {
        reply.header('Cache-Control', cacheControlForStaticPath(distRoot, filePath))
      },
    })
  }
  app.setNotFoundHandler((request, reply) => {
    if (request.url.startsWith('/api/')) {
      reply.apiCode = ErrorCode.NOT_FOUND
      return reply.code(404).send({
        code: ErrorCode.NOT_FOUND,
        msg: '接口不存在',
        data: null,
      })
    }
    if (vite) {
      reply.hijack()
      vite.middlewares(request.raw, reply.raw, () => {
        reply.raw.statusCode = 404
        reply.raw.end('Not Found')
      })
      return
    }
    reply.header('Cache-Control', 'no-cache')
    return reply.sendFile('index.html')
  })
  await app.ready()
  return {
    server: app.server,
    db,
    close: async () => {
      syncSse.closeAll()
      syncBus.clear()
      syncCursor.clear()
      clearInterval(pushInterval)
      if (backupTimer) clearInterval(backupTimer)
      await pushScan
      await autoBackupRun
      await app.close()
      await vite?.close()
      db.close()
    },
    listen: (options) => app.listen(options),
    push,
    backups,
    releases,
    programReleases,
    syncBus,
    syncCursor,
    syncSse,
  }
}

export function installGracefulShutdown(
  app,
  { signalTarget = process, exit = process.exit, logger = console } = {},
) {
  let shuttingDown = false
  const handleSignal = (signal) => {
    if (shuttingDown) return
    shuttingDown = true
    logger.info(JSON.stringify({ event: 'server_shutdown_start', signal }))
    Promise.resolve()
      .then(() => app.close())
      .then(() => {
        logger.info(JSON.stringify({ event: 'server_shutdown_complete', signal }))
        exit(0)
      })
      .catch((error) => {
        logger.error(
          JSON.stringify({
            event: 'server_shutdown_error',
            signal,
            message: error instanceof Error ? error.message : String(error),
          }),
        )
        exit(1)
      })
  }
  signalTarget.on('SIGTERM', () => handleSignal('SIGTERM'))
  signalTarget.on('SIGINT', () => handleSignal('SIGINT'))
  return { handleSignal }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const providerName = process.env.MAIL_PROVIDER
  if (providerName && providerName !== 'tencent-ses')
    throw new Error('MAIL_PROVIDER 仅支持 tencent-ses；留空表示不启用邮件发送')
  if (providerName && (!process.env.MAIL_CODE_SECRET || process.env.MAIL_CODE_SECRET.length < 32))
    throw new Error('MAIL_CODE_SECRET 必须设置为至少 32 个字符的稳定密钥')
  const mailProvider = providerName
    ? new TencentSesMailProvider({
        secretId: process.env.TENCENT_SES_SECRET_ID,
        secretKey: process.env.TENCENT_SES_SECRET_KEY,
        region: process.env.TENCENT_SES_REGION,
        fromEmail: process.env.TENCENT_SES_FROM_EMAIL,
        templateId: process.env.TENCENT_SES_TEMPLATE_ID,
      })
    : undefined
  const dev = process.argv.includes('--dev')
  const portFlag = process.argv.indexOf('--port')
  const port = Number(
    portFlag < 0 ? (process.env.PORT ?? 4173) : process.argv[portFlag + 1],
  )
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error('端口须为 1–65535 的整数')
  const host = process.env.HOST ?? '127.0.0.1'
  const dbPath =
    process.env.KARMA_DATA_FILE ?? resolve(rootDir, 'data', 'karma-loop.sqlite')
  const backupDir =
    process.env.KARMA_BACKUP_DIR ?? defaultBackupDirFor(dbPath, rootDir)
  const parsedIntervalMin = Number(
    process.env.KARMA_BACKUP_INTERVAL_MINUTES ?? 60,
  )
  const backupIntervalMs =
    Number.isFinite(parsedIntervalMin) && parsedIntervalMin >= 0
      ? Math.round(parsedIntervalMin * 60 * 1000)
      : 60 * 60 * 1000
  const parsedMaxChain = Number(process.env.KARMA_BACKUP_MAX_CHAIN ?? 12)
  const backupMaxChainLength =
    Number.isSafeInteger(parsedMaxChain) && parsedMaxChain >= 1
      ? parsedMaxChain
      : 12
  let sesSdkStatus = 'disabled'
  if (providerName) {
    try {
      await import('tencentcloud-sdk-nodejs-ses')
      sesSdkStatus = 'available'
    } catch (error) {
      sesSdkStatus = error?.code === 'ERR_MODULE_NOT_FOUND' ? 'missing' : 'error'
    }
  }
  const startupDiagnostics = {
    event: 'server_startup',
    imageVersion: process.env.KARMA_IMAGE_VERSION ?? 'unversioned',
    codeVersion: CODE_VERSION,
    sesSdkStatus,
  }
  const app = await createAppServer({
    dbPath,
    backupDir,
    backupIntervalMs,
    backupMaxChainLength,
    dev,
    secureCookie: process.env.KARMA_SECURE_COOKIE === '1',
    logFile: join(dirname(resolve(dbPath)), 'logs', 'server.log'),
    mailProvider,
    startupDiagnostics,
  })
  console.info(JSON.stringify(startupDiagnostics))
  installGracefulShutdown(app)
  await app.listen({ port, host })
  console.log(`Karma Loop: http://${host}:${port}`)
}
