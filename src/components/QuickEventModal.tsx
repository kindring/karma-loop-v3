import { useEffect, useRef, useState } from 'react'
import { useVisualViewport } from '../lib/useVisualViewport'
import { useBackHandler } from '../lib/native/backButton'
import { CalendarIcon, CloseIcon, TagIcon } from './icons'
import { TagMultiSelect } from './TagMultiSelect'
import { usePrototypeStore } from '../stores/usePrototypeStore'

interface QuickEventModalProps {
  isOpen: boolean
  onClose: () => void
}

export function QuickEventModal({ isOpen, onClose }: QuickEventModalProps) {
  const [title, setTitle] = useState('')
  const [occurredAtLocal, setOccurredAtLocal] = useState('')
  const [tagIds, setTagIds] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [activeAux, setActiveAux] = useState<'tags' | 'time' | null>(null)
  const [now, setNow] = useState(() => new Date())
  const [error, setError] = useState('')
  const timeInputRef = useRef<HTMLInputElement>(null)

  const tags = usePrototypeStore((state) => state.tags)
  const addOrReuseTag = usePrototypeStore((state) => state.addOrReuseTag)
  const addEventRecord = usePrototypeStore((state) => state.addEventRecord)

  const close = () => {
    setTitle('')
    setOccurredAtLocal('')
    setTagIds([])
    setNote('')
    setActiveAux(null)
    setNow(new Date())
    setError('')
    onClose()
  }

  useBackHandler(isOpen, close)

  useEffect(() => {
    if (!isOpen) return
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  })

  useBackHandler(isOpen, close)

  useEffect(() => {
    if (!isOpen) return
    setNow(new Date())
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [isOpen])

  const visibleViewport = useVisualViewport(isOpen)
  if (!isOpen) return null

  const selectedTags = tagIds.flatMap((id) => {
    const tag = tags.find((item) => item.id === id)
    return tag ? [tag.name] : []
  })
  const visibleTime = occurredAtLocal ? new Date(occurredAtLocal) : now
  const timeOfDay = visibleTime.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
  const isToday = visibleTime.toDateString() === now.toDateString()
  const timeSummary = isToday ? timeOfDay : `${visibleTime.getMonth() + 1}/${visibleTime.getDate()} ${timeOfDay}`
  const openTimePicker = () => {
    const input = timeInputRef.current
    if (!input) return
    try {
      input.showPicker()
    } catch {
      input.focus()
    }
  }
  const auxiliaryButton = (kind: 'tags' | 'time', label: string, summary?: string) => <button
    type="button"
    aria-expanded={activeAux === kind}
    aria-label={kind === 'time' ? `时间 ${timeSummary}` : summary ? `${label} · ${summary}` : undefined}
    onClick={() => setActiveAux((open) => open === kind ? null : kind)}
    title={summary}
    className={`flex min-h-9 min-w-0 items-center gap-1 rounded-lg px-1.5 py-1.5 text-left text-xs transition-colors ${kind === 'time' ? 'ml-auto shrink-0' : 'max-w-[50%]'} ${activeAux === kind ? 'bg-accent-soft text-accent-strong' : summary ? 'text-accent-strong hover:bg-subtle' : 'text-secondary hover:bg-subtle'}`}
  >{kind === 'tags' ? <TagIcon className="size-3.5 shrink-0" /> : <CalendarIcon className="size-3.5 shrink-0" />}
    {kind === 'time' ? <span className="whitespace-nowrap">{timeSummary}</span> : <><span className="shrink-0">{label}</span>{summary ? <><span className="hidden min-w-0 truncate min-[380px]:block">· {summary}</span><span aria-hidden="true" className="min-[380px]:hidden">·</span></> : null}</>}
  </button>

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!title.trim()) {
      setError('输入事件名称')
      return
    }
    const saved = addEventRecord({
      title: title.trim(),
      occurredAtLocal,
      tagIds,
      note,
    })
    if (saved) close()
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="记录事件"
      className="fixed inset-x-0 top-0 z-50 flex h-[100dvh] items-end justify-center p-0 sm:items-center sm:p-4"
      style={
        visibleViewport
          ? { top: visibleViewport.top, height: visibleViewport.height }
          : undefined
      }
    >
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={close} aria-hidden="true" />
      <div
        className="relative flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-b-0 border-soft bg-card shadow-2xl sm:max-h-[calc(100dvh-2rem)] sm:rounded-2xl sm:border-b"
        style={
          visibleViewport
            ? { maxHeight: Math.min(visibleViewport.height, 720) }
            : undefined
        }
      >
        <div className="flex shrink-0 items-center justify-between border-b border-soft px-5 py-3">
          <button
            type="button"
            onClick={close}
            aria-label="取消"
            className="grid size-9 place-items-center rounded-lg text-secondary hover:bg-subtle"
          >
            <CloseIcon className="size-5" />
          </button>
          <h2 className="text-base font-semibold text-primary">记录事件</h2>
          <span className="size-9" aria-hidden="true" />
        </div>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-5 pt-4 pb-2">
            <div className="rounded-xl bg-subtle/45 px-3 pt-2 pb-1">
              <textarea
                id="quick-event-title" rows={1} required autoFocus aria-label="事件名称"
                placeholder="写下这件事……" value={title}
                onChange={(event) => {
                  setTitle(event.target.value)
                  setError('')
                  event.currentTarget.style.height = 'auto'
                  event.currentTarget.style.height = `${event.currentTarget.scrollHeight}px`
                }}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return
                  event.preventDefault()
                  event.currentTarget.form?.requestSubmit()
                }}
                className="block w-full min-w-0 resize-none overflow-hidden border-b border-soft bg-transparent px-0 py-2.5 text-lg font-medium leading-6 text-primary placeholder:text-secondary focus:border-accent-strong focus:outline-none"
              />
            </div>
            {error ? <p role="alert" className="text-xs text-negative">{error}</p> : null}
            <div className="w-full border-l-2 border-accent/40 bg-accent-soft/35 px-3 py-2 focus-within:border-accent sm:w-[84%]">
              <textarea
                id="quick-event-note" rows={2} aria-label="备注" placeholder="备注"
                value={note}
                onChange={(event) => {
                  setNote(event.target.value)
                  event.currentTarget.style.height = 'auto'
                  event.currentTarget.style.height = `${event.currentTarget.scrollHeight}px`
                }}
                className="block w-full min-w-0 resize-none overflow-hidden bg-transparent text-sm leading-5 text-primary placeholder:text-secondary focus:outline-none"
              />
            </div>
            <div>
              <div className="relative flex min-w-0 items-center gap-1 border-t border-soft/70 pt-1" aria-label="补充记录">
                {auxiliaryButton('tags', '标签', selectedTags.join('、') || undefined)}
                {auxiliaryButton('time', '时间', timeSummary)}
              </div>
              {activeAux === 'time' ? <div className="mt-2 flex flex-wrap items-center gap-2">
                <input ref={timeInputRef} type="datetime-local" aria-label="记录时间" value={occurredAtLocal || new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)} onChange={(event) => setOccurredAtLocal(event.target.value)} className="min-w-40 flex-1 rounded-lg border border-soft bg-card px-2 py-2 text-sm text-primary" />
                <button type="button" onClick={openTimePicker} className="shrink-0 rounded-lg border border-soft bg-card px-3 py-2 text-sm text-primary hover:bg-subtle">选择时间</button>
              </div> : null}
              <div className={`grid overflow-hidden transition-[grid-template-rows,opacity] duration-200 motion-reduce:transition-none ${activeAux === 'tags' ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`} aria-hidden={activeAux !== 'tags'} inert={activeAux !== 'tags'}>
                <div className="min-h-0 overflow-hidden pt-2 [&>div>label]:sr-only"><TagMultiSelect label="标签" scene="event" tags={tags} selectedTagIds={tagIds} onChange={setTagIds} onCreate={addOrReuseTag} /></div>
              </div>
            </div>
          </div>
          <div className="shrink-0 border-t border-soft/70 bg-card px-5 pt-3 pb-[max(0.875rem,var(--kl-safe-bottom))]">
            <button type="submit" className="h-11 w-full rounded-xl bg-accent-strong px-5 text-sm font-semibold text-white shadow-sm hover:bg-accent">记录</button>
          </div>
        </form>
      </div>
    </div>
  )
}
