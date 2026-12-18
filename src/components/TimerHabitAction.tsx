import { useEffect, useState } from 'react'
import { CheckIcon, CloseIcon } from './icons'
import { useBackHandler } from '../lib/native/backButton'
import { useVisualViewport } from '../lib/useVisualViewport'
import {
  buildTimerDurationSuggestions,
  formatTimerMinutesShort,
  readLastTimerDuration,
  saveLastTimerDuration,
} from '../lib/timerDurationPrefs'
import { usePrototypeStore } from '../stores/usePrototypeStore'
import type { Habit } from '../types/domain'

function parseValidMinutes(value: string): number | null {
  const minutes = Number(value)
  return Number.isSafeInteger(minutes) && minutes > 0 ? minutes : null
}

export function TimerHabitAction({
  habit,
  disabled,
  completedToday = false,
  compact = false,
}: {
  habit: Habit
  disabled: boolean
  completedToday?: boolean
  compact?: boolean
}) {
  const expectedMinutes = habit.expectedDurationMinutes ?? 30
  const scopeKey = `habit:${habit.id}`

  const readInitialMinutes = () => {
    const saved = readLastTimerDuration(scopeKey)
    return typeof saved === 'number' ? saved : expectedMinutes
  }

  const [selectedMinutes, setSelectedMinutes] = useState<number>(readInitialMinutes)
  const [lastMinutes, setLastMinutes] = useState<number | null>(() => {
    const saved = readLastTimerDuration(scopeKey)
    return typeof saved === 'number' ? saved : null
  })
  const [pickerOpen, setPickerOpen] = useState(false)
  const [minutesInput, setMinutesInput] = useState(() => String(readInitialMinutes()))
  const [error, setError] = useState('')
  const start = usePrototypeStore((state) => state.startHabitTimer)
  const running = usePrototypeStore((state) =>
    state.timedActivities.some((item) => item.habitId === habit.id && !item.endedAt),
  )
  const visibleViewport = useVisualViewport(pickerOpen)

  useEffect(() => {
    const saved = readLastTimerDuration(`habit:${habit.id}`)
    const savedNum = typeof saved === 'number' ? saved : null
    const initial = savedNum ?? expectedMinutes
    setLastMinutes(savedNum)
    setSelectedMinutes(initial)
    setMinutesInput(String(initial))
    setPickerOpen(false)
    setError('')
  }, [habit.id, expectedMinutes])

  const closePicker = () => {
    setPickerOpen(false)
    setError('')
  }

  useBackHandler(pickerOpen, closePicker)

  const openPicker = () => {
    const saved = readLastTimerDuration(scopeKey)
    setLastMinutes(typeof saved === 'number' ? saved : null)
    setMinutesInput(String(selectedMinutes))
    setError('')
    setPickerOpen(true)
  }

  const startWithMinutes = (minutes: number): boolean => {
    const now = new Date()
    const deadline = new Date(now.getTime() + minutes * 60_000)
    if (!Number.isFinite(deadline.getTime()) || deadline <= now) {
      setError('请输入有效的分钟数')
      return false
    }
    if (!start(habit.id, deadline.toISOString(), now)) {
      setError('暂时无法开始计时')
      return false
    }
    saveLastTimerDuration(scopeKey, minutes)
    setLastMinutes(minutes)
    setSelectedMinutes(minutes)
    setPickerOpen(false)
    setError('')
    return true
  }

  const handleConfirmDuration = (event: React.FormEvent) => {
    event.preventDefault()
    const minutes = parseValidMinutes(minutesInput)
    if (minutes === null) {
      setError('请输入大于 0 的整数分钟数')
      return
    }
    if (!Number.isFinite(new Date(Date.now() + minutes * 60_000).getTime())) {
      setError('请输入有效的分钟数')
      return
    }
    setSelectedMinutes(minutes)
    setPickerOpen(false)
    setError('')
  }

  const handleConfirmAndStart = () => {
    const minutes = parseValidMinutes(minutesInput)
    if (minutes === null) {
      setError('请输入大于 0 的整数分钟数')
      return
    }
    startWithMinutes(minutes)
  }

  const suggestions = buildTimerDurationSuggestions(
    [expectedMinutes, 15, 30, 45, 60],
    lastMinutes,
  )

  const pickerDialog = pickerOpen ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${habit.name}选择时长`}
      className="fixed inset-x-0 top-0 z-50 flex h-[100dvh] items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
      style={
        visibleViewport
          ? { top: visibleViewport.top, height: visibleViewport.height }
          : undefined
      }
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closePicker()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') closePicker()
      }}
    >
      <form
        noValidate
        onSubmit={handleConfirmDuration}
        className="w-full max-w-sm rounded-t-2xl border border-b-0 border-soft bg-card shadow-2xl sm:rounded-2xl sm:border-b"
      >
        <div className="flex items-center justify-between border-b border-soft/70 px-4 py-3">
          <button
            type="button"
            onClick={closePicker}
            aria-label="关闭"
            className="grid size-8 place-items-center rounded-lg text-secondary hover:bg-subtle"
          >
            <CloseIcon className="size-4" />
          </button>
          <span className="truncate text-sm font-semibold text-primary">
            {habit.name} · 时长
          </span>
          <span className="size-8" aria-hidden="true" />
        </div>

        <div className="space-y-3.5 px-5 py-4">
          {/* Direct numeric custom input */}
          <div className="flex items-center gap-2 rounded-xl border border-soft bg-subtle/60 px-4 py-2.5 focus-within:border-accent">
            <input
              id={`timer-minutes-${habit.id}`}
              type="number"
              min="1"
              step="1"
              inputMode="numeric"
              aria-label="自定义时长（分钟）"
              value={minutesInput}
              onChange={(event) => {
                setMinutesInput(event.target.value)
                setError('')
              }}
              className="w-full min-w-0 bg-transparent text-center text-2xl font-bold tabular-nums text-primary focus:outline-none"
            />
            <span className="shrink-0 text-sm font-medium text-secondary">分钟</span>
          </div>

          {/* Last-used + default preset chips */}
          <div className="flex flex-wrap gap-2" aria-label="推荐时长">
            {suggestions.map(({ minutes, isLast }) => {
              const active = parseValidMinutes(minutesInput) === minutes
              return (
                <button
                  key={minutes}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSelectedMinutes(minutes)
                    setMinutesInput(String(minutes))
                    setError('')
                    setPickerOpen(false)
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium tabular-nums transition-colors ${
                    active
                      ? 'bg-accent-soft font-semibold text-accent-strong'
                      : 'bg-subtle/65 text-secondary hover:bg-subtle hover:text-primary'
                  }`}
                >
                  {isLast
                    ? `上次 ${formatTimerMinutesShort(minutes)}`
                    : formatTimerMinutesShort(minutes)}
                </button>
              )
            })}
          </div>

          {error ? (
            <p role="alert" className="text-xs text-negative">
              {error}
            </p>
          ) : null}
        </div>

        <div className="flex gap-2 border-t border-soft/70 px-5 pt-3 pb-[max(0.875rem,var(--kl-safe-bottom))]">
          <button
            type="submit"
            className="h-10 flex-1 rounded-xl border border-soft bg-subtle/60 px-3 text-sm font-medium text-primary hover:bg-subtle"
          >
            确定
          </button>
          <button
            type="button"
            onClick={handleConfirmAndStart}
            className="h-10 flex-1 rounded-xl bg-accent-strong px-3 text-sm font-semibold text-white hover:bg-accent"
          >
            立即开始
          </button>
        </div>
      </form>
    </div>
  ) : null

  if (compact) {
    return (
      <div className="flex shrink-0 flex-col items-end gap-1">
        <button
          type="button"
          onClick={() => startWithMinutes(selectedMinutes)}
          disabled={disabled || running}
          className={`inline-flex h-9 min-w-[68px] shrink-0 items-center justify-center gap-1 rounded-xl px-3 text-[13px] transition-colors active:scale-95 ${
            running
              ? 'cursor-default bg-subtle font-medium text-accent-strong'
              : disabled
                ? 'cursor-default bg-transparent font-medium text-positive'
                : 'border border-accent/25 bg-accent-soft font-semibold text-accent-strong hover:bg-accent/20'
          }`}
        >
          {running ? (
            '进行中'
          ) : disabled ? (
            <>
              <CheckIcon className="size-3.5" />
              <span>已完成</span>
            </>
          ) : completedToday ? (
            '再记录一次'
          ) : (
            '开始'
          )}
        </button>
        {!running && !disabled ? (
          <button
            type="button"
            aria-label={`${habit.name}选择时长`}
            onClick={openPicker}
            className="inline-flex items-center gap-0.5 rounded-md px-1 py-0.5 text-[11px] font-medium tabular-nums text-secondary transition-colors hover:bg-subtle hover:text-primary"
          >
            <span>{formatTimerMinutesShort(selectedMinutes)}</span>
            <span aria-hidden="true" className="text-[10px] opacity-70">
              ▾
            </span>
          </button>
        ) : null}
        {error && !pickerOpen ? (
          <span
            role="alert"
            className="max-w-[9rem] text-right text-[11px] text-negative"
          >
            {error}
          </span>
        ) : null}
        {pickerDialog}
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      {!running && !disabled ? (
        <button
          type="button"
          aria-label={`${habit.name}选择时长`}
          onClick={openPicker}
          className="inline-flex items-center gap-1 rounded-lg border border-soft bg-card px-2.5 py-1.5 text-xs font-medium tabular-nums text-secondary transition-colors hover:bg-subtle hover:text-primary"
        >
          <span>{formatTimerMinutesShort(selectedMinutes)}</span>
          <span aria-hidden="true" className="text-[10px] opacity-70">
            ▾
          </span>
        </button>
      ) : null}
      <button
        type="button"
        onClick={() => startWithMinutes(selectedMinutes)}
        disabled={disabled || running}
        className="check-in-button shrink-0"
      >
        {running ? (
          '进行中'
        ) : disabled ? (
          <>
            <CheckIcon className="size-3.5" />
            <span>已完成</span>
          </>
        ) : completedToday ? (
          '再记录一次'
        ) : (
          '开始'
        )}
      </button>
      {error && !pickerOpen ? (
        <span role="alert" className="w-full text-right text-xs text-negative">
          {error}
        </span>
      ) : null}
      {pickerDialog}
    </div>
  )
}
