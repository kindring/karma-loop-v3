export interface ApiResponse<T> {
  code: number
  msg: string
  data: T | null
  page?: number
  size?: number
  total?: number
}

export const ApiErrorCode = {
  REVISION_CONFLICT: 40901,
} as const

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: number,
    readonly data: unknown,
  ) {
    super(message)
  }
}

export type NativeApiTransport = <T>(
  path: string,
  options?: RequestInit,
) => Promise<T>

let nativeTransport: NativeApiTransport | null = null

export function setNativeApiTransport(
  transport: NativeApiTransport | null,
): void {
  nativeTransport = transport
}

export async function apiRequest<T>(path: string, options: RequestInit = {}) {
  if (nativeTransport) {
    return nativeTransport<T>(path, options)
  }
  const response = await fetch(path, {
    ...options,
    credentials: 'same-origin',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  })
  const result = (await response.json()) as Partial<ApiResponse<T>> & {
    error?: string
  }
  if (!response.ok || result.code !== 0 || result.data == null)
    throw new ApiRequestError(
      result.msg ?? result.error ?? '请求失败',
      response.status,
      result.code ?? -1,
      result.data,
    )
  return result.data
}
