import { useRef } from 'react'
import { getLocalDateKey, parseLocalDateKeyNoon } from '../../../lib/date'
import { calculateHabitProgress } from '../../../lib/habitProgress'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'
import type { Habit, HabitSchedule } from '../../../types/domain'
import { HabitItem } from './HabitItem'

interface TodayPlanSlide {
  key: string
  planId: string
  name: string
  habits: Habit[]
  schedule: HabitSchedule | null
}

const SWIPE_THRESHOLD_PX = 44

export function HabitPlanCard({
  selectedDateKey,
  onResetToday,
}: {
  selectedDateKey?: string
  onResetToday?: () => void
}) {
  const habitPlans = usePrototypeStore((state) => state.habitPlans)
  const independentHabits = usePrototypeStore((state) => state.independentHabits)
  const activePlanId = usePrototypeStore((state) => state.activePlanId)
  const setActivePlanId = usePrototypeStore((state) => state.setActivePlanId)
  const checkIns = usePrototypeStore((state) => state.checkIns)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null)

  const activeIndependentHabits = independentHabits.filter((h) => !h.archivedAt)
  const slides: TodayPlanSlide[] = [
    ...habitPlans
      .map((plan) => ({
        key: plan.id,
        planId: plan.id,
        name: plan.name,
        habits: plan.habits.filter((h) => !h.archivedAt),
        schedule: plan.schedule ?? { period: 'week' as const, interval: 1 },
      }))
      .filter((slide) => slide.habits.length > 0),
    ...(activeIndependentHabits.length > 0
      ? [
          {
            key: 'independent',
            planId: '',
            name: '独立习惯',
            habits: activeIndependentHabits,
            schedule: null,
          },
        ]
      : []),
  ]

  if (slides.length === 0) return null

  const matchedIndex = slides.findIndex((slide) => slide.planId === activePlanId)
  const activeIndex = matchedIndex >= 0 ? matchedIndex : 0
  const current = slides[activeIndex]!
  const canSwitch = slides.length > 1

  const goToIndex = (index: number) => {
    if (index < 0 || index >= slides.length || index === activeIndex) return
    setActivePlanId(slides[index]!.planId)
  }

  const todayKey = getLocalDateKey()
  const activeDateKey = selectedDateKey ?? todayKey
  const isViewingToday = activeDateKey === todayKey
  const referenceDate = isViewingToday
    ? new Date()
    : parseLocalDateKeyNoon(activeDateKey)
  const completedCount = current.habits.filter((habit) => {
    const schedule = current.schedule ?? habit.schedule
    return calculateHabitProgress(habit, checkIns, referenceDate, schedule).isCompletedToday
  }).length

  return (
    <section
      id="today-habits"
      className="sd-card-bright mobile-habit-card min-w-0 scroll-mt-6 p-4 sm:p-6"
      onTouchStart={(event) => {
        if (!canSwitch || event.touches.length !== 1) return
        const touch = event.touches[0]!
        touchStartRef.current = { x: touch.clientX, y: touch.clientY }
      }}
      onTouchEnd={(event) => {
        const start = touchStartRef.current
        touchStartRef.current = null
        if (!canSwitch || !start || event.changedTouches.length !== 1) return
        const end = event.changedTouches[0]!
        const dx = end.clientX - start.x
        const dy = end.clientY - start.y
        if (Math.abs(dx) >= SWIPE_THRESHOLD_PX && Math.abs(dx) > Math.abs(dy) * 1.25) {
          if (dx < 0) goToIndex(activeIndex + 1)
          else goToIndex(activeIndex - 1)
        }
      }}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-base font-semibold text-primary">
              {current.name}
            </h2>
            {!isViewingToday ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent-strong tabular-nums">
                <span>{activeDateKey}</span>
                {onResetToday ? (
                  <button
                    type="button"
                    onClick={onResetToday}
                    className="underline decoration-accent-strong/50 underline-offset-2 hover:text-primary"
                  >
                    回今日
                  </button>
                ) : null}
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-xs text-secondary tabular-nums">
            当日完成情况 {completedCount} / {current.habits.length} 项
          </p>
        </div>

        {canSwitch ? (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              aria-label="上一个计划"
              disabled={activeIndex === 0}
              onClick={() => goToIndex(activeIndex - 1)}
              className="grid size-7 place-items-center rounded-lg text-sm text-secondary transition-colors hover:bg-subtle hover:text-primary disabled:opacity-30"
            >
              ‹
            </button>
            <button
              type="button"
              aria-label="下一个计划"
              disabled={activeIndex === slides.length - 1}
              onClick={() => goToIndex(activeIndex + 1)}
              className="grid size-7 place-items-center rounded-lg text-sm text-secondary transition-colors hover:bg-subtle hover:text-primary disabled:opacity-30"
            >
              ›
            </button>
          </div>
        ) : null}
      </div>

      <div className="border-t border-soft/75">
        <div className="divide-y divide-soft/75">
          {current.habits.map((habit) => (
            <HabitItem
              key={habit.id}
              habit={habit}
              selectedDateKey={activeDateKey}
            />
          ))}
        </div>
      </div>

      {canSwitch ? (
        <div
          role="tablist"
          aria-label="切换习惯计划"
          className="mt-3 flex items-center justify-center gap-1.5 pt-1"
        >
          {slides.map((slide, index) => {
            const isActive = index === activeIndex
            return (
              <button
                key={slide.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`切换到 ${slide.name}`}
                onClick={() => goToIndex(index)}
                className="flex items-center justify-center px-1 py-1.5"
              >
                <span
                  className={`block h-1.5 rounded-full transition-all duration-200 ${
                    isActive
                      ? 'w-4 bg-accent-strong'
                      : 'w-1.5 bg-soft hover:bg-accent/50'
                  }`}
                />
              </button>
            )
          })}
        </div>
      ) : null}
    </section>
  )
}
