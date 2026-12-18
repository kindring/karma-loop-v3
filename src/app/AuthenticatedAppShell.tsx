import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AccountContext, type AccountUser } from './AccountContext'
import { useWebSession } from './AuthSessionContext'
import { AppLayout } from '../components/layout/AppLayout'
import {
  DATA_SCHEMA_VERSION,
  loadPersistentData,
  migratePersistentData,
  type PersistentData,
} from '../lib/storage'
import {
  hasAccountDraft,
  pauseRealtimeSync,
  readCachedAccountForBoot,
  reconcileCloudAccount,
  resumeRealtimeSync,
  saveAccountData,
  setAccountDataHydrator,
  startAccount,
  startRealtimeSync,
  stopAccount,
  stopRealtimeSync,
  type DataBootstrapResponse,
} from '../lib/accountSync'
import { usePrototypeStore } from '../stores/usePrototypeStore'
import { useArtPackStore } from '../stores/useArtPackStore'
import { apiRequest, ApiRequestError } from '../lib/api'
import { migrateLegacyTheme } from '../lib/appTheme'
import { disableTimerPush } from '../lib/timerPush'

export default function AuthenticatedAppShell() {
  const { user: sessionUser, markLoggedOut } = useWebSession()
  const navigate = useNavigate()

  const [phase, setPhase] = useState<'loading' | 'import' | 'ready' | 'error'>(
    'loading',
  )
  const [activeUser, setActiveUser] = useState<AccountUser | null>(null)
  const [serverData, setServerData] = useState<{
    revision: number
    data: PersistentData
  } | null>(null)
  const [legacyData, setLegacyData] = useState<PersistentData | null>(null)
  const [error, setError] = useState('')

  const loadRequestIdRef = useRef(0)
  const hydratedUserIdRef = useRef<string | null>(null)

  const finishLogin = useCallback(
    (
      account: AccountUser,
      revision: number,
      data: PersistentData,
      options?: {
        pagingComplete?: boolean
        serverKarmaBalance?: number | null
        pagingNextOffset?: number | null
        pagingTotalRecords?: number
        webCache?: NonNullable<ReturnType<typeof readCachedAccountForBoot>>
      },
    ) => {
      const current = startAccount(account.id, revision, data, {
        pagingComplete: options?.pagingComplete,
        serverKarmaBalance: options?.serverKarmaBalance,
        pagingNextOffset: options?.pagingNextOffset,
        pagingTotalRecords: options?.pagingTotalRecords,
        syncEpoch: options?.webCache?.syncEpoch,
        webCache: options?.webCache,
      })
      const theme = migrateLegacyTheme(current.themeId ?? data.themeId)
      const themeChanged =
        current.themeId !== theme.themeId && theme.themeId !== undefined
      const accountData = themeChanged
        ? { ...current, themeId: theme.themeId }
        : current
      usePrototypeStore.getState().hydrateAccount(accountData, {
        serverKarmaBalance: options?.serverKarmaBalance,
      })
      if (themeChanged) saveAccountData(accountData)
      hydratedUserIdRef.current = account.id
      setActiveUser({ ...account, mode: 'cloud' })
      setServerData(null)
      setLegacyData(null)
      setError('')
      setPhase('ready')
    },
    [],
  )

  useEffect(() => {
    setAccountDataHydrator((data, options) =>
      usePrototypeStore.getState().hydrateAccount(data, options),
    )
    void useArtPackStore.getState().ensureLoaded()
  }, [])

  useEffect(() => {
    if (!sessionUser) return
    if (hydratedUserIdRef.current === sessionUser.id && phase === 'ready') {
      return
    }

    const reqId = ++loadRequestIdRef.current
    setPhase('loading')
    setError('')

    const loadAccount = async (account: AccountUser) => {
      try {
        // Cache-first Web boot: hydrate immediately from local cache, then run lightweight /api/data/diff
        const cached = readCachedAccountForBoot(account.id)
        if (cached) {
          if (reqId !== loadRequestIdRef.current) return
          finishLogin(account, cached.revision, cached.data, {
            pagingComplete: cached.pagingComplete !== false,
            serverKarmaBalance: cached.serverKarmaBalance,
            pagingNextOffset: cached.pagingNextOffset,
            pagingTotalRecords: cached.pagingTotalRecords,
            webCache: cached,
          })
          void reconcileCloudAccount(true)
          return
        }

        let bootstrap: DataBootstrapResponse | null = null
        try {
          bootstrap = await apiRequest<DataBootstrapResponse>(
            '/api/data/bootstrap?limit=50',
          )
        } catch (cause) {
          if (!(cause instanceof ApiRequestError) || cause.status !== 404) {
            throw cause
          }
        }
        if (reqId !== loadRequestIdRef.current) return

        if (bootstrap) {
          const data = migratePersistentData(bootstrap.payload)
          if (!data) throw new Error('服务端数据格式无效')
          const legacy = loadPersistentData()
          if (
            bootstrap.revision === 0 &&
            legacy &&
            !hasAccountDraft(account.id) &&
            window.localStorage.getItem(
              `karma_loop_import_skip_${account.id}`,
            ) !== '1'
          ) {
            setActiveUser({ ...account, mode: 'cloud' })
            setLegacyData(legacy)
            setServerData({ revision: bootstrap.revision, data })
            setPhase('import')
            return
          }
          const totalRecords =
            (bootstrap.summary.counts.transactions || 0) +
            (bootstrap.summary.counts.eventRecords || 0) +
            (bootstrap.summary.counts.checkIns || 0) +
            (bootstrap.summary.counts.timedActivities || 0)
          finishLogin(account, bootstrap.revision, data, {
            pagingComplete: !bootstrap.paging.hasMore,
            serverKarmaBalance: bootstrap.summary.karmaBalance,
            pagingNextOffset: bootstrap.paging.hasMore
              ? bootstrap.paging.limit
              : null,
            pagingTotalRecords: totalRecords,
          })
          return
        }

        const result = await apiRequest<{
          revision: number
          payload: unknown
        }>('/api/data')
        if (reqId !== loadRequestIdRef.current) return

        const data = migratePersistentData(result.payload)
        if (!data) throw new Error('服务端数据格式无效')
        const legacy = loadPersistentData()
        if (
          result.revision === 0 &&
          legacy &&
          !hasAccountDraft(account.id) &&
          window.localStorage.getItem(
            `karma_loop_import_skip_${account.id}`,
          ) !== '1'
        ) {
          setActiveUser({ ...account, mode: 'cloud' })
          setLegacyData(legacy)
          setServerData({ revision: result.revision, data })
          setPhase('import')
          return
        }
        finishLogin(account, result.revision, data)
      } catch (cause) {
        if (reqId !== loadRequestIdRef.current) return
        if (cause instanceof ApiRequestError && cause.status === 401) {
          stopAccount()
          usePrototypeStore.getState().clearAccount()
          hydratedUserIdRef.current = null
          markLoggedOut()
          return
        }
        setError(cause instanceof Error ? cause.message : '无法加载账号数据')
        setPhase('error')
      }
    }

    void loadAccount(sessionUser)

    return () => {
      loadRequestIdRef.current += 1
    }
  }, [finishLogin, markLoggedOut, sessionUser?.id])

  // Web foreground SSE + visibilitychange & online recovery
  useEffect(() => {
    if (phase !== 'ready' || !activeUser) return
    startRealtimeSync()
    const onOnline = () => {
      resumeRealtimeSync()
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        resumeRealtimeSync()
      } else {
        pauseRealtimeSync()
      }
    }
    window.addEventListener('online', onOnline)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      stopRealtimeSync()
      window.removeEventListener('online', onOnline)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [phase, activeUser?.id])

  const importLegacy = async () => {
    if (!activeUser || !legacyData) return
    setError('')
    try {
      const result = await apiRequest<{ revision: number }>(
        '/api/data/import',
        {
          method: 'POST',
          body: JSON.stringify({
            payload: { ...legacyData, schemaVersion: DATA_SCHEMA_VERSION },
          }),
        },
      )
      finishLogin(activeUser, result.revision, legacyData)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '导入失败')
    }
  }

  const skipImport = () => {
    if (!activeUser || !serverData) return
    window.localStorage.setItem(`karma_loop_import_skip_${activeUser.id}`, '1')
    finishLogin(activeUser, serverData.revision, serverData.data)
  }

  const logout = useCallback(async () => {
    loadRequestIdRef.current += 1
    stopRealtimeSync()
    try {
      await disableTimerPush()
    } catch {
      /* The local subscription is removed even if the server is unreachable. */
    }
    try {
      await apiRequest<object>('/api/logout', { method: 'POST' })
    } catch (cause) {
      if (!(cause instanceof ApiRequestError) || cause.status !== 401)
        throw cause
    }
    stopAccount()
    usePrototypeStore.getState().clearAccount()
    hydratedUserIdRef.current = null
    setActiveUser(null)
    markLoggedOut()
    navigate('/', { replace: true })
  }, [markLoggedOut, navigate])

  if (phase === 'loading') {
    return (
      <div className="grid min-h-screen place-items-center bg-page text-secondary">
        正在加载…
      </div>
    )
  }

  if (phase === 'error') {
    return (
      <div className="grid min-h-screen place-items-center bg-page p-5 text-primary">
        <div className="space-y-3 text-center">
          <p>{error}</p>
          <button
            type="button"
            className="rounded-xl bg-accent-strong px-4 py-2 text-sm font-semibold text-white"
            onClick={() => window.location.reload()}
          >
            重试
          </button>
        </div>
      </div>
    )
  }

  if (phase === 'import') {
    return (
      <main className="grid min-h-screen place-items-center bg-page px-5 text-primary">
        <div className="w-full max-w-md space-y-4 rounded-2xl border border-soft bg-card p-7 shadow-lg">
          <h1 className="text-xl font-semibold">发现旧本地数据</h1>
          <p className="text-sm text-secondary">
            可将这台设备上的旧记录导入账号「{activeUser?.username}
            」。原始本地数据会保留。
          </p>
          {error ? (
            <p role="alert" className="text-sm text-negative">
              {error}
            </p>
          ) : null}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={skipImport}
              className="flex-1 rounded-xl border border-soft px-4 py-2.5"
            >
              暂不导入
            </button>
            <button
              type="button"
              onClick={() => void importLegacy()}
              className="flex-1 rounded-xl bg-accent-strong px-4 py-2.5 font-semibold text-white"
            >
              导入
            </button>
          </div>
        </div>
      </main>
    )
  }

  if (!activeUser) return null

  return (
    <AccountContext.Provider
      value={{
        user: activeUser,
        logout,
        serverOrigin: null,
      }}
    >
      <AppLayout />
    </AccountContext.Provider>
  )
}
