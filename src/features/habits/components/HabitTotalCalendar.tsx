import { useState } from 'react'
import { HabitLibraryIcon } from '../../../components/icons/HabitLibraryIcon'
import { isLegacyFlowerIcon } from '../../../components/icons/habitIconCatalog'
import { getLocalDateKey } from '../../../lib/date'
import { shiftCalendarMonth } from '../../../lib/habitCalendar'
import { getTotalHabitCalendarDays, selectTotalCalendarPreview } from '../../../lib/habitTotalCalendar'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'
import type { Habit } from '../../../types/domain'

const weekdays = ['一', '二', '三', '四', '五', '六', '日']

function DayMark({ completed, habits }: { completed: { habitId: string; checkInCount: number }[]; habits: Habit[] }) {
  const habitById = new Map(habits.map((habit) => [habit.id, habit]))
  const preview = selectTotalCalendarPreview(completed, habits)
  if (preview.length === 0) return null
  if (preview.length === 1) return <HabitLibraryIcon iconId={habitById.get(preview[0]!.habitId)?.iconId} className="size-7 sm:size-9" />

  const allFlowers = completed.every((item) => isLegacyFlowerIcon(habitById.get(item.habitId)?.iconId))
  if (allFlowers) {
    const sizes = ['size-7 sm:size-9', 'size-[22px] sm:size-[29px]', 'size-[18px] sm:size-[23px]']
    const rotations = ['', 'rotate-[25deg]', '-rotate-[25deg]']
    return (
      <span className="relative block size-7 overflow-hidden sm:size-9" aria-hidden="true">
        {preview.map((item, index) => (
          <span key={item.habitId} className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 ${rotations[index]}`}>
            <HabitLibraryIcon iconId={habitById.get(item.habitId)?.iconId} className={sizes[index]} />
          </span>
        ))}
      </span>
    )
  }

  const positions = ['left-0 -rotate-[18deg] opacity-80', 'left-2 rotate-[18deg] opacity-85 sm:left-3']

  return (
    <span className="relative block h-8 w-9 sm:h-10 sm:w-12" aria-hidden="true">
      {preview.map((item, index) => (
        <span key={item.habitId} className={`absolute top-0 ${positions[index]} mix-blend-multiply`}>
          <HabitLibraryIcon iconId={habitById.get(item.habitId)?.iconId} className="size-7 sm:size-9" />
        </span>
      ))}
    </span>
  )
}

export function HabitTotalCalendar({ habits, onBack }: { habits: Habit[]; onBack?: () => void }) {
  const [displayMonth, setDisplayMonth] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() + 1 }
  })
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null)
  const checkIns = usePrototypeStore((state) => state.checkIns)
  const now = new Date()
  const todayKey = getLocalDateKey(now)
  const days = getTotalHabitCalendarDays(habits, displayMonth.year, displayMonth.month, checkIns, now)
  const selectedDay = days.find((day) => day.dateKey === selectedDateKey && !day.isFuture && day.completedHabitCount > 0)
  const habitById = new Map(habits.map((habit) => [habit.id, habit]))

  const changeMonth = (offset: number) => {
    setDisplayMonth(({ year, month }) => shiftCalendarMonth(year, month, offset))
    setSelectedDateKey(null)
  }

  return (
    <section className="mx-auto w-full max-w-xl" aria-label="习惯总月历">
      <div className="mb-4 flex items-center gap-3">
        {onBack && <button type="button" onClick={onBack} aria-label="返回习惯列表" className="flex size-10 shrink-0 items-center justify-center rounded-xl text-primary hover:bg-subtle">
          <span aria-hidden="true" className="text-2xl leading-none">‹</span>
        </button>}
        <h2 className="min-w-0 flex-1 rounded-2xl border border-accent bg-accent-soft px-4 py-2 text-center text-lg font-semibold text-accent-strong">习惯总月历</h2>
        {onBack && <span className="size-10 shrink-0" aria-hidden="true" />}
      </div>

      <div className="overflow-hidden rounded-3xl border border-accent bg-card shadow-sm">
        <div className="flex items-center justify-between border-b border-soft px-3 py-2 sm:px-5">
          <button type="button" onClick={() => changeMonth(-1)} aria-label="上个月" className="flex size-10 items-center justify-center rounded-xl text-secondary hover:bg-subtle hover:text-primary"><span aria-hidden="true" className="text-2xl leading-none">‹</span></button>
          <h3 className="text-base font-semibold text-primary" aria-live="polite">{displayMonth.year}年{displayMonth.month}月</h3>
          <button type="button" onClick={() => changeMonth(1)} aria-label="下个月" className="flex size-10 items-center justify-center rounded-xl text-secondary hover:bg-subtle hover:text-primary"><span aria-hidden="true" className="text-2xl leading-none">›</span></button>
        </div>
        <div className="grid grid-cols-7 border-b border-soft text-center text-xs font-medium text-secondary">
          {weekdays.map((day) => <span key={day} className="py-3">{day}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-px bg-soft">
          {days.map((date, index) => {
            const canOpen = date.isCurrentMonth && !date.isFuture && date.completedHabitCount > 0
            const content = date.isCurrentMonth && <>
              <span className={`text-xs leading-none ${date.dateKey === todayKey ? 'font-bold text-accent-strong' : 'text-secondary'}`}>{date.day}</span>
              {canOpen && <span className="mt-1 flex items-center justify-center"><DayMark completed={date.completedHabits} habits={habits} /></span>}
            </>
            const className = `relative flex aspect-[0.72] min-w-0 flex-col items-center overflow-hidden bg-card px-0.5 pt-1.5 sm:aspect-square sm:pt-2 ${canOpen ? 'hover:bg-accent-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-strong' : ''}`
            return canOpen ? (
              <button key={date.dateKey} type="button" className={className} onClick={() => setSelectedDateKey((selected) => selected === date.dateKey ? null : date.dateKey)} aria-label={`${date.dateKey}，完成${date.completedHabitCount}个习惯`} aria-expanded={selectedDay?.dateKey === date.dateKey} aria-controls="habit-total-day-details">{content}</button>
            ) : (
              <div key={date.dateKey || `empty-${index}`} className={className}>{content}</div>
            )
          })}
        </div>
      </div>

      {selectedDay && <div id="habit-total-day-details" className="mt-4 rounded-2xl border border-soft bg-card p-4 shadow-sm">
        <h3 className="font-semibold text-primary">{displayMonth.month}月{selectedDay.day}日</h3>
        <ul className="mt-3 space-y-2">
          {selectedDay.completedHabits.map((item) => {
            const habit = habitById.get(item.habitId)!
            return <li key={item.habitId} className="flex min-w-0 items-center gap-3 rounded-xl bg-subtle px-3 py-2">
              <HabitLibraryIcon iconId={habit.iconId} className="size-7 shrink-0 sm:size-9" />
              <span className="min-w-0 flex-1 break-words text-sm text-primary">{habit.name}</span>
              <span className="shrink-0 text-sm text-secondary">{item.checkInCount} 次</span>
            </li>
          })}
        </ul>
      </div>}
    </section>
  )
}
