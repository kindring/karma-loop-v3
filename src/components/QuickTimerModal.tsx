import { useEffect, useState } from 'react'
import { useVisualViewport } from '../lib/useVisualViewport'
import { useBackHandler } from '../lib/native/backButton'
import {
  buildTimerDurationSuggestions,
  formatTimerMinutesShort,
  readLastTimerDuration,
  saveLastTimerDuration,
  type SavedTimerDuration,
} from '../lib/timerDurationPrefs'
import { CloseIcon } from './icons'
import { TagMultiSelect } from './TagMultiSelect'
import { usePrototypeStore } from '../stores/usePrototypeStore'

const QUICK_TIMER_SCOPE = 'quick-event'
const QUICK_TIMER_DEFAULTS = [15, 30, 45, 60] as const

export function QuickTimerModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean
  onClose: () => void
}) {
  const [title, setTitle] = useState('')
  const [tagIds, setTagIds] = useState<string[]>([])
  const [lastSaved, setLastSaved] = useState<SavedTimerDuration | null>(null)
  const [isManual, setIsManual] = useState(false)
  const [minutesInput, setMinutesInput] = useState('30')
  const [activeAux, setActiveAux] = useState<'duration' | 'tags' | null>(null)
  const [error, setError] = useState('')
  const tags = usePrototypeStore((state) => state.tags)
  const addOrReuseTag = usePrototypeStore((state) => state.addOrReuseTag)
  const startEventTimer = usePrototypeStore((state) => state.startEventTimer)
  const visibleViewport = useVisualViewport(isOpen)

  useEffect(() => {
    if (!isOpen) return
    const saved = readLastTimerDuration(QUICK_TIMER_SCOPE)
    setLastSaved(saved)
    if (saved === 'manual') {
      setIsManual(true)
      setMinutesInput('30')
    } else if (typeof saved === 'number') {
      setIsManual(false)
      setMinutesInput(String(saved))
    } else {
      setIsManual(false)
      setMinutesInput('30')
    }
    setActiveAux(null)
    setError('')
  }, [isOpen])

  const close = () => {
    setTitle('')
    setTagIds([])
    setActiveAux(null)
    setError('')
    onClose()
  }

  useBackHandler(isOpen, close)
  if (!isOpen) return null

  const parsedMinutes = Number(minutesInput)
  const validMinutes =
    Number.isSafeInteger(parsedMinutes) && parsedMinutes > 0 ? parsedMinutes : null
  const durationLabel = isManual
    ? '手动结束'
    : validMinutes
      ? `${formatTimerMinutesShort(validMinutes)}后`
      : '输入分钟数'
  const suggestions = buildTimerDurationSuggestions(
    QUICK_TIMER_DEFAULTS,
    typeof lastSaved === 'number' ? lastSaved : null,
  )
  const selectedTags = tags
    .filter((tag) => tagIds.includes(tag.id))
    .map((tag) => tag.name)
    .join('、')

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const now = new Date()
    if (!title.trim()) {
      setError('输入名称')
      return
    }
    if (!isManual && validMinutes === null) {
      setError('输入有效的分钟数')
      setActiveAux('duration')
      return
    }
    const deadline = isManual
      ? null
      : new Date(now.getTime() + validMinutes! * 60_000)
    if (deadline && !Number.isFinite(deadline.getTime())) {
      setError('输入有效的分钟数')
      setActiveAux('duration')
      return
    }
    const autoEndAt = isManual ? null : deadline!.toISOString()
    if (startEventTimer(title, tagIds, autoEndAt, now)) {
      saveLastTimerDuration(QUICK_TIMER_SCOPE, isManual ? 'manual' : validMinutes!)
      close()
    } else {
      setError('暂时无法开始计时')
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="开始计时"
      className="fixed inset-x-0 top-0 z-50 flex h-[100dvh] items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
      style={
        visibleViewport
          ? { top: visibleViewport.top, height: visibleViewport.height }
          : undefined
      }
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div
        className="flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-b-0 border-soft bg-card shadow-2xl sm:max-h-[calc(100dvh-2rem)] sm:rounded-2xl sm:border-b"
        style={
          visibleViewport
            ? { maxHeight: Math.min(visibleViewport.height, 720) }
            : undefined
        }
      >
        <div className="flex shrink-0 items-center justify-between border-b border-soft/70 px-5 py-3">
          <button
            type="button"
            onClick={close}
            aria-label="取消"
            className="grid size-9 place-items-center rounded-lg text-secondary hover:bg-subtle"
          >
            <CloseIcon className="size-5" />
          </button>
          <h2 className="text-base font-semibold text-primary">开始计时</h2>
          <span className="size-9" aria-hidden="true" />
        </div>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4">
            <label className="block text-xs font-medium text-secondary">
              名称
              <input
                autoFocus
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value)
                  setError('')
                }}
                className="mt-1.5 w-full rounded-xl border border-soft bg-subtle/60 px-3.5 py-3 text-base text-primary focus:outline-2 focus:outline-accent"
              />
            </label>

            <div>
              <button
                type="button"
                aria-expanded={activeAux === 'duration'}
                onClick={() =>
                  setActiveAux(activeAux === 'duration' ? null : 'duration')
                }
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-soft bg-subtle/50 px-3.5 py-2.5 text-left text-sm text-primary"
              >
                <span>时长</span>
                <span className="font-medium text-accent-strong tabular-nums">
                  {durationLabel}
                </span>
              </button>

              <div
                inert={activeAux !== 'duration'}
                aria-hidden={activeAux !== 'duration'}
                className={`grid transition-[grid-template-rows,opacity] duration-150 motion-reduce:transition-none ${
                  activeAux === 'duration'
                    ? 'grid-rows-[1fr] opacity-100'
                    : 'grid-rows-[0fr] opacity-0'
                }`}
              >
                <div className="min-h-0 overflow-hidden">
                  <div className="space-y-3 pt-3">
                    {/* Direct tap-to-edit custom minutes input */}
                    <div className="flex items-center gap-2 rounded-xl border border-soft bg-subtle/55 px-3.5 py-2 focus-within:border-accent">
                      <input
                        type="number"
                        min="1"
                        step="1"
                        inputMode="numeric"
                        aria-label="自定义时长（分钟）"
                        placeholder="点此输入分钟数"
                        value={isManual ? '' : minutesInput}
                        onFocus={() => {
                          if (isManual) setIsManual(false)
                        }}
                        onChange={(event) => {
                          setIsManual(false)
                          setMinutesInput(event.target.value)
                          setError('')
                        }}
                        className="w-full min-w-0 bg-transparent text-center text-lg font-semibold tabular-nums text-primary placeholder:text-sm placeholder:font-normal placeholder:text-muted focus:outline-none"
                      />
                      <span className="shrink-0 text-xs font-medium text-secondary">
                        分钟
                      </span>
                    </div>

                    {/* Last-used + default preset recommendations + manual end */}
                    <div className="flex flex-wrap gap-2" aria-label="推荐时长">
                      {suggestions.map(({ minutes, isLast }) => {
                        const active = !isManual && validMinutes === minutes
                        return (
                          <button
                            key={minutes}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              setIsManual(false)
                              setMinutesInput(String(minutes))
                              setError('')
                            }}
                            className={`rounded-lg px-3 py-1.5 text-xs font-medium tabular-nums transition-colors ${
                              active
                                ? 'bg-accent-soft font-semibold text-accent-strong'
                                : 'bg-subtle/60 text-secondary hover:bg-subtle hover:text-primary'
                            }`}
                          >
                            {isLast ? `上次 ${formatTimerMinutesShort(minutes)}` : formatTimerMinutesShort(minutes)}
                          </button>
                        )
                      })}
                      <button
                        type="button"
                        aria-pressed={isManual}
                        onClick={() => {
                          setIsManual(true)
                          setError('')
                        }}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                          isManual
                            ? 'bg-accent-soft font-semibold text-accent-strong'
                            : 'bg-subtle/60 text-secondary hover:bg-subtle hover:text-primary'
                        }`}
                      >
                        {lastSaved === 'manual' ? '上次 手动结束' : '手动结束'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <button
                type="button"
                aria-expanded={activeAux === 'tags'}
                onClick={() => setActiveAux(activeAux === 'tags' ? null : 'tags')}
                className="flex w-full items-center justify-between gap-3 py-1 text-left text-sm text-secondary"
              >
                <span>标签</span>
                <span className="min-w-0 truncate text-right text-accent-strong">
                  {selectedTags}
                </span>
              </button>
              <div
                inert={activeAux !== 'tags'}
                aria-hidden={activeAux !== 'tags'}
                className={`grid transition-[grid-template-rows,opacity] duration-150 motion-reduce:transition-none ${
                  activeAux === 'tags'
                    ? 'grid-rows-[1fr] opacity-100'
                    : 'grid-rows-[0fr] opacity-0'
                }`}
              >
                <div className="min-h-0 overflow-hidden pt-2">
                  <TagMultiSelect
                    label="标签"
                    tags={tags}
                    selectedTagIds={tagIds}
                    onChange={setTagIds}
                    onCreate={addOrReuseTag}
                  />
                </div>
              </div>
            </div>
            {error ? (
              <p role="alert" className="text-xs text-negative">
                {error}
              </p>
            ) : null}
          </div>
          <div className="shrink-0 border-t border-soft/70 bg-card px-5 pt-3 pb-[max(0.875rem,var(--kl-safe-bottom))]">
            <button
              type="submit"
              className="h-11 w-full rounded-xl bg-accent-strong px-4 text-sm font-semibold text-white hover:bg-accent"
            >
              开始计时
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
