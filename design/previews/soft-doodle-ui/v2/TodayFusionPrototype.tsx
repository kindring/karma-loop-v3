import { useState } from 'react'
import { HabitLibraryIcon } from '../../../../src/components/icons/HabitLibraryIcon'
import { RecordTicketOrnament } from '../../../../src/features/records/components/RecordTicketOrnament'
import {
  NavHabitsIcon,
  NavRecordsIcon,
  NavSettingsIcon,
  NavShopIcon,
  NavTodayIcon,
} from '../assets'
import {
  INITIAL_MOCK_HABITS,
  MOCK_CALENDAR_DAYS,
  MOCK_TIMELINE_BY_DATE,
  MOCK_VISIONS,
  type MockHabit,
  type MockTimelineEntry,
} from '../mockData'
import { PlaygroundModal } from '../primitives'
import {
  CPencilMorningScene,
  CPencilObject,
  CPencilStamp,
} from './cPencilArtwork'
import type { FusionPageId } from './FusionShell'
import {
  PENCIL_VARIANTS,
  type PencilAssetId,
  type PencilStrokeVariant,
} from './v2Types'

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

const HABIT_ASSET_MAP: Record<string, PencilAssetId> = {
  'h-read': 'reading',
  'h-water': 'water',
  'h-walk': 'walk',
  'h-sleep': 'sleep',
}

const KIND_STYLE: Record<MockTimelineEntry['kind'], { label: string; bg: string; color: string }> = {
  'check-in': { label: '打卡', bg: 'var(--sd-tone-positive-bg)', color: 'var(--color-positive)' },
  expense: { label: '消费', bg: 'var(--sd-tone-negative-bg)', color: 'var(--color-negative)' },
  event: { label: '事件', bg: 'var(--sd-tone-info-bg)', color: 'var(--color-accent-strong)' },
  wish: { label: '愿望', bg: 'var(--color-accent-soft)', color: 'var(--color-accent-strong)' },
}

/**
 * Combined Direction Prototype:
 * - A: Clean bright white surfaces & generous whitespace
 * - B: Sunlit natural living morning windowsill scene & subtle open botanical corner accent
 * - C2 (switchable C1/C2/C3): Soft harmonic colored-pencil living-object assets & stamp
 */
export function TodayFusionPrototype({
  variant,
  onChangeVariant,
  onNavigate,
  initialToast = false,
  initialTicketOpen = false,
}: {
  variant: PencilStrokeVariant
  onChangeVariant: (v: PencilStrokeVariant) => void
  onNavigate?: (page: FusionPageId) => void
  initialToast?: boolean
  initialTicketOpen?: boolean
}) {
  const [habits, setHabits] = useState<MockHabit[]>(INITIAL_MOCK_HABITS)
  const [selectedDateKey, setSelectedDateKey] = useState('2026-12-03')
  const [karmaTotal, setKarmaTotal] = useState(215)
  const [todayKarma, setTodayKarma] = useState(33)
  const [timelineExtra, setTimelineExtra] = useState<MockTimelineEntry[]>([])
  const [detailEntry, setDetailEntry] = useState<MockTimelineEntry | null>(() =>
    initialTicketOpen ? (MOCK_TIMELINE_BY_DATE['2026-12-03']?.[1] ?? null) : null,
  )
  const [expenseOpen, setExpenseOpen] = useState(false)
  const [expenseAmount, setExpenseAmount] = useState('')
  const [expenseCategory, setExpenseCategory] = useState('餐饮')
  const [expenseNote, setExpenseNote] = useState('')
  const [toast, setToast] = useState<{
    title: string
    subtitle: string
    karma?: string
    onUndo?: () => void
  } | null>(() =>
    initialToast
      ? {
          title: '已打卡 · 傍晚出门散步',
          subtitle: '柔和记下今天的一小步',
          karma: '+10 Karma',
          onUndo: () => {},
        }
      : null,
  )

  const baseEntries = MOCK_TIMELINE_BY_DATE[selectedDateKey] ?? []
  const timelineEntries =
    selectedDateKey === '2026-12-03' ? [...timelineExtra, ...baseEntries] : baseEntries

  const handleCheckIn = (habit: MockHabit) => {
    const prevHabits = habits
    const prevTotal = karmaTotal
    const prevToday = todayKarma
    const id = `fusion-ci-${Date.now()}`
    setHabits((list) =>
      list.map((item) =>
        item.id === habit.id
          ? {
              ...item,
              completedToday: true,
              todayCount: item.todayCount + 1,
              periodProgress: Math.min(item.periodTarget, item.periodProgress + 1),
            }
          : item,
      ),
    )
    setKarmaTotal((v) => v + habit.karma)
    setTodayKarma((v) => v + habit.karma)
    setTimelineExtra((list) => [
      {
        id,
        time: '09:42',
        kind: 'check-in',
        title: habit.name,
        karma: habit.karma,
        dateKey: '2026-12-03',
      },
      ...list,
    ])
    setToast({
      title: `已打卡 · ${habit.name}`,
      subtitle: '柔和记下今天的一小步',
      karma: `+${habit.karma} Karma`,
      onUndo: () => {
        setHabits(prevHabits)
        setKarmaTotal(prevTotal)
        setTodayKarma(prevToday)
        setTimelineExtra((list) => list.filter((e) => e.id !== id))
        setToast(null)
      },
    })
  }

  const navItems: Array<{ label: string; page?: FusionPageId; active: boolean; icon: JSX.Element }> = [
    { label: '今日', page: 'today', active: true, icon: <NavTodayIcon className="size-[18px]" /> },
    { label: '习惯', active: false, icon: <NavHabitsIcon className="size-[18px]" /> },
    { label: '周报', page: 'weekly', active: false, icon: <NavRecordsIcon className="size-[18px]" /> },
    { label: '收获', page: 'shop', active: false, icon: <NavShopIcon className="size-[18px]" /> },
    { label: '设置', active: false, icon: <NavSettingsIcon className="size-[18px]" /> },
  ]

  return (
    <div className="mx-auto max-w-[1220px] pb-20 lg:pb-8">
      {/* Compact inline C1/C2/C3 comparison ribbon */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-soft/75 bg-white/90 px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-primary">组合方案：A 干净留白容器 + B 自然生活场景 + {variant} 彩铅资产</span>
          <span className="hidden text-secondary sm:inline">（切换右侧按钮即时对比 C1/C2/C3 描边轻重）</span>
        </div>
        <div role="group" aria-label="切换页面内彩铅描边版本" className="inline-flex items-center gap-1 rounded-xl bg-subtle/60 p-0.5">
          {PENCIL_VARIANTS.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={variant === v.id}
              onClick={() => onChangeVariant(v.id)}
              className={`min-h-8 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                variant === v.id
                  ? 'bg-white text-accent-strong shadow-xs ring-1 ring-accent-strong/40'
                  : 'text-secondary hover:text-primary'
              }`}
            >
              {v.code} {v.id === 'C2' ? '柔边' : v.id === 'C1' ? '原描边' : '弱/无边'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        {/* A: Clean Bright Desktop Sidebar */}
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

            <nav aria-label="融合原型侧边导航" className="space-y-1">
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
              <p className="font-semibold text-primary">A + B + {variant} 融合</p>
              <p className="mt-1 leading-relaxed text-secondary">
                界面洁净明亮、克制留白；手绘柔和彩铅仅落在窗台场景、生活物件与印章上。
              </p>
            </div>
          </div>
        </aside>

        {/* Main Today Column */}
        <div className="min-w-0 space-y-5">
          {/* HERO: A's crisp bright white card + B's sunlit morning windowsill + open botanical corner accent in C2 soft colored pencil */}
          <section
            aria-label="今日晨光概览与月历"
            className="v2-hero-card v2-hero-B px-4 py-4 sm:px-6 sm:py-5"
          >
            {/* Subtle open botanical pencil sprig at top-right (never overlaps title) */}
            <svg
              aria-hidden="true"
              viewBox="0 0 120 52"
              className="pointer-events-none absolute -top-1 right-3 h-11 w-24 opacity-80"
              style={{ transform: 'scaleX(-1)' }}
            >
              <path
                d="M4 40C16 20 38 10 74 8"
                fill="none"
                stroke="#7ca676"
                strokeWidth="1.3"
                strokeLinecap="round"
                filter="url(#cp-grain-soft)"
              />
              <path d="M22 22c-6-6-4-13 2-12 4 4 3 9-2 12Z" fill="#b4df9e" />
              <path d="M38 14c-3-7 2-12 7-9 1 5-2 9-7 9Z" fill="#92cc82" />
              <path d="M54 10c2-5 8-7 11-3-3 4-7 5-11 3Z" fill="#cde8b6" />
            </svg>

            <div className="relative z-[1] flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3.5">
                <CPencilMorningScene
                  variant={variant}
                  className="hidden h-16 w-28 shrink-0 sm:block"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wider text-accent uppercase">
                    <span>Today</span>
                    <span className="text-muted">·</span>
                    <span>12 月 3 日 星期四</span>
                    <span className="rounded-full bg-subtle px-2 py-0.5 text-[10px] font-medium tracking-normal text-secondary normal-case">
                      A+B+{variant} 融合预览
                    </span>
                  </div>
                  <h1 className="mt-1 text-lg font-semibold leading-snug text-primary sm:text-xl">
                    早上好，从今天的小事开启生活节奏。
                  </h1>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-soft/80 bg-white/90 px-3.5 py-2">
                <div className="text-right">
                  <p className="text-[10px] font-bold tracking-wider text-muted uppercase">
                    Karma
                  </p>
                  <p className="text-xl font-bold leading-tight text-accent-strong tabular-nums">
                    {karmaTotal}
                  </p>
                </div>
                <div className="h-6 w-px bg-soft" aria-hidden="true" />
                <span
                  className="rounded-xl px-2.5 py-1 text-xs font-semibold text-positive tabular-nums"
                  style={{ backgroundColor: 'var(--sd-tone-positive-bg)' }}
                >
                  今日 +{todayKarma}
                </span>
              </div>
            </div>

            {/* Clean Compact Calendar */}
            <div className="relative z-[1] mt-4 border-t border-soft/75 pt-3" aria-label="习惯月历">
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-semibold text-primary">
                <span className="text-secondary">2026 年 12 月</span>
                <span className="hidden text-[11px] font-normal text-muted sm:inline">
                  实线圆＝今日 · 下划线＝本周期 · 虚线＝未来
                </span>
              </div>
              <div className="mt-1.5 grid grid-cols-7 text-center text-[11px] text-muted">
                {WEEKDAYS.map((day) => (
                  <span key={day} className="py-0.5">
                    {day}
                  </span>
                ))}
              </div>
              <div className="mt-1 grid grid-cols-7 gap-1">
                {MOCK_CALENDAR_DAYS.map((cell) => {
                  const isSelected = selectedDateKey === cell.dateKey
                  const disabled = Boolean(cell.isFuture)
                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      disabled={disabled}
                      onClick={() => setSelectedDateKey(cell.dateKey)}
                      aria-label={`${cell.dateKey}，${disabled ? '未来日期' : `完成 ${cell.completedIcons.length} 个习惯`}`}
                      aria-pressed={isSelected}
                      className={`relative flex h-9 min-w-0 flex-col items-center justify-start rounded-xl pt-1 transition-colors ${
                        disabled
                          ? 'cursor-default border border-dashed border-soft/75 opacity-55'
                          : isSelected
                            ? 'bg-accent-soft ring-2 ring-accent-strong'
                            : 'hover:bg-subtle/75'
                      }`}
                    >
                      <span
                        className={`relative text-[10px] leading-none tabular-nums ${
                          cell.isToday
                            ? 'rounded-full bg-accent-strong px-1.5 py-0.5 font-bold text-white'
                            : cell.inMonth
                              ? 'font-medium text-primary'
                              : 'text-muted'
                        }`}
                      >
                        {cell.day}
                      </span>
                      {cell.inCurrentCycle && !cell.isToday && (
                        <span
                          aria-hidden="true"
                          className="mt-0.5 h-[1.5px] w-2.5 rounded-full bg-accent/60"
                        />
                      )}
                      {!disabled && cell.completedIcons.length > 0 && (
                        <span className="mt-auto flex items-center -space-x-1 pb-0.5" aria-hidden="true">
                          {cell.completedIcons.slice(0, 2).map((iconId) => (
                            <HabitLibraryIcon key={iconId} iconId={iconId} className="size-3.5" />
                          ))}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          </section>

          {/* 2-Column Grid */}
          <div className="grid grid-cols-1 items-start gap-5 min-[1160px]:grid-cols-[minmax(0,1.45fr)_minmax(18rem,0.85fr)]">
            <div className="min-w-0 space-y-5">
              {/* A's Bright Crisp Pure-White Habit List + C2 Soft Colored-Pencil Living Objects */}
              <section aria-label="今日习惯清单" className="v2-card-bright p-4 sm:p-6">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-primary">秋日晨间与温和秩序</h2>
                    <p className="mt-0.5 text-xs text-secondary">
                      已完成 {habits.filter((h) => h.completedToday).length} / {habits.length} 项 · 点一次即可打卡
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpenseOpen(true)}
                    className="sd-btn sd-btn-soft sd-btn-compact"
                  >
                    + 记一笔
                  </button>
                </div>

                <div className="mt-3 divide-y divide-soft/75 border-t border-soft/75">
                  {habits.map((habit) => {
                    const canCheckIn = habit.allowMultiple || !habit.completedToday
                    const assetId = HABIT_ASSET_MAP[habit.id] ?? 'reading'
                    return (
                      <article
                        key={habit.id}
                        className="flex min-w-0 items-center justify-between gap-3 py-3.5 first:pt-3.5 last:pb-0"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <div className="grid size-13 shrink-0 place-items-center">
                            <CPencilObject
                              asset={assetId}
                              variant={variant}
                              size={52}
                            />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <h3 className="break-words text-sm font-semibold text-primary sm:text-[15px]">
                                {habit.name}
                              </h3>
                              <span className="text-xs font-semibold text-positive tabular-nums">
                                +{habit.karma} Karma
                              </span>
                              {habit.streakText && (
                                <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent-strong">
                                  {habit.streakText}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-xs text-secondary tabular-nums">
                              {habit.allowMultiple
                                ? `今日已记录 ${habit.todayCount} 次`
                                : habit.completedToday
                                  ? '今日已完成'
                                  : '今日待完成'}
                              <span className="mx-1.5 text-muted">·</span>
                              本周 {habit.periodProgress}/{habit.periodTarget} {habit.unit}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {habit.completedToday && (
                            <CPencilStamp
                              variant={variant}
                              size={44}
                              className="hidden sm:block"
                            />
                          )}
                          <button
                            type="button"
                            disabled={!canCheckIn}
                            onClick={() => handleCheckIn(habit)}
                            className={`sd-btn min-w-[5rem] px-3.5 text-xs sm:min-w-[6.2rem] sm:text-sm ${
                              canCheckIn ? 'sd-btn-primary' : 'sd-btn-ghost'
                            }`}
                          >
                            {habit.allowMultiple
                              ? '记一次 +1'
                              : habit.completedToday
                                ? '已完成'
                                : '打卡'}
                          </button>
                        </div>
                      </article>
                    )
                  })}
                </div>
              </section>

              {/* Quiet Supporting Visions */}
              <section aria-label="推进中的愿景" className="v2-card-quiet p-4 sm:p-5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-primary">推进中的愿景</h2>
                  <span className="text-xs text-muted">次级信息 · 柔和退让</span>
                </div>
                <div className="divide-y divide-soft/70 border-t border-soft/70">
                  {MOCK_VISIONS.map((vision) => (
                    <div
                      key={vision.id}
                      className="flex flex-wrap items-center justify-between gap-2.5 py-2.5 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="break-words text-sm font-medium text-primary">
                            {vision.title}
                          </p>
                          <span className="rounded-md bg-white/85 px-1.5 py-0.5 text-[11px] text-secondary">
                            {vision.horizon}
                          </span>
                          <span className="text-xs text-secondary tabular-nums">
                            推进 {vision.progressCount} 次
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-secondary">{vision.note}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setToast({
                            title: '已记录愿景推进',
                            subtitle: vision.title,
                            karma: '+10 Karma',
                          })
                        }
                        className="sd-btn sd-btn-ghost sd-btn-compact shrink-0"
                      >
                        记推进
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Quiet Supporting Timeline */}
            <section
              aria-label="今日时间线"
              className="v2-card-quiet p-4 sm:p-5 min-[1160px]:sticky min-[1160px]:top-[88px]"
            >
              <div className="flex items-center justify-between gap-2 border-b border-soft/75 pb-3">
                <div>
                  <p className="text-[10px] font-semibold tracking-[0.18em] text-muted uppercase">
                    Timeline
                  </p>
                  <h2 className="mt-0.5 text-base font-semibold text-primary">
                    {selectedDateKey === '2026-12-03' ? '今日时间线' : `${selectedDateKey} 记录`}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailEntry(timelineEntries[1] ?? timelineEntries[0] ?? null)}
                  className="sd-btn sd-btn-ghost sd-btn-compact"
                >
                  看票据弹窗
                </button>
              </div>

              <ol className="mt-3 divide-y divide-soft/70">
                {timelineEntries.map((entry) => {
                  const badge = KIND_STYLE[entry.kind]
                  return (
                    <li key={entry.id} className="py-2.5 first:pt-1 last:pb-0">
                      <button
                        type="button"
                        onClick={() => setDetailEntry(entry)}
                        className="flex w-full items-start gap-2.5 rounded-xl p-1.5 text-left transition-colors hover:bg-white/85"
                      >
                        <time className="w-10 shrink-0 pt-0.5 font-mono text-xs text-muted tabular-nums">
                          {entry.time}
                        </time>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="inline-block rounded-md px-1.5 py-0.5 text-[10px] font-semibold leading-none"
                                style={{ backgroundColor: badge.bg, color: badge.color }}
                              >
                                {badge.label}
                              </span>
                              <span className="text-sm font-medium text-primary">
                                {entry.title}
                              </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5 tabular-nums">
                              {entry.amount !== undefined && (
                                <span className="text-xs font-semibold text-primary">
                                  −¥{entry.amount.toFixed(2)}
                                </span>
                              )}
                              {entry.karma !== undefined && (
                                <span className="text-xs font-semibold text-positive">
                                  +{entry.karma}
                                </span>
                              )}
                            </div>
                          </div>
                          {entry.duration && (
                            <p className="mt-0.5 text-xs text-secondary">持续 {entry.duration}</p>
                          )}
                          {entry.note && (
                            <p className="mt-0.5 truncate text-xs text-secondary">{entry.note}</p>
                          )}
                        </div>
                      </button>
                    </li>
                  )
                })}
              </ol>
            </section>
          </div>
        </div>
      </div>

      {/* Mobile Bottom Nav */}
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

      {/* Non-blocking Soft Colored-Pencil Stamp Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-3 bottom-20 z-40 w-[min(22.5rem,calc(100vw-1.5rem))] lg:right-6 lg:bottom-6"
        >
          <div
            className="flex items-center gap-3 rounded-2xl border border-soft bg-white px-4 py-3 text-primary"
            style={{ boxShadow: 'var(--v2-shadow-ticket)' }}
          >
            <CPencilStamp variant={variant} size={48} className="shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2">
                <p className="text-sm font-semibold text-primary">{toast.title}</p>
                {toast.karma && (
                  <span className="text-xs font-semibold text-positive tabular-nums">
                    {toast.karma}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-secondary">{toast.subtitle}</p>
            </div>
            {toast.onUndo && (
              <button
                type="button"
                onClick={toast.onUndo}
                className="min-h-9 shrink-0 rounded-lg px-2.5 text-xs font-semibold text-accent-strong hover:bg-accent-soft"
              >
                撤销
              </button>
            )}
          </div>
        </div>
      )}

      {/* Paper Ticket Modal using C2 soft colored-pencil assets */}
      {detailEntry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="生活票据详情"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDetailEntry(null)
          }}
        >
          <div
            className="w-full max-w-[368px]"
            style={{ filter: 'drop-shadow(0 12px 24px rgba(54, 45, 38, 0.14))' }}
          >
            <section
              className={`v2-ticket-paper ${
                detailEntry.kind === 'expense'
                  ? 'v2-ticket-scallop rounded-t-[20px]'
                  : 'rounded-[20px]'
              } border border-[#e7dfd2] px-5 pt-5 ${detailEntry.kind === 'expense' ? '' : 'pb-5'} text-primary`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <CPencilObject
                    asset={detailEntry.kind === 'event' ? 'plant' : detailEntry.kind === 'check-in' ? 'reading' : 'sun'}
                    variant={variant}
                    size={40}
                  />
                  <div>
                    <span className="block text-[10px] font-bold tracking-[0.2em] text-secondary uppercase">
                      {detailEntry.kind === 'expense'
                        ? 'DAILY RECEIPT'
                        : detailEntry.kind === 'check-in'
                          ? 'HABIT STAMP'
                          : 'LITTLE MOMENT'}
                    </span>
                    <span className="text-[11px] text-muted tabular-nums">
                      {detailEntry.dateKey} · {detailEntry.time}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="关闭"
                  onClick={() => setDetailEntry(null)}
                  className="grid size-10 place-items-center rounded-full text-lg text-secondary hover:bg-subtle"
                >
                  ×
                </button>
              </div>
              <RecordTicketOrnament kind="primary" className="mt-2.5 opacity-55" />

              <div className="mt-4 flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xl font-bold leading-snug text-primary">
                    {detailEntry.amount !== undefined
                      ? `¥${detailEntry.amount.toFixed(2)} · ${detailEntry.title}`
                      : detailEntry.title}
                  </p>
                  {detailEntry.duration && (
                    <p className="mt-1.5 inline-flex rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent-strong">
                      持续 {detailEntry.duration}
                    </p>
                  )}
                  {detailEntry.note && (
                    <p className="mt-2 text-sm leading-relaxed text-secondary">
                      {detailEntry.note}
                    </p>
                  )}
                </div>
                <CPencilStamp
                  variant={variant}
                  text={detailEntry.kind === 'expense' ? '已入账' : '已完成'}
                  size={64}
                  className="shrink-0"
                />
              </div>

              <RecordTicketOrnament kind="dashed" className="mt-4 opacity-55" />
              <div className="mt-2 flex items-center justify-between text-xs text-secondary tabular-nums">
                <span>Karma Loop Journal</span>
                {detailEntry.karma !== undefined && (
                  <span className="font-semibold text-positive">+{detailEntry.karma} Karma</span>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Clean L0 Quick Expense Modal */}
      <PlaygroundModal
        title="记一笔"
        isOpen={expenseOpen}
        onClose={() => setExpenseOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const val = Number(expenseAmount)
            if (!Number.isFinite(val) || val <= 0) return
            setExpenseOpen(false)
            setExpenseAmount('')
            setExpenseNote('')
            setToast({
              title: `已记一笔 ¥${val.toFixed(2)}`,
              subtitle: `${expenseCategory} · 已保存到今日时间线`,
            })
          }}
          className="space-y-4"
        >
          <div className="flex items-center rounded-xl border border-soft bg-subtle/40 px-3.5 py-2.5 text-3xl font-semibold text-primary">
            <span aria-hidden="true" className="text-secondary">¥</span>
            <input
              type="number"
              step="0.01"
              min="0.01"
              placeholder="0.00"
              aria-label="金额"
              value={expenseAmount}
              onChange={(e) => setExpenseAmount(e.target.value)}
              className="ml-2 w-full bg-transparent text-3xl tabular-nums outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {['餐饮', '日用', '交通', '购物', '其他'].map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={expenseCategory === cat}
                onClick={() => setExpenseCategory(cat)}
                className={`min-h-11 rounded-xl border px-3.5 text-sm font-medium ${
                  expenseCategory === cat
                    ? 'border-accent-strong bg-accent-soft text-accent-strong'
                    : 'border-soft bg-white text-secondary'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <input
            type="text"
            aria-label="备注"
            value={expenseNote}
            onChange={(e) => setExpenseNote(e.target.value)}
            placeholder="备注"
            className="sd-input"
          />
          <button type="submit" className="sd-btn sd-btn-primary w-full">
            保存
          </button>
        </form>
      </PlaygroundModal>
    </div>
  )
}
