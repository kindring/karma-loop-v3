import { useMemo, useState } from 'react'
import { getLocalDateKey } from '../../../lib/date'
import {
  periodRange,
  shiftPeriod,
  withinRange,
  type DateRange,
  type PeriodMode,
} from '../../../lib/expensePeriod'
import { formatSignedKarma } from '../../../lib/recordTags'
import type { EventRecord, KarmaEntry, TimedActivity } from '../../../types/domain'

interface EventStatsPanelProps {
  eventRecords: EventRecord[]
  timedActivities: TimedActivity[]
  karmaEntries: KarmaEntry[]
  mode: PeriodMode
  onMode: (mode: PeriodMode) => void
  anchor: Date
  onAnchor: (next: Date) => void
  custom: DateRange
  onCustom: (next: DateRange) => void
}

const MODE_LABELS: Array<{ id: PeriodMode; label: string }> = [
  { id: 'week', label: '本周' },
  { id: 'month', label: '本月' },
  { id: 'quarter', label: '本季' },
  { id: 'custom', label: '自定义' },
]

function formatDurationMinutes(totalMinutes: number): string {
  if (totalMinutes <= 0) return '0 分钟'
  const hours = Math.floor(totalMinutes / 60)
  const mins = totalMinutes % 60
  if (hours === 0) return `${mins} 分钟`
  if (mins === 0) return `${hours} 小时`
  return `${hours} 小时 ${mins} 分`
}

export function EventStatsPanel({
  eventRecords,
  timedActivities,
  karmaEntries,
  mode,
  onMode,
  anchor,
  onAnchor,
  custom,
  onCustom,
}: EventStatsPanelProps) {
  const [selectedTitles, setSelectedTitles] = useState<string[]>([])
  const [titleSearch, setTitleSearch] = useState('')

  const activeRange = useMemo(
    () => periodRange(mode, anchor, custom),
    [mode, anchor, custom],
  )

  const timerMinutesByEventId = useMemo(() => {
    const map = new Map<string, number>()
    for (const timer of timedActivities) {
      if (!timer.eventRecordId || !timer.endedAt) continue
      const diff = Math.round(
        (Date.parse(timer.endedAt) - Date.parse(timer.startedAt)) / 60_000,
      )
      if (Number.isFinite(diff) && diff > 0) {
        map.set(timer.eventRecordId, diff)
      }
    }
    return map
  }, [timedActivities])

  const karmaByEventId = useMemo(() => {
    const map = new Map<string, number>()
    for (const entry of karmaEntries) {
      if (entry.source.type === 'event' && entry.source.recordId) {
        map.set(
          entry.source.recordId,
          (map.get(entry.source.recordId) ?? 0) + entry.points,
        )
      }
    }
    return map
  }, [karmaEntries])

  const rangeEvents = useMemo(
    () => eventRecords.filter((item) => withinRange(item.occurredAt, activeRange)),
    [eventRecords, activeRange],
  )

  // All distinct event titles available in the selected period (sorted by count desc)
  const availableTitleOptions = useMemo(() => {
    const counts = new Map<string, number>()
    for (const ev of rangeEvents) {
      const title = ev.title.trim() || '未命名事件'
      counts.set(title, (counts.get(title) ?? 0) + 1)
    }
    return Array.from(counts.entries())
      .map(([title, count]) => ({ title, count }))
      .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title))
  }, [rangeEvents])

  const filteredTitleOptions = useMemo(() => {
    const q = titleSearch.trim().toLowerCase()
    if (!q) return availableTitleOptions
    return availableTitleOptions.filter((item) =>
      item.title.toLowerCase().includes(q),
    )
  }, [availableTitleOptions, titleSearch])

  const selectedSet = useMemo(() => new Set(selectedTitles), [selectedTitles])

  const matchedEvents = useMemo(() => {
    if (selectedSet.size === 0) return rangeEvents
    return rangeEvents.filter((ev) =>
      selectedSet.has(ev.title.trim() || '未命名事件'),
    )
  }, [rangeEvents, selectedSet])

  const stats = useMemo(() => {
    const days = new Set<string>()
    let totalMinutes = 0
    let totalKarma = 0
    const byTitle = new Map<
      string,
      { count: number; minutes: number; karma: number; lastDate: string }
    >()

    for (const ev of matchedEvents) {
      const title = ev.title.trim() || '未命名事件'
      const dayKey = getLocalDateKey(ev.occurredAt)
      days.add(dayKey)

      let minutes = timerMinutesByEventId.get(ev.id) ?? 0
      if (!minutes && ev.startedAt) {
        const diff = Math.round(
          (Date.parse(ev.occurredAt) - Date.parse(ev.startedAt)) / 60_000,
        )
        if (Number.isFinite(diff) && diff > 0) minutes = diff
      }
      const karma = karmaByEventId.get(ev.id) ?? 0
      totalMinutes += minutes
      totalKarma += karma

      const prev = byTitle.get(title)
      if (!prev) {
        byTitle.set(title, { count: 1, minutes, karma, lastDate: dayKey })
      } else {
        prev.count += 1
        prev.minutes += minutes
        prev.karma += karma
        if (dayKey > prev.lastDate) prev.lastDate = dayKey
      }
    }

    const breakdown = Array.from(byTitle.entries())
      .map(([title, info]) => ({ title, ...info }))
      .sort((a, b) => b.count - a.count || b.minutes - a.minutes)

    return {
      totalCount: matchedEvents.length,
      activeDays: days.size,
      totalMinutes,
      totalKarma,
      breakdown,
    }
  }, [matchedEvents, timerMinutesByEventId, karmaByEventId])

  const toggleTitle = (title: string) => {
    setSelectedTitles((prev) =>
      prev.includes(title) ? prev.filter((item) => item !== title) : [...prev, title],
    )
  }

  return (
    <section className="sd-card-bright space-y-4 p-4 sm:p-5">
      {/* 头部：标题 + 时间周期切换 */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-sm font-bold text-primary">自选事件统计</h2>
          <p className="text-xs text-secondary tabular-nums">
            {activeRange.start} 至 {activeRange.end}
            {selectedSet.size > 0 ? ` · 已选 ${selectedSet.size} 类事件` : ' · 全部事件'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-xl border border-soft bg-subtle/60 p-0.5 text-xs">
            {MODE_LABELS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onMode(item.id)}
                className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                  mode === item.id
                    ? 'bg-card font-semibold text-primary shadow-2xs'
                    : 'text-secondary hover:text-primary'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          {mode !== 'custom' ? (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => onAnchor(shiftPeriod(anchor, mode, -1))}
                className="rounded-lg border border-soft bg-card px-2 py-1 text-xs font-medium text-secondary hover:bg-subtle hover:text-primary"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={() => onAnchor(shiftPeriod(anchor, mode, 1))}
                className="rounded-lg border border-soft bg-card px-2 py-1 text-xs font-medium text-secondary hover:bg-subtle hover:text-primary"
              >
                ›
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {mode === 'custom' ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="date"
            value={custom.start}
            onChange={(event) => onCustom({ ...custom, start: event.target.value })}
            className="rounded-lg border border-soft bg-subtle px-2.5 py-1 text-primary outline-none focus:border-accent"
          />
          <span className="text-muted">至</span>
          <input
            type="date"
            value={custom.end}
            onChange={(event) => onCustom({ ...custom, end: event.target.value })}
            className="rounded-lg border border-soft bg-subtle px-2.5 py-1 text-primary outline-none focus:border-accent"
          />
        </div>
      ) : null}

      {/* 自选事件多选区 */}
      <div className="space-y-2 rounded-xl border border-soft/70 bg-subtle/35 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <input
            type="text"
            value={titleSearch}
            onChange={(event) => setTitleSearch(event.target.value)}
            placeholder="搜索并勾选要统计的事件…"
            className="min-w-[160px] flex-1 rounded-lg border border-soft bg-card px-2.5 py-1.5 text-xs text-primary outline-none focus:border-accent"
          />
          <div className="flex items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() =>
                setSelectedTitles(availableTitleOptions.map((item) => item.title))
              }
              disabled={availableTitleOptions.length === 0}
              className="rounded-lg border border-soft bg-card px-2.5 py-1 font-medium text-secondary hover:text-primary disabled:opacity-40"
            >
              全选
            </button>
            <button
              type="button"
              onClick={() => setSelectedTitles([])}
              disabled={selectedTitles.length === 0}
              className="rounded-lg border border-soft bg-card px-2.5 py-1 font-medium text-secondary hover:text-primary disabled:opacity-40"
            >
              清空
            </button>
          </div>
        </div>

        {filteredTitleOptions.length > 0 ? (
          <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto pt-0.5">
            {filteredTitleOptions.map((item) => {
              const checked = selectedSet.has(item.title)
              return (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => toggleTitle(item.title)}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs transition-colors ${
                    checked
                      ? 'bg-accent-strong font-semibold text-white'
                      : 'border border-soft bg-card text-secondary hover:border-accent hover:text-primary'
                  }`}
                >
                  <span className="max-w-[160px] truncate">{item.title}</span>
                  <span className="text-[11px] opacity-75 tabular-nums">
                    {item.count}
                  </span>
                </button>
              )
            })}
          </div>
        ) : (
          <p className="text-xs text-muted">该时间范围内暂无事件记录。</p>
        )}
      </div>

      {/* 统计指标卡 */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-xl border border-soft/60 bg-subtle/40 p-3">
          <div className="text-[11px] text-muted">发生次数</div>
          <div className="mt-1 text-lg font-bold text-primary tabular-nums">
            {stats.totalCount} 次
          </div>
        </div>
        <div className="rounded-xl border border-soft/60 bg-subtle/40 p-3">
          <div className="text-[11px] text-muted">涉及天数</div>
          <div className="mt-1 text-lg font-bold text-primary tabular-nums">
            {stats.activeDays} 天
          </div>
        </div>
        <div className="rounded-xl border border-soft/60 bg-subtle/40 p-3">
          <div className="text-[11px] text-muted">累计时长</div>
          <div className="mt-1 text-base font-bold text-primary tabular-nums">
            {formatDurationMinutes(stats.totalMinutes)}
          </div>
        </div>
        <div className="rounded-xl border border-soft/60 bg-subtle/40 p-3">
          <div className="text-[11px] text-muted">累计 Karma</div>
          <div className="mt-1 text-lg font-bold text-accent-strong tabular-nums">
            {formatSignedKarma(stats.totalKarma)}
          </div>
        </div>
      </div>

      {/* 选中事件拆分明细 */}
      {stats.breakdown.length > 0 ? (
        <div className="space-y-2">
          {stats.breakdown.slice(0, 12).map((row) => {
            const pct =
              stats.totalCount > 0
                ? Math.round((row.count / stats.totalCount) * 100)
                : 0
            return (
              <div key={row.title} className="space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-primary">
                    {row.title}
                  </span>
                  <span className="shrink-0 text-secondary tabular-nums">
                    {row.count} 次（{pct}%）
                    {row.minutes > 0 ? ` · ${formatDurationMinutes(row.minutes)}` : ''}
                    {row.karma !== 0 ? ` · ${formatSignedKarma(row.karma)}` : ''}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-subtle">
                  <div
                    className="h-full rounded-full bg-accent-strong/80 transition-all"
                    style={{ width: `${Math.max(pct, 4)}%` }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      ) : null}
    </section>
  )
}
