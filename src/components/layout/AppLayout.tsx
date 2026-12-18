import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import { usePrototypeStore } from '../../stores/usePrototypeStore'
import { setupAndroidBackButton } from '../../lib/native/backButton'
import { syncNativeSystemBars } from '../../lib/native/systemBars'
import { AppNavigation } from './AppNavigation'
import { QuickActionFAB } from './QuickActionFAB'
import { KarmaFeedback } from '../../features/dashboard/components/KarmaFeedback'
import { SyncBanner } from '../../features/account/SyncBanner'
import { AppUpdateNotice } from '../../features/account/AppUpdateNotice'
import { CPencilDefs } from '../soft-doodle/CPencilDefs'

export function AppLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const isShop = location.pathname === '/shop'
  const themeId = usePrototypeStore((state) => state.themeId)
  const reconcileTimedActivities = usePrototypeStore((state) => state.reconcileTimedActivities)
  const [exitHint, setExitHint] = useState('')
  const exitHintTimerRef = useRef<number | null>(null)
  const locationRef = useRef(location)
  useEffect(() => {
    locationRef.current = location
  }, [location])

  useEffect(() => {
    syncNativeSystemBars(themeId)
  }, [themeId])

  useEffect(() => {
    const cleanup = setupAndroidBackButton({
      getPathname: () => locationRef.current.pathname,
      getSearch: () => locationRef.current.search,
      navigateTo: (path) => navigate(path),
      navigateBack: () => navigate(-1),
      onExitHint: (message) => {
        setExitHint(message)
        if (exitHintTimerRef.current !== null) {
          window.clearTimeout(exitHintTimerRef.current)
        }
        exitHintTimerRef.current = window.setTimeout(() => {
          setExitHint('')
          exitHintTimerRef.current = null
        }, 2000)
      },
    })
    return () => {
      cleanup()
      if (exitHintTimerRef.current !== null) {
        window.clearTimeout(exitHintTimerRef.current)
      }
    }
  }, [navigate])
  useEffect(() => {
    const reconcile = () => reconcileTimedActivities(new Date())
    reconcile()
    const interval = window.setInterval(reconcile, 1_000)
    window.addEventListener('focus', reconcile)
    document.addEventListener('visibilitychange', reconcile)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener('focus', reconcile)
      document.removeEventListener('visibilitychange', reconcile)
    }
  }, [reconcileTimedActivities])

  return (
    <div className="min-h-screen bg-page text-primary">
      <CPencilDefs />

      {/* Centered Floating-Sidebar Desktop Shell matching the confirmed A+B+C2 Preview */}
      <div
        className={`mx-auto w-full px-4 pt-[calc(1.25rem+var(--kl-safe-top))] pb-[var(--kl-content-pb)] sm:px-6 lg:py-8 ${
          isShop ? 'max-w-[1320px]' : 'max-w-[1220px]'
        }`}
      >
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
          <aside className="hidden lg:block">
            <div className="sd-card-bright sticky top-8 p-4">
              <div className="mb-6 flex items-center gap-2.5 px-2">
                <div
                  className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-strong"
                  aria-hidden="true"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="size-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 20V11" />
                    <path d="M12 12C12 8.2 9.2 6 5.5 6.5C5.5 10.2 8 12.6 12 12Z" />
                    <path d="M12 10.5C12.3 7.2 14.8 5 18.5 5.5C18.3 9 15.8 11 12 10.5Z" />
                  </svg>
                </div>
                <div>
                  <p className="text-[10px] font-semibold tracking-[0.2em] text-accent uppercase">
                    Personal Rhythm
                  </p>
                  <p className="text-base font-semibold leading-tight text-primary">
                    Karma Loop
                  </p>
                </div>
              </div>
              <AppNavigation variant="sidebar" />
            </div>
          </aside>

          <main className="min-w-0">
            <AppUpdateNotice />
            <Outlet />
          </main>
        </div>
      </div>

      {/* Clean White Mobile Bottom Navigation */}
      <nav
        aria-label="主导航"
        className="fixed inset-x-0 bottom-0 z-30 min-h-[var(--kl-bottom-nav-height)] border-t border-soft/80 bg-card/95 px-2 pt-1.5 pb-[calc(0.35rem+var(--kl-safe-bottom))] backdrop-blur lg:hidden"
      >
        <AppNavigation variant="bottom" />
      </nav>

      {/* Global Quick Action Floating Action Button */}
      <QuickActionFAB />
      <KarmaFeedback />
      <SyncBanner />
      {exitHint ? (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-[var(--kl-toast-bottom)] z-50 flex justify-center px-4"
        >
          <span className="rounded-full bg-primary/90 px-4 py-2 text-xs font-medium text-white shadow-lg">
            {exitHint}
          </span>
        </div>
      ) : null}
    </div>
  )
}
