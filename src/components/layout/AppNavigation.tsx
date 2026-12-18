import { NavLink } from 'react-router-dom'

function NavIcon({ kind }: { kind: 'today' | 'habits' | 'records' | 'shop' | 'settings' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-[18px] shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {kind === 'today' && (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </>
      )}
      {kind === 'habits' && (
        <>
          <path d="M12 20V11" />
          <path d="M12 12C12 8.2 9.2 6 5.5 6.5C5.5 10.2 8 12.6 12 12Z" />
          <path d="M12 10.5C12.3 7.2 14.8 5 18.5 5.5C18.3 9 15.8 11 12 10.5Z" />
        </>
      )}
      {kind === 'records' && (
        <>
          <rect x="5" y="4" width="14" height="16" rx="2.5" />
          <path d="M9 9h6M9 13h6M9 17h4" />
        </>
      )}
      {kind === 'shop' && (
        <>
          <rect x="4" y="10" width="16" height="10" rx="2" />
          <path d="M3 10h18M12 10v10" />
          <path d="M12 10c-2-3.5-5.5-3.5-5.5-1s2.5 2 5.5 1c3 1 5.5 1.5 5.5-1s-3.5-2.5-5.5 1Z" />
        </>
      )}
      {kind === 'settings' && (
        <>
          <path d="M4 7h10M18 7h2M4 12h4M12 12h8M4 17h12M20 17h0" />
          <circle cx="16" cy="7" r="2" />
          <circle cx="10" cy="12" r="2" />
          <circle cx="18" cy="17" r="2" />
        </>
      )}
    </svg>
  )
}

const items = [
  { to: '/today', label: '今日', icon: 'today' as const },
  { to: '/habits', label: '习惯', icon: 'habits' as const },
  { to: '/records', label: '记录', icon: 'records' as const },
  { to: '/shop', label: '收获', icon: 'shop' as const },
  { to: '/settings', label: '设置', icon: 'settings' as const },
]

interface AppNavigationProps {
  variant: 'sidebar' | 'bottom'
}

export function AppNavigation({ variant }: AppNavigationProps) {
  return (
    <div
      className={
        variant === 'bottom' ? 'grid grid-cols-5 gap-1' : 'space-y-1.5'
      }
    >
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) =>
            variant === 'bottom'
              ? [
                  'group flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-0.5 text-[11px] transition-colors',
                  isActive
                    ? 'font-semibold text-accent-strong'
                    : 'font-medium text-secondary hover:text-primary',
                ].join(' ')
              : [
                  'group flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-accent-soft text-accent-strong'
                    : 'text-secondary hover:bg-subtle/75 hover:text-primary',
                ].join(' ')
          }
        >
          {({ isActive }) =>
            variant === 'bottom' ? (
              <>
                <span
                  className={`grid h-7 w-11 place-items-center rounded-full transition-colors ${
                    isActive
                      ? 'bg-accent-soft/90 text-accent-strong'
                      : 'text-secondary group-hover:bg-subtle/60 group-hover:text-primary'
                  }`}
                >
                  <NavIcon kind={item.icon} />
                </span>
                <span className="leading-tight">{item.label}</span>
              </>
            ) : (
              <>
                <NavIcon kind={item.icon} />
                <span>{item.label}</span>
              </>
            )
          }
        </NavLink>
      ))}
    </div>
  )
}
