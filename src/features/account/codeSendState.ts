import { useEffect, useState } from 'react'
import { ApiRequestError } from '../../lib/api'

interface CodeSendResult {
  nextAllowedAt?: number
}

function storageKey(purpose: string, email: string) {
  return `karma-code-cooldown:${purpose}:${email.trim().toLowerCase()}`
}

export function useCodeSendState(purpose: string, email: string) {
  const key = storageKey(purpose, email)
  const [now, setNow] = useState(Date.now())
  const [nextAllowedAt, setNextAllowedAt] = useState(() =>
    Number(window.localStorage.getItem(key) ?? 0),
  )

  useEffect(() => {
    setNextAllowedAt(Number(window.localStorage.getItem(key) ?? 0))
  }, [key])

  useEffect(() => {
    if (nextAllowedAt <= Date.now()) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [nextAllowedAt])

  const remaining = Math.max(0, Math.ceil((nextAllowedAt - now) / 1000))
  const setFromResponse = (data: CodeSendResult | null | undefined) => {
    if (typeof data?.nextAllowedAt !== 'number') return
    setNextAllowedAt(data.nextAllowedAt)
    window.localStorage.setItem(key, String(data.nextAllowedAt))
    setNow(Date.now())
  }

  return { remaining, setFromResponse }
}

export function codeRequestError(cause: unknown, fallback: string, sending = false) {
  if (cause instanceof ApiRequestError) {
    if (cause.status === 429) return '发送过于频繁，请稍后再试。'
    if (cause.code === 40001) return '验证码错误或已失效。'
    if (sending && cause.status >= 500)
      return '邮件服务暂时不可用，请稍后重试。'
    if (cause.status === 401) return '请重新登录后重试。'
    return cause.message
  }
  return fallback
}
