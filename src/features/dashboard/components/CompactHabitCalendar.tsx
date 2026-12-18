import { useEffect, useState } from 'react'
import { HabitLibraryIcon } from '../../../components/icons/HabitLibraryIcon'
import { isLegacyFlowerIcon } from '../../../components/icons/habitIconCatalog'
import { getLocalDateKey } from '../../../lib/date'
import { shiftCalendarMonth } from '../../../lib/habitCalendar'
import {
  getHomeMonthCalendarDays,
  selectTotalCalendarPreview,
} from '../../../lib/habitTotalCalendar'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'
import type { Habit } from '../../../types/domain'

const weekdays = ['一', '二', '三', '四', '五', '六', '日']

function parseDateKey(dateKey: string): { year: number; month: number; day: number } {
  const [year = 2026, month = 1, day = 1] = dateKey.split('-').map(Number)
  return { year, month, day }
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const { year, month, day } = parseDateKey(dateKey)
  const date = new Date(year, month - 1, day, 12, 0, 0)
  date.setDate(date.getDate() + deltaDays)
  return getLocalDateKey(date)
}

function CompactDayMark({
  completed,
  habits,
}: {
  completed: { habitId: string; checkInCount: number }[]
  habits: Habit[]
}) {
  const habitById = new Map(habits.map((habit) => [habit.id, habit]))
  const preview = selectTotalCalendarPreview(completed, habits)
  if (preview.length === 1) {
    return (
      <HabitLibraryIcon
        iconId={habitById.get(preview[0]!.habitId)?.iconId}
        className="block size-[18px]"
      />
    )
  }
  const allFlowers = completed.every((item) =>
    isLegacyFlowerIcon(habitById.get(item.habitId)?.iconId),
  )
  if (allFlowers) {
    const sizes = [
      'block size-[18px]',
      'block size-[14px]',
      'block size-[11px]',
    ]
    const rotations = ['', 'rotate-[25deg]', '-rotate-[25deg]']
    return (
      <span
        className="relative block size-[18px] overflow-hidden"
        aria-hidden="true"
      >
        {preview.map((item, index) => (
          <span
            key={item.habitId}
            className={`absolute left-1/2 top-1/2 block -translate-x-1/2 -translate-y-1/2 leading-none ${rotations[index]}`}
          >
            <HabitLibraryIcon
              iconId={habitById.get(item.habitId)?.iconId}
              className={sizes[index]}
            />
          </span>
        ))}
      </span>
    )
  }
  return (
    <span className="relative block h-[18px] w-6" aria-hidden="true">
      {preview.map((item, index) => (
        <span
          key={item.habitId}
          className={`absolute top-0 block leading-none ${index === 0 ? 'left-0' : 'left-1.5'} opacity-85 mix-blend-multiply`}
        >
          <HabitLibraryIcon
            iconId={habitById.get(item.habitId)?.iconId}
            className="block size-[18px]"
          />
        </span>
      ))}
    </span>
  )
}

export function CompactHabitCalendar({
  selectedDateKey,
  onSelectDate,
}: {
  selectedDateKey: string
  onSelectDate: (dateKey: string) => void
}) {
  const habitPlans = usePrototypeStore((state) => state.habitPlans)
  const independentHabits = usePrototypeStore(
    (state) => state.independentHabits,
  )
  const activePlanId = usePrototypeStore((state) => state.activePlanId)
  const checkIns = usePrototypeStore((state) => state.checkIns)
  const habits = [
    ...habitPlans.flatMap((plan) => plan.habits),
    ...independentHabits,
  ]
  const activePlan =
    habitPlans.find((plan) => plan.id === activePlanId) ?? null

  const [isMonthExpanded, setIsMonthExpanded] = useState(false)
  const [weekAnchorKey, setWeekAnchorKey] = useState(selectedDateKey)
  const [displayMonth, setDisplayMonth] = useState(() => {
    const { year, month } = parseDateKey(selectedDateKey)
    return { year, month }
  })
  const [detailsDateKey, setDetailsDateKey] = useState<string | null>(null)

  // 当外部（例如“返回今日”）切换 selectedDateKey 时同步周锚点与显示月份
  useEffect(() => {
    setWeekAnchorKey(selectedDateKey)
    const { year, month } = parseDateKey(selectedDateKey)
    setDisplayMonth({ year, month })
  }, [selectedDateKey])

  const now = new Date()
  const todayKey = getLocalDateKey(now)
  const anchorParsed = parseDateKey(weekAnchorKey)
  const queryYear = isMonthExpanded ? displayMonth.year : anchorParsed.year
  const queryMonth = isMonthExpanded ? displayMonth.month : anchorParsed.month

  const monthDays = getHomeMonthCalendarDays(
    habits,
    queryYear,
    queryMonth,
    checkIns,
    activePlan,
    now,
  )

  const visibleDays = isMonthExpanded
    ? monthDays
    : (() => {
        const anchorIndex = monthDays.findIndex(
          (day) => day.dateKey === weekAnchorKey,
        )
        const rowIndex = anchorIndex >= 0 ? Math.floor(anchorIndex / 7) : 0
        return monthDays.slice(rowIndex * 7, rowIndex * 7 + 7)
      })()

  const selectedDay = visibleDays.find(
    (day) =>
      day.dateKey === detailsDateKey &&
      day.dateKey === selectedDateKey &&
      !day.isFuture &&
      day.completedHabitCount > 0,
  )
  const habitById = new Map(habits.map((habit) => [habit.id, habit]))

  const handleNavigate = (direction: -1 | 1) => {
    setDetailsDateKey(null)
    if (isMonthExpanded) {
      setDisplayMonth(({ year, month }) =>
        shiftCalendarMonth(year, month, direction),
      )
    } else {
      const nextAnchor = shiftDateKey(weekAnchorKey, direction * 7)
      setWeekAnchorKey(nextAnchor)
      const { year, month } = parseDateKey(nextAnchor)
      setDisplayMonth({ year, month })
    }
  }

  const toggleExpanded = () => {
    setIsMonthExpanded((expanded) => {
      if (!expanded) {
        const { year, month } = parseDateKey(weekAnchorKey)
        setDisplayMonth({ year, month })
      }
      return !expanded
    })
  }

  return (
    <div
      className="mt-2.5 border-t border-soft/75 pt-2 sm:mt-3.5 sm:pt-3"
      aria-label="习惯月历"
    >
      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-primary">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => handleNavigate(-1)}
            aria-label={isMonthExpanded ? '上个月' : '上一周'}
            className="grid size-7 place-items-center rounded-lg text-secondary transition-colors hover:bg-subtle hover:text-primary"
          >
            ‹
          </button>
          <span aria-live="polite" className="px-1 text-secondary tabular-nums">
            {queryYear} 年 {queryMonth} 月
          </span>
          <button
            type="button"
            onClick={() => handleNavigate(1)}
            aria-label={isMonthExpanded ? '下个月' : '下一周'}
            className="grid size-7 place-items-center rounded-lg text-secondary transition-colors hover:bg-subtle hover:text-primary"
          >
            ›
          </button>
        </div>

        <button
          type="button"
          aria-expanded={isMonthExpanded}
          onClick={toggleExpanded}
          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-secondary transition-colors hover:bg-subtle hover:text-primary"
        >
          <span>{isMonthExpanded ? '收起月历' : '展开月历'}</span>
          <span aria-hidden="true">{isMonthExpanded ? '▴' : '▾'}</span>
        </button>
      </div>

      <div className="mt-1.5 grid grid-cols-7 text-center text-[11px] leading-none text-muted">
        {weekdays.map((day) => (
          <span key={day} className="py-0.5">
            {day}
          </span>
        ))}
      </div>

      <div className="mt-1 grid grid-cols-7 gap-1">
        {visibleDays.map((day) => {
          const canSelect = !day.isFuture
          const isSelected = selectedDateKey === day.dateKey
          const isToday = day.dateKey === todayKey
          const content = (
            <>
              <span
                className={`relative text-[10px] leading-none tabular-nums ${
                  isToday
                    ? 'rounded-full bg-accent-strong px-1.5 py-0.5 font-bold text-white'
                    : !day.isDisplayedMonth
                      ? 'text-muted'
                      : 'font-medium text-primary'
                }`}
              >
                {day.day}
              </span>
              {day.isCurrentCycle && !isToday && (
                <span
                  className="mt-0.5 h-[1.5px] w-2.5 rounded-full bg-accent/60"
                  aria-hidden="true"
                />
              )}
              {canSelect && day.completedHabitCount > 0 && (
                <span className="mt-auto block pb-0.5 leading-none">
                  <CompactDayMark
                    completed={day.completedHabits}
                    habits={habits}
                  />
                </span>
              )}
            </>
          )
          const className = `flex h-10 min-w-0 flex-col items-center justify-start overflow-hidden rounded-xl pt-1 transition-colors ${
            !canSelect
              ? 'border border-dashed border-soft/75 opacity-55'
              : isSelected
                ? 'bg-accent-soft ring-2 ring-accent-strong'
                : 'hover:bg-subtle/75'
          } focus-visible:outline-2 focus-visible:outline-accent-strong`
          return canSelect ? (
            <button
              key={day.dateKey}
              type="button"
              className={className}
              onClick={() => {
                onSelectDate(day.dateKey)
                setDetailsDateKey((previous) =>
                  day.completedHabitCount === 0 ||
                  (previous === day.dateKey && isSelected)
                    ? null
                    : day.dateKey,
                )
              }}
              aria-label={`${day.dateKey}，完成${day.completedHabitCount}个习惯`}
              aria-expanded={
                day.completedHabitCount > 0
                  ? selectedDay?.dateKey === day.dateKey
                  : undefined
              }
              aria-controls={
                day.completedHabitCount > 0
                  ? 'compact-habit-day-details'
                  : undefined
              }
            >
              {content}
            </button>
          ) : (
            <div key={day.dateKey} className={className}>
              {content}
            </div>
          )
        })}
      </div>

      {selectedDay && (
        <div
          id="compact-habit-day-details"
          className="mt-2 border-t border-soft pt-2"
        >
          <p className="text-xs font-semibold text-primary">
            {selectedDay.dateKey} · {selectedDay.completedHabitCount} 个习惯
          </p>
          <ul className="mt-1 space-y-1">
            {selectedDay.completedHabits.map((item) => {
              const habit = habitById.get(item.habitId)!
              return (
                <li
                  key={item.habitId}
                  className="flex min-w-0 items-center gap-2 py-0.5"
                >
                  <HabitLibraryIcon
                    iconId={habit.iconId}
                    className="size-7 shrink-0 sm:size-9"
                  />
                  <span className="min-w-0 flex-1 break-words text-xs text-primary">
                    {habit.name}
                  </span>
                  <span className="shrink-0 text-xs text-secondary">
                    {item.checkInCount} 次
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
