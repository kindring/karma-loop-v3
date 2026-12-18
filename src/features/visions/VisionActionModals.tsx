import { useEffect, useState, type FormEvent } from 'react'
import { CloseIcon } from '../../components/icons'
import { usePrototypeStore } from '../../stores/usePrototypeStore'
import type { Vision } from '../../types/domain'

function DialogShell({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string
  subtitle: string
  onClose: () => void
  children: React.ReactNode
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-sm rounded-2xl border border-soft bg-card p-5 text-primary shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-base font-semibold">{title}</h3>
            <p className="mt-0.5 truncate text-xs text-secondary">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="shrink-0 rounded-lg p-1 text-secondary hover:bg-subtle hover:text-primary"
          >
            <CloseIcon className="size-4" />
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  )
}

export function VisionProgressModal({
  vision,
  onClose,
}: {
  vision: Vision
  onClose: () => void
}) {
  const recordVisionProgress = usePrototypeStore((state) => state.recordVisionProgress)
  const [note, setNote] = useState('')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (recordVisionProgress(vision.id, note)) onClose()
  }

  return (
    <DialogShell title="记录一次推进" subtitle={vision.title} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <label className="block space-y-1">
          <span className="text-xs text-secondary">这次推进了什么（会生成一条生活事件）</span>
          <textarea
            autoFocus
            rows={3}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="例如：写完文章提纲、整理了参考资料……"
            className="w-full min-w-0 resize-y rounded-xl border border-soft bg-subtle/50 px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
          />
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl px-3 py-2 text-xs text-secondary hover:bg-subtle">
            取消
          </button>
          <button type="submit" className="rounded-xl bg-accent-strong px-4 py-2 text-xs font-semibold text-white hover:bg-accent">
            记录推进
          </button>
        </div>
      </form>
    </DialogShell>
  )
}

export function VisionTimerModal({
  vision,
  onClose,
}: {
  vision: Vision
  onClose: () => void
}) {
  const startVisionTimer = usePrototypeStore((state) => state.startVisionTimer)
  const [choice, setChoice] = useState<'30' | '60' | 'manual'>('30')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const now = new Date()
    const autoEndAt =
      choice === 'manual'
        ? null
        : new Date(now.getTime() + Number(choice) * 60_000).toISOString()
    if (startVisionTimer(vision.id, autoEndAt, now)) onClose()
  }

  return (
    <DialogShell title="开始推进计时" subtitle={vision.title} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div role="group" aria-label="计时时长" className="grid grid-cols-3 gap-1.5 rounded-xl bg-subtle p-1">
          {(
            [
              ['30', '30 分钟'],
              ['60', '60 分钟'],
              ['manual', '手动结束'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={choice === value}
              onClick={() => setChoice(value)}
              className={`rounded-lg py-2 text-xs font-medium transition-colors ${
                choice === value
                  ? 'bg-card text-accent-strong shadow-xs'
                  : 'text-secondary hover:text-primary'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl px-3 py-2 text-xs text-secondary hover:bg-subtle">
            取消
          </button>
          <button type="submit" className="rounded-xl bg-accent-strong px-4 py-2 text-xs font-semibold text-white hover:bg-accent">
            开始计时
          </button>
        </div>
      </form>
    </DialogShell>
  )
}

export function VisionCompleteModal({
  vision,
  onClose,
}: {
  vision: Vision
  onClose: () => void
}) {
  const setVisionStatus = usePrototypeStore((state) => state.setVisionStatus)
  const [recordEvent, setRecordEvent] = useState(true)
  const [completionNote, setCompletionNote] = useState('')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (
      setVisionStatus(vision.id, 'done', {
        recordCompletionEvent: recordEvent,
        completionNote,
      })
    ) {
      onClose()
    }
  }

  return (
    <DialogShell title="标记愿景已完成" subtitle={vision.title} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <label className="flex items-center gap-2 text-sm text-primary">
          <input
            type="checkbox"
            checked={recordEvent}
            onChange={(event) => setRecordEvent(event.target.checked)}
          />
          同时记为一条生活事件进入时间线
        </label>
        {recordEvent ? (
          <textarea
            rows={2}
            value={completionNote}
            onChange={(event) => setCompletionNote(event.target.value)}
            placeholder="补充一句完成感想（留空将沿用愿景备注）"
            className="w-full min-w-0 resize-y rounded-xl border border-soft bg-subtle/50 px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
          />
        ) : null}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl px-3 py-2 text-xs text-secondary hover:bg-subtle">
            取消
          </button>
          <button type="submit" className="rounded-xl bg-accent-strong px-4 py-2 text-xs font-semibold text-white hover:bg-accent">
            确认完成
          </button>
        </div>
      </form>
    </DialogShell>
  )
}
