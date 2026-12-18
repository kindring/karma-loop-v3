import { useState } from 'react'
import { RecordTicketOrnament } from '../../../../src/features/records/components/RecordTicketOrnament'
import { MOCK_WEEKLY_REPORT } from '../mockData'
import { C2LifeObject, C2WeeklyHorizonScene } from './c2ExtendedArtwork'
import { CPencilObject, CPencilStamp } from './cPencilArtwork'
import { FusionShell, type FusionPageId } from './FusionShell'
import type { PencilAssetId } from './v2Types'

const money = (cents: number) => `¥${(cents / 100).toFixed(2)}`

const WEEKLY_HABIT_ASSETS: Record<string, PencilAssetId> = {
  'wr-1': 'reading',
  'wr-2': 'water',
  'wr-3': 'walk',
}

const SAMPLE_EXPENSE_SLIPS: Record<string, { time: string; title: string; amount: string; note: string }> = {
  餐饮: {
    time: '12-03 · 12:18',
    title: '餐饮／午餐',
    amount: '¥26.50',
    note: '街角热乎乎的番茄蛋面，加了一颗荷包蛋',
  },
  日用: {
    time: '12-02 · 18:10',
    title: '日用／鲜花与花土',
    amount: '¥32.00',
    note: '一把洋甘菊配一袋透气的迷迭香营养土',
  },
  交通: {
    time: '12-01 · 08:40',
    title: '交通／地铁',
    amount: '¥14.00',
    note: '往返通勤',
  },
  书与文具: {
    time: '11-30 · 20:15',
    title: '书与文具／方格本',
    amount: '¥24.00',
    note: '米白淡格手账替芯，写字不透墨',
  },
}

function ChapterHeading({
  index,
  eyebrow,
  title,
}: {
  index: number
  eyebrow: string
  title: string
}) {
  return (
    <div className="space-y-1">
      <p className="text-[11px] font-semibold tracking-[0.18em] text-accent uppercase">
        {String(index).padStart(2, '0')} / {eyebrow}
      </p>
      <h2 className="sd-editorial-heading text-xl font-semibold text-primary sm:text-2xl">
        {title}
      </h2>
    </div>
  )
}

/**
 * L2 Weekly Report Prototype in confirmed A + B + C2「柔边彩铅」direction:
 * - Clean pure-white containers for charts, habit matrix, and expense stats (A)
 * - Sunlit rolling horizon landscape & natural journal rhythm (B)
 * - Soft hue-matched colored-pencil illustrations, 32px habit objects, stamps & authentic grid-paper reflection (C2)
 */
export function WeeklyFusionPrototype({
  onNavigate,
}: {
  onNavigate?: (page: FusionPageId) => void
}) {
  const report = MOCK_WEEKLY_REPORT
  const [weekIndex, setWeekIndex] = useState(49)
  const [reflection, setReflection] = useState(report.defaultReflection)
  const [savedNotice, setSavedNotice] = useState(false)
  const [activeCategory, setActiveCategory] = useState<string | null>('餐饮')
  const [toast, setToast] = useState<{ title: string; subtitle: string } | null>(null)

  const maxRecords = Math.max(...report.days.map((d) => d.records), 1)
  let offset = 0
  const ringStops = report.categories.map((item) => {
    const start = offset
    offset += item.percent
    return `${item.color} ${start}% ${offset}%`
  })
  const ringStyle = `conic-gradient(${ringStops.join(', ')})`

  return (
    <FusionShell
      activePage="weekly"
      onNavigate={onNavigate}
      sidebarNote="L2 周报手账层：数据区保持干净纯白；封面远山、里程碑萌芽与最后一页格纹周记纸承载柔和叙事。"
    >
      <article className="mx-auto max-w-[820px] space-y-7 text-primary sm:space-y-8">
        {/* L2 Sunlit Journal Cover */}
        <section
          aria-label="周报封面"
          className="v2-hero-card v2-hero-B overflow-hidden px-5 py-5 sm:px-8 sm:py-7"
        >
          {/* Delicate open C2 botanical corner accent */}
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

          <div className="relative z-[1] flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold tracking-[0.18em] text-accent uppercase">
                KARMA LOOP · WEEKLY JOURNAL
              </span>
              <span className="rounded-full bg-subtle px-2.5 py-0.5 text-[11px] font-medium text-secondary">
                L2 手账层 · 柔边彩铅
              </span>
            </div>

            <div className="flex items-center gap-1 rounded-full border border-soft/80 bg-white/85 px-1 py-0.5">
              <button
                type="button"
                aria-label="上一周"
                onClick={() => {
                  setWeekIndex((w) => Math.max(46, w - 1))
                  setToast({ title: `已切换至第 ${Math.max(46, weekIndex - 1)} 周`, subtitle: '原型预览保留示例数据' })
                }}
                className="grid size-8 place-items-center rounded-full text-base text-accent hover:bg-subtle"
              >
                ‹
              </button>
              <span className="px-2 text-xs font-semibold text-primary tabular-nums">
                第 {weekIndex} 周
              </span>
              <button
                type="button"
                aria-label="下一周"
                disabled={weekIndex >= 49}
                onClick={() => setWeekIndex((w) => Math.min(49, w + 1))}
                className="grid size-8 place-items-center rounded-full text-base text-accent hover:bg-subtle disabled:opacity-35"
              >
                ›
              </button>
            </div>
          </div>

          <div className="relative z-[1] mt-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs text-secondary">{report.periodTitle}</p>
              <h1 className="sd-editorial-heading mt-1 text-3xl font-semibold tracking-tight text-primary sm:text-[34px]">
                这一周的生活
              </h1>
              <p className="mt-1 text-sm text-secondary">{report.rangeText}</p>
              <div className="mt-5 flex items-baseline gap-2.5">
                <strong className="text-5xl font-semibold leading-none text-accent-strong tabular-nums sm:text-[54px]">
                  {report.recordCount}
                </strong>
                <div>
                  <span className="block text-sm font-semibold text-primary">条真实记录</span>
                  <span className="text-xs text-secondary">安静分布在 {report.activeDays} 天里</span>
                </div>
              </div>
            </div>

            <C2WeeklyHorizonScene className="h-28 w-52 shrink-0 self-end sm:h-32 sm:w-60" />
          </div>

          <RecordTicketOrnament kind="dashed" className="relative z-[1] mt-5 opacity-55" />

          <div className="relative z-[1] mt-4 grid grid-cols-3 gap-3 text-center sm:text-left">
            <div>
              <strong className="block text-lg font-semibold text-primary tabular-nums sm:text-xl">
                {report.checkInCount} 次
              </strong>
              <span className="text-xs text-secondary">习惯打卡</span>
            </div>
            <div>
              <strong className="block text-lg font-semibold text-primary tabular-nums sm:text-xl">
                4 小时 20 分
              </strong>
              <span className="text-xs text-secondary">已记录活动</span>
            </div>
            <div>
              <strong className="block text-lg font-semibold text-positive tabular-nums sm:text-xl">
                +{report.karmaEarned}
              </strong>
              <span className="text-xs text-secondary">Karma 获得</span>
            </div>
          </div>
        </section>

        {/* Chapter 01: Clean Bright 7-Day Footprint */}
        <section className="space-y-3.5">
          <ChapterHeading index={1} eyebrow="日常轨迹" title="日子留下的痕迹" />
          <div className="v2-card-bright p-4 sm:p-6">
            <div className="grid grid-cols-7 gap-2 sm:gap-3" aria-label="每日记录分布">
              {report.days.map((day) => {
                const heightPct = day.future ? 0 : Math.round((day.records / maxRecords) * 100)
                const isPeak = !day.future && day.records === maxRecords
                return (
                  <div key={day.date} className="min-w-0 text-center text-xs">
                    <div className="flex h-6 items-center justify-center gap-0.5 font-medium text-secondary tabular-nums">
                      {isPeak && <CPencilObject asset="sun" variant="C2" size={20} />}
                      <span className={isPeak ? 'font-bold text-accent-strong' : ''}>
                        {day.future ? '—' : day.records}
                      </span>
                    </div>
                    <div
                      className={`mt-1 flex h-24 items-end overflow-hidden rounded-t-xl p-1 ${
                        day.future
                          ? 'border border-dashed border-soft bg-subtle/25'
                          : 'bg-subtle/60'
                      }`}
                    >
                      {!day.future && day.records > 0 && (
                        <div
                          className="w-full rounded-t-lg transition-all"
                          style={{
                            height: `${heightPct}%`,
                            backgroundColor: isPeak ? 'var(--color-accent-strong)' : 'var(--color-accent)',
                            opacity: isPeak ? 0.92 : 0.62,
                          }}
                        />
                      )}
                    </div>
                    <span className="mt-1.5 block font-medium text-secondary">{day.label}</span>
                  </div>
                )
              })}
            </div>
            <p className="mt-4 text-sm text-secondary">
              周三留下了 <strong className="text-primary">9 条</strong> 生活记录，是本周最丰盈的一天。
            </p>
          </div>
        </section>

        {/* Chapter 02: Clean Bright Habit Matrix with 32px C2 Living Objects */}
        <section className="space-y-3.5">
          <ChapterHeading index={2} eyebrow="日积月累" title="那些重复的小事" />
          <div className="v2-card-bright p-4 sm:p-6">
            <div className="grid grid-cols-[minmax(96px,1.4fr)_repeat(7,minmax(0,1fr))] gap-1.5 text-center text-xs text-muted">
              <span className="text-left font-medium">习惯</span>
              {report.days.map((day) => (
                <span key={day.date}>{day.label}</span>
              ))}
            </div>

            <ul className="mt-3 divide-y divide-soft/75 border-t border-soft/75">
              {report.habits.map((habit) => {
                const pct = Math.min(100, Math.round((habit.count / habit.target) * 100))
                const assetId = WEEKLY_HABIT_ASSETS[habit.id] ?? 'reading'
                return (
                  <li key={habit.id} className="py-3.5 last:pb-0">
                    <div className="grid grid-cols-[minmax(96px,1.4fr)_repeat(7,minmax(0,1fr))] items-center gap-1.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <CPencilObject
                          asset={assetId}
                          variant="C2"
                          size={32}
                          className="shrink-0"
                        />
                        <span className="truncate text-xs font-semibold text-primary sm:text-sm">
                          {habit.name}
                        </span>
                      </div>
                      {habit.daily.map((count, i) => {
                        const future = count < 0
                        return (
                          <span
                            key={i}
                            className={`grid h-9 place-items-center rounded-xl text-xs font-medium tabular-nums ${
                              future
                                ? 'border border-dashed border-soft/80 text-muted'
                                : count > 0
                                  ? 'bg-accent-soft font-semibold text-accent-strong'
                                  : 'bg-subtle/55 text-muted'
                            }`}
                          >
                            {future ? '·' : count > 0 ? `${count}` : '0'}
                          </span>
                        )
                      })}
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-secondary">
                      <span>
                        本周 {habit.count} / {habit.target} 次
                        {habit.timedMinutes > 0 ? ` · 专注 ${habit.timedMinutes} 分钟` : ''}
                      </span>
                      <span className="font-semibold text-accent-strong tabular-nums">{pct}%</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-subtle">
                      <div
                        className="h-full rounded-full bg-accent transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        </section>

        {/* Chapter 03: Clean Bright Expenses + Paper Slip Preview on Expand */}
        <section className="space-y-3.5">
          <ChapterHeading index={3} eyebrow="生活开销" title="为生活支付的每一笔" />
          <div className="v2-card-bright p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <strong className="text-3xl font-semibold text-accent-strong tabular-nums">
                {money(report.expenseTotalCents)}
              </strong>
              <span className="text-xs text-secondary">
                共 {report.expenseCount} 笔消费 · 点击分类展开小票示例
              </span>
            </div>

            <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">
              <div
                role="img"
                aria-label="餐饮 57%，日用 22%，交通 11%，书与文具 10%"
                className="relative size-44 shrink-0 rounded-full"
                style={{ background: ringStyle }}
              >
                <div className="absolute inset-[23%] grid place-items-center rounded-full bg-white text-center text-xs text-secondary">
                  <span>
                    共记录
                    <br />
                    <strong className="text-lg text-primary">{report.expenseCount} 笔</strong>
                  </span>
                </div>
              </div>

              <ul className="w-full min-w-0 flex-1 space-y-1.5">
                {report.categories.map((cat) => {
                  const isOpen = activeCategory === cat.category
                  const slip = SAMPLE_EXPENSE_SLIPS[cat.category]
                  return (
                    <li key={cat.category}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setActiveCategory((curr) => (curr === cat.category ? null : cat.category))}
                        className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-sm transition-colors ${
                          isOpen ? 'bg-subtle/75' : 'hover:bg-subtle/50'
                        }`}
                      >
                        <span className="flex items-center gap-2 font-medium text-primary">
                          <span
                            aria-hidden="true"
                            className="size-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: cat.color }}
                          />
                          {cat.category}
                        </span>
                        <span className="text-secondary tabular-nums">
                          {money(cat.cents)} · {cat.percent}%
                        </span>
                      </button>

                      {isOpen && slip && (
                        <div className="v2-ticket-paper mt-1.5 ml-3 rounded-xl border border-[#e7dfd2] px-3.5 py-2.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-primary">{slip.title}</span>
                            <span className="font-semibold text-primary tabular-nums">{slip.amount}</span>
                          </div>
                          <p className="mt-1 text-secondary">{slip.note}</p>
                          <p className="mt-1 font-mono text-[10px] text-muted">{slip.time}</p>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          </div>
        </section>

        {/* Chapter 04: Milestone Card with C2 Seed Growth + C2 Soft Stamp */}
        <section className="space-y-3.5">
          <ChapterHeading index={4} eyebrow="本周小里程碑" title="悄悄长大的积累" />
          <div className="v2-hero-card v2-hero-B p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <C2LifeObject asset="seed-growth" size={64} className="shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-accent">Karma 净增长</p>
                  <p className="text-2xl font-bold text-accent-strong tabular-nums">
                    +{report.karmaNet} Karma
                  </p>
                  <p className="mt-0.5 text-xs text-secondary">
                    本周获得 {report.karmaEarned} · 兑换愿望消耗 {report.karmaSpent}
                  </p>
                </div>
              </div>
              <CPencilStamp variant="C2" text="悄悄长大" size={74} className="shrink-0" />
            </div>

            <div className="mt-4 flex flex-wrap gap-2 border-t border-soft/75 pt-3.5">
              {report.themes.map((theme) => (
                <span
                  key={theme.name}
                  className="inline-flex items-center gap-1.5 rounded-full border border-soft/80 bg-white/90 px-3 py-1 text-xs font-medium"
                  style={{ color: theme.color }}
                >
                  <span>#{theme.name}</span>
                  <span className="text-muted tabular-nums">{theme.count}</span>
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Chapter 05: Quiet Editorial Moments */}
        <section className="space-y-3.5">
          <ChapterHeading index={5} eyebrow="生活片段" title="留下来的几句话" />
          <div className="v2-card-quiet p-5 sm:p-6">
            <ol className="ml-2 border-l border-soft pl-5">
              {report.moments.map((moment) => (
                <li
                  key={moment.id}
                  className="relative pb-5 last:pb-0 before:absolute before:-left-[25px] before:top-2 before:size-2.5 before:rounded-full before:border-2 before:border-accent before:bg-white"
                >
                  <p className="text-xs text-muted">
                    {moment.date} · {moment.source}
                  </p>
                  <h3 className="mt-1 text-sm font-semibold text-primary">{moment.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-secondary">{moment.note}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Chapter 06: True Paper Metaphor — Grid Journal Reflection Sheet */}
        <section className="space-y-3.5">
          <ChapterHeading index={6} eyebrow="留给自己" title="这一周，有什么想记住的？" />
          <div className="v2-journal-paper p-5 pt-7 sm:p-7">
            <span aria-hidden="true" className="v2-washi-tape" />
            <div className="mb-2 flex items-center justify-between gap-2 text-[11px] text-muted">
              <span className="font-mono tracking-wider uppercase">WEEKLY NOTE · 2026 W{weekIndex}</span>
              <span>手账纸面仅用于书写回顾</span>
            </div>
            <textarea
              rows={4}
              aria-label="本周反思"
              value={reflection}
              onChange={(event) => {
                setReflection(event.target.value)
                setSavedNotice(false)
              }}
              placeholder="写下想记住的小事，或对下周自己说的一句话……"
              className="w-full resize-y border-0 border-b border-soft/80 bg-transparent px-0 py-1 text-base leading-8 text-primary outline-none placeholder:text-muted focus:border-accent-strong"
            />
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-secondary" role="status">
                {savedNotice ? '已收进本周手账（原型演示）' : '安静留白，不催促填写'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setSavedNotice(true)
                  setToast({
                    title: '周记已保存',
                    subtitle: '安静留作这一周的注脚',
                  })
                }}
                className="sd-btn sd-btn-primary sd-btn-compact px-4"
              >
                保存周记
              </button>
            </div>
          </div>
        </section>
      </article>

      {/* Non-blocking C2 Stamp Feedback Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-3 bottom-20 z-40 w-[min(21.5rem,calc(100vw-1.5rem))] lg:right-6 lg:bottom-6"
        >
          <div
            className="flex items-center gap-3 rounded-2xl border border-soft bg-white px-4 py-3 text-primary"
            style={{ boxShadow: 'var(--v2-shadow-ticket)' }}
          >
            <CPencilStamp variant="C2" text="已记下" size={46} className="shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-primary">{toast.title}</p>
              <p className="mt-0.5 text-xs text-secondary">{toast.subtitle}</p>
            </div>
            <button
              type="button"
              aria-label="关闭提示"
              onClick={() => setToast(null)}
              className="grid size-8 place-items-center rounded-full text-secondary hover:bg-subtle"
            >
              ×
            </button>
          </div>
        </div>
      )}
    </FusionShell>
  )
}
