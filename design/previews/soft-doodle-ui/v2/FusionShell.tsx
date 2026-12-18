import type { ReactNode } from 'react'
import {
  NavHabitsIcon,
  NavRecordsIcon,
  NavSettingsIcon,
  NavShopIcon,
  NavTodayIcon,
} from '../assets'

export type FusionPageId = 'today' | 'weekly' | 'shop'

/**
 * Shared clean bright A-style navigation shell for the confirmed A+B+C2 prototypes
 * (Today L1 · Weekly L2 · Harvest Shop L3).
 */
export function FusionShell({
  activePage,
  onNavigate,
  sidebarNote,
  children,
}: {
  activePage: FusionPageId
  onNavigate?: (page: FusionPageId) => void
  sidebarNote?: string
  children: ReactNode
}) {
  const navItems: Array<{
    label: string
    page?: FusionPageId
    active: boolean
    icon: ReactNode
  }> = [
    { label: '今日', page: 'today', active: activePage === 'today', icon: <NavTodayIcon className="size-[18px]" /> },
    { label: '习惯', active: false, icon: <NavHabitsIcon className="size-[18px]" /> },
    { label: '周报', page: 'weekly', active: activePage === 'weekly', icon: <NavRecordsIcon className="size-[18px]" /> },
    { label: '收获', page: 'shop', active: activePage === 'shop', icon: <NavShopIcon className="size-[18px]" /> },
    { label: '设置', active: false, icon: <NavSettingsIcon className="size-[18px]" /> },
  ]

  return (
    <div className="mx-auto max-w-[1220px] pb-20 lg:pb-10">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        {/* Clean Bright Desktop Sidebar (Direction A) */}
        <aside className="hidden lg:block">
          <div className="v2-card-bright sticky top-[88px] p-4">
            <div className="mb-6 flex items-center gap-2.5 px-2">
              <div className="grid size-9 place-items-center rounded-xl bg-accent-soft text-accent-strong">
                <NavHabitsIcon className="size-5" />
              </div>
              <div>
                <p className="text-[10px] font-semibold tracking-[0.2em] text-accent uppercase">
                  Personal Rhythm
                </p>
                <p className="text-base font-semibold text-primary">Karma Loop</p>
              </div>
            </div>

            <nav aria-label="柔边彩铅原型导航" className="space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  aria-current={item.active ? 'page' : undefined}
                  disabled={!item.page}
                  onClick={() => {
                    if (item.page && onNavigate) onNavigate(item.page)
                  }}
                  className={`flex min-h-11 w-full items-center justify-between rounded-xl px-3 text-sm font-medium transition-colors ${
                    item.active
                      ? 'bg-accent-soft text-accent-strong'
                      : item.page
                        ? 'text-secondary hover:bg-subtle/70 hover:text-primary'
                        : 'cursor-default text-muted/80'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {item.page && !item.active && (
                    <span className="text-[10px] font-normal text-muted">可切换</span>
                  )}
                </button>
              ))}
            </nav>

            <div className="mt-6 rounded-2xl bg-subtle/55 p-3.5 text-xs">
              <p className="font-semibold text-primary">已确认 · 柔边彩铅 C2</p>
              <p className="mt-1 leading-relaxed text-secondary">
                {sidebarNote ??
                  '界面保持干净留白；柔和同色系彩铅仅落在生活场景、物件贴纸、印章与纸质票据上。'}
              </p>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="min-w-0">{children}</div>
      </div>

      {/* Clean Mobile Bottom Nav */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-soft bg-white px-2 py-1.5 lg:hidden">
        <div className="grid grid-cols-5 gap-1">
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              disabled={!item.page}
              onClick={() => {
                if (item.page && onNavigate) onNavigate(item.page)
              }}
              className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium ${
                item.active
                  ? 'bg-accent-soft text-accent-strong'
                  : item.page
                    ? 'text-secondary'
                    : 'text-muted/75'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
