import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useWebSession } from '../../app/AuthSessionContext'
import { BeianFooter } from '../../components/BeianFooter'
import { CPencilDefs } from '../../components/soft-doodle/CPencilDefs'
import { CURRENT_APP_VERSION } from '../../lib/changelog'
import { APP_LEGAL_INFO } from '../../lib/legalInfo'

interface LandingLayoutProps {
  children: ReactNode
  showHomeAnchors?: boolean
}

export function LandingLayout({
  children,
  showHomeAnchors = false,
}: LandingLayoutProps) {
  const { status } = useWebSession()
  const isAuthenticated = status === 'authenticated'

  return (
    <div className="flex min-h-screen flex-col bg-page text-primary">
      <CPencilDefs />

      <header className="sticky top-0 z-30 border-b border-soft/75 bg-page/92 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-7">
          <Link
            to={isAuthenticated ? '/?view=home' : '/'}
            className="flex min-h-11 items-center gap-2.5"
          >
            <img
              src="/icon-192.png"
              alt={APP_LEGAL_INFO.appEnName}
              width={36}
              height={36}
              className="size-9 rounded-xl border border-soft/80 shadow-xs"
            />
            <div>
              <div className="text-sm font-bold leading-tight text-primary">
                {APP_LEGAL_INFO.appEnName}
              </div>
              <div className="text-[11px] font-medium text-muted">
                {APP_LEGAL_INFO.appName}
              </div>
            </div>
          </Link>

          {showHomeAnchors ? (
            <nav
              aria-label="官网导览"
              className="hidden items-center gap-7 text-sm font-medium text-secondary lg:flex"
            >
              <a
                href="#philosophy"
                className="transition-colors hover:text-accent-strong"
              >
                产品理念
              </a>
              <a
                href="#features"
                className="transition-colors hover:text-accent-strong"
              >
                核心功能
              </a>
              <a
                href="#day-in-life"
                className="transition-colors hover:text-accent-strong"
              >
                一日场景
              </a>
              <a
                href="#growth"
                className="transition-colors hover:text-accent-strong"
              >
                回顾成长
              </a>
              <a
                href="#platforms"
                className="transition-colors hover:text-accent-strong"
              >
                多端体验
              </a>
              <a
                href="#data"
                className="transition-colors hover:text-accent-strong"
              >
                个人数据
              </a>
            </nav>
          ) : (
            <nav
              aria-label="公开页面导航"
              className="hidden items-center gap-7 text-sm font-medium text-secondary md:flex"
            >
              <Link
                to={isAuthenticated ? '/?view=home' : '/'}
                className="transition-colors hover:text-accent-strong"
              >
                首页
              </Link>
              <Link
                to="/about"
                className="transition-colors hover:text-accent-strong"
              >
                关于项目
              </Link>
              <Link
                to="/guide"
                className="transition-colors hover:text-accent-strong"
              >
                使用指南
              </Link>
              <Link
                to="/privacy"
                className="transition-colors hover:text-accent-strong"
              >
                隐私与数据
              </Link>
            </nav>
          )}

          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <Link
                to="/today"
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent-strong px-4 text-sm font-semibold text-white transition-opacity hover:opacity-95"
              >
                进入今日工作台
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl px-3.5 text-sm font-medium text-secondary transition-colors hover:bg-subtle hover:text-primary"
                >
                  登录
                </Link>
                <Link
                  to="/register"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent-strong px-4 text-sm font-semibold text-white transition-opacity hover:opacity-95"
                >
                  开始使用
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-soft/75 bg-subtle/40">
        <div className="mx-auto max-w-6xl space-y-5 px-5 py-9 sm:px-7">
          <div className="flex flex-col items-center justify-between gap-4 border-b border-soft/70 pb-5 sm:flex-row">
            <div className="flex items-center gap-2 text-sm">
              <span className="font-bold text-primary">
                {APP_LEGAL_INFO.appEnName}
              </span>
              <span className="text-muted">· {APP_LEGAL_INFO.appName}</span>
              <span className="rounded-md bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent-strong tabular-nums">
                v{CURRENT_APP_VERSION}
              </span>
            </div>

            <nav
              aria-label="页脚链接"
              className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-secondary"
            >
              <Link
                to="/about"
                className="inline-flex min-h-11 items-center transition-colors hover:text-accent-strong"
              >
                关于项目
              </Link>
              <Link
                to="/guide"
                className="inline-flex min-h-11 items-center transition-colors hover:text-accent-strong"
              >
                使用指南
              </Link>
              <Link
                to="/privacy"
                className="inline-flex min-h-11 items-center transition-colors hover:text-accent-strong"
              >
                隐私与数据
              </Link>
              <Link
                to="/about#changelog"
                className="inline-flex min-h-11 items-center transition-colors hover:text-accent-strong"
              >
                版本记录
              </Link>
            </nav>
          </div>

          <BeianFooter />
        </div>
      </footer>
    </div>
  )
}
