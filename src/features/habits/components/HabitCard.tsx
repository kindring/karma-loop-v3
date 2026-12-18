import {
  CalendarIcon,
  CheckIcon,
  EditIcon,
  PlusIcon,
  SparklesIcon,
  TrashIcon,
} from '../../../components/icons'
import { calculateHabitProgress } from '../../../lib/habitProgress'
import { calculateHabitStreak, formatHabitStreakLabel } from '../../../lib/habitStreak'
import { formatSignedKarma } from '../../../lib/recordTags'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'
import type { Habit } from '../../../types/domain'
import { TimerHabitAction } from '../../../components/TimerHabitAction'
import { C2Stamp } from '../../../components/soft-doodle/C2ArtAssets'
import { HabitIcon } from './HabitIcon'

interface HabitCardProps {
  habit: Habit
  onEdit: (habit: Habit) => void
  onDelete: (habit: Habit) => void
  onOpenCalendar: (habit: Habit) => void
}

const periodLabelMap: Record<string, string> = {
  day: '今日',
  week: '本周',
  month: '本月',
}

const scheduleBadgeMap: Record<string, string> = {
  day: '每天',
  week: '每周',
  month: '每月',
}

export function HabitCard({
  habit,
  onEdit,
  onDelete,
  onOpenCalendar,
}: HabitCardProps) {
  const checkIns = usePrototypeStore((state) => state.checkIns)
  const tags = usePrototypeStore((state) => state.tags)
  const addCheckIn = usePrototypeStore((state) => state.addCheckIn)
  const plan = usePrototypeStore((state) =>
    state.habitPlans.find((item) =>
      item.habits.some((member) => member.id === habit.id),
    ),
  )

  const now = new Date()
  const effectiveSchedule = plan
    ? (plan.schedule ?? { period: 'week' as const, interval: 1 })
    : habit.schedule

  // Pure function progress calculation (HP-002, HP-003)
  const progress = calculateHabitProgress(
    habit,
    checkIns,
    now,
    effectiveSchedule,
  )
  const streak = calculateHabitStreak(habit, checkIns, now, effectiveSchedule)
  const streakLabel = formatHabitStreakLabel(streak)

  const habitTags = tags.filter((t) => habit.tagIds.includes(t.id))
  const effectivePeriod = plan?.schedule?.period ?? habit.schedule.period
  const periodPrefix = periodLabelMap[effectivePeriod] ?? '本周期'
  const scheduleBadge = scheduleBadgeMap[effectivePeriod] ?? '每周期'

  const isFullyAchieved =
    progress.periodTarget > 0 && progress.periodProgress >= progress.periodTarget

  const mobileMetaParts: string[] = [
    `${periodPrefix} ${progress.periodProgress} / ${progress.periodTarget} ${progress.unit}`,
  ]
  if (isFullyAchieved) {
    mobileMetaParts.push(`${periodPrefix}已达成`)
  } else if (streakLabel) {
    mobileMetaParts.push(streakLabel)
  } else if (progress.todayCount > 0) {
    mobileMetaParts.push(`今日 ${progress.todayCount} 次`)
  }

  return (
    <>
      {/* Mobile / Tablet (< 1024px): Editorial compact journal row inside single white sheet */}
      <div
        className={`flex items-center gap-3 px-3.5 py-3.5 transition-colors lg:hidden ${
          isFullyAchieved ? 'bg-accent-soft/25' : ''
        }`}
      >
        <button
          type="button"
          onClick={() => onOpenCalendar(habit)}
          aria-label={`查看${habit.name}月历与详情`}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
        >
          <HabitIcon iconId={habit.iconId} className="size-10 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
              <h3
                className={`text-[15px] font-semibold leading-snug ${
                  isFullyAchieved ? 'text-secondary' : 'text-primary'
                }`}
              >
                {habit.name}
              </h3>
              <span
                className={`text-xs font-semibold tabular-nums ${
                  streak.effectiveKarmaPoints < 0 ? 'text-negative' : 'text-positive'
                }`}
              >
                {formatSignedKarma(streak.effectiveKarmaPoints)}
              </span>
            </div>
            <p className="mt-0.5 text-xs leading-snug text-secondary tabular-nums">
              {mobileMetaParts.join(' · ')}
            </p>
            <div className="mt-1.5 h-[3px] w-full max-w-[140px] overflow-hidden rounded-full bg-subtle">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isFullyAchieved ? 'bg-positive' : 'bg-accent'
                }`}
                style={{ width: `${progress.progressPercent}%` }}
              />
            </div>
          </div>
        </button>

        <div className="shrink-0">
          {habit.timed ? (
            <TimerHabitAction
              habit={habit}
              disabled={false}
              completedToday={progress.isCompletedToday}
              compact
            />
          ) : (
            <button
              type="button"
              onClick={() => addCheckIn(habit.id)}
              disabled={!progress.canCheckIn}
              className={`inline-flex h-9 min-w-[68px] items-center justify-center gap-1 rounded-xl px-3 text-[13px] transition-all active:scale-95 ${
                !progress.canCheckIn
                  ? 'cursor-default bg-transparent font-medium text-positive'
                  : 'border border-accent/25 bg-accent-soft font-semibold text-accent-strong hover:bg-accent/20'
              }`}
            >
              {!progress.canCheckIn ? (
                <>
                  <CheckIcon className="size-3.5" />
                  <span>已完成</span>
                </>
              ) : habit.allowMultipleCheckInsPerDay ? (
                <span>{progress.buttonText === '再记录一次' ? '再记录一次' : '+ 1'}</span>
              ) : (
                <span>打卡</span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Desktop (>= 1024px): Preserved multi-column card layout */}
      <div className="sd-card-bright group relative hidden flex-col justify-between p-5 transition-all duration-200 hover:border-accent/40 lg:flex">
        <div>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`grid size-11 shrink-0 place-items-center rounded-xl transition-colors ${
                  isFullyAchieved
                    ? 'bg-accent-soft/60 text-positive'
                    : 'bg-subtle/70 text-primary group-hover:bg-accent-soft'
                }`}
              >
                <HabitIcon iconId={habit.iconId} className="size-8" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-semibold leading-snug text-primary">
                  {habit.name}
                </h3>
                {habit.description && (
                  <p className="mt-0.5 line-clamp-1 text-xs text-secondary">
                    {habit.description}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 opacity-70 transition-opacity group-hover:opacity-100">
              <button
                type="button"
                onClick={() => onOpenCalendar(habit)}
                className="rounded-lg p-1.5 text-secondary transition-colors hover:bg-accent-soft hover:text-accent-strong"
                title="查看月历"
                aria-label={`查看${habit.name}月历`}
              >
                <CalendarIcon className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => onEdit(habit)}
                className="rounded-lg p-1.5 text-secondary transition-colors hover:bg-subtle hover:text-primary"
                title="编辑习惯"
                aria-label="编辑习惯"
              >
                <EditIcon className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(habit)}
                className="rounded-lg p-1.5 text-secondary transition-colors hover:bg-rose-50 hover:text-negative"
                title="删除习惯"
                aria-label="删除习惯"
              >
                <TrashIcon className="size-4" />
              </button>
            </div>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="inline-flex items-center gap-1 rounded-lg bg-subtle px-2.5 py-1 font-medium text-primary">
              {scheduleBadge} {habit.target.count} {progress.unit}
            </span>

            <span
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium ${
                streak.effectiveKarmaPoints < 0
                  ? 'border-rose-200/60 bg-rose-50 text-negative'
                  : 'border-amber-200/60 bg-amber-50 text-amber-800'
              }`}
            >
              <SparklesIcon
                className={`size-3 ${
                  streak.effectiveKarmaPoints < 0 ? 'text-negative' : 'text-amber-600'
                }`}
              />
              {formatSignedKarma(streak.effectiveKarmaPoints)} Karma
            </span>

            {streakLabel ? (
              <span className="inline-flex items-center rounded-lg bg-accent-soft px-2 py-1 font-medium text-accent-strong">
                {streakLabel}
              </span>
            ) : null}

            {habitTags.map((tag) => (
              <span
                key={tag.id}
                className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium"
                style={{
                  backgroundColor: `${tag.color}15`,
                  color: tag.color,
                  border: `1px solid ${tag.color}30`,
                }}
              >
                #{tag.name}
              </span>
            ))}
          </div>

          <div className="mt-4 border-t border-soft pt-3.5">
            <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-secondary">
              <span>
                周期进度：
                <strong className="ml-0.5 font-semibold text-primary">
                  {progress.periodProgress} / {progress.periodTarget} {progress.unit}
                </strong>
              </span>
              <span
                className={
                  isFullyAchieved ? 'font-semibold text-positive' : 'text-secondary'
                }
              >
                {Math.round(progress.progressPercent)}%
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-subtle">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isFullyAchieved ? 'bg-positive' : 'bg-accent-strong'
                }`}
                style={{ width: `${progress.progressPercent}%` }}
              />
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-soft/75 pt-3">
          <div className="flex items-center gap-1.5 text-xs text-secondary">
            {isFullyAchieved ? (
              <C2Stamp text="已达成" size={34} className="shrink-0" />
            ) : null}
            {progress.isCompletedToday ? (
              <span className="inline-flex items-center gap-1 font-medium text-positive">
                <CheckIcon className="size-3.5" />
                今日已打卡 {progress.todayCount > 1 ? `(${progress.todayCount}次)` : ''}
              </span>
            ) : (
              <span>今日未打卡</span>
            )}
          </div>

          {habit.timed ? (
            <TimerHabitAction
              habit={habit}
              disabled={false}
              completedToday={progress.isCompletedToday}
            />
          ) : (
            <button
              type="button"
              onClick={() => addCheckIn(habit.id)}
              disabled={!progress.canCheckIn}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs transition-all duration-200 active:scale-95 ${
                !progress.canCheckIn
                  ? 'cursor-default bg-transparent font-medium text-positive'
                  : 'border border-accent/25 bg-accent-soft font-semibold text-accent-strong hover:bg-accent/20'
              }`}
            >
              {habit.allowMultipleCheckInsPerDay ? (
                <PlusIcon className="size-3.5" />
              ) : (
                <CheckIcon className="size-3.5" />
              )}
              {progress.buttonText}
            </button>
          )}
        </div>
      </div>
    </>
  )
}
