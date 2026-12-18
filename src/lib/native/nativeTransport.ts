import { CapacitorHttp } from '@capacitor/core'
import { ApiRequestError, setNativeApiTransport, type ApiResponse } from '../api'
import { isNativeApp } from './platform'
import { readSecureToken } from './secureToken'

let activeServerOrigin: string | null = null
let cachedToken: string | null = null

export function setActiveNativeServerOrigin(origin: string | null): void {
  if (activeServerOrigin !== origin) {
    activeServerOrigin = origin
    cachedToken = null
  }
}

export function setActiveNativeBearerToken(token: string | null): void {
  cachedToken = token
}

export function getActiveNativeServerOrigin(): string | null {
  return activeServerOrigin
}

export function getActiveNativeBearerToken(): string | null {
  return cachedToken
}

export function installNativeApiTransport(): void {
  if (!isNativeApp()) return

  setNativeApiTransport(async <T>(path: string, options: RequestInit = {}) => {
    const origin = activeServerOrigin
    if (!origin) {
      throw new ApiRequestError('尚未配置服务器地址', 0, -1, null)
    }

    const token = cachedToken ?? (await readSecureToken(origin))
    if (token) cachedToken = token

    const headers: Record<string, string> = {
      'X-Karma-Client': 'native-app',
    }
    if (options.headers) {
      const incoming = new Headers(options.headers)
      incoming.forEach((value, key) => {
        headers[key] = value
      })
    }
    if (options.body && !headers['Content-Type'] && !headers['content-type']) {
      headers['Content-Type'] = 'application/json'
    }
    if (token && !headers.Authorization && !headers.authorization) {
      headers.Authorization = `Bearer ${token}`
    }

    let parsedBody: unknown = undefined
    if (typeof options.body === 'string') {
      try {
        parsedBody = JSON.parse(options.body)
      } catch {
        parsedBody = options.body
      }
    }

    const response = await CapacitorHttp.request({
      url: `${origin}${path}`,
      method: (options.method ?? 'GET').toUpperCase(),
      headers,
      data: parsedBody,
      connectTimeout: 10_000,
      readTimeout: 15_000,
    })

    const rawData =
      typeof response.data === 'string'
        ? (() => {
            try {
              return JSON.parse(response.data) as Partial<ApiResponse<T>> & {
                error?: string
              }
            } catch {
              return { error: '服务端响应格式无效' } as Partial<ApiResponse<T>> & {
                error?: string
              }
            }
          })()
        : ((response.data ?? {}) as Partial<ApiResponse<T>> & { error?: string })

    if (response.status < 200 || response.status >= 300 || rawData.code !== 0 || rawData.data == null) {
      throw new ApiRequestError(
        rawData.msg ?? rawData.error ?? '请求失败',
        response.status,
        rawData.code ?? -1,
        rawData.data ?? null,
      )
    }
    return rawData.data
  })
}
