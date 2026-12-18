import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CalendarIcon, HabitCheckIcon, SparklesIcon } from '../../components/icons'
import { HabitLibraryIcon } from '../../components/icons/HabitLibraryIcon'
import {
  C2BotanicalSprig,
  C2LifeObject,
  C2Stamp,
  C2WeeklyHorizonScene,
} from '../../components/soft-doodle/C2ArtAssets'
import { RecordTicketOrnament } from '../records/components/RecordTicketOrnament'
import { getLocalDateKey } from '../../lib/date'
import {
  buildLifeMonthlyReport,
  buildLifeWeeklyReport,
  isoWeekLabel,
  resolveLifeReportMonth,
  resolveLifeReportWeek,
} from '../../lib/lifeWeeklyReport'
import { formatReportForPrompt } from '../../lib/reportPrompt'
import { resolveRecordDetailSelection, type RecordDetailSelection } from '../../lib/recordDetail'
import { usePrototypeStore } from '../../stores/usePrototypeStore'
import { RecordDetailDialog, type RecordDetailTarget } from '../records/components/RecordDetailDialog'
import { ReportPromptModal } from './ReportPromptModal'

const weekday = ['一', '二', '三', '四', '五', '六', '日']
const colors = ['#638d79', '#97b39b', '#d2bd93', '#93aeb4', '#b9c6aa', '#b49fbb', '#cfaa9b']
const chartColor = (index: number) => colors[index] ?? `hsl(${(145 + index * 137.5) % 360} 27% 61%)`
const money = (cents: number) => `¥${(cents / 100).toFixed(2)}`
const signed = (value: number) => value === 0 ? '0' : value > 0 ? `+${value}` : String(value)
const duration = (minutes: number) => minutes >= 60
  ? `${Math.floor(minutes / 60)} 小时${minutes % 60 ? ` ${minutes % 60} 分钟` : ''}`
  : `${minutes} 分钟`
const localDate = (key: string) => {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1)
}
const displayDate = (key: string) => `${localDate(key).getMonth() + 1} 月 ${localDate(key).getDate()} 日`
const displayRange = (start: string, end: string) => {
  const first = localDate(start)
  const last = localDate(end)
  if (first.getFullYear() !== last.getFullYear())
    return `${first.getFullYear()} 年 ${displayDate(start)} — ${last.getFullYear()} 年 ${displayDate(end)}`
  return first.getMonth() === last.getMonth()
    ? `${displayDate(start)} — ${last.getDate()} 日`
    : `${displayDate(start)} — ${displayDate(end)}`
}
const shiftWeek = (start: string, weeks: number) => {
  const value = localDate(start)
  value.setDate(value.getDate() + weeks * 7)
  return getLocalDateKey(value)
}
const shiftMonth = (monthKey: string, delta: number) => {
  const [year, month] = monthKey.split('-').map(Number)
  const shifted = new Date(year ?? 0, (month ?? 1) - 1 + delta, 1)
  return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, '0')}`
}

function Chapter({ number, eyebrow, title, children }: {
  number: number; eyebrow: string; title: string; children: React.ReactNode
}) {
  return <section className="space-y-3 sm:space-y-4">
    <div className="space-y-0.5 sm:space-y-1">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">{String(number).padStart(2, '0')} / {eyebrow}</p>
      <h2 className="sd-editorial-heading text-lg font-semibold tracking-tight text-primary sm:text-2xl">{title}</h2>
    </div>
    {children}
  </section>
}

function ReflectionEditor({ periodKey, mode, initial, onSave }: {
  periodKey: string; mode: 'week' | 'month'; initial: string; onSave: (key: string, value: string) => void
}) {
  const [value, setValue] = useState(initial)
  const [saved, setSaved] = useState(false)
  return <div className="sd-journal-paper px-4 py-5 pt-6 sm:px-7 sm:py-7">
    <span aria-hidden="true" className="sd-washi-tape" />
    <textarea value={value} onChange={(event) => { setValue(event.target.value); setSaved(false) }} placeholder={mode === 'week' ? '有什么想记住的，或者想对下周的自己说的话……' : '有什么想记住的，或者想对下个月的自己说的话……'} rows={4} className="w-full resize-y border-0 border-b border-soft bg-transparent px-0 py-2 text-base leading-8 text-primary outline-none placeholder:text-secondary focus:border-accent" />
    <div className="mt-3 flex items-center justify-end gap-3">{saved && <span className="text-xs text-secondary" role="status">已保存</span>}<button type="button" onClick={() => { onSave(periodKey, value); setSaved(true) }} className="rounded-full bg-accent-strong px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent">{mode === 'week' ? '保存周记' : '保存月记'}</button></div>
  </div>
}

export function LifeWeeklyReportPage() {
  const [params, setParams] = useSearchParams()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const refresh = () => setNow(new Date())
    const timer = window.setInterval(refresh, 60_000)
    window.addEventListener('focus', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [])
  const habitPlans = usePrototypeStore((state) => state.habitPlans)
  const independentHabits = usePrototypeStore((state) => state.independentHabits)
  const checkIns = usePrototypeStore((state) => state.checkIns)
  const timedActivities = usePrototypeStore((state) => state.timedActivities)
  const transactions = usePrototypeStore((state) => state.transactions)
  const eventRecords = usePrototypeStore((state) => state.eventRecords)
  const karmaEntries = usePrototypeStore((state) => state.karmaEntries)
  const tags = usePrototypeStore((state) => state.tags)
  const weeklyReflections = usePrototypeStore((state) => state.weeklyReflections)
  const saveWeeklyReflection = usePrototypeStore((state) => state.saveWeeklyReflection)
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
  const [detailTarget, setDetailTarget] = useState<RecordDetailTarget | null>(null)
  const [promptModalOpen, setPromptModalOpen] = useState(false)

  const mode: 'week' | 'month' = params.get('mode') === 'month' ? 'month' : 'week'
  const weekStart = resolveLifeReportWeek(params.get('week'), now)
  const currentWeekStart = resolveLifeReportWeek(null, now)
  const monthKey = resolveLifeReportMonth(params.get('month'), now)
  const currentMonthKey = resolveLifeReportMonth(null, now)
  const today = getLocalDateKey(now)
  const isCurrentPeriod = mode === 'month' ? monthKey === currentMonthKey : weekStart === currentWeekStart

  const report = useMemo(() => {
    const facts = {
      habitPlans, independentHabits, checkIns, timedActivities, transactions, eventRecords, karmaEntries, tags,
    }
    return mode === 'month'
      ? buildLifeMonthlyReport(facts, monthKey, now)
      : buildLifeWeeklyReport(facts, weekStart, now)
  }, [habitPlans, independentHabits, checkIns, timedActivities, transactions, eventRecords, karmaEntries, tags, mode, weekStart, monthKey, now])

  const weekLabel = isoWeekLabel(weekStart)
  const [monthYear, monthNum] = monthKey.split('-').map(Number)
  const periodTitle = mode === 'month'
    ? `${monthYear} 年 ${monthNum} 月`
    : `${weekLabel.year} 年 · 第 ${weekLabel.week} 周`
  const periodWord = mode === 'month' ? '这一月' : '这一周'
  const reflectionKey = mode === 'month' ? monthKey : weekStart
  const savedReflection = weeklyReflections[reflectionKey] ?? ''

  const reportMarkdown = useMemo(() => formatReportForPrompt(report, {
    mode,
    periodTitle,
    isCurrentPeriod,
    reflection: savedReflection,
  }), [report, mode, periodTitle, isCurrentPeriod, savedReflection])

  const switchMode = (nextMode: 'week' | 'month') => {
    setSelectedCategory(null)
    if (nextMode === 'month') setParams({ mode: 'month', month: monthKey })
    else setParams({ mode: 'week', week: weekStart })
  }
  const goToWeek = (week: string) => {
    setSelectedCategory(null)
    setParams({ mode: 'week', week: resolveLifeReportWeek(week, now) })
  }
  const goToMonth = (month: string) => {
    setSelectedCategory(null)
    setParams({ mode: 'month', month: resolveLifeReportMonth(month, now) })
  }

  const maxRecords = Math.max(1, ...report.days.map((day) => day.records))
  const hasLifeFacts = report.recordCount > 0 || report.timedMinutes > 0 || report.karma.earned !== 0 || report.karma.spent !== 0
  const showKarma = report.karma.earned !== 0 || report.karma.spent !== 0
  const sections = [
    ...(hasLifeFacts ? ['footprint'] : []),
    ...(report.checkInCount ? ['habits'] : []),
    ...(report.timedMinutes ? ['time'] : []),
    ...(report.expenseCents > 0 ? ['expense'] : []),
    ...(showKarma ? ['karma'] : []),
    ...(report.themes.length ? ['themes'] : []),
    ...(report.moments.length ? ['moments'] : []),
    'reflection',
  ]
  const chapter = (id: string) => sections.indexOf(id) + 1
  const busiest = report.days.reduce<(typeof report.days)[number] | null>((best, day) =>
    !best || day.records > best.records ? day : best, null)
  const timeTotalMs = report.activityComposition.reduce((sum, item) => sum + item.milliseconds, 0)
  const ringCategories = report.categories.filter((item) => item.cents > 0)
  let ringPosition = 0
  const ringStops = ringCategories.map((item, index) => {
    const next = ringPosition + item.cents / report.expenseCents * 100
    const stop = `${chartColor(index)} ${ringPosition}% ${next}%`
    ringPosition = next
    return stop
  })
  const ringBackground = `conic-gradient(${ringStops.join(', ')})`
  const openDetail = (selection: RecordDetailSelection, trigger: HTMLElement) =>
    setDetailTarget({ ...resolveRecordDetailSelection(selection, timedActivities), trigger })

  return <article className="mx-auto max-w-[800px] space-y-6 pb-4 text-primary sm:space-y-9 sm:px-2 lg:space-y-10 lg:px-7 lg:pb-12">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Link to="/records" className="inline-flex text-sm font-medium text-accent hover:underline">← 返回记录</Link>
      <button
        type="button"
        onClick={() => setPromptModalOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3.5 py-1.5 text-xs font-semibold text-accent-strong transition-colors hover:bg-subtle sm:text-sm"
      >
        <SparklesIcon className="size-3.5 shrink-0" />
        复制提示词
      </button>
    </div>

    <header className="sd-hero-sunlit overflow-hidden px-4 py-4 sm:px-7 sm:py-6">
      <C2BotanicalSprig />
      <div className="relative z-[1] flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <p className="hidden text-xs font-semibold tracking-[0.14em] text-accent sm:block">KARMA LOOP</p>
          <div role="group" aria-label="报告周期" className="inline-flex rounded-full bg-subtle p-0.5 text-xs">
            <button
              type="button"
              aria-pressed={mode === 'week'}
              onClick={() => switchMode('week')}
              className={`rounded-full px-2.5 py-1 font-medium transition-colors ${mode === 'week' ? 'bg-card text-accent-strong shadow-xs' : 'text-secondary hover:text-primary'}`}
            >
              周报
            </button>
            <button
              type="button"
              aria-pressed={mode === 'month'}
              onClick={() => switchMode('month')}
              className={`rounded-full px-2.5 py-1 font-medium transition-colors ${mode === 'month' ? 'bg-card text-accent-strong shadow-xs' : 'text-secondary hover:text-primary'}`}
            >
              月报
            </button>
          </div>
        </div>
        {mode === 'week' ? (
          <nav aria-label="选择周次" className="flex shrink-0 items-center gap-1">
            <button type="button" aria-label="上一周" onClick={() => goToWeek(shiftWeek(weekStart, -1))} className="grid size-8 place-items-center rounded-full text-lg text-accent hover:bg-subtle">‹</button>
            <label className="relative grid size-8 place-items-center rounded-full text-accent hover:bg-subtle focus-within:outline-2 focus-within:outline-accent" title="选择历史周">
              <CalendarIcon className="size-4" aria-hidden="true" />
              <input aria-label="选择历史周" type="date" value={weekStart} max={today} onChange={(event) => { if (event.target.value) goToWeek(event.target.value) }} className="absolute inset-0 size-full cursor-pointer opacity-0" />
            </label>
            <button type="button" aria-label="下一周" disabled={weekStart >= currentWeekStart} onClick={() => goToWeek(shiftWeek(weekStart, 1))} className="grid size-8 place-items-center rounded-full text-lg text-accent hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-30">›</button>
          </nav>
        ) : (
          <nav aria-label="选择月份" className="flex shrink-0 items-center gap-1">
            <button type="button" aria-label="上一月" onClick={() => goToMonth(shiftMonth(monthKey, -1))} className="grid size-8 place-items-center rounded-full text-lg text-accent hover:bg-subtle">‹</button>
            <label className="relative grid size-8 place-items-center rounded-full text-accent hover:bg-subtle focus-within:outline-2 focus-within:outline-accent" title="选择历史月">
              <CalendarIcon className="size-4" aria-hidden="true" />
              <input aria-label="选择历史月" type="month" value={monthKey} max={currentMonthKey} onChange={(event) => { if (event.target.value) goToMonth(event.target.value) }} className="absolute inset-0 size-full cursor-pointer opacity-0" />
            </label>
            <button type="button" aria-label="下一月" disabled={monthKey >= currentMonthKey} onClick={() => goToMonth(shiftMonth(monthKey, 1))} className="grid size-8 place-items-center rounded-full text-lg text-accent hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-30">›</button>
          </nav>
        )}
      </div>
      <p className="relative z-[1] mt-2 text-xs text-secondary sm:text-sm">{periodTitle}</p>
      <h1 className="sd-editorial-heading relative z-[1] mt-0.5 text-[1.65rem] font-semibold leading-tight tracking-tight sm:mt-1 sm:text-[2.35rem]">{periodWord}的生活</h1>
      <p className="relative z-[1] mt-1 text-xs text-secondary sm:mt-2 sm:text-sm">{displayRange(report.start, report.end)}{isCurrentPeriod ? ' · 截至今日' : ''}</p>
      <div className="relative z-[1] mt-3.5 flex items-end justify-between gap-2 sm:mt-5 sm:gap-3">
        <div className="min-w-0">
          <strong className="block text-4xl font-semibold leading-none text-accent-strong tabular-nums sm:text-6xl">{report.recordCount} <span className="text-lg sm:text-xl">条</span></strong>
          <span className="mt-1.5 block text-xs text-secondary sm:mt-2 sm:text-sm">生活记录 · 分布在 {report.activeDays} 天</span>
        </div>
        <C2WeeklyHorizonScene className="h-16 w-28 shrink-0 sm:h-28 sm:w-52" />
      </div>
      <RecordTicketOrnament kind="dashed" className="relative z-[1] mt-3.5 opacity-55 sm:mt-5" />
      <div className="relative z-[1] mt-3 grid grid-cols-3 gap-2 text-center sm:mt-4 sm:gap-3 sm:text-left">
        <div className="min-w-0"><strong className="block text-[15px] font-semibold leading-snug tabular-nums sm:text-xl">{report.checkInCount} 次</strong><span className="text-[11px] text-secondary sm:text-xs">习惯打卡</span></div>
        <div className="min-w-0"><strong className="block text-[15px] font-semibold leading-snug tabular-nums sm:text-xl">{duration(report.timedMinutes)}</strong><span className="text-[11px] text-secondary sm:text-xs">已记录活动</span></div>
        <div className="min-w-0"><strong className="block text-[15px] font-semibold leading-snug text-positive tabular-nums sm:text-xl">{signed(report.karma.earned)}</strong><span className="text-[11px] text-secondary sm:text-xs">Karma 获得</span></div>
      </div>
    </header>

    {!hasLifeFacts && <p className="py-4 text-center text-sm text-secondary">{periodWord}还没有生活记录。</p>}

    {hasLifeFacts && <Chapter number={chapter('footprint')} eyebrow="日常轨迹" title="日子留下的痕迹">
      <div className="sd-card-bright p-4 sm:p-6">
        {mode === 'week' ? (
          <>
            <div className="grid grid-cols-7 gap-1.5 sm:gap-2" aria-label="每日记录分布">{report.days.map((day, index) => {
              const future = isCurrentPeriod && day.date > today
              const isPeak = !future && day.records > 0 && day.records === maxRecords
              return <div key={day.date} className="min-w-0 text-center text-xs text-secondary">
                <span className="flex h-6 items-center justify-center gap-0.5 tabular-nums">
                  {isPeak && <C2LifeObject asset="sun" size={16} />}
                  <span className={isPeak ? 'font-bold text-accent-strong' : ''}>{future ? '—' : day.records}</span>
                </span>
                <div className={`mt-1 flex h-20 items-end overflow-hidden rounded-t-xl p-1 sm:h-24 ${future ? 'border border-dashed border-soft bg-subtle/25' : 'bg-subtle/60'}`}>
                  {!future && day.records > 0 && <div className="w-full rounded-t-lg" style={{ height: `${day.records / maxRecords * 100}%`, backgroundColor: isPeak ? 'var(--color-accent-strong)' : 'var(--color-accent)', opacity: isPeak ? 0.92 : 0.62 }} />}
                </div>
                <span className="mt-1.5 block font-medium">{weekday[index]}</span>
              </div>
            })}</div>
            {busiest && busiest.records > 0 && <p className="mt-4 text-sm text-secondary">周{weekday[report.days.indexOf(busiest)]}留下了 <strong className="text-primary">{busiest.records} 条</strong>记录。</p>}
          </>
        ) : (
          <>
            <div
              className="grid items-end gap-[2px] sm:gap-1"
              style={{ gridTemplateColumns: `repeat(${report.days.length}, minmax(0, 1fr))` }}
              aria-label="每日记录分布"
            >
              {report.days.map((day) => {
                const future = isCurrentPeriod && day.date > today
                return (
                  <div
                    key={day.date}
                    title={`${displayDate(day.date)}：${future ? '未到' : `${day.records} 条`}`}
                    className={`flex h-24 items-end overflow-hidden rounded-t-sm ${future ? 'bg-subtle/30' : 'bg-subtle/70'}`}
                  >
                    {!future && day.records > 0 ? (
                      <div
                        className="w-full rounded-t-sm bg-accent"
                        style={{
                          height: `${day.records / maxRecords * 100}%`,
                          opacity: day.records === maxRecords ? 0.9 : 0.6,
                        }}
                      />
                    ) : null}
                  </div>
                )
              })}
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] text-secondary">
              <span>1 日</span>
              <span>10 日</span>
              <span>20 日</span>
              <span>{report.days.length} 日</span>
            </div>
            {busiest && busiest.records > 0 && <p className="mt-3 text-sm text-secondary">{displayDate(busiest.date)}留下了 {busiest.records} 条记录。</p>}
          </>
        )}
      </div>
    </Chapter>}

    {report.checkInCount > 0 && <Chapter number={chapter('habits')} eyebrow="日积月累" title="那些重复的小事">
      <div className="sd-card-bright p-4 sm:p-6">
        {mode === 'week' ? (
          <>
            <div className="hidden grid-cols-[minmax(120px,1.4fr)_repeat(7,minmax(0,1fr))] gap-1.5 text-center text-xs text-secondary sm:grid"><span className="text-left">习惯</span>{weekday.map((day) => <span key={day}>{day}</span>)}</div>
            <ul className="divide-y divide-soft sm:mt-2">{report.habits.map((habit) => <li key={habit.id} className="py-3.5 first:pt-0 last:pb-0">
              {/* Mobile (< 640px): full-width habit header + spacious 7-day strip, preventing mid-word Chinese splits */}
              <div className="sm:hidden">
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-subtle/75">
                      {habit.hasDefinition ? <HabitLibraryIcon iconId={habit.iconId} className="size-6" /> : <HabitCheckIcon className="size-4 text-accent-strong" />}
                    </span>
                    <h3 className="min-w-0 break-words text-sm font-medium leading-snug text-primary" title={habit.name}>{habit.name}</h3>
                  </div>
                  <span className="shrink-0 text-xs font-medium text-secondary tabular-nums">{habit.count} 次 · {habit.activeDays} 天</span>
                </div>
                <div className="mt-2.5 grid grid-cols-7 gap-1">
                  {habit.dailyCounts.map((count, index) => {
                    const future = isCurrentPeriod && report.days[index]!.date > today
                    return <div key={report.days[index]!.date} className="flex flex-col items-center gap-1">
                      <span className="text-[10px] leading-none text-muted">{weekday[index]}</span>
                      <span className={`grid h-7 w-full place-items-center rounded-md text-xs tabular-nums ${future ? 'border border-soft/60 text-secondary' : count ? 'bg-accent-soft font-semibold text-accent-strong' : 'bg-subtle/70 text-secondary'}`}>{future ? '—' : count}</span>
                    </div>
                  })}
                </div>
                {habit.timedMinutes ? <p className="mt-2 text-xs text-secondary">已记录 {duration(habit.timedMinutes)}</p> : null}
              </div>

              {/* Tablet / Desktop (>= 640px): preserve classic 8-column matrix */}
              <div className="hidden sm:block">
                <div className="grid grid-cols-[minmax(120px,1.4fr)_repeat(7,minmax(0,1fr))] items-stretch gap-1.5">
                  <div className="flex min-w-0 items-center gap-2"><span className="grid size-8 shrink-0 place-items-center rounded-md bg-subtle/80">{habit.hasDefinition ? <HabitLibraryIcon iconId={habit.iconId} className="size-6" /> : <HabitCheckIcon className="size-4 text-accent-strong" />}</span><h3 className="min-w-0 break-words text-sm font-medium leading-tight" title={habit.name}>{habit.name}</h3></div>
                  {habit.dailyCounts.map((count, index) => {
                    const future = isCurrentPeriod && report.days[index]!.date > today
                    return <span key={report.days[index]!.date} className={`grid min-h-10 place-items-center rounded-md text-xs tabular-nums ${future ? 'border border-soft/60 text-secondary' : count ? 'bg-accent-soft font-medium text-accent-strong' : 'bg-subtle/70 text-secondary'}`}>{future ? '—' : count}</span>
                  })}
                </div>
                <p className="mt-2 text-xs text-secondary">{habit.count} 次 · {habit.activeDays} 天{habit.timedMinutes ? ` · 已记录 ${habit.timedMinutes} 分钟` : ''}</p>
              </div>

              {habit.goal && <div className="mt-2"><div className="flex justify-between gap-2 text-xs text-secondary"><span>按当前周目标{habit.goal.progress >= habit.goal.target ? ' · 已达成' : ''}</span><span className="shrink-0 tabular-nums">{habit.goal.progress} / {habit.goal.target} {habit.goal.unit}</span></div><div className="mt-1 h-1.5 overflow-hidden rounded-full bg-subtle"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, habit.goal.progress / habit.goal.target * 100)}%` }} /></div></div>}
            </li>)}</ul>
          </>
        ) : (
          <ul className="divide-y divide-soft">{report.habits.map((habit) => <li key={habit.id} className="py-3 first:pt-0 last:pb-0">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2"><span className="grid size-7 shrink-0 place-items-center rounded-md bg-subtle/80 sm:size-8">{habit.hasDefinition ? <HabitLibraryIcon iconId={habit.iconId} className="size-6" /> : <HabitCheckIcon className="size-4 text-accent-strong" />}</span><h3 className="min-w-0 break-words text-sm font-medium leading-tight" title={habit.name}>{habit.name}</h3></div>
              <span className="shrink-0 text-xs font-medium text-secondary tabular-nums">{habit.count} 次 · {habit.activeDays} 天</span>
            </div>
            {habit.timedMinutes ? <p className="mt-1.5 text-xs text-secondary">已记录 {duration(habit.timedMinutes)}</p> : null}
            {habit.goal && <div className="mt-2"><div className="flex justify-between gap-2 text-xs text-secondary"><span>按当前月目标{habit.goal.progress >= habit.goal.target ? ' · 已达成' : ''}</span><span className="shrink-0 tabular-nums">{habit.goal.progress} / {habit.goal.target} {habit.goal.unit}</span></div><div className="mt-1 h-1.5 overflow-hidden rounded-full bg-subtle"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, habit.goal.progress / habit.goal.target * 100)}%` }} /></div></div>}
          </li>)}</ul>
        )}
        <p className="mt-4 border-t border-soft pt-3 text-sm text-secondary">{periodWord}记录了 {report.checkInCount} 次习惯打卡。</p>
      </div>
    </Chapter>}

    {report.timedMinutes > 0 && <Chapter number={chapter('time')} eyebrow="时间去向" title="时间流向了哪里">
      <div className="sd-card-bright space-y-4 p-4 sm:p-6"><div><strong className="text-3xl font-semibold text-accent-strong">{duration(report.timedMinutes)}</strong><p className="mt-1 text-sm text-secondary">{mode === 'week' ? '本周' : '本月'}已记录的活动时长，仅代表记录过的时间。</p></div>
        <div className="flex h-9 overflow-hidden rounded-lg bg-subtle" aria-label="活动时长组成">{report.activityComposition.map((item, index) => <div key={item.title} className="flex min-w-0 items-center justify-center overflow-hidden border-r-2 border-card/80 px-1 text-center text-xs text-primary last:border-r-0" title={`${item.title} · ${item.minutes} 分钟`} style={{ width: `${item.milliseconds / timeTotalMs * 100}%`, backgroundColor: chartColor(index) }}>{item.milliseconds / timeTotalMs >= 0.14 && <span className="truncate">{item.title}</span>}</div>)}</div>
        <ul className="space-y-2">{report.activityComposition.map((item, index) => <li key={item.title} className="flex justify-between gap-3 text-sm"><span className="flex min-w-0 items-center gap-2"><span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: chartColor(index) }} /><span className="break-all">{item.title}</span></span><span className="shrink-0 text-secondary">{item.minutes} 分钟</span></li>)}</ul>
      </div>
    </Chapter>}

    {report.expenseCents > 0 && <Chapter number={chapter('expense')} eyebrow="生活开销" title="为生活支付的每一笔">
      <div className="sd-card-bright p-4 sm:p-6">
        <strong className="text-3xl font-semibold text-accent-strong tabular-nums">{money(report.expenseCents)}</strong><p className="mt-1 text-sm text-secondary">{ringCategories[0] && ringCategories[0].cents * 2 > report.expenseCents ? `超过一半的消费来自${ringCategories[0].category}分类。` : `${periodWord}记录了 ${report.expenseCount} 笔消费。`}</p>
        <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-7">
          <div role="img" aria-label={ringCategories.map((item) => `${item.category} ${item.percent}%`).join('，')} className="relative mx-auto size-44 shrink-0 rounded-full sm:mx-0 sm:size-48" style={{ background: ringBackground }}><div className="absolute inset-[22%] grid place-items-center rounded-full bg-card text-center text-xs text-secondary"><span>共记录<br /><strong className="text-xl text-primary">{report.expenseCount} 笔</strong></span></div></div>
          <ul className="min-w-0 flex-1 space-y-1.5">{ringCategories.map((item, index) => <li key={item.category}>
            <button type="button" aria-expanded={selectedCategory === item.category} onClick={() => setSelectedCategory(selectedCategory === item.category ? null : item.category)} className="flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-sm hover:bg-subtle/70"><span className="flex min-w-0 items-center gap-2"><span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: chartColor(index) }} /><span className="break-all">{item.category}</span></span><span className="shrink-0 text-secondary tabular-nums">{money(item.cents)} · {item.percent}%</span></button>
            {selectedCategory === item.category && <ul className="sd-ticket-paper mt-1 ml-4 space-y-1 rounded-xl border border-[#e7dfd2] px-3 py-2">{(report.categoryRecords[item.category] ?? []).map((record) => <li key={record.id}><button type="button" onClick={(event) => openDetail({ kind: 'expense', id: record.id }, event.currentTarget)} className="flex w-full justify-between gap-2 py-1 text-left text-xs text-secondary hover:text-accent"><span>{displayDate(getLocalDateKey(record.occurredAt))} · 查看记录</span><span className="tabular-nums">{money(record.cents)}</span></button></li>)}</ul>}
          </li>)}</ul>
        </div>
      </div>
    </Chapter>}

    {showKarma && <Chapter number={chapter('karma')} eyebrow="Karma 收获" title={`${periodWord}的积累`}><div className="sd-hero-sunlit px-4 py-4 sm:px-6 sm:py-5"><div className="flex items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><C2LifeObject asset="seed-growth" size={50} className="shrink-0" /><div className="min-w-0"><strong className="block text-xl font-semibold text-accent-strong tabular-nums sm:text-2xl">{signed(report.karma.net)} Karma</strong><p className="text-xs text-secondary sm:text-sm">获得 {report.karma.earned} · 消耗 {report.karma.spent}</p></div></div><C2Stamp text="悄悄长大" size={60} className="shrink-0" /></div>{report.karma.redemptions.length > 0 && <ul className="mt-3 border-t border-soft/75 pt-2.5 text-sm text-secondary">{report.karma.redemptions.map((item) => <li key={item.id} className="flex justify-between gap-3 py-1"><span className="min-w-0 break-words">{item.label}</span><span className="shrink-0 tabular-nums">-{item.points}</span></li>)}</ul>}</div></Chapter>}

    {report.themes.length > 0 && <Chapter number={chapter('themes')} eyebrow="生活主题" title={`${periodWord}的关键词`}><div className="sd-card-bright flex flex-wrap items-end gap-x-6 gap-y-4 p-5 sm:p-6">{report.themes.map((theme) => <span key={theme.id} className="max-w-full"><span className={`block break-all font-medium leading-tight ${theme.count >= 5 ? 'text-xl' : theme.count >= 2 ? 'text-[17px]' : 'text-sm'}`} style={{ color: theme.color }}>{theme.name}</span><span className="mt-1 block text-xs text-secondary">{theme.count} 条记录</span></span>)}</div></Chapter>}

    {report.moments.length > 0 && <Chapter number={chapter('moments')} eyebrow="生活片段" title="留下来的几句话"><div className="sd-card-quiet p-5 sm:p-6"><ol className="ml-1 border-l border-soft">{report.moments.map((moment) => <li key={`${moment.kind}:${moment.id}`} className="relative pb-5 pl-5 last:pb-0 before:absolute before:-left-[5px] before:top-3 before:size-[9px] before:rounded-full before:border-2 before:border-accent before:bg-card"><button type="button" onClick={(event) => openDetail({ kind: moment.kind, id: moment.id }, event.currentTarget)} className="w-full py-1 text-left hover:text-accent"><span className="block text-xs text-secondary">{displayDate(getLocalDateKey(moment.occurredAt))} · {moment.source}</span><strong className="mt-1 block break-all text-sm font-semibold leading-relaxed">{moment.title}</strong>{moment.note && <span className="mt-1 block whitespace-pre-wrap break-all text-sm leading-relaxed text-secondary">{moment.note}</span>}</button></li>)}</ol></div></Chapter>}

    <Chapter number={chapter('reflection')} eyebrow="留给自己" title={`${periodWord}，有什么想记住的？`}><ReflectionEditor key={`${mode}:${reflectionKey}`} periodKey={reflectionKey} mode={mode} initial={savedReflection} onSave={saveWeeklyReflection} /></Chapter>
    {detailTarget && <RecordDetailDialog target={detailTarget} onClose={() => setDetailTarget(null)} />}
    {promptModalOpen && <ReportPromptModal mode={mode} periodTitle={periodTitle} reportMarkdown={reportMarkdown} onClose={() => setPromptModalOpen(false)} />}
  </article>
}
