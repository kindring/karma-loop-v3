import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, RouterProvider, createBrowserRouter } from 'react-router-dom'
import { App as CapApp } from '@capacitor/app'
import { SplashScreen } from '@capacitor/splash-screen'
import {
  AccountContext,
  type AccountUser,
  type NativeCloudLoginInput,
} from './AccountContext'
import { AppLayout } from '../components/layout/AppLayout'
import { DashboardPage } from '../features/dashboard/DashboardPage'
import { HabitsPage } from '../features/habits/HabitsPage'
import { RecordsSectionPage } from '../features/records/RecordsSectionPage'
import { SettingsPage } from '../features/settings/SettingsPage'
import { ShopPage } from '../features/shop/ShopPage'
import { LifeWeeklyReportPage } from '../features/weekly-report/LifeWeeklyReportPage'
import { AuthPage } from '../features/account/AuthPage'
import { NativeUpdateBanner } from '../components/NativeUpdateBanner'
import {
  DATA_SCHEMA_VERSION,
  emptyPersistentData,
  migratePersistentData,
  type PersistentData,
} from '../lib/storage'
import {
  pauseRealtimeSync,
  reconcileCloudAccount,
  resumeAfterReauth,
  resumeRealtimeSync,
  saveAccountData,
  setAccountDataHydrator,
  startAccount,
  startCloudAccountFromRepository,
  startLocalAccount,
  startRealtimeSync,
  stopAccount,
  stopRealtimeSync,
} from '../lib/accountSync'
import { mergeAccountData } from '../lib/mergeAccountData'
import { usePrototypeStore } from '../stores/usePrototypeStore'
import { useArtPackStore } from '../stores/useArtPackStore'
import { apiRequest } from '../lib/api'
import { syncNativeSystemBars } from '../lib/native/systemBars'
import {
  getActiveNativeBearerToken,
  getActiveNativeServerOrigin,
  installNativeApiTransport,
  setActiveNativeBearerToken,
  setActiveNativeServerOrigin,
} from '../lib/native/nativeTransport'
import {
  readSecureToken,
  removeSecureToken,
  saveSecureToken,
} from '../lib/native/secureToken'
import {
  getEffectiveNativeServerOrigin,
  readNativeServerConfig,
  saveNativeServerConfig,
} from '../lib/native/serverConfig'
import {
  bootstrapLocalAccount,
  getNativeAccountRepository,
  LOCAL_DEFAULT_NAMESPACE,
  persistLocalAccountData,
} from '../lib/persistence/localAccountService'

function hasMeaningfulLocalRecords(data: PersistentData): boolean {
  return (
    data.habitPlans.length > 0 ||
    (data.independentHabits?.length ?? 0) > 0 ||
    data.checkIns.length > 0 ||
    data.transactions.length > 0 ||
    data.eventRecords.length > 0 ||
    (data.wishes?.length ?? 0) > 0 ||
    (data.visions?.length ?? 0) > 0 ||
    (data.timedActivities?.length ?? 0) > 0
  )
}

const nativeRouter = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <Navigate to="/today" replace /> },
      { path: 'today', element: <DashboardPage /> },
      { path: 'habits', element: <HabitsPage /> },
      { path: 'records', element: <RecordsSectionPage /> },
      { path: 'records/weekly', element: <LifeWeeklyReportPage /> },
      { path: 'timeline', element: <Navigate to="/records?view=timeline" replace /> },
      { path: 'shop', element: <ShopPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <Navigate to="/today" replace /> },
    ],
  },
])

export default function NativeApp() {
  const [phase, setPhase] = useState<'loading' | 'login' | 'ready' | 'error'>(
    'loading',
  )
  const [user, setUser] = useState<AccountUser | null>(null)
  const [serverOrigin, setServerOrigin] = useState<string | null>(null)
  const [error, setError] = useState('')
  const started = useRef(false)

  const enterNativeLocalMode = useCallback(async () => {
    setActiveNativeServerOrigin(null)
    setActiveNativeBearerToken(null)
    setServerOrigin(getEffectiveNativeServerOrigin())
    const localResult = await bootstrapLocalAccount()
    if (localResult.status === 'incompatible') {
      setError(
        `${localResult.reason}。已保护本地数据未覆盖，请升级应用后再打开。`,
      )
      setPhase('error')
      return
    }
    const localData = startLocalAccount(
      localResult.envelope.data,
      (nextData) => persistLocalAccountData(nextData),
    )
    usePrototypeStore.getState().hydrateAccount(localData)
    setUser({
      id: 'local',
      username: '本机离线账号',
      isOwner: false,
      canManageBackups: false,
      mode: 'local',
    })
    setPhase('ready')
  }, [])

  const chooseNativeOffline = useCallback(async () => {
    const config = readNativeServerConfig()
    saveNativeServerConfig({
      serverOrigin: getEffectiveNativeServerOrigin(config),
      cloudSession: null,
      offlineChosen: true,
    })
    await enterNativeLocalMode()
  }, [enterNativeLocalMode])

  useEffect(() => {
    setAccountDataHydrator((data, options) =>
      usePrototypeStore.getState().hydrateAccount(data, options),
    )
    if (started.current) return
    started.current = true
    void useArtPackStore.getState().ensureLoaded()

    const initialize = async () => {
      try {
        installNativeApiTransport()
        const config = readNativeServerConfig()
        setServerOrigin(config.serverOrigin)

        if (config.cloudSession) {
          const { serverOrigin: origin, user: cachedUser } = config.cloudSession
          setActiveNativeServerOrigin(origin)
          const token = await readSecureToken(origin)
          setActiveNativeBearerToken(token)

          const repo = getNativeAccountRepository()
          const namespace = { serverOrigin: origin, accountId: cachedUser.id }
          const loaded = await repo.load(namespace)
          if (loaded.status === 'incompatible') {
            setError(
              `${loaded.reason}。已保护本地数据未覆盖，请升级应用后再打开。`,
            )
            setPhase('error')
            return
          }

          if (loaded.status === 'ok') {
            const hydrated = startCloudAccountFromRepository(
              cachedUser.id,
              loaded.envelope,
              repo,
              namespace,
            )
            usePrototypeStore.getState().hydrateAccount(hydrated)
            setUser({ ...cachedUser, mode: 'cloud' })
            setPhase('ready')
            void reconcileCloudAccount()
            return
          }

          const seed = await repo.save(namespace, {
            data: emptyPersistentData(),
            syncedRevision: 0,
            pendingSync: false,
            syncBase: null,
          })
          const hydrated = startCloudAccountFromRepository(
            cachedUser.id,
            seed,
            repo,
            namespace,
          )
          usePrototypeStore.getState().hydrateAccount(hydrated)
          setUser({ ...cachedUser, mode: 'cloud' })
          setPhase('ready')
          void reconcileCloudAccount()
          return
        }

        if (config.offlineChosen) {
          await enterNativeLocalMode()
          return
        }

        setActiveNativeServerOrigin(getEffectiveNativeServerOrigin(config))
        setActiveNativeBearerToken(null)
        setPhase('login')
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : '无法初始化应用')
        setPhase('error')
      }
    }
    void initialize()
  }, [enterNativeLocalMode])

  useEffect(() => {
    if (phase !== 'ready' || !user || user.mode !== 'cloud') return
    const origin = getActiveNativeServerOrigin()
    const token = getActiveNativeBearerToken()
    if (origin && token) {
      startRealtimeSync({ baseUrl: origin, bearerToken: token })
    }
    const onOnline = () => {
      resumeRealtimeSync()
    }
    window.addEventListener('online', onOnline)
    let disposed = false
    let removeStateListener: (() => Promise<void>) | null = null
    void CapApp.addListener('appStateChange', ({ isActive }) => {
      if (disposed) return
      if (isActive) {
        resumeRealtimeSync()
      } else {
        pauseRealtimeSync()
      }
    }).then((handle) => {
      if (disposed) void handle.remove()
      else removeStateListener = () => handle.remove()
    })
    return () => {
      disposed = true
      stopRealtimeSync()
      window.removeEventListener('online', onOnline)
      if (removeStateListener) void removeStateListener()
    }
  }, [phase, user?.id, user?.mode])

  useEffect(() => {
    syncNativeSystemBars(usePrototypeStore.getState().themeId)
    if (phase !== 'loading') {
      void SplashScreen.hide().catch(() => {
        /* Ignore if SplashScreen is already hidden. */
      })
    }
  }, [phase])

  const connectNativeCloud = useCallback(
    async ({
      serverOrigin: targetOrigin,
      email,
      password,
      mergeLocalData,
      registerCode,
    }: NativeCloudLoginInput) => {
      const previousOrigin = getEffectiveNativeServerOrigin()
      setActiveNativeServerOrigin(targetOrigin)
      setActiveNativeBearerToken(null)
      try {
        const isRegister = Boolean(registerCode && registerCode.trim())
        const loginRes = await apiRequest<
          AccountUser & { sessionToken?: string }
        >(isRegister ? '/api/register' : '/api/login', {
          method: 'POST',
          body: JSON.stringify({
            email,
            password,
            ...(isRegister ? { code: registerCode?.trim() } : {}),
          }),
        })
        if (!loginRes.sessionToken) {
          throw new Error('服务端版本过旧，未返回移动端会话令牌，请先更新服务端')
        }
        await saveSecureToken(targetOrigin, loginRes.sessionToken)
        setActiveNativeBearerToken(loginRes.sessionToken)

        const cloudUser: AccountUser = {
          id: loginRes.id,
          username: loginRes.username,
          isOwner: loginRes.isOwner,
          canManageBackups: loginRes.canManageBackups,
          mode: 'cloud',
        }

        const remoteResult = await apiRequest<{
          revision: number
          payload: unknown
        }>('/api/data')
        let finalRevision = remoteResult.revision
        const remoteData = migratePersistentData(remoteResult.payload)
        if (!remoteData) throw new Error('服务端数据格式无效')

        const repo = getNativeAccountRepository()
        const cloudNamespace = {
          serverOrigin: targetOrigin,
          accountId: cloudUser.id,
        }
        const existingCloudCache = await repo.load(cloudNamespace)
        const cachedEnvelope =
          existingCloudCache.status === 'ok' ? existingCloudCache.envelope : null

        let initialData = remoteData
        let needsFlushMerged = false

        if (mergeLocalData && user?.mode === 'local') {
          const localLoaded = await repo.load(LOCAL_DEFAULT_NAMESPACE)
          const localSnapshot =
            localLoaded.status === 'ok' ? localLoaded.envelope.data : null
          if (localSnapshot && hasMeaningfulLocalRecords(localSnapshot)) {
            if (finalRevision === 0) {
              const imported = await apiRequest<{ revision: number }>(
                '/api/data/import',
                {
                  method: 'POST',
                  body: JSON.stringify({
                    payload: {
                      ...localSnapshot,
                      schemaVersion: DATA_SCHEMA_VERSION,
                    },
                  }),
                },
              )
              finalRevision = imported.revision
              initialData = localSnapshot
            } else {
              const merged = mergeAccountData(
                emptyPersistentData(),
                localSnapshot,
                remoteData,
              )
              if (merged) {
                initialData = merged
                needsFlushMerged = true
              }
            }
          }
        }

        const activeData = startAccount(
          cloudUser.id,
          finalRevision,
          remoteData,
          {
            repository: repo,
            namespace: cloudNamespace,
            cachedEnvelope,
          },
        )
        const displayed = needsFlushMerged ? initialData : activeData
        usePrototypeStore.getState().hydrateAccount(displayed)
        if (needsFlushMerged) {
          saveAccountData(initialData)
        }

        saveNativeServerConfig({
          serverOrigin: targetOrigin,
          cloudSession: { serverOrigin: targetOrigin, user: cloudUser },
          offlineChosen: false,
        })
        setServerOrigin(targetOrigin)
        setUser(cloudUser)
        setPhase('ready')
      } catch (cause) {
        setActiveNativeServerOrigin(previousOrigin)
        throw cause
      }
    },
    [user?.mode],
  )

  const reauthNativeCloud = useCallback(async (password: string) => {
    const config = readNativeServerConfig()
    if (!config.cloudSession) throw new Error('当前未连接云端账号')
    const { serverOrigin: origin, user: currentUser } = config.cloudSession
    setActiveNativeServerOrigin(origin)
    const loginRes = await apiRequest<AccountUser & { sessionToken?: string }>(
      '/api/login',
      {
        method: 'POST',
        body: JSON.stringify({ email: currentUser.username, password }),
      },
    )
    if (!loginRes.sessionToken) {
      throw new Error('服务端未返回移动端会话令牌')
    }
    await saveSecureToken(origin, loginRes.sessionToken)
    setActiveNativeBearerToken(loginRes.sessionToken)
    resumeAfterReauth()
  }, [])

  const logout = async () => {
    stopRealtimeSync()
    const config = readNativeServerConfig()
    const origin = config.cloudSession?.serverOrigin
    if (origin) {
      try {
        await apiRequest<object>('/api/logout', { method: 'POST' })
      } catch {
        /* Always allow local disconnect even if offline or token expired. */
      }
      await removeSecureToken(origin)
    }
    saveNativeServerConfig({
      serverOrigin: getEffectiveNativeServerOrigin(config),
      cloudSession: null,
      offlineChosen: false,
    })
    stopAccount()
    usePrototypeStore.getState().clearAccount()
    setUser(null)
    setActiveNativeServerOrigin(getEffectiveNativeServerOrigin(config))
    setActiveNativeBearerToken(null)
    setPhase('login')
  }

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
        <div>
          <p>{error}</p>
          <button
            type="button"
            className="mt-4 text-accent"
            onClick={() => window.location.reload()}
          >
            重试
          </button>
        </div>
      </div>
    )
  }

  if (phase === 'login') {
    return (
      <AuthPage
        initialMode="login"
        onAuthenticated={async () => {}}
        nativeMode={true}
        defaultServerOrigin={serverOrigin ?? getEffectiveNativeServerOrigin()}
        onNativeAuth={connectNativeCloud}
        onChooseOffline={chooseNativeOffline}
      />
    )
  }

  if (!user) return null

  return (
    <AccountContext.Provider
      value={{
        user,
        logout,
        serverOrigin,
        connectNativeCloud,
        reauthNativeCloud,
      }}
    >
      <NativeUpdateBanner enabled={phase === 'ready'} />
      <RouterProvider router={nativeRouter} />
    </AccountContext.Provider>
  )
}
