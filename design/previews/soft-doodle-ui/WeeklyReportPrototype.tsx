import { useState } from 'react'
import { HabitLibraryIcon } from '../../../src/components/icons/HabitLibraryIcon'
import { WeeklyLandscape } from '../../../src/components/icons/WeeklyLandscape'
import { RecordTicketOrnament } from '../../../src/features/records/components/RecordTicketOrnament'
import { LivingMetaphorIcon } from './assets'
import { MOCK_WEEKLY_REPORT } from './mockData'
import { DoodleSurface, StampBadge, type FeedbackNotice } from './primitives'
import type { StyleConfig } from './types'

const money = (cents: number) => `¥${(cents / 100).toFixed(2)}`

function ChapterHeader({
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

export function WeeklyReportPrototype({
  config,
  onNotify,
}: {
  config: StyleConfig
  onNotify: (notice: Omit<FeedbackNotice, 'id'>) => void
}) {
  const report = MOCK_WEEKLY_REPORT
  const [reflection, setReflection] = useState(report.defaultReflection)
  const [savedNotice, setSavedNotice] = useState(false)
  const [activeCategory, setActiveCategory] = useState<string | null>(null)

  const maxRecords = Math.max(...report.days.map((d) => d.records), 1)
  let offset = 0
  const ringStops = report.categories.map((item) => {
    const start = offset
    offset += item.percent
    return `${item.color} ${start}% ${offset}%`
  })
  const ringStyle = `conic-gradient(${ringStops.join(', ')})`

  return (
    <article className="mx-auto max-w-[820px] space-y-8 pb-12 text-primary sm:space-y-10">
      {/* L2 Editorial Journal Cover */}
      <DoodleSurface
        stroke={config.stroke}
        paper={config.paper}
        seed={0}
        accentStroke
        className="overflow-hidden px-5 py-6 sm:px-8 sm:py-7"
        aria-label="周报封面"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-semibold tracking-[0.18em] text-accent">
              KARMA LOOP · JOURNAL
            </span>
            <span className="rounded-full bg-subtle px-2.5 py-0.5 text-[11px] font-medium text-secondary">
              L2 手账叙事 · 示例数据
            </span>
          </div>
          <div className="flex items-center gap-1" aria-label="切换周次示例">
            <button
              type="button"
              aria-label="上一周"
              onClick={() => onNotify({ title: '已切换到第 48 周（原型演示）' })}
              className="grid size-10 place-items-center rounded-full text-lg text-accent hover:bg-subtle"
            >
              ‹
            </button>
            <span className="px-1 text-xs font-medium text-secondary">第 49 周</span>
            <button
              type="button"
              aria-label="下一周"
              disabled
              className="grid size-10 place-items-center rounded-full text-lg text-accent opacity-35"
            >
              ›
            </button>
          </div>
        </div>

        <p className="mt-3 text-sm text-secondary">{report.periodTitle}</p>
        <h1 className="sd-editorial-heading mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
          这一周的生活
        </h1>
        <p className="mt-1.5 text-sm text-secondary">{report.rangeText}</p>

        <div className="mt-5 flex items-end justify-between gap-4">
          <div>
            <strong className="block text-5xl font-semibold leading-none text-accent-strong tabular-nums sm:text-6xl">
              {report.recordCount} <span className="text-xl font-medium">条</span>
            </strong>
            <span className="mt-2 block text-sm text-secondary">
              真实生活记录 · 分布在 {report.activeDays} 天
            </span>
          </div>
          <div className="w-28 shrink-0 sm:w-44">
            <WeeklyLandscape />
          </div>
        </div>

        <RecordTicketOrnament kind="secondary" className="mt-5 opacity-60" />
        <div className="mt-4 grid grid-cols-3 gap-3 text-center sm:text-left">
          <div>
            <strong className="block text-lg font-semibold tabular-nums sm:text-xl">
              {report.checkInCount} 次
            </strong>
            <span className="text-xs text-secondary">习惯打卡</span>
          </div>
          <div>
            <strong className="block text-lg font-semibold tabular-nums sm:text-xl">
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
      </DoodleSurface>

      {/* Chapter 01: 7-day footprint */}
      <section className="space-y-4">
        <ChapterHeader index={1} eyebrow="日常轨迹" title="日子留下的痕迹" />
        <DoodleSurface stroke="standard" paper="clean" className="p-4 sm:p-6">
          <div className="grid grid-cols-7 gap-2" aria-label="每日记录分布">
            {report.days.map((day) => {
              const heightPct = day.future ? 0 : Math.round((day.records / maxRecords) * 100)
              const isPeak = !day.future && day.records === maxRecords
              return (
                <div key={day.date} className="min-w-0 text-center text-xs">
                  <span className="block h-5 font-medium text-secondary tabular-nums">
                    {day.future ? '—' : day.records}
                  </span>
                  <div
                    className={`flex h-24 items-end overflow-hidden rounded-t-xl p-1 ${
                      day.future
                        ? 'border border-dashed border-soft bg-subtle/25'
                        : 'bg-subtle/70'
                    }`}
                  >
                    {!day.future && day.records > 0 && (
                      <div
                        className="w-full rounded-t-lg transition-all"
                        style={{
                          height: `${heightPct}%`,
                          backgroundColor: isPeak ? 'var(--color-accent-strong)' : 'var(--color-accent)',
                          opacity: isPeak ? 0.92 : 0.65,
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
            周三留下了 <strong className="text-primary">9 条</strong> 记录，是本周最充实的一天。
          </p>
        </DoodleSurface>
      </section>

      {/* Chapter 02: Habits stamp matrix */}
      <section className="space-y-4">
        <ChapterHeader index={2} eyebrow="日积月累" title="那些重复的小事" />
        <DoodleSurface
          stroke={config.stroke}
          paper={config.paper === 'grid' ? 'grid' : 'clean'}
          seed={1}
          className="p-4 sm:p-6"
        >
          <div className="grid grid-cols-[minmax(80px,1.3fr)_repeat(7,minmax(0,1fr))] gap-1.5 text-center text-xs text-secondary">
            <span className="text-left font-medium">习惯</span>
            {report.days.map((day) => (
              <span key={day.date}>{day.label}</span>
            ))}
          </div>
          <ul className="mt-2.5 divide-y divide-soft">
            {report.habits.map((habit) => {
              const pct = Math.min(100, Math.round((habit.count / habit.target) * 100))
              return (
                <li key={habit.id} className="py-3.5 first:pt-1 last:pb-0">
                  <div className="grid grid-cols-[minmax(80px,1.3fr)_repeat(7,minmax(0,1fr))] items-center gap-1.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-subtle/80">
                        <HabitLibraryIcon iconId={habit.iconId} className="size-5" />
                      </span>
                      <span className="truncate text-xs font-semibold text-primary sm:text-sm">
                        {habit.name}
                      </span>
                    </div>
                    {habit.daily.map((count, i) => {
                      const future = count < 0
                      return (
                        <span
                          key={i}
                          className={`grid h-9 place-items-center rounded-lg text-xs font-medium tabular-nums ${
                            future
                              ? 'border border-dashed border-soft/80 text-muted'
                              : count > 0
                                ? 'bg-accent-soft font-semibold text-accent-strong'
                                : 'bg-subtle/60 text-muted'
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
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-subtle">
                    <div
                      className="h-full rounded-full bg-accent"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        </DoodleSurface>
      </section>

      {/* Chapter 03: Expenses */}
      <section className="space-y-4">
        <ChapterHeader index={3} eyebrow="生活开销" title="为生活支付的每一笔" />
        <DoodleSurface stroke="standard" paper="clean" className="p-5 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <strong className="text-3xl font-semibold text-accent-strong tabular-nums">
              {money(report.expenseTotalCents)}
            </strong>
            <span className="text-xs text-secondary">共 {report.expenseCount} 笔消费 · 点分类可展开</span>
          </div>
          <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">
            <div
              role="img"
              aria-label="餐饮 57%，日用 22%，交通 11%，书与文具 10%"
              className="relative size-44 shrink-0 rounded-full"
              style={{ background: ringStyle }}
            >
              <div className="absolute inset-[23%] grid place-items-center rounded-full bg-card text-center text-xs text-secondary">
                <span>
                  共记录
                  <br />
                  <strong className="text-lg text-primary">{report.expenseCount} 笔</strong>
                </span>
              </div>
            </div>
            <ul className="w-full min-w-0 flex-1 space-y-2">
              {report.categories.map((cat) => (
                <li key={cat.category}>
                  <button
                    type="button"
                    aria-expanded={activeCategory === cat.category}
                    onClick={() =>
                      setActiveCategory((curr) => (curr === cat.category ? null : cat.category))
                    }
                    className="flex min-h-10 w-full items-center justify-between gap-2 rounded-xl px-2.5 text-left text-sm transition-colors hover:bg-subtle"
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
                  {activeCategory === cat.category && (
                    <p className="mt-1 ml-6 border-l border-soft pl-3 text-xs text-secondary">
                      示例明细：包含本周该分类下的真实消费记录，可点开对应票据。
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </DoodleSurface>
      </section>

      {/* Chapter 04: Milestone Sticker Highlight */}
      <section className="space-y-4">
        <ChapterHeader index={4} eyebrow="本周小里程碑" title="悄悄长大的积累" />
        <DoodleSurface
          stroke={config.stroke}
          paper="grain"
          seed={2}
          accentStroke
          className="p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <LivingMetaphorIcon metaphor="seed" mode={config.icon} className="size-14 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-accent">Karma 净增长</p>
                <p className="text-2xl font-bold text-accent-strong tabular-nums">
                  +{report.karmaNet} Karma
                </p>
                <p className="mt-0.5 text-xs text-secondary">
                  获得 {report.karmaEarned} · 兑换愿望消耗 {report.karmaSpent}
                </p>
              </div>
            </div>
            <StampBadge kind="achievement-seal" animated className="size-16 shrink-0" />
          </div>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-soft pt-3">
            {report.themes.map((theme) => (
              <span
                key={theme.name}
                className="inline-flex items-center gap-1.5 rounded-full border border-soft bg-card/85 px-3 py-1 text-xs font-medium"
                style={{ color: theme.color }}
              >
                <span>#{theme.name}</span>
                <span className="text-muted tabular-nums">{theme.count}</span>
              </span>
            ))}
          </div>
        </DoodleSurface>
      </section>

      {/* Chapter 05: Moments */}
      <section className="space-y-4">
        <ChapterHeader index={5} eyebrow="生活片段" title="留下来的几句话" />
        <ol className="ml-2 border-l border-soft pl-5">
          {report.moments.map((moment) => (
            <li
              key={moment.id}
              className="relative pb-5 last:pb-0 before:absolute before:-left-[25px] before:top-2 before:size-2.5 before:rounded-full before:border-2 before:border-accent before:bg-card"
            >
              <p className="text-xs text-secondary">
                {moment.date} · {moment.source}
              </p>
              <h3 className="mt-1 text-sm font-semibold text-primary">{moment.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-secondary">{moment.note}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Chapter 06: Reflection on Grid / Grain Paper */}
      <section className="space-y-4">
        <ChapterHeader index={6} eyebrow="留给自己" title="这一周，有什么想记住的？" />
        <DoodleSurface
          stroke={config.stroke}
          paper={config.paper === 'clean' ? 'grid' : config.paper}
          seed={0}
          className="p-5 sm:p-7"
        >
          <textarea
            rows={4}
            aria-label="本周反思"
            value={reflection}
            onChange={(event) => {
              setReflection(event.target.value)
              setSavedNotice(false)
            }}
            placeholder="写下想记住的小事，或对下周自己说的一句话……"
            className="w-full resize-y border-0 border-b border-soft bg-transparent px-0 py-1 text-base leading-8 text-primary outline-none placeholder:text-muted focus:border-accent-strong"
          />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-secondary" role="status">
              {savedNotice ? '已保存到原型演示状态' : '可选填写，不打扰回顾节奏'}
            </span>
            <button
              type="button"
              onClick={() => {
                setSavedNotice(true)
                onNotify({
                  title: '周记已保存',
                  subtitle: '安静留作这一周的注脚',
                })
              }}
              className="sd-btn sd-btn-soft"
            >
              保存周记
            </button>
          </div>
        </DoodleSurface>
      </section>
    </article>
  )
}
