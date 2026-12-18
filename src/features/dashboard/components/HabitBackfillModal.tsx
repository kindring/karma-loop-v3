import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'
import type { Habit } from '../../../types/domain'

const QUICK_TIMES = ['08:00', '12:00', '18:00', '21:00'] as const
const BASE_DURATIONS = [15, 25, 30, 45, 60] as const

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function combineDateAndTime(dateKey: string, timeStr: string): Date | null {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim())
  const tm = /^(\d{2}):(\d{2})$/.exec(timeStr.trim())
  if (!dm || !tm) return null
  const date = new Date(
    Number(dm[1]),
    Number(dm[2]) - 1,
    Number(dm[3]),
    Number(tm[1]),
    Number(tm[2]),
    0,
    0,
  )
  return Number.isFinite(date.getTime()) ? date : null
}

function addMinutesToTimeStr(timeStr: string, minutes: number): string {
  const tm = /^(\d{2}):(\d{2})$/.exec(timeStr.trim())
  if (!tm) return timeStr
  const total = Number(tm[1]) * 60 + Number(tm[2]) + minutes
  const clamped = Math.max(0, Math.min(23 * 60 + 59, total))
  return `${pad2(Math.floor(clamped / 60))}:${pad2(clamped % 60)}`
}

export function HabitBackfillModal({
  habit,
  selectedDateKey,
  onClose,
}: {
  habit: Habit
  selectedDateKey: string
  onClose: () => void
}) {
  const addCheckIn = usePrototypeStore((state) => state.addCheckIn)
  const backfillTimedActivity = usePrototypeStore(
    (state) => state.backfillTimedActivity,
  )

  const defaultDuration = habit.expectedDurationMinutes ?? 30
  const durationOptions = useMemo(() => {
    const set = new Set<number>(BASE_DURATIONS)
    if (habit.expectedDurationMinutes && habit.expectedDurationMinutes > 0) {
      set.add(habit.expectedDurationMinutes)
    }
    return [...set].sort((a, b) => a - b)
  }, [habit.expectedDurationMinutes])

  const defaultClock = useMemo(() => {
    const now = new Date()
    return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`
  }, [])

  const [timeStr, setTimeStr] = useState(defaultClock)
  const [durationMinutes, setDurationMinutes] = useState(defaultDuration)
  const [endTimeStr, setEndTimeStr] = useState(() =>
    addMinutesToTimeStr(defaultClock, defaultDuration),
  )
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const handleStartTimeChange = (nextStart: string) => {
    setTimeStr(nextStart)
    if (habit.timed) {
      setEndTimeStr(addMinutesToTimeStr(nextStart, durationMinutes))
    }
    setError('')
  }

  const handleSelectDuration = (minutes: number) => {
    setDurationMinutes(minutes)
    setEndTimeStr(addMinutesToTimeStr(timeStr, minutes))
    setError('')
  }

  const handleEndTimeChange = (nextEnd: string) => {
    setEndTimeStr(nextEnd)
    const s = combineDateAndTime(selectedDateKey, timeStr)
    const e = combineDateAndTime(selectedDateKey, nextEnd)
    if (s && e && e >= s) {
      setDurationMinutes(Math.round((e.getTime() - s.getTime()) / 60_000))
    }
    setError('')
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const now = new Date()
    if (habit.timed) {
      const start = combineDateAndTime(selectedDateKey, timeStr)
      const end = combineDateAndTime(selectedDateKey, endTimeStr)
      if (!start || !end) {
        setError('请选择有效的起止时间')
        return
      }
      if (end < start) {
        setError('结束时间不能早于开始时间')
        return
      }
      if (end > now) {
        setError('补录时间不能晚于当前时间')
        return
      }
      const ok = backfillTimedActivity(
        habit.name,
        start.toISOString(),
        end.toISOString(),
        habit.tagIds,
        habit.id,
        note,
      )
      if (ok) onClose()
      else setError('补录失败，请检查时间范围')
      return
    }

    const occurred = combineDateAndTime(selectedDateKey, timeStr)
    if (!occurred) {
      setError('请选择有效时间')
      return
    }
    if (occurred > now) {
      setError('补录时间不能晚于当前时间')
      return
    }
    addCheckIn(habit.id, occurred, note)
    onClose()
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`补录 ${habit.name}`}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-sm space-y-3.5 rounded-2xl border border-soft bg-card p-5 shadow-2xl"
      >
        <div>
          <h2 className="text-base font-semibold text-primary">
            补录 · {habit.name}
          </h2>
          <p className="mt-0.5 text-xs text-secondary tabular-nums">
            补录日期：{selectedDateKey}
          </p>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-secondary">
            {habit.timed ? '开始时间' : '打卡时间'}
            <input
              type="time"
              value={timeStr}
              onChange={(event) => handleStartTimeChange(event.target.value)}
              required
              className="mt-1 w-full rounded-xl border border-soft bg-subtle px-3 py-2 text-sm text-primary tabular-nums focus:border-accent focus:outline-none"
            />
          </label>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_TIMES.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handleStartTimeChange(preset)}
                className={`rounded-lg px-2.5 py-1 text-xs tabular-nums transition-colors ${
                  timeStr === preset
                    ? 'bg-accent-soft font-semibold text-accent-strong'
                    : 'border border-soft bg-subtle/60 text-secondary hover:text-primary'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        {habit.timed ? (
          <div className="space-y-2">
            <div className="text-xs font-medium text-secondary">快速选择时长</div>
            <div className="flex flex-wrap gap-1.5">
              {durationOptions.map((minutes) => (
                <button
                  key={minutes}
                  type="button"
                  onClick={() => handleSelectDuration(minutes)}
                  className={`rounded-lg px-2.5 py-1 text-xs tabular-nums transition-colors ${
                    durationMinutes === minutes
                      ? 'bg-accent-strong font-semibold text-white'
                      : 'border border-soft bg-subtle/60 text-secondary hover:text-primary'
                  }`}
                >
                  {minutes} 分钟
                </button>
              ))}
            </div>
            <label className="block text-xs font-medium text-secondary">
              结束时间
              <input
                type="time"
                value={endTimeStr}
                onChange={(event) => handleEndTimeChange(event.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-soft bg-subtle px-3 py-2 text-sm text-primary tabular-nums focus:border-accent focus:outline-none"
              />
            </label>
          </div>
        ) : null}

        <label className="block text-xs font-medium text-secondary">
          备注
          <input
            type="text"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={120}
            placeholder="补充记录说明"
            className="mt-1 w-full rounded-xl border border-soft bg-subtle px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
          />
        </label>

        {error ? (
          <p role="alert" className="text-xs text-negative">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-3.5 py-2 text-xs font-medium text-secondary hover:bg-subtle"
          >
            取消
          </button>
          <button
            type="submit"
            className="rounded-xl bg-accent-strong px-4 py-2 text-xs font-semibold text-white hover:bg-accent"
          >
            确认补录
          </button>
        </div>
      </form>
    </div>
  )
}
