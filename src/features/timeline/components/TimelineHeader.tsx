import { useRef } from 'react'
import { getLocalDateKey } from '../../../lib/date'
import { getWeekStripModel } from '../timelinePeriods'

interface TimelineHeaderProps {
  dateKey: string
  mode: 'day' | 'week'
  recordedDateKeys: ReadonlySet<string>
  onDateChange: (dateKey: string) => void
  onSelectDay: (dateKey: string) => void
  onPreviousWeek: () => void
  onNextWeek: () => void
}

export function TimelineHeader({
  dateKey,
  mode,
  recordedDateKeys,
  onDateChange,
  onSelectDay,
  onPreviousWeek,
  onNextWeek,
}: TimelineHeaderProps) {
  const dateInputRef = useRef<HTMLInputElement>(null)
  const todayKey = getLocalDateKey()
  const { monthLabel, days } = getWeekStripModel(dateKey)
  const isViewingToday = dateKey === todayKey

  const handleOpenPicker = () => {
    const input = dateInputRef.current as
      | (HTMLInputElement & { showPicker?: () => void })
      | null
    if (!input) return
    try {
      input.showPicker?.()
    } catch {
      input.focus()
    }
  }

  return (
    <section
      aria-label="周日期导航"
      className="border-b border-soft/75 pb-3"
    >
      {/* 月份选择（点击打开完整日期选择器）+ 回今天 + 上一周/下一周 */}
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <label
            onClick={handleOpenPicker}
            className="relative inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-1 text-sm font-semibold text-primary transition-colors hover:bg-subtle focus-within:outline-2 focus-within:outline-accent-strong"
          >
            <span>{monthLabel}</span>
            <span aria-hidden="true" className="text-xs text-muted">
              ▾
            </span>
            <input
              ref={dateInputRef}
              type="date"
              aria-label="选择日期"
              value={dateKey}
              onChange={(event) => {
                if (event.target.value) onDateChange(event.target.value)
              }}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </label>

          {!isViewingToday ? (
            <button
              type="button"
              onClick={() => onSelectDay(todayKey)}
              className="rounded-full bg-accent-soft/70 px-2.5 py-0.5 text-xs font-medium text-accent-strong transition-colors hover:bg-accent-soft"
            >
              今天
            </button>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-label="上一周"
            onClick={onPreviousWeek}
            className="grid size-8 place-items-center rounded-full text-base text-secondary transition-colors hover:bg-subtle hover:text-primary"
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="下一周"
            onClick={onNextWeek}
            className="grid size-8 place-items-center rounded-full text-base text-secondary transition-colors hover:bg-subtle hover:text-primary"
          >
            ›
          </button>
        </div>
      </div>

      {/* 紧凑 7 日周带：点击查看当天，有记录显示轻量圆点 */}
      <div
        className={`grid grid-cols-7 gap-0.5 ${mode === 'week' ? 'rounded-2xl bg-accent-soft/35 p-1' : ''
          }`}
      >
        {days.map((day) => {
          const isSelected = mode === 'day' && day.dateKey === dateKey
          const isToday = day.dateKey === todayKey
          const hasRecord = recordedDateKeys.has(day.dateKey)

          return (
            <button
              key={day.dateKey}
              type="button"
              aria-label={`${day.dateKey} 周${day.weekdayLabel}${hasRecord ? '，有记录' : ''}`}
              aria-pressed={isSelected}
              onClick={() => onSelectDay(day.dateKey)}
              className="flex min-h-[50px] flex-col items-center justify-center gap-1 rounded-xl py-1 transition-colors hover:bg-subtle/70 focus-visible:outline-2 focus-visible:outline-accent-strong"
            >
              <span
                className={`text-[11px] leading-none ${isSelected
                    ? 'font-semibold text-accent-strong'
                    : isToday
                      ? 'font-medium text-accent-strong'
                      : 'text-muted'
                  }`}
              >
                {day.weekdayLabel}
              </span>

              <span
                className={`grid size-7 place-items-center rounded-full text-[13px] tabular-nums transition-colors ${isSelected
                    ? 'bg-accent-strong font-semibold text-white'
                    : isToday
                      ? 'font-semibold text-accent-strong ring-1 ring-accent/45'
                      : 'font-medium text-primary'
                  }`}
              >
                {day.dayNumber}
              </span>

              <span
                aria-hidden="true"
                data-has-record={hasRecord ? 'true' : 'false'}
                className={`size-1 rounded-full ${hasRecord
                    ? isSelected
                      ? 'bg-accent-strong'
                      : 'bg-accent/75'
                    : 'bg-transparent'
                  }`}
              />
            </button>
          )
        })}
      </div>
    </section>
  )
}
