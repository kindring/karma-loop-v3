import { useEffect, useState, type FormEvent } from 'react'
import { isoToLocalInput } from '../../../lib/date'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'
import type { CheckIn } from '../../../types/domain'

export function CheckInEditDialog({
  checkIn,
  habitName,
  onClose,
}: {
  checkIn: CheckIn
  habitName: string
  onClose: () => void
}) {
  const updateCheckIn = usePrototypeStore((state) => state.updateCheckIn)
  const [occurredAt, setOccurredAt] = useState(() =>
    isoToLocalInput(checkIn.occurredAt),
  )
  const [note, setNote] = useState(checkIn.note ?? '')
  const [error, setError] = useState('')

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const save = (event: FormEvent) => {
    event.preventDefault()
    const nextDate = new Date(occurredAt)
    if (!Number.isFinite(nextDate.getTime())) {
      setError('请选择有效的打卡时间')
      return
    }
    if (nextDate > new Date()) {
      setError('打卡时间不能晚于当前时间')
      return
    }
    const ok = updateCheckIn(checkIn.id, {
      occurredAt: nextDate.toISOString(),
      note,
    })
    if (ok) onClose()
    else setError('未能保存修改')
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`编辑打卡 ${habitName}`}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
    >
      <form
        onSubmit={save}
        onClick={(event) => event.stopPropagation()}
        className="max-h-[calc(100dvh-2rem)] w-full max-w-md space-y-3 overflow-y-auto rounded-2xl border border-soft bg-card p-5 shadow-2xl"
      >
        <h2 className="text-base font-semibold text-primary">
          编辑打卡 · {habitName}
        </h2>
        <label className="block text-xs text-secondary">
          时间
          <input
            type="datetime-local"
            value={occurredAt}
            onChange={(event) => {
              setOccurredAt(event.target.value)
              setError('')
            }}
            required
            className="mt-1 w-full min-w-0 rounded-lg border border-soft bg-subtle px-3 py-2 text-sm text-primary"
          />
        </label>
        <label className="block text-xs text-secondary">
          备注
          <textarea
            rows={3}
            placeholder="添加备注"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            className="mt-1 w-full min-w-0 resize-y rounded-lg border border-soft bg-subtle px-3 py-2 text-sm text-primary"
          />
        </label>
        {error ? (
          <p role="alert" className="text-xs text-negative">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-2 text-xs text-secondary hover:bg-subtle"
          >
            取消
          </button>
          <button
            type="submit"
            className="rounded-lg bg-accent-strong px-4 py-2 text-xs font-medium text-white hover:bg-accent"
          >
            保存
          </button>
        </div>
      </form>
    </div>
  )
}
