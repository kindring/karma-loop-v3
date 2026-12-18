import { useState } from 'react'
import { getLocalDateKey, parseLocalDateKeyNoon } from '../../../lib/date'
import { calculateHabitProgress } from '../../../lib/habitProgress'
import {
  calculateHabitStreak,
  formatHabitStreakLabel,
} from '../../../lib/habitStreak'
import { formatSignedKarma } from '../../../lib/recordTags'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'
import type { Habit } from '../../../types/domain'
import { CheckIcon } from '../../../components/icons'
import { TimerHabitAction } from '../../../components/TimerHabitAction'
import { HabitLibraryIcon } from '../../../components/icons/HabitLibraryIcon'
import { HabitBackfillModal } from './HabitBackfillModal'

const periodLabelMap: Record<string, string> = {
  day: '当日',
  week: '本周',
  month: '本月',
}

const pastPeriodLabelMap: Record<string, string> = {
  day: '当日',
  week: '当周',
  month: '当月',
}

export function HabitItem({
  habit,
  selectedDateKey,
}: {
  habit: Habit
  selectedDateKey?: string
}) {
  const checkIns = usePrototypeStore((state) => state.checkIns)
  const addCheckIn = usePrototypeStore((state) => state.addCheckIn)
  const [backfillOpen, setBackfillOpen] = useState(false)
  const plan = usePrototypeStore((state) =>
    state.habitPlans.find((item) =>
      item.habits.some((member) => member.id === habit.id),
    ),
  )
  const todayKey = getLocalDateKey()
  const activeDateKey = selectedDateKey ?? todayKey
  const isViewingToday = activeDateKey === todayKey
  const isFutureDate = activeDateKey > todayKey
  const referenceDate = isViewingToday
    ? new Date()
    : parseLocalDateKeyNoon(activeDateKey)
  const effectiveSchedule = plan
    ? (plan.schedule ?? { period: 'week' as const, interval: 1 })
    : habit.schedule

  // HP-001 ~ HP-003: Pure function calculation
  const progressResult = calculateHabitProgress(
    habit,
    checkIns,
    referenceDate,
    effectiveSchedule,
  )
  const streak = calculateHabitStreak(
    habit,
    checkIns,
    referenceDate,
    effectiveSchedule,
  )
  const streakLabel = formatHabitStreakLabel(streak)

  const {
    todayCount,
    isCompletedToday,
    canCheckIn,
    buttonText,
    periodProgress,
    periodTarget,
    unit,
  } = progressResult
  const karmaToneClass =
    streak.effectiveKarmaPoints > 0
      ? 'text-positive'
      : streak.effectiveKarmaPoints < 0
        ? 'text-negative'
        : 'text-secondary'

  const periodLabel = (isViewingToday ? periodLabelMap : pastPeriodLabelMap)[
    effectiveSchedule.period
  ] ?? '本周期'
  const isCycleAchieved = periodTarget > 0 && periodProgress >= periodTarget
  const showCycleMeta = effectiveSchedule.period !== 'day'

  const todayStatusText = habit.allowMultipleCheckInsPerDay
    ? todayCount > 0
      ? `当日 ${todayCount} 次`
      : '当日未打卡'
    : isCompletedToday
      ? '当日已完成'
      : '当日待打卡'

  const backfillLabel = habit.allowMultipleCheckInsPerDay ? '补录 +1' : '补录'
  const canBackfill = canCheckIn && !isFutureDate

  return (
    <article className="py-3 first:pt-3 last:pb-0 sm:py-3.5 sm:first:pt-3.5">
      <div className="flex min-w-0 items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex min-w-0 items-center gap-3 sm:gap-3.5">
          <div className="grid size-10 shrink-0 place-items-center sm:size-12">
            <HabitLibraryIcon
              iconId={habit.iconId}
              className="size-10 sm:size-12"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h3
                className={`break-words text-sm leading-snug font-semibold sm:text-[15px] ${
                  isCompletedToday && !habit.allowMultipleCheckInsPerDay
                    ? 'text-secondary'
                    : 'text-primary'
                }`}
              >
                {habit.name}
              </h3>
              <span
                className={`text-[11px] font-semibold tabular-nums sm:text-xs ${karmaToneClass}`}
              >
                {formatSignedKarma(streak.effectiveKarmaPoints)}
                <span className="hidden sm:inline"> Karma</span>
              </span>
              {streakLabel ? (
                <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-medium text-accent-strong sm:text-[11px]">
                  {streakLabel}
                </span>
              ) : null}
            </div>

            {/* 清晰区分「今日状态」与「周期目标状态」 */}
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] leading-snug text-secondary tabular-nums sm:text-xs">
              <span
                className={
                  isCompletedToday && !habit.allowMultipleCheckInsPerDay
                    ? 'text-positive'
                    : undefined
                }
              >
                {todayStatusText}
              </span>
              {showCycleMeta ? (
                <>
                  <span aria-hidden="true" className="text-muted">
                    ·
                  </span>
                  {isCycleAchieved ? (
                    <span className="font-medium text-positive">
                      {periodLabel}已达标 ({periodProgress}/{periodTarget}{' '}
                      {unit})
                    </span>
                  ) : (
                    <span>
                      {periodLabel} {periodProgress}/{periodTarget} {unit}
                    </span>
                  )}
                </>
              ) : null}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center">
          {!isViewingToday ? (
            <button
              type="button"
              disabled={!canBackfill}
              onClick={() => setBackfillOpen(true)}
              aria-label={
                isFutureDate
                  ? '未来日期不可补录'
                  : !canCheckIn
                    ? '当日已完成'
                    : `${backfillLabel} ${habit.name}`
              }
              className="check-in-button shrink-0"
            >
              {isFutureDate ? (
                <span>未到日期</span>
              ) : !canCheckIn ? (
                <>
                  <CheckIcon className="size-3.5" />
                  <span>已完成</span>
                </>
              ) : (
                <span>{backfillLabel}</span>
              )}
            </button>
          ) : habit.timed ? (
            <TimerHabitAction
              habit={habit}
              disabled={false}
              completedToday={isCompletedToday}
            />
          ) : (
            <button
              type="button"
              disabled={!canCheckIn}
              onClick={() => addCheckIn(habit.id)}
              aria-label={buttonText}
              className="check-in-button shrink-0"
            >
              {!canCheckIn ? (
                <>
                  <CheckIcon className="size-3.5" />
                  <span>已完成</span>
                </>
              ) : (
                <>
                  <span className="sm:hidden">
                    {habit.allowMultipleCheckInsPerDay
                      ? buttonText === '再记录一次'
                        ? '再记录一次'
                        : '＋1'
                      : '打卡'}
                  </span>
                  <span className="hidden sm:inline">{buttonText}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
      {backfillOpen ? (
        <HabitBackfillModal
          habit={habit}
          selectedDateKey={activeDateKey}
          onClose={() => setBackfillOpen(false)}
        />
      ) : null}
    </article>
  )
}
