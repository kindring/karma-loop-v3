import { useState } from 'react'
import { HabitLibraryIcon } from '../../../../src/components/icons/HabitLibraryIcon'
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
import { TicketModalV2 } from './TicketModalV2'
import {
  V2EmotionalHeroCard,
  V2LivingObject,
  V2MorningVignette,
  V2StatusStamp,
} from './v2Artwork'
import { ART_DIRECTIONS, type ArtDirectionId, type V2ObjectId } from './v2Types'

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

const HABIT_OBJECT_MAP: Record<string, V2ObjectId> = {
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

export function TodayV2Prototype({
  direction,
  initialTicketOpen = false,
  initialToast = false,
}: {
  direction: ArtDirectionId
  initialTicketOpen?: boolean
  initialToast?: boolean
}) {
  const [habits, setHabits] = useState<MockHabit[]>(INITIAL_MOCK_HABITS)
  const [selectedDateKey, setSelectedDateKey] = useState('2026-12-03')
  const [karmaTotal, setKarmaTotal] = useState(215)
  const [todayKarma, setTodayKarma] = useState(33)
  const [timelineExtra, setTimelineExtra] = useState<MockTimelineEntry[]>([])
  const [detailEntry, setDetailEntry] = useState<MockTimelineEntry | null>(() =>
    initialTicketOpen ? (MOCK_TIMELINE_BY_DATE['2026-12-03']?.[0] ?? null) : null,
  )
  const [expenseOpen, setExpenseOpen] = useState(false)
  const [expenseAmount, setExpenseAmount] = useState('')
  const [expenseCategory, setExpenseCategory] = useState('餐饮')
  const [expenseNote, setExpenseNote] = useState('')
  const [expenseError, setExpenseError] = useState('')
  const [toast, setToast] = useState<{
    title: string
    subtitle: string
    karma?: string
    onUndo?: () => void
  } | null>(() =>
    initialToast
      ? {
          title: '已打卡 · 傍晚出门散步',
          subtitle: '留下一枚今日印记',
          karma: '+10 Karma',
          onUndo: () => {},
        }
      : null,
  )

  const dirMeta = ART_DIRECTIONS.find((item) => item.id === direction) ?? ART_DIRECTIONS[0]!
  const baseEntries = MOCK_TIMELINE_BY_DATE[selectedDateKey] ?? []
  const timelineEntries =
    selectedDateKey === '2026-12-03' ? [...timelineExtra, ...baseEntries] : baseEntries

  const handleCheckIn = (habit: MockHabit) => {
    const prevHabits = habits
    const prevTotal = karmaTotal
    const prevToday = todayKarma
    const id = `v2-ci-${Date.now()}`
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
      subtitle: '随时可撤销 · 不打断下一项',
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

  const submitQuickExpense = (event: React.FormEvent) => {
    event.preventDefault()
    const amount = Number(expenseAmount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setExpenseError('输入金额')
      return
    }
    const id = `v2-exp-${Date.now()}`
    setTimelineExtra((list) => [
      {
        id,
        time: '09:45',
        kind: 'expense',
        title: expenseCategory,
        category: expenseCategory,
        amount,
        note: expenseNote.trim() || undefined,
        dateKey: '2026-12-03',
      },
      ...list,
    ])
    setExpenseAmount('')
    setExpenseNote('')
    setExpenseError('')
    setExpenseOpen(false)
    setToast({
      title: `已记一笔 ¥${amount.toFixed(2)}`,
      subtitle: `${expenseCategory} · 点时间线可看票据`,
      onUndo: () => {
        setTimelineExtra((list) => list.filter((item) => item.id !== id))
        setToast(null)
      },
    })
  }

  const navItems = [
    { label: '今日', active: true, icon: <NavTodayIcon className="size-[18px]" /> },
    { label: '习惯', active: false, icon: <NavHabitsIcon className="size-[18px]" /> },
    { label: '记录', active: false, icon: <NavRecordsIcon className="size-[18px]" /> },
    { label: '收获', active: false, icon: <NavShopIcon className="size-[18px]" /> },
    { label: '设置', active: false, icon: <NavSettingsIcon className="size-[18px]" /> },
  ]

  return (
    <div className="mx-auto max-w-[1220px] pb-20 lg:pb-8">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        {/* Clean Bright Desktop Sidebar (zero paper grain, clear calm chrome) */}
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

            <nav aria-label="今日原型侧边导航" className="space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  aria-current={item.active ? 'page' : undefined}
                  className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${
                    item.active
                      ? 'bg-accent-soft text-accent-strong'
                      : 'text-secondary hover:bg-subtle/70 hover:text-primary'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>

            <div className="mt-6 rounded-2xl bg-subtle/60 p-3.5 text-xs">
              <p className="font-semibold text-primary">
                {dirMeta.code} · {dirMeta.name}
              </p>
              <p className="mt-1 leading-relaxed text-secondary">{dirMeta.tagline}</p>
            </div>
          </div>
        </aside>

        {/* Main Today Column */}
        <div className="min-w-0 space-y-5">
          {/* VISUAL FOCAL POINT #1: Emotional Greeting Hero Card (Only card with hand-drawn frame) */}
          <V2EmotionalHeroCard
            direction={direction}
            aria-label="今日晨光概览与月历"
            className="px-4 py-4 sm:px-6 sm:py-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3.5">
                <V2MorningVignette
                  direction={direction}
                  className="hidden h-16 w-28 shrink-0 sm:block"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wider text-accent uppercase">
                    <span>Today</span>
                    <span className="text-muted">·</span>
                    <span>12 月 3 日 星期四</span>
                    <span className="rounded-full bg-subtle px-2 py-0.5 text-[10px] font-medium tracking-normal text-secondary normal-case">
                      {dirMeta.code} {dirMeta.name}
                    </span>
                  </div>
                  <h1 className="mt-1 text-lg font-semibold leading-snug text-primary sm:text-xl">
                    早上好，从今天的小事开启生活节奏。
                  </h1>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-soft/80 bg-subtle/55 px-3.5 py-2">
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

            {/* Clean Bright Compact Calendar */}
            <div className="mt-4 border-t border-soft/75 pt-3" aria-label="习惯月历">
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
          </V2EmotionalHeroCard>

          {/* 2-Column Today Grid: Bright White Habits | Quiet Supporting Timeline */}
          <div className="grid grid-cols-1 items-start gap-5 min-[1160px]:grid-cols-[minmax(0,1.45fr)_minmax(18rem,0.85fr)]">
            <div className="min-w-0 space-y-5">
              {/* VISUAL FOCAL POINT #2: Bright Pure-White Habit Card -> Living-Object Stickers Pop! */}
              <section
                aria-label="今日习惯清单"
                className="v2-card-bright p-4 sm:p-6"
              >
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
                    const objectId = HABIT_OBJECT_MAP[habit.id] ?? 'reading'
                    return (
                      <article
                        key={habit.id}
                        className="flex min-w-0 items-center justify-between gap-3 py-3.5 first:pt-3.5 last:pb-0"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          {/* Expressive 52×52 Living-Object Illustration (clearly distinct from small UI chrome icons!) */}
                          <div className="grid size-13 shrink-0 place-items-center">
                            <V2LivingObject
                              object={objectId}
                              direction={direction}
                              className="size-13"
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
                            <V2StatusStamp
                              direction={direction}
                              className="hidden size-11 sm:block"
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

              {/* QUIET SUPPORTING CARD: Active Visions (visually calmer than Hero & Habits) */}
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
                          <span className="rounded-md bg-white/80 px-1.5 py-0.5 text-[11px] text-secondary">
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

            {/* QUIET SUPPORTING COLUMN: Today Timeline (Clean surface; click to open Paper Ticket!) */}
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
                {selectedDateKey !== '2026-12-03' ? (
                  <button
                    type="button"
                    onClick={() => setSelectedDateKey('2026-12-03')}
                    className="sd-btn sd-btn-soft sd-btn-compact"
                  >
                    回今日
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDetailEntry(timelineEntries[0] ?? null)}
                    className="sd-btn sd-btn-ghost sd-btn-compact"
                  >
                    看票据弹窗
                  </button>
                )}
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

              <p className="mt-3 border-t border-soft/70 pt-2.5 text-[11px] text-muted">
                纸张质感仅出现在点击记录后弹出的生活票据中，今日列表保持明亮轻盈。
              </p>
            </section>
          </div>
        </div>
      </div>

      {/* Clean Bright Mobile Bottom Nav */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-soft bg-white px-2 py-1.5 lg:hidden">
        <div className="grid grid-cols-5 gap-1">
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium ${
                item.active ? 'bg-accent-soft text-accent-strong' : 'text-secondary'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Non-blocking V2 Stamp Feedback Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="sd-toast-animate fixed right-3 bottom-20 z-40 w-[min(22.5rem,calc(100vw-1.5rem))] lg:right-6 lg:bottom-6"
        >
          <div
            className="flex items-center gap-3 rounded-2xl border border-soft bg-white px-4 py-3 text-primary"
            style={{ boxShadow: 'var(--v2-shadow-ticket)' }}
          >
            <V2StatusStamp direction={direction} className="size-12 shrink-0" />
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

      {/* Upgraded L2 Paper Ticket Modal */}
      <TicketModalV2
        entry={detailEntry}
        direction={direction}
        onClose={() => setDetailEntry(null)}
      />

      {/* Clean L0 Quick Expense Modal */}
      <PlaygroundModal
        title="记一笔"
        isOpen={expenseOpen}
        onClose={() => setExpenseOpen(false)}
      >
        <form onSubmit={submitQuickExpense} className="space-y-4">
          <div className="flex items-center rounded-xl border border-soft bg-subtle/40 px-3.5 py-2.5 text-3xl font-semibold text-primary">
            <span aria-hidden="true" className="text-secondary">¥</span>
            <input
              type="number"
              step="0.01"
              min="0.01"
              placeholder="0.00"
              aria-label="金额"
              value={expenseAmount}
              onChange={(e) => {
                setExpenseAmount(e.target.value)
                setExpenseError('')
              }}
              className="ml-2 w-full bg-transparent text-3xl tabular-nums outline-none"
            />
          </div>
          {expenseError && (
            <p role="alert" className="text-xs font-medium text-negative">
              {expenseError}
            </p>
          )}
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
