import { useEffect, useState, type FormEvent } from 'react'
import { isoToLocalInput } from '../../../lib/date'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'
import type { TimedActivity } from '../../../types/domain'

export function TimedActivityEditDialog({
  activity,
  onClose,
  onDelete,
}: {
  activity: TimedActivity
  onClose: () => void
  onDelete?: () => void
}) {
  const updateTimedActivity = usePrototypeStore((state) => state.updateTimedActivity)
  const eventRecords = usePrototypeStore((state) => state.eventRecords)
  const checkIns = usePrototypeStore((state) => state.checkIns)
  const [title, setTitle] = useState(activity.title)
  const [startedAt, setStartedAt] = useState(isoToLocalInput(activity.startedAt))
  const [endedAt, setEndedAt] = useState(isoToLocalInput(activity.endedAt))
  const [note, setNote] = useState(() => {
    if (activity.eventRecordId) {
      return eventRecords.find((item) => item.id === activity.eventRecordId)?.note ?? ''
    }
    if (activity.checkInId) {
      return checkIns.find((item) => item.id === activity.checkInId)?.note ?? ''
    }
    return ''
  })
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
    const start = new Date(startedAt)
    const end = new Date(endedAt)
    if (!title.trim() || !Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start > end || end > new Date()) {
      setError('检查名称和起止时间')
      return
    }
    if (updateTimedActivity(activity.id, start.toISOString(), end.toISOString(), title, note)) onClose()
    else setError('未能保存时间段')
  }

  return <div role="dialog" aria-modal="true" aria-label="编辑时间段" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
    <form onSubmit={save} className="max-h-[calc(100dvh-2rem)] w-full max-w-md space-y-3 overflow-y-auto rounded-2xl border border-soft bg-card p-5 shadow-2xl">
      <h2 className="text-base font-semibold text-primary">编辑时间段</h2>
      <label className="block text-xs text-secondary">名称<input value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1 w-full min-w-0 rounded-lg border border-soft bg-subtle px-3 py-2 text-sm text-primary" /></label>
      <label className="block text-xs text-secondary">开始<input type="datetime-local" value={startedAt} onChange={(event) => setStartedAt(event.target.value)} className="mt-1 w-full min-w-0 rounded-lg border border-soft bg-subtle px-3 py-2 text-sm text-primary" /></label>
      <label className="block text-xs text-secondary">结束<input type="datetime-local" value={endedAt} onChange={(event) => setEndedAt(event.target.value)} className="mt-1 w-full min-w-0 rounded-lg border border-soft bg-subtle px-3 py-2 text-sm text-primary" /></label>
      <label className="block text-xs text-secondary">备注<textarea rows={3} placeholder="添加备注" value={note} onChange={(event) => setNote(event.target.value)} className="mt-1 w-full min-w-0 resize-y rounded-lg border border-soft bg-subtle px-3 py-2 text-sm text-primary" /></label>
      {error ? <p role="alert" className="text-xs text-negative">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="rounded-lg px-3 py-2 text-xs text-secondary">取消</button>
        {onDelete ? <button type="button" onClick={onDelete} className="rounded-lg px-3 py-2 text-xs text-negative">删除</button> : null}
        <button type="submit" className="rounded-lg bg-accent-strong px-4 py-2 text-xs font-medium text-white">保存</button>
      </div>
    </form>
  </div>
}
