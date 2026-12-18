export type TimelineTypeFilter =
  | 'all'
  | 'transaction'
  | 'event'
  | 'check-in'
  | 'timer'
  | 'wish'

interface TimelineFilterBarProps {
  currentFilter: TimelineTypeFilter
  onFilterChange: (filter: TimelineTypeFilter) => void
  mobileOpen?: boolean
}

const filters: { type: TimelineTypeFilter; label: string }[] = [
  { type: 'all', label: '全部' },
  { type: 'transaction', label: '支出' },
  { type: 'event', label: '事件' },
  { type: 'check-in', label: '打卡' },
  { type: 'timer', label: '计时' },
  { type: 'wish', label: '愿望' },
]

export function TimelineFilterBar({
  currentFilter,
  onFilterChange,
  mobileOpen = false,
}: TimelineFilterBarProps) {
  const showMobile = mobileOpen || currentFilter !== 'all'

  return (
    <div
      role="group"
      aria-label="记录类型筛选"
      className={`${
        showMobile ? 'flex' : 'hidden lg:flex'
      } flex-wrap items-center gap-1.5`}
    >
      {filters.map(({ type, label }) => {
        const active = currentFilter === type
        return (
          <button
            key={type}
            type="button"
            aria-pressed={active}
            onClick={() => onFilterChange(type)}
            className={`rounded-full px-3 py-1 text-xs transition-colors ${
              active
                ? 'bg-accent-soft font-semibold text-accent-strong'
                : 'bg-subtle/75 font-medium text-secondary hover:bg-subtle hover:text-primary'
            }`}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}
