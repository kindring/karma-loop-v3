import { useState } from 'react'
import { getHabitCalendarDays, shiftCalendarMonth } from '../../../lib/habitCalendar'
import { getLocalDateKey } from '../../../lib/date'
import { calculateHabitProgress } from '../../../lib/habitProgress'
import { calculateHabitStreak, formatHabitStreakLabel } from '../../../lib/habitStreak'
import { formatSignedKarma } from '../../../lib/recordTags'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'
import type { Habit } from '../../../types/domain'
import { HabitLibraryIcon } from '../../../components/icons/HabitLibraryIcon'

const weekdays = ['一', '二', '三', '四', '五', '六', '日']
const periodLabelMap: Record<string, string> = {
  day: '每天',
  week: '每周',
  month: '每月',
}

interface HabitCalendarProps {
  habit: Habit
  onBack: () => void
  onEdit?: (habit: Habit) => void
  onDelete?: (habit: Habit) => void
}

export function HabitCalendar({ habit, onBack, onEdit, onDelete }: HabitCalendarProps) {
  const [displayMonth, setDisplayMonth] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() + 1 }
  })
  const checkIns = usePrototypeStore((state) => state.checkIns)
  const tags = usePrototypeStore((state) => state.tags)
  const plan = usePrototypeStore((state) =>
    state.habitPlans.find((item) => item.habits.some((member) => member.id === habit.id)),
  )
  const now = new Date()
  const todayKey = getLocalDateKey(now)
  const days = getHabitCalendarDays(habit.id, displayMonth.year, displayMonth.month, checkIns, now)
  const effectiveSchedule = plan
    ? (plan.schedule ?? { period: 'week' as const, interval: 1 })
    : habit.schedule
  const progress = calculateHabitProgress(habit, checkIns, now, effectiveSchedule)
  const streak = calculateHabitStreak(habit, checkIns, now, effectiveSchedule)
  const streakLabel = formatHabitStreakLabel(streak)
  const habitTags = tags.filter((tag) => habit.tagIds.includes(tag.id))
  const periodLabel = periodLabelMap[effectiveSchedule.period] ?? '每周期'

  return (
    <section className="mx-auto w-full max-w-xl space-y-4" aria-label={`${habit.name}打卡月历`}>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="返回习惯列表"
          className="inline-flex min-h-10 items-center gap-1 rounded-xl px-2 text-sm font-medium text-accent-strong hover:bg-subtle"
        >
          <span aria-hidden="true" className="text-xl leading-none">‹</span>
          <span>返回习惯</span>
        </button>
        {(onEdit || onDelete) ? (
          <div className="flex items-center gap-2">
            {onEdit ? (
              <button
                type="button"
                onClick={() => onEdit(habit)}
                className="min-h-9 rounded-xl border border-soft bg-card px-3.5 text-xs font-medium text-primary hover:bg-subtle"
              >
                编辑
              </button>
            ) : null}
            {onDelete ? (
              <button
                type="button"
                onClick={() => onDelete(habit)}
                className="min-h-9 rounded-xl border border-soft bg-card px-3.5 text-xs font-medium text-negative hover:bg-subtle"
              >
                删除
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="sd-hero-sunlit flex items-center gap-3.5 p-4 sm:p-5">
        <HabitLibraryIcon iconId={habit.iconId} className="size-13 shrink-0" />
        <div className="min-w-0 flex-1">
          <h2 className="sd-editorial-heading truncate text-xl font-semibold text-primary">
            {habit.name}
          </h2>
          {habit.description ? (
            <p className="mt-0.5 text-xs leading-relaxed text-secondary">
              {habit.description}
            </p>
          ) : null}
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-secondary tabular-nums">
            <span className="font-medium text-accent-strong">
              {periodLabel} {progress.periodProgress} / {progress.periodTarget} {progress.unit}
            </span>
            <span aria-hidden="true" className="text-muted">·</span>
            <span className={streak.effectiveKarmaPoints < 0 ? 'text-negative' : 'text-positive'}>
              {formatSignedKarma(streak.effectiveKarmaPoints)} Karma
            </span>
            {streakLabel ? (
              <>
                <span aria-hidden="true" className="text-muted">·</span>
                <span className="text-accent-strong">{streakLabel}</span>
              </>
            ) : null}
            {habitTags.map((tag) => (
              <span key={tag.id} className="text-muted">
                #{tag.name}
              </span>
            ))}
          </p>
        </div>
      </div>

      <div className="sd-card-bright overflow-hidden">
        <div className="flex items-center justify-between border-b border-soft px-3 py-2 sm:px-5">
          <button
            type="button"
            onClick={() => setDisplayMonth(({ year, month }) => shiftCalendarMonth(year, month, -1))}
            aria-label="上个月"
            className="flex size-10 items-center justify-center rounded-xl text-secondary hover:bg-subtle hover:text-primary"
          >
            <span aria-hidden="true" className="text-2xl leading-none">‹</span>
          </button>
          <h3 className="text-base font-semibold text-primary" aria-live="polite">
            {displayMonth.year}年{displayMonth.month}月
          </h3>
          <button
            type="button"
            onClick={() => setDisplayMonth(({ year, month }) => shiftCalendarMonth(year, month, 1))}
            aria-label="下个月"
            className="flex size-10 items-center justify-center rounded-xl text-secondary hover:bg-subtle hover:text-primary"
          >
            <span aria-hidden="true" className="text-2xl leading-none">›</span>
          </button>
        </div>
        <div className="grid grid-cols-7 border-b border-soft text-center text-xs font-medium text-secondary">
          {weekdays.map((day) => (
            <span key={day} className="py-2.5">
              {day}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-px bg-soft/65">
          {days.map((date, index) => (
            <div
              key={date.dateKey || `empty-${index}`}
              className="relative flex aspect-[0.76] min-w-0 flex-col items-center bg-card px-0.5 pt-1.5 sm:aspect-square sm:pt-2"
              aria-label={
                date.isCurrentMonth
                  ? `${date.dateKey}，${date.isFuture ? 0 : date.checkInCount}次打卡`
                  : undefined
              }
            >
              {date.isCurrentMonth && (
                <>
                  <span
                    className={`text-xs leading-none ${
                      date.dateKey === todayKey
                        ? 'font-bold text-accent-strong'
                        : 'text-secondary'
                    }`}
                  >
                    {date.day}
                  </span>
                  {date.checkInCount > 0 && !date.isFuture && (
                    <span className="relative mt-1 flex items-center justify-center">
                      <HabitLibraryIcon
                        iconId={habit.iconId}
                        className="size-7 sm:size-9"
                      />
                      {date.checkInCount > 1 && (
                        <span className="absolute -bottom-1 -right-1 min-w-4 rounded-full bg-accent-strong px-0.5 text-center text-[10px] font-bold leading-4 text-white">
                          {date.checkInCount}
                        </span>
                      )}
                    </span>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
