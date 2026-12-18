import {
  DatabaseIcon,
  MoneyIcon,
  SparklesIcon,
  TagIcon,
  TargetIcon,
} from '../../../components/icons'

interface SettingsStatsCardProps {
  plansCount: number
  habitsCount: number
  recordsCount: number
  tagsCount: number
  totalKarma: number
  onManageTags?: () => void
}

export function SettingsStatsCard({
  plansCount,
  habitsCount,
  recordsCount,
  tagsCount,
  totalKarma,
  onManageTags,
}: SettingsStatsCardProps) {
  const stats = [
    {
      id: 'plans',
      label: '习惯计划',
      value: `${plansCount} 计划 · ${habitsCount} 习惯`,
      icon: TargetIcon,
      accent: 'text-indigo-600 dark:text-indigo-400',
      bg: 'bg-indigo-50 dark:bg-indigo-950/40',
      clickable: false,
    },
    {
      id: 'records',
      label: '行为总记录',
      value: `${recordsCount} 条`,
      icon: MoneyIcon,
      accent: 'text-emerald-600 dark:text-emerald-400',
      bg: 'bg-emerald-50 dark:bg-emerald-950/40',
      clickable: false,
    },
    {
      id: 'tags',
      label: '标签',
      value: `${tagsCount} 个`,
      icon: TagIcon,
      accent: 'text-purple-600 dark:text-purple-400',
      bg: 'bg-purple-50 dark:bg-purple-950/40',
      clickable: Boolean(onManageTags),
      hint: '管理 →',
    },
    {
      id: 'karma',
      label: '累计 Karma 秩序',
      value: `${totalKarma >= 0 ? `+${totalKarma}` : totalKarma}`,
      icon: SparklesIcon,
      accent: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-50 dark:bg-amber-950/40',
      clickable: false,
    },
  ]

  return (
    <section className="sd-card-bright space-y-4 p-5">
      <div className="flex items-center justify-between border-b border-soft pb-3">
        <div className="flex items-center gap-2">
          <div className="rounded-lg bg-accent-soft p-1.5 text-accent">
            <DatabaseIcon className="size-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-primary">本地数据资产概览</h2>
            <p className="text-xs text-secondary">
              当前储存于浏览器 LocalStorage，纯离线无网络上传
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
          <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
          已持久化
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((item) => {
          const Icon = item.icon
          const isInteractive = item.clickable && onManageTags

          return (
            <div
              key={item.label}
              onClick={isInteractive ? onManageTags : undefined}
              role={isInteractive ? 'button' : undefined}
              tabIndex={isInteractive ? 0 : undefined}
              onKeyDown={
                isInteractive
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onManageTags()
                      }
                    }
                  : undefined
              }
              className={`rounded-xl border border-soft/60 bg-subtle/40 p-3.5 space-y-2 transition-all ${
                isInteractive
                  ? 'cursor-pointer hover:bg-subtle hover:border-purple-300 dark:hover:border-purple-800/60 active:scale-98 group/stat'
                  : 'hover:bg-subtle'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-secondary flex items-center gap-1">
                  {item.label}
                  {item.hint && (
                    <span className="text-purple-600 dark:text-purple-400 opacity-80 group-hover/stat:opacity-100 group-hover/stat:translate-x-0.5 transition-all text-[10px]">
                      {item.hint}
                    </span>
                  )}
                </span>
                <div className={`rounded-md p-1 ${item.bg} ${item.accent}`}>
                  <Icon className="size-3.5" />
                </div>
              </div>
              <div className="text-base font-bold tracking-tight text-primary">
                {item.value}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
