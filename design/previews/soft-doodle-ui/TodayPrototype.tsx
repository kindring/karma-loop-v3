import { useState } from 'react'
import { HabitLibraryIcon } from '../../../src/components/icons/HabitLibraryIcon'
import { RecordTicketOrnament } from '../../../src/features/records/components/RecordTicketOrnament'
import {
  LivingMetaphorIcon,
  NavHabitsIcon,
  NavRecordsIcon,
  NavSettingsIcon,
  NavShopIcon,
  NavTodayIcon,
  SproutMascot,
} from './assets'
import {
  INITIAL_MOCK_HABITS,
  MOCK_CALENDAR_DAYS,
  MOCK_TIMELINE_BY_DATE,
  MOCK_VISIONS,
  type MockHabit,
  type MockTimelineEntry,
} from './mockData'
import {
  DoodleSurface,
  PlaygroundModal,
  StampBadge,
  type FeedbackNotice,
} from './primitives'
import type { PlaygroundView, StyleConfig } from './types'

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

const KIND_STYLE: Record<MockTimelineEntry['kind'], { label: string; bg: string; color: string }> = {
  'check-in': { label: '打卡', bg: 'var(--sd-tone-positive-bg)', color: 'var(--color-positive)' },
  expense: { label: '消费', bg: 'var(--sd-tone-negative-bg)', color: 'var(--color-negative)' },
  event: { label: '事件', bg: 'var(--sd-tone-info-bg)', color: 'var(--color-accent-strong)' },
  wish: { label: '愿望', bg: 'var(--color-accent-soft)', color: 'var(--color-accent-strong)' },
}

export function TodayPrototype({
  config,
  onNotify,
  onNavigateView,
}: {
  config: StyleConfig
  onNotify: (notice: Omit<FeedbackNotice, 'id'>) => void
  onNavigateView: (view: PlaygroundView) => void
}) {
  const [habits, setHabits] = useState<MockHabit[]>(INITIAL_MOCK_HABITS)
  const [selectedDateKey, setSelectedDateKey] = useState('2026-12-03')
  const [karmaTotal, setKarmaTotal] = useState(215)
  const [todayKarma, setTodayKarma] = useState(33)
  const [timelineExtra, setTimelineExtra] = useState<MockTimelineEntry[]>([])
  const [detailEntry, setDetailEntry] = useState<MockTimelineEntry | null>(null)
  const [expenseOpen, setExpenseOpen] = useState(false)
  const [expenseAmount, setExpenseAmount] = useState('')
  const [expenseCategory, setExpenseCategory] = useState('餐饮')
  const [expenseNote, setExpenseNote] = useState('')
  const [expenseError, setExpenseError] = useState('')

  const baseEntries = MOCK_TIMELINE_BY_DATE[selectedDateKey] ?? []
  const timelineEntries =
    selectedDateKey === '2026-12-03' ? [...timelineExtra, ...baseEntries] : baseEntries

  const handleCheckIn = (habit: MockHabit) => {
    const prevHabits = habits
    const prevTotal = karmaTotal
    const prevToday = todayKarma
    const newEntryId = `mock-ci-${Date.now()}`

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
        id: newEntryId,
        time: '09:42',
        kind: 'check-in',
        title: habit.name,
        karma: habit.karma,
        dateKey: '2026-12-03',
      },
      ...list,
    ])

    onNotify({
      title: `已打卡 · ${habit.name}`,
      subtitle: '小节奏稳稳记下了（示例交互）',
      karmaDelta: `+${habit.karma} Karma`,
      undoLabel: '撤销',
      onUndo: () => {
        setHabits(prevHabits)
        setKarmaTotal(prevTotal)
        setTodayKarma(prevToday)
        setTimelineExtra((list) => list.filter((entry) => entry.id !== newEntryId))
      },
    })
  }

  const submitQuickExpense = (event: React.FormEvent) => {
    event.preventDefault()
    const value = Number(expenseAmount)
    if (!Number.isFinite(value) || value <= 0) {
      setExpenseError('请输入合法金额')
      return
    }
    const id = `mock-exp-${Date.now()}`
    setTimelineExtra((list) => [
      {
        id,
        time: '09:45',
        kind: 'expense',
        title: expenseCategory,
        category: expenseCategory,
        amount: value,
        note: expenseNote.trim() || undefined,
        dateKey: '2026-12-03',
      },
      ...list,
    ])
    setExpenseAmount('')
    setExpenseNote('')
    setExpenseError('')
    setExpenseOpen(false)
    onNotify({
      title: `已记一笔 ¥${value.toFixed(2)}`,
      subtitle: `${expenseCategory} · 随时可在时间线编辑或撤销`,
      undoLabel: '撤销',
      onUndo: () => setTimelineExtra((list) => list.filter((item) => item.id !== id)),
    })
  }

  const navItems: ReadonlyArray<{
    label: string
    active?: boolean
    icon: React.ReactNode
    onClick: () => void
  }> = [
    { label: '今日', active: true, icon: <NavTodayIcon className="size-[18px]" />, onClick: () => onNavigateView('today') },
    { label: '习惯', icon: <NavHabitsIcon className="size-[18px]" />, onClick: () => onNavigateView('lab') },
    { label: '周报', icon: <NavRecordsIcon className="size-[18px]" />, onClick: () => onNavigateView('weekly') },
    { label: '收获', icon: <NavShopIcon className="size-[18px]" />, onClick: () => onNavigateView('shop') },
    { label: '设置', icon: <NavSettingsIcon className="size-[18px]" />, onClick: () => onNavigateView('lab') },
  ]

  return (
    <div className="mx-auto max-w-[1220px] pb-20 lg:pb-8">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[224px_minmax(0,1fr)]">
        {/* Desktop Sidebar Prototype (L1 warm calm) */}
        <aside className="hidden lg:block">
          <div className="sticky top-[88px] rounded-[var(--sd-radius-card)] border border-soft bg-card p-4" style={{ boxShadow: 'var(--sd-shadow-surface)' }}>
            <div className="mb-6 flex items-center gap-2.5 px-2">
              <SproutMascot mood="calm" className="size-9 shrink-0 text-accent-strong" />
              <div>
                <p className="text-[11px] font-semibold tracking-[0.18em] text-accent uppercase">
                  Personal Rhythm
                </p>
                <p className="text-base font-semibold text-primary">Karma Loop</p>
              </div>
            </div>
            <nav aria-label="原型侧边导航" className="space-y-1.5">
              {navItems.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.onClick}
                  aria-current={item.active ? 'page' : undefined}
                  className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${
                    item.active
                      ? 'bg-accent-soft text-accent-strong'
                      : 'text-secondary hover:bg-subtle hover:text-primary'
                  }`}
                >
                  <span className="grid size-7 place-items-center rounded-lg bg-card/70">
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
            <div className="mt-6 rounded-xl bg-subtle/80 p-3 text-xs text-secondary">
              <p className="font-semibold text-primary">L1 温暖功能层</p>
              <p className="mt-1 leading-relaxed">
                高频打卡保持一步完成，仅在头部与选定卡片点缀手绘笔触。
              </p>
            </div>
          </div>
        </aside>

        {/* Main Today Content */}
        <div className="min-w-0 space-y-5">
          {/* Today Summary + Compact Habit Calendar */}
          <DoodleSurface
            stroke={config.stroke}
            paper={config.paper}
            seed={0}
            className="p-4 sm:p-6"
            aria-label="今日概览与月历"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wider text-accent uppercase">
                  <span>Today</span>
                  <span className="text-muted">·</span>
                  <span>12 月 3 日 星期四</span>
                  <span className="rounded-full bg-subtle px-2 py-0.5 text-[10px] font-medium tracking-normal text-secondary normal-case">
                    示例数据
                  </span>
                </div>
                <h1 className="mt-1.5 text-lg font-semibold leading-snug text-primary sm:text-xl">
                  早上好，从今天的小事开启生活节奏。
                </h1>
              </div>

              <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-soft bg-subtle/80 px-3.5 py-2">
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

            {/* Compact Habit Calendar (contextual height 34px, distinguishes states via shape + icon + border, not color alone) */}
            <div className="mt-4 border-t border-soft pt-3" aria-label="习惯月历（紧凑两周示例）">
              <div className="flex items-center justify-between text-xs font-semibold text-primary">
                <span className="text-secondary">2026 年 12 月</span>
                <span className="text-[11px] font-normal text-secondary">
                  实线圆＝今日 · 下划线＝本周期 · 虚线＝未来
                </span>
              </div>
              <div className="mt-2 grid grid-cols-7 text-center text-[11px] text-muted">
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
                      className={`relative flex h-9 min-w-0 flex-col items-center justify-start rounded-lg pt-1 transition-colors ${
                        disabled
                          ? 'cursor-default border border-dashed border-soft/75 opacity-55'
                          : isSelected
                            ? 'bg-accent-soft ring-2 ring-accent-strong'
                            : 'hover:bg-subtle'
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
          </DoodleSurface>

          {/* 2-Column Today Grid: Habits + Visions | Today Timeline */}
          <div className="grid grid-cols-1 items-start gap-5 min-[1160px]:grid-cols-[minmax(0,1.45fr)_minmax(18rem,0.85fr)]">
            <div className="min-w-0 space-y-5">
              {/* Habit Plan Card */}
              <DoodleSurface
                stroke={config.stroke === 'standard' ? 'standard' : config.stroke}
                paper={config.paper === 'grain' ? 'grain' : 'clean'}
                seed={1}
                className="p-4 sm:p-6"
                aria-label="今日习惯计划"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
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
                    + 记一笔 (L0 弹窗)
                  </button>
                </div>

                <div className="mt-3 divide-y divide-soft border-t border-soft">
                  {habits.map((habit) => {
                    const canCheckIn = habit.allowMultiple || !habit.completedToday
                    return (
                      <article
                        key={habit.id}
                        className="flex min-w-0 items-center justify-between gap-3 py-3.5 first:pt-3.5 last:pb-0"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="grid size-11 shrink-0 place-items-center text-primary">
                            <LivingMetaphorIcon
                              metaphor={habit.metaphor}
                              mode={config.icon}
                              className="size-11"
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
                                <span className="rounded-md bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent-strong">
                                  {habit.streakText}
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-secondary">
                              <span>
                                {habit.allowMultiple
                                  ? `今日已记录 ${habit.todayCount} 次`
                                  : habit.completedToday
                                    ? '今日已完成'
                                    : '今日待完成'}
                              </span>
                              <span className="text-muted">·</span>
                              <span className="tabular-nums">
                                本周 {habit.periodProgress}/{habit.periodTarget} {habit.unit}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {habit.completedToday && config.feedback === 'stamp' && (
                            <StampBadge kind="round-complete" className="hidden size-10 sm:block" />
                          )}
                          <button
                            type="button"
                            disabled={!canCheckIn}
                            onClick={() => handleCheckIn(habit)}
                            className={`sd-btn min-w-[5.2rem] px-3.5 text-xs sm:min-w-[6.5rem] sm:text-sm ${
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
              </DoodleSurface>

              {/* Active Visions Card (Calm L1 container) */}
              <DoodleSurface
                stroke="standard"
                paper="clean"
                className="p-4 sm:p-5"
                aria-label="推进中的愿景"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-primary">推进中的愿景</h2>
                  <span className="text-xs text-secondary">同步展示 · 不打扰主清单</span>
                </div>
                <div className="divide-y divide-soft border-t border-soft">
                  {MOCK_VISIONS.map((vision) => (
                    <div
                      key={vision.id}
                      className="flex flex-wrap items-center justify-between gap-2.5 py-3 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="break-words text-sm font-medium text-primary">
                            {vision.title}
                          </p>
                          <span className="rounded-md bg-subtle px-1.5 py-0.5 text-[11px] text-secondary">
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
                          onNotify({
                            title: `已记录愿景推进`,
                            subtitle: vision.title,
                            karmaDelta: '+10 Karma',
                          })
                        }
                        className="sd-btn sd-btn-soft sd-btn-compact shrink-0"
                      >
                        记推进
                      </button>
                    </div>
                  ))}
                </div>
              </DoodleSurface>
            </div>

            {/* Right Column: Today Timeline (Click any entry to inspect L2 Paper Ticket) */}
            <DoodleSurface
              stroke="standard"
              paper={config.paper === 'grain' ? 'grain' : 'clean'}
              className="p-4 sm:p-5 min-[1160px]:sticky min-[1160px]:top-[88px]"
              aria-label="今日时间线"
            >
              <div className="flex items-center justify-between gap-2 border-b border-soft pb-3">
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">
                    Timeline
                  </p>
                  <h2 className="mt-0.5 text-base font-semibold text-primary">
                    {selectedDateKey === '2026-12-03' ? '今日时间线' : `${selectedDateKey} 记录`}
                  </h2>
                </div>
                {selectedDateKey !== '2026-12-03' && (
                  <button
                    type="button"
                    onClick={() => setSelectedDateKey('2026-12-03')}
                    className="sd-btn sd-btn-soft sd-btn-compact"
                  >
                    回今日
                  </button>
                )}
              </div>

              {timelineEntries.length === 0 ? (
                <div className="mt-4 flex flex-col items-center rounded-2xl bg-subtle/60 px-4 py-6 text-center">
                  <SproutMascot mood="rest" className="size-12 text-accent-strong" />
                  <p className="mt-2 text-sm text-secondary">这一天还没有留下记录。</p>
                </div>
              ) : (
                <ol className="mt-3 divide-y divide-soft">
                  {timelineEntries.map((entry) => {
                    const badge = KIND_STYLE[entry.kind]
                    return (
                      <li key={entry.id} className="py-2.5 first:pt-1 last:pb-0">
                        <button
                          type="button"
                          onClick={() => setDetailEntry(entry)}
                          className="flex w-full items-start gap-2.5 rounded-xl p-1.5 text-left transition-colors hover:bg-subtle/70"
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
              )}
              <p className="mt-3 border-t border-soft pt-2.5 text-[11px] text-muted">
                点击任意一条记录，可预览 L2 手账票据详情样式。
              </p>
            </DoodleSurface>
          </div>
        </div>
      </div>

      {/* Mobile Bottom Nav Preview + Floating Action Button */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-soft bg-card px-2 py-1.5 lg:hidden">
        <div className="grid grid-cols-5 gap-1">
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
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

      {/* L0 Quick Expense Modal Preview (clean, minimal, zero decoration noise) */}
      <PlaygroundModal
        title="记一笔（L0 纯功能表单预览）"
        isOpen={expenseOpen}
        onClose={() => setExpenseOpen(false)}
      >
        <form onSubmit={submitQuickExpense} className="space-y-4">
          <div className="flex items-center rounded-xl border border-soft bg-subtle/45 px-3.5 py-2.5 text-3xl font-semibold text-primary">
            <span aria-hidden="true" className="text-secondary">¥</span>
            <input
              type="number"
              step="0.01"
              min="0.01"
              placeholder="0.00"
              aria-label="金额"
              value={expenseAmount}
              onChange={(event) => {
                setExpenseAmount(event.target.value)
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
          <div>
            <p className="mb-2 text-xs font-semibold text-secondary">分类</p>
            <div className="flex flex-wrap gap-2">
              {['餐饮', '日用', '交通', '购物', '其他'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={expenseCategory === cat}
                  onClick={() => setExpenseCategory(cat)}
                  className={`min-h-11 rounded-xl border px-3.5 text-sm font-medium transition-colors ${
                    expenseCategory === cat
                      ? 'border-accent-strong bg-accent-soft text-accent-strong'
                      : 'border-soft bg-card text-secondary hover:bg-subtle'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
          <label className="block">
            <span className="text-xs font-semibold text-secondary">备注</span>
            <input
              type="text"
              value={expenseNote}
              onChange={(event) => setExpenseNote(event.target.value)}
              placeholder="写一句随手记下的细节"
              className="sd-input mt-1.5"
            />
          </label>
          <button type="submit" className="sd-btn sd-btn-primary w-full">
            保存
          </button>
        </form>
      </PlaygroundModal>

      {/* L2 Record Detail Paper Ticket Modal */}
      {detailEntry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="记录票据详情"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDetailEntry(null)
          }}
        >
          <div className="w-full max-w-[360px]" style={{ filter: 'drop-shadow(0 12px 22px rgba(37, 48, 42, 0.16))' }}>
            <section
              className={`${config.paper === 'grid' ? 'sd-paper-grid' : 'sd-paper-grain'} ${
                detailEntry.kind === 'expense' ? 'sd-receipt-edge rounded-t-2xl' : 'rounded-2xl'
              } border border-soft p-5 text-primary`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <LivingMetaphorIcon
                    metaphor={detailEntry.kind === 'expense' ? 'ticket' : detailEntry.kind === 'check-in' ? 'stamp' : 'plant'}
                    mode={config.icon}
                    className="size-8"
                  />
                  <span className="text-[11px] font-bold tracking-[0.18em] text-secondary uppercase">
                    {detailEntry.kind === 'expense'
                      ? 'DAILY RECEIPT'
                      : detailEntry.kind === 'check-in'
                        ? 'HABIT STAMP'
                        : 'LITTLE MOMENT'}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="关闭"
                  onClick={() => setDetailEntry(null)}
                  className="grid size-10 place-items-center rounded-full text-secondary hover:bg-accent-soft"
                >
                  ×
                </button>
              </div>
              <RecordTicketOrnament kind="primary" className="mt-1 opacity-60" />

              <div className="mt-4 flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-2xl font-bold tracking-tight text-accent-strong tabular-nums">
                    {detailEntry.amount !== undefined
                      ? `¥${detailEntry.amount.toFixed(2)}`
                      : detailEntry.title}
                  </p>
                  {detailEntry.amount !== undefined && (
                    <p className="mt-1 text-sm font-medium text-primary">{detailEntry.title}</p>
                  )}
                  {detailEntry.note && (
                    <p className="mt-2.5 text-sm leading-relaxed text-secondary">
                      {detailEntry.note}
                    </p>
                  )}
                </div>
                {detailEntry.kind === 'check-in' && (
                  <StampBadge kind="round-complete" animated className="size-16 shrink-0" />
                )}
              </div>

              {detailEntry.tags && detailEntry.tags.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {detailEntry.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent-strong"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              <RecordTicketOrnament kind="dashed" className="mt-4 opacity-60" />
              <div className="mt-2 flex items-center justify-between text-xs text-secondary tabular-nums">
                <span>
                  {detailEntry.dateKey} {detailEntry.time}
                </span>
                {detailEntry.karma ? (
                  <span className="font-semibold text-positive">+{detailEntry.karma} Karma</span>
                ) : (
                  <span>No. 1203-1218</span>
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  )
}
