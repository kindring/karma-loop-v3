import type { AccountUser } from '../../app/AccountContext'

const SERVER_CONFIG_KEY = 'karma_loop_native_server_config_v1'

export const DEFAULT_NATIVE_SERVER_ORIGIN = 'https://karma.kindring.cn'

/**
 * Non-sensitive server connection metadata ONLY.
 * Sensitive Bearer tokens are strictly isolated in Android Keystore (secureToken.ts).
 */
export interface NativeServerConfig {
  serverOrigin: string | null
  cloudSession: {
    serverOrigin: string
    user: AccountUser
  } | null
  offlineChosen?: boolean
}

const DEBUG_HTTP_HOSTS = new Set(['localhost', '127.0.0.1', '10.0.2.2'])

function isPrivateLanHost(hostname: string): boolean {
  if (DEBUG_HTTP_HOSTS.has(hostname)) return true
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true
  if (/^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true
  return false
}

export function validateServerUrl(
  rawInput: string,
  allowDebugHttp = false,
): { ok: true; origin: string } | { ok: false; error: string } {
  const trimmed = rawInput.trim()
  if (!trimmed) {
    return { ok: false, error: '请输入服务器地址' }
  }
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return { ok: false, error: '服务器地址格式无效，例如 https://karma.kindring.cn' }
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return { ok: false, error: '仅支持 HTTPS 协议地址' }
  }
  if (url.protocol === 'http:') {
    if (!allowDebugHttp || !isPrivateLanHost(url.hostname)) {
      return {
        ok: false,
        error: '正式版仅允许使用 HTTPS 服务器地址，保障账号安全',
      }
    }
  }
  return { ok: true, origin: url.origin.toLowerCase() }
}

export function readNativeServerConfig(): NativeServerConfig {
  if (typeof window === 'undefined' || !window.localStorage) {
    return {
      serverOrigin: DEFAULT_NATIVE_SERVER_ORIGIN,
      cloudSession: null,
      offlineChosen: false,
    }
  }
  try {
    const raw = window.localStorage.getItem(SERVER_CONFIG_KEY)
    if (!raw) {
      return {
        serverOrigin: DEFAULT_NATIVE_SERVER_ORIGIN,
        cloudSession: null,
        offlineChosen: false,
      }
    }
    const parsed = JSON.parse(raw) as Partial<NativeServerConfig>
    const serverOrigin =
      typeof parsed.serverOrigin === 'string' && parsed.serverOrigin.trim()
        ? parsed.serverOrigin.trim()
        : DEFAULT_NATIVE_SERVER_ORIGIN
    const cloudSession =
      parsed.cloudSession &&
      typeof parsed.cloudSession.serverOrigin === 'string' &&
      parsed.cloudSession.user &&
      typeof parsed.cloudSession.user.id === 'string' &&
      typeof parsed.cloudSession.user.username === 'string'
        ? {
            serverOrigin: parsed.cloudSession.serverOrigin,
            user: {
              ...parsed.cloudSession.user,
              mode: 'cloud' as const,
            },
          }
        : null
    const offlineChosen = Boolean(parsed.offlineChosen)
    return { serverOrigin, cloudSession, offlineChosen }
  } catch {
    return {
      serverOrigin: DEFAULT_NATIVE_SERVER_ORIGIN,
      cloudSession: null,
      offlineChosen: false,
    }
  }
}

export function getEffectiveNativeServerOrigin(
  config: NativeServerConfig = readNativeServerConfig(),
): string {
  return config.serverOrigin || DEFAULT_NATIVE_SERVER_ORIGIN
}

export function saveNativeServerConfig(config: NativeServerConfig): void {
  if (typeof window === 'undefined' || !window.localStorage) return
  try {
    window.localStorage.setItem(SERVER_CONFIG_KEY, JSON.stringify(config))
  } catch {
    /* Non-fatal if storage unavailable. */
  }
}
