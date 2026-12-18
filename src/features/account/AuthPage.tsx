import { useEffect, useState } from 'react'
import type {
  AccountUser,
  NativeCloudLoginInput,
} from '../../app/AccountContext'
import { BeianFooter } from '../../components/BeianFooter'
import { C2MorningScene } from '../../components/soft-doodle/C2ArtAssets'
import { CPencilDefs } from '../../components/soft-doodle/CPencilDefs'
import { apiRequest, ApiRequestError } from '../../lib/api'
import {
  fetchLatestAppRelease,
  formatApkBytes,
  type AppReleaseEntry,
} from '../../lib/appReleases'
import {
  getActiveNativeServerOrigin,
  setActiveNativeServerOrigin,
} from '../../lib/native/nativeTransport'
import { isNativeApp } from '../../lib/native/platform'
import {
  DEFAULT_NATIVE_SERVER_ORIGIN,
  validateServerUrl,
} from '../../lib/native/serverConfig'
import { codeRequestError, useCodeSendState } from './codeSendState'

interface Props {
  onAuthenticated: (user: AccountUser) => Promise<void>
  nativeMode?: boolean
  defaultServerOrigin?: string
  initialMode?: 'login' | 'register'
  onBackToLanding?: () => void
  onSwitchAuthRoute?: (nextMode: 'login' | 'register') => void
  onNativeAuth?: (input: NativeCloudLoginInput) => Promise<void>
  onChooseOffline?: () => Promise<void>
}

export function AuthPage({
  onAuthenticated,
  nativeMode = false,
  defaultServerOrigin = DEFAULT_NATIVE_SERVER_ORIGIN,
  initialMode = 'login',
  onBackToLanding,
  onSwitchAuthRoute,
  onNativeAuth,
  onChooseOffline,
}: Props) {
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>(initialMode)
  const registering = mode === 'register'
  const resetting = mode === 'reset'
  const needsCode = registering || resetting
  const [serverInput, setServerInput] = useState(
    () => defaultServerOrigin || DEFAULT_NATIVE_SERVER_ORIGIN,
  )
  const [editingServer, setEditingServer] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [enteringOffline, setEnteringOffline] = useState(false)
  const [sendingCode, setSendingCode] = useState(false)
  const [latestApk, setLatestApk] = useState<AppReleaseEntry | null>(null)
  const { remaining, setFromResponse } = useCodeSendState(
    resetting ? 'password_reset' : 'register',
    email,
  )
  const allowDebugHttp =
    import.meta.env.DEV || import.meta.env.VITE_ALLOW_DEBUG_HTTP === '1'

  useEffect(() => {
    if (isNativeApp()) return
    let cancelled = false
    void fetchLatestAppRelease('stable')
      .then((item) => {
        if (!cancelled) setLatestApk(item)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const requestCode = async () => {
    if (submitting || sendingCode || remaining > 0) return
    setError('')
    let prevOrigin: string | null = null
    if (nativeMode) {
      const validated = validateServerUrl(serverInput, allowDebugHttp)
      if (!validated.ok) {
        setError(validated.error)
        return
      }
      prevOrigin = getActiveNativeServerOrigin()
      setActiveNativeServerOrigin(validated.origin)
    }
    setSendingCode(true)
    try {
      const result = await apiRequest<{ nextAllowedAt: number }>(
        resetting ? '/api/password-reset/code' : '/api/register/code',
        {
          method: 'POST',
          body: JSON.stringify({ email }),
        },
      )
      setFromResponse(result)
      setCodeSent(true)
      setCode('')
    } catch (cause) {
      if (cause instanceof ApiRequestError)
        setFromResponse(cause.data as { nextAllowedAt?: number } | null)
      setError(codeRequestError(cause, '获取验证码失败', true))
    } finally {
      if (nativeMode && prevOrigin) setActiveNativeServerOrigin(prevOrigin)
      setSendingCode(false)
    }
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    setNotice('')
    let prevOrigin: string | null = null
    try {
      if (resetting) {
        if (nativeMode) {
          const validated = validateServerUrl(serverInput, allowDebugHttp)
          if (!validated.ok) {
            setError(validated.error)
            return
          }
          prevOrigin = getActiveNativeServerOrigin()
          setActiveNativeServerOrigin(validated.origin)
        }
        await apiRequest<{ reset: boolean }>('/api/password-reset', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim(), password, code }),
        })
        setMode('login')
        setPassword('')
        setCode('')
        setCodeSent(false)
        setNotice('密码已重置，请使用新密码登录。')
        return
      }
      if (nativeMode && onNativeAuth) {
        const validated = validateServerUrl(serverInput, allowDebugHttp)
        if (!validated.ok) {
          setError(validated.error)
          return
        }
        await onNativeAuth({
          serverOrigin: validated.origin,
          email: email.trim(),
          password,
          mergeLocalData: false,
          ...(registering ? { registerCode: code } : {}),
        })
        return
      }
      const user = await apiRequest<AccountUser>(
        registering ? '/api/register' : '/api/login',
        {
          method: 'POST',
          body: JSON.stringify({
            email,
            password,
            ...(registering ? { code } : {}),
          }),
        },
      )
      await onAuthenticated(user)
    } catch (cause) {
      setError(codeRequestError(cause, '操作失败'))
    } finally {
      if (nativeMode && prevOrigin) setActiveNativeServerOrigin(prevOrigin)
      setSubmitting(false)
    }
  }

  const handleChooseOffline = async () => {
    if (!onChooseOffline || submitting || enteringOffline) return
    setEnteringOffline(true)
    setError('')
    try {
      await onChooseOffline()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '进入离线模式失败')
    } finally {
      setEnteringOffline(false)
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-between bg-page px-5 py-8 text-primary">
      <CPencilDefs />
      <div className="flex w-full flex-1 flex-col items-center justify-center">
        <form
          onSubmit={submit}
          className="sd-card-bright w-full max-w-sm space-y-5 p-7"
        >
          {!nativeMode && onBackToLanding ? (
            <button
              type="button"
              onClick={onBackToLanding}
              className="-ml-2 -mt-2 inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-xs font-medium text-muted transition-colors hover:bg-subtle hover:text-accent-strong"
            >
              ← 返回产品官网
            </button>
          ) : null}
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.18em] text-accent uppercase">
                习惯循环 · Karma Loop
              </p>
            <h1 className="sd-editorial-heading mt-1 text-2xl font-semibold">
              {registering ? '注册账号' : resetting ? '重置密码' : '欢迎回来'}
            </h1>
          </div>
          <C2MorningScene className="h-14 w-24 shrink-0" />
        </div>
        {nativeMode ? (
          <div className="rounded-xl border border-soft/80 bg-subtle/50 px-3 py-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-secondary">
                服务器：<span className="font-medium text-primary">{serverInput.replace(/^https?:\/\//i, '')}</span>
              </span>
              <button
                type="button"
                onClick={() => setEditingServer((prev) => !prev)}
                className="shrink-0 font-medium text-accent hover:underline"
              >
                {editingServer ? '收起' : '更换'}
              </button>
            </div>
            {editingServer ? (
              <input
                type="url"
                value={serverInput}
                onChange={(event) => {
                  setServerInput(event.target.value)
                  setError('')
                }}
                placeholder={DEFAULT_NATIVE_SERVER_ORIGIN}
                className="mt-2 w-full rounded-lg border border-soft bg-card px-2.5 py-1.5 text-xs text-primary outline-none focus:border-accent"
              />
            ) : null}
          </div>
        ) : null}
        <label className="block text-sm font-medium">
          {registering ? '邮箱' : resetting ? '注册邮箱' : '邮箱或旧用户名'}
          <input
            type={needsCode ? 'email' : 'text'}
            value={email}
            onChange={(event) => {
              setEmail(event.target.value)
              setCodeSent(false)
              setCode('')
              setNotice('')
            }}
            autoComplete="username"
            required
            maxLength={254}
            className="mt-1.5 w-full rounded-xl border border-soft bg-subtle px-3 py-2.5 outline-none focus:border-accent"
          />
        </label>
        {needsCode ? (
          <div className="space-y-2">
            <label className="block text-sm font-medium">
              验证码
              <input
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                maxLength={6}
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                required
                placeholder="6 位验证码"
                className="mt-1.5 w-full rounded-xl border border-soft bg-subtle px-3 py-2.5 outline-none focus:border-accent"
              />
            </label>
            <button
              type="button"
              disabled={submitting || sendingCode || remaining > 0 || !email}
              onClick={() => void requestCode()}
              className="text-sm font-semibold text-accent disabled:opacity-50"
            >
              {sendingCode ? '发送中…' : remaining > 0 ? `${remaining} 秒后重发` : '获取验证码'}
            </button>
            {codeSent ? (
              <p className="text-xs text-secondary">验证码已发送，请检查邮箱和垃圾邮件。</p>
            ) : null}
          </div>
        ) : null}
        <label className="block text-sm font-medium">
          <span className="flex items-center justify-between gap-2">
            <span>{resetting ? '新密码' : '密码'}</span>
            {mode === 'login' ? (
              <button
                type="button"
                disabled={submitting || enteringOffline}
                onClick={() => {
                  setMode('reset')
                  setError('')
                  setNotice('')
                  setPassword('')
                  setCode('')
                  setCodeSent(false)
                }}
                className="text-xs font-medium text-accent hover:underline disabled:opacity-50"
              >
                忘记密码？
              </button>
            ) : null}
          </span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={needsCode ? 'new-password' : 'current-password'}
            required
            minLength={needsCode ? 10 : undefined}
            placeholder={resetting ? '至少 10 位字符' : undefined}
            className="mt-1.5 w-full rounded-xl border border-soft bg-subtle px-3 py-2.5 outline-none focus:border-accent"
          />
        </label>
        {notice ? (
          <p role="status" className="text-sm font-medium text-accent-strong">
            {notice}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-negative">
            {error}
          </p>
        ) : null}
        <button
          disabled={submitting || enteringOffline}
          type="submit"
          className="w-full rounded-xl bg-accent-strong px-4 py-3 font-semibold text-white disabled:opacity-50"
        >
          {submitting
            ? '请稍候…'
            : registering
              ? '注册并进入'
              : resetting
                ? '确认重置密码'
                : '登录'}
        </button>
        {nativeMode && onChooseOffline && !resetting ? (
          <button
            type="button"
            disabled={submitting || enteringOffline}
            onClick={() => void handleChooseOffline()}
            className="w-full rounded-xl border border-soft bg-subtle/60 px-4 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-subtle disabled:opacity-50"
          >
            {enteringOffline ? '正在进入…' : '暂不登录，离线使用'}
          </button>
        ) : null}
        <button
          type="button"
          disabled={submitting || enteringOffline}
          onClick={() => {
            const nextMode = mode === 'login' ? 'register' : 'login'
            if (!nativeMode && onSwitchAuthRoute) {
              onSwitchAuthRoute(nextMode)
              return
            }
            setMode(nextMode)
            setError('')
            setNotice('')
            setCode('')
            setCodeSent(false)
          }}
          className="min-h-11 w-full rounded-xl text-sm font-medium text-accent transition-colors hover:bg-subtle/60 disabled:opacity-50"
        >
          {registering ? '已有账号？登录' : resetting ? '返回登录' : '没有账号？注册'}
        </button>
        {latestApk ? (
          <div className="border-t border-soft/75 pt-3 text-center">
            <a
              href={latestApk.downloadUrl}
              download={latestApk.fileName}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-secondary transition-colors hover:text-accent-strong"
            >
              <span>下载 Android 客户端</span>
              <span className="tabular-nums text-muted">
                v{latestApk.versionName} · {formatApkBytes(latestApk.sizeBytes)}
              </span>
            </a>
          </div>
        ) : null}
        </form>
      </div>
      <BeianFooter compact className="mt-6 w-full max-w-sm pt-2" />
    </main>
  )
}
