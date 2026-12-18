import { useEffect, useState, useSyncExternalStore } from 'react'
import { useAccount } from '../../app/AccountContext'
import { apiRequest, ApiRequestError } from '../../lib/api'
import {
  getAccountSyncSnapshot,
  reconcileCloudAccount,
  subscribeAccountSync,
} from '../../lib/accountSync'
import { isNativeApp } from '../../lib/native/platform'
import {
  setActiveNativeServerOrigin,
  getActiveNativeServerOrigin,
} from '../../lib/native/nativeTransport'
import {
  DEFAULT_NATIVE_SERVER_ORIGIN,
  getEffectiveNativeServerOrigin,
  readNativeServerConfig,
  saveNativeServerConfig,
  validateServerUrl,
} from '../../lib/native/serverConfig'
import {
  getLocalPersistenceSnapshot,
  subscribeLocalPersistence,
} from '../../lib/persistence/localAccountService'
import { codeRequestError, useCodeSendState } from './codeSendState'

interface Subaccount {
  id: string
  username: string
  enabled: boolean
}

export function AccountSettingsCard() {
  const { user, logout, serverOrigin, connectNativeCloud, reauthNativeCloud } =
    useAccount()
  const isLocalMode = user.mode === 'local'
  const nativeApp = isNativeApp()
  const localPersistence = useSyncExternalStore(
    subscribeLocalPersistence,
    getLocalPersistenceSnapshot,
  )
  const syncState = useSyncExternalStore(
    subscribeAccountSync,
    getAccountSyncSnapshot,
  )
  const [serverInput, setServerInput] = useState(
    () => serverOrigin ?? getEffectiveNativeServerOrigin(),
  )
  const [cloudEmail, setCloudEmail] = useState('')
  const [cloudPassword, setCloudPassword] = useState('')
  const [mergeLocalData, setMergeLocalData] = useState(true)
  const [reauthPassword, setReauthPassword] = useState('')
  const [probeMessage, setProbeMessage] = useState('')
  const [cloudBusy, setCloudBusy] = useState(false)
  const [cloudError, setCloudError] = useState('')
  const [accounts, setAccounts] = useState<Subaccount[]>([])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [resetId, setResetId] = useState<string | null>(null)
  const [resetPassword, setResetPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sendingCode, setSendingCode] = useState(false)
  const { remaining, setFromResponse } = useCodeSendState('child', email)

  const refresh = async () => {
    setAccounts(await apiRequest<Subaccount[]>('/api/subaccounts'))
  }

  useEffect(() => {
    if (!isLocalMode && !nativeApp && user.isOwner)
      void refresh().catch((cause) => setError(String(cause)))
  }, [isLocalMode, nativeApp, user.isOwner])

  const request = async (path: string, method: string, body: unknown) => {
    try {
      await apiRequest<object>(path, { method, body: JSON.stringify(body) })
    } catch (cause) {
      if (cause instanceof ApiRequestError && cause.status === 401)
        window.location.reload()
      throw cause
    }
  }

  const create = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await request('/api/subaccounts', 'POST', { email, password, code })
      setEmail('')
      setPassword('')
      setCode('')
      setCodeSent(false)
      await refresh()
    } catch (cause) {
      setError(codeRequestError(cause, '创建失败'))
    } finally {
      setBusy(false)
    }
  }

  const requestCode = async () => {
    if (busy || sendingCode || remaining > 0) return
    setSendingCode(true)
    setError('')
    try {
      const result = await apiRequest<{ nextAllowedAt: number }>(
        '/api/subaccounts/code',
        { method: 'POST', body: JSON.stringify({ email }) },
      )
      setFromResponse(result)
      setCodeSent(true)
      setCode('')
    } catch (cause) {
      if (cause instanceof ApiRequestError)
        setFromResponse(cause.data as { nextAllowedAt?: number } | null)
      setError(codeRequestError(cause, '获取验证码失败', true))
    } finally {
      setSendingCode(false)
    }
  }

  const update = async (account: Subaccount, body: unknown) => {
    setBusy(true)
    setError('')
    try {
      await request(`/api/subaccounts/${account.id}`, 'PATCH', body)
      setResetId(null)
      setResetPassword('')
      await refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '修改失败')
    } finally {
      setBusy(false)
    }
  }

  const signOut = async () => {
    try {
      await logout()
    } catch {
      setError('退出失败，请检查连接后重试')
    }
  }

  const allowDebugHttp =
    import.meta.env.DEV || import.meta.env.VITE_ALLOW_DEBUG_HTTP === '1'

  const testServerConnection = async () => {
    setProbeMessage('')
    setCloudError('')
    const validated = validateServerUrl(serverInput, allowDebugHttp)
    if (!validated.ok) {
      setCloudError(validated.error)
      return
    }
    setCloudBusy(true)
    const prevOrigin = getActiveNativeServerOrigin()
    try {
      setActiveNativeServerOrigin(validated.origin)
      const health = await apiRequest<{ status: string; version?: string }>(
        '/api/health',
      )
      const config = readNativeServerConfig()
      saveNativeServerConfig({ ...config, serverOrigin: validated.origin })
      setProbeMessage(
        `连接成功（服务端状态：${health.status}${health.version ? ` · ${health.version}` : ''}）`,
      )
    } catch (cause) {
      setCloudError(
        cause instanceof Error ? `无法连接服务器：${cause.message}` : '无法连接服务器',
      )
    } finally {
      setActiveNativeServerOrigin(prevOrigin)
      setCloudBusy(false)
    }
  }

  const handleConnectCloud = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!connectNativeCloud) return
    setCloudError('')
    setProbeMessage('')
    const validated = validateServerUrl(serverInput, allowDebugHttp)
    if (!validated.ok) {
      setCloudError(validated.error)
      return
    }
    setCloudBusy(true)
    try {
      await connectNativeCloud({
        serverOrigin: validated.origin,
        email: cloudEmail.trim(),
        password: cloudPassword,
        mergeLocalData,
      })
      setCloudPassword('')
    } catch (cause) {
      setCloudError(cause instanceof Error ? cause.message : '登录同步失败')
    } finally {
      setCloudBusy(false)
    }
  }

  const handleReauth = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!reauthNativeCloud) return
    setCloudBusy(true)
    setCloudError('')
    try {
      await reauthNativeCloud(reauthPassword)
      setReauthPassword('')
    } catch (cause) {
      setCloudError(cause instanceof Error ? cause.message : '重新登录失败')
    } finally {
      setCloudBusy(false)
    }
  }

  if (isLocalMode) {
    const formattedUpdatedAt = localPersistence.updatedAt
      ? new Date(localPersistence.updatedAt).toLocaleString('zh-CN', {
          hour12: false,
        })
      : '尚未写入'
    return (
      <div className="space-y-4">
        <section className="sd-card-bright space-y-4 p-5">
          <div className="flex items-center justify-between border-b border-soft pb-3">
            <div>
              <h2 className="text-sm font-bold text-primary">本机离线模式</h2>
              <p className="mt-0.5 text-xs text-secondary">
                当前脱离服务器独立运行，记录自动保存至应用私有存储
              </p>
            </div>
            <span className="rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-semibold text-accent-strong">
              离线可用
            </span>
          </div>

          <dl className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
            <div className="rounded-xl bg-subtle/70 px-3 py-2.5">
              <dt className="text-muted">持久化引擎</dt>
              <dd className="mt-0.5 font-medium text-primary">
                应用私有目录 · 原子 JSON 快照
              </dd>
            </div>
            <div className="rounded-xl bg-subtle/70 px-3 py-2.5">
              <dt className="text-muted">本地数据版本</dt>
              <dd className="mt-0.5 font-medium tabular-nums text-primary">
                v{localPersistence.localVersion}
                {localPersistence.saving ? '（保存中…）' : ''}
              </dd>
            </div>
            <div className="rounded-xl bg-subtle/70 px-3 py-2.5">
              <dt className="text-muted">数据隔离空间</dt>
              <dd className="mt-0.5 font-mono text-[11px] text-primary">
                {localPersistence.namespaceKey}
              </dd>
            </div>
            <div className="rounded-xl bg-subtle/70 px-3 py-2.5">
              <dt className="text-muted">最近落盘时间</dt>
              <dd className="mt-0.5 font-medium tabular-nums text-primary">
                {formattedUpdatedAt}
              </dd>
            </div>
          </dl>

          {localPersistence.recoveredFromBackup ? (
            <p className="rounded-xl bg-accent-soft/70 px-3 py-2 text-xs text-accent-strong">
              检测到上次快照异常，已自动从安全备份恢复最近一份完整数据。
            </p>
          ) : null}

          {localPersistence.lastError ? (
            <p role="alert" className="text-xs text-negative">
              {localPersistence.lastError}
            </p>
          ) : null}
        </section>

        {nativeApp && connectNativeCloud ? (
          <section className="sd-card-bright space-y-4 p-5">
            <div className="border-b border-soft pb-3">
              <h2 className="text-sm font-bold text-primary">
                连接自有服务器同步
              </h2>
              <p className="mt-0.5 text-xs text-secondary">
                登录你的 Karma Loop 服务器开启跨设备同步；凭据由 Android Keystore 硬件加密保存
              </p>
            </div>

            <form onSubmit={(e) => void handleConnectCloud(e)} className="space-y-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-secondary">
                  服务器地址{allowDebugHttp ? '（调试版支持内网 HTTP）' : '（仅支持 HTTPS）'}
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    required
                    placeholder={DEFAULT_NATIVE_SERVER_ORIGIN}
                    value={serverInput}
                    onChange={(event) => {
                      setServerInput(event.target.value)
                      setCloudError('')
                      setProbeMessage('')
                    }}
                    className="min-w-0 flex-1 rounded-xl border border-soft bg-subtle/60 px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={cloudBusy || !serverInput.trim()}
                    onClick={() => void testServerConnection()}
                    className="shrink-0 rounded-xl border border-soft bg-card px-3 py-2 text-xs font-semibold text-secondary hover:bg-subtle hover:text-primary disabled:opacity-50"
                  >
                    测试连接
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="email"
                  required
                  placeholder="账号邮箱"
                  value={cloudEmail}
                  onChange={(event) => setCloudEmail(event.target.value)}
                  className="rounded-xl border border-soft bg-subtle/60 px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
                />
                <input
                  type="password"
                  required
                  placeholder="登录密码"
                  value={cloudPassword}
                  onChange={(event) => setCloudPassword(event.target.value)}
                  className="rounded-xl border border-soft bg-subtle/60 px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-secondary">
                <input
                  type="checkbox"
                  checked={mergeLocalData}
                  onChange={(event) => setMergeLocalData(event.target.checked)}
                  className="size-4 rounded border-soft accent-accent-strong"
                />
                <span>登录成功后将本机已有记录合并同步到云账号</span>
              </label>

              {probeMessage ? (
                <p className="text-xs text-positive">{probeMessage}</p>
              ) : null}
              {cloudError ? (
                <p role="alert" className="text-xs text-negative">
                  {cloudError}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={cloudBusy}
                className="h-10 w-full rounded-xl bg-accent-strong px-4 text-sm font-semibold text-white hover:bg-accent disabled:opacity-50"
              >
                {cloudBusy ? '正在连接…' : '登录并开启同步'}
              </button>
            </form>
          </section>
        ) : null}
      </div>
    )
  }

  if (nativeApp) {
    const syncBadgeMap = {
      saved: '已同步',
      syncing: '同步中',
      offline: '离线暂存',
      auth_expired: '登录过期',
      conflict: '有冲突',
      error: '同步异常',
      idle: '就绪',
    } as const
    return (
      <section className="sd-card-bright space-y-4 p-5">
        <div className="flex items-start justify-between gap-3 border-b border-soft pb-3">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-primary">云端同步账号</h2>
            <p className="mt-0.5 truncate text-xs text-secondary">
              {user.username}
            </p>
            {serverOrigin ? (
              <p className="mt-0.5 truncate font-mono text-[11px] text-muted">
                {serverOrigin}
              </p>
            ) : null}
          </div>
          <span className="shrink-0 rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-semibold text-accent-strong">
            {syncBadgeMap[syncState.status]}
          </span>
        </div>

        <p className="text-xs text-secondary">
          {syncState.message || '离线记录会自动保存在应用私有目录，联网后静默三方合并同步。'}
        </p>

        {syncState.status === 'auth_expired' && reauthNativeCloud ? (
          <form onSubmit={(e) => void handleReauth(e)} className="space-y-2.5 rounded-xl bg-subtle/60 p-3">
            <p className="text-xs font-medium text-primary">
              会话已过期，请输入密码重新认证（本地未同步草稿不会丢失）
            </p>
            <div className="flex gap-2">
              <input
                type="password"
                required
                placeholder="输入登录密码"
                value={reauthPassword}
                onChange={(event) => setReauthPassword(event.target.value)}
                className="min-w-0 flex-1 rounded-xl border border-soft bg-card px-3 py-2 text-sm text-primary"
              />
              <button
                type="submit"
                disabled={cloudBusy}
                className="rounded-xl bg-accent-strong px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                重新登录
              </button>
            </div>
          </form>
        ) : null}

        {cloudError ? (
          <p role="alert" className="text-xs text-negative">
            {cloudError}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={cloudBusy || syncState.status === 'syncing'}
            onClick={() => void reconcileCloudAccount()}
            className="rounded-xl border border-accent/25 bg-accent-soft px-3.5 py-2 text-xs font-semibold text-accent-strong hover:bg-accent/20 disabled:opacity-50"
          >
            立即同步
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            className="rounded-xl border border-soft bg-card px-3.5 py-2 text-xs font-medium text-secondary hover:bg-subtle hover:text-primary"
          >
            退出并切回本机离线
          </button>
        </div>
      </section>
    )
  }

  return (
    <section className="sd-card-bright space-y-4 p-5">
      <div className="flex items-center justify-between border-b border-soft pb-3">
        <div>
          <h2 className="text-sm font-bold text-primary">账号</h2>
          <p className="text-xs text-secondary">
            {user.username}
            {user.isOwner ? ' · 主账号' : ' · 子账号'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void signOut()}
          className="text-xs font-semibold text-accent"
        >
          退出登录
        </button>
      </div>
      {user.isOwner ? (
        <>
          <form onSubmit={create} className="flex flex-wrap gap-2">
            <input
              aria-label="子账号邮箱"
              placeholder="子账号邮箱"
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value)
                setCodeSent(false)
                setCode('')
              }}
              required
              maxLength={254}
              className="min-w-32 flex-1 rounded-xl border border-soft bg-subtle px-3 py-2 text-sm"
            />
            <input
              aria-label="初始密码"
              placeholder="初始密码（至少 10 位）"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              minLength={10}
              className="min-w-40 flex-1 rounded-xl border border-soft bg-subtle px-3 py-2 text-sm"
            />
            <input
              aria-label="验证码"
              placeholder="6 位验证码"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              maxLength={6}
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              required
              className="min-w-32 flex-1 rounded-xl border border-soft bg-subtle px-3 py-2 text-sm"
            />
            <button
              disabled={busy || sendingCode || remaining > 0 || !email}
              type="button"
              onClick={() => void requestCode()}
              className="text-sm font-semibold text-accent disabled:opacity-50"
            >
              {sendingCode ? '发送中…' : remaining > 0 ? `${remaining} 秒后重发` : '获取验证码'}
            </button>
            <button
              disabled={busy}
              type="submit"
              className="rounded-xl bg-accent-strong px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              新建
            </button>
            {codeSent ? (
              <p className="w-full text-xs text-secondary">
                验证码已发送，请检查邮箱和垃圾邮件。
              </p>
            ) : null}
          </form>
          <div className="space-y-2">
            {accounts.map((account) => (
              <div
                key={account.id}
                className="rounded-xl border border-soft px-3 py-2 text-sm"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <span className="flex-1 font-medium">{account.username}</span>
                  <span className="text-xs text-secondary">
                    {account.enabled ? '启用' : '停用'}
                  </span>
                  <button
                    disabled={busy}
                    type="button"
                    onClick={() =>
                      void update(account, { enabled: !account.enabled })
                    }
                    className="text-xs font-semibold text-accent"
                  >
                    {account.enabled ? '停用' : '启用'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setResetId(resetId === account.id ? null : account.id)
                    }
                    className="text-xs font-semibold text-accent"
                  >
                    重设密码
                  </button>
                </div>
                {resetId === account.id ? (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault()
                      void update(account, { password: resetPassword })
                    }}
                    className="mt-2 flex gap-2"
                  >
                    <input
                      aria-label="新密码"
                      placeholder="新密码（至少 10 位）"
                      type="password"
                      value={resetPassword}
                      onChange={(event) => setResetPassword(event.target.value)}
                      required
                      minLength={10}
                      className="min-w-0 flex-1 rounded-lg border border-soft bg-subtle px-3 py-1.5"
                    />
                    <button
                      disabled={busy}
                      type="submit"
                      className="font-semibold text-accent"
                    >
                      保存
                    </button>
                  </form>
                ) : null}
              </div>
            ))}
          </div>
        </>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-negative">
          {error}
        </p>
      ) : null}
    </section>
  )
}
