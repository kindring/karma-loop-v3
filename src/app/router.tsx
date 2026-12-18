import { Suspense, lazy } from 'react'
import {
  Navigate,
  createBrowserRouter,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom'
import { useWebSession } from './AuthSessionContext'
import { buildLoginRedirectUrl, sanitizeRedirectPath } from './redirectGuard'
import { LandingPage } from '../features/landing/LandingPage'
import { AuthPage } from '../features/account/AuthPage'

const LazyAuthenticatedAppShell = lazy(() => import('./AuthenticatedAppShell'))
const LazyAboutPage = lazy(() =>
  import('../features/landing/AboutPage').then((m) => ({
    default: m.AboutPage,
  })),
)
const LazyGuidePage = lazy(() =>
  import('../features/landing/GuidePage').then((m) => ({
    default: m.GuidePage,
  })),
)
const LazyPrivacyPage = lazy(() =>
  import('../features/landing/PrivacyPage').then((m) => ({
    default: m.PrivacyPage,
  })),
)
const LazyDashboardPage = lazy(() =>
  import('../features/dashboard/DashboardPage').then((m) => ({
    default: m.DashboardPage,
  })),
)
const LazyHabitsPage = lazy(() =>
  import('../features/habits/HabitsPage').then((m) => ({
    default: m.HabitsPage,
  })),
)
const LazyRecordsSectionPage = lazy(() =>
  import('../features/records/RecordsSectionPage').then((m) => ({
    default: m.RecordsSectionPage,
  })),
)
const LazyLifeWeeklyReportPage = lazy(() =>
  import('../features/weekly-report/LifeWeeklyReportPage').then((m) => ({
    default: m.LifeWeeklyReportPage,
  })),
)
const LazyShopPage = lazy(() =>
  import('../features/shop/ShopPage').then((m) => ({
    default: m.ShopPage,
  })),
)
const LazySettingsPage = lazy(() =>
  import('../features/settings/SettingsPage').then((m) => ({
    default: m.SettingsPage,
  })),
)

function LoadingShell({ label = '正在加载…' }: { label?: string }) {
  return (
    <div className="grid min-h-screen place-items-center bg-page text-sm text-secondary">
      {label}
    </div>
  )
}

function PublicRootRoute() {
  const { status, hasSessionHint } = useWebSession()
  const [searchParams] = useSearchParams()
  const forceHome = searchParams.get('view') === 'home'

  if (!forceHome) {
    if (status === 'authenticated') {
      return <Navigate to="/today" replace />
    }
    if (status === 'checking' && hasSessionHint) {
      return <LoadingShell label="正在进入今日工作台…" />
    }
  }

  return <LandingPage />
}

function PublicAuthRoute({ mode }: { mode: 'login' | 'register' }) {
  const { status, markAuthenticated } = useWebSession()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const redirectParam = searchParams.get('redirect')
  const safeRedirect = sanitizeRedirectPath(redirectParam)

  if (status === 'authenticated') {
    return <Navigate to={safeRedirect} replace />
  }

  const querySuffix = redirectParam
    ? `?redirect=${encodeURIComponent(safeRedirect)}`
    : ''

  return (
    <AuthPage
      key={mode}
      initialMode={mode}
      onBackToLanding={() => navigate('/')}
      onSwitchAuthRoute={(nextMode) =>
        navigate(`/${nextMode}${querySuffix}`, { replace: true })
      }
      onAuthenticated={async (account) => {
        markAuthenticated(account)
        navigate(safeRedirect, { replace: true })
      }}
    />
  )
}

function ProtectedShellRoute() {
  const { status, error, retrySessionCheck } = useWebSession()
  const location = useLocation()

  if (status === 'checking') {
    return <LoadingShell />
  }

  if (status === 'error') {
    return (
      <div className="grid min-h-screen place-items-center bg-page p-5 text-primary">
        <div className="space-y-3 text-center">
          <p>{error || '无法连接服务端'}</p>
          <button
            type="button"
            className="rounded-xl bg-accent-strong px-4 py-2 text-sm font-semibold text-white"
            onClick={retrySessionCheck}
          >
            重试
          </button>
        </div>
      </div>
    )
  }

  if (status === 'unauthenticated') {
    return (
      <Navigate
        to={buildLoginRedirectUrl(location.pathname, location.search)}
        replace
      />
    )
  }

  return (
    <Suspense fallback={<LoadingShell />}>
      <LazyAuthenticatedAppShell />
    </Suspense>
  )
}

function FallbackRoute() {
  const { status } = useWebSession()
  if (status === 'checking') return <LoadingShell />
  return <Navigate to={status === 'authenticated' ? '/today' : '/'} replace />
}

export const router = createBrowserRouter([
  { path: '/', element: <PublicRootRoute /> },
  { path: '/login', element: <PublicAuthRoute mode="login" /> },
  { path: '/register', element: <PublicAuthRoute mode="register" /> },
  {
    path: '/about',
    element: (
      <Suspense fallback={<LoadingShell />}>
        <LazyAboutPage />
      </Suspense>
    ),
  },
  {
    path: '/guide',
    element: (
      <Suspense fallback={<LoadingShell />}>
        <LazyGuidePage />
      </Suspense>
    ),
  },
  {
    path: '/privacy',
    element: (
      <Suspense fallback={<LoadingShell />}>
        <LazyPrivacyPage />
      </Suspense>
    ),
  },
  {
    element: <ProtectedShellRoute />,
    children: [
      {
        path: '/today',
        element: (
          <Suspense fallback={<LoadingShell />}>
            <LazyDashboardPage />
          </Suspense>
        ),
      },
      {
        path: '/habits',
        element: (
          <Suspense fallback={<LoadingShell />}>
            <LazyHabitsPage />
          </Suspense>
        ),
      },
      {
        path: '/records',
        element: (
          <Suspense fallback={<LoadingShell />}>
            <LazyRecordsSectionPage />
          </Suspense>
        ),
      },
      {
        path: '/records/weekly',
        element: (
          <Suspense fallback={<LoadingShell />}>
            <LazyLifeWeeklyReportPage />
          </Suspense>
        ),
      },
      {
        path: '/timeline',
        element: <Navigate to="/records?view=timeline" replace />,
      },
      {
        path: '/shop',
        element: (
          <Suspense fallback={<LoadingShell />}>
            <LazyShopPage />
          </Suspense>
        ),
      },
      {
        path: '/settings',
        element: (
          <Suspense fallback={<LoadingShell />}>
            <LazySettingsPage />
          </Suspense>
        ),
      },
    ],
  },
  { path: '*', element: <FallbackRoute /> },
])
