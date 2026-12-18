import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { TagMultiSelect } from '../../../components/TagMultiSelect'
import { getLocalDateKey } from '../../../lib/date'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'
import type { Habit, TimedActivity } from '../../../types/domain'
import { RecordDetailDialog, type RecordDetailTarget } from '../../records/components/RecordDetailDialog'
import { TimedActivityEditDialog } from './TimedActivityEditDialog'

const time = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
const localInput = (value: string) => {
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export function TimedSchedule({ activities, habits, dateKey }: { activities: TimedActivity[]; habits: Habit[]; dateKey: string }) {
  const [detailTarget, setDetailTarget] = useState<RecordDetailTarget | null>(null)
  const [deleting, setDeleting] = useState<TimedActivity | null>(null)
  const cancelDeleteButton = useRef<HTMLButtonElement>(null)
  const closeDetail = useCallback(() => setDetailTarget(null), [])
  const [creating, setCreating] = useState(false)
  const [editingTimer, setEditingTimer] = useState<TimedActivity | null>(null)
  const [title, setTitle] = useState('')
  const [startedAt, setStartedAt] = useState('')
  const [endedAt, setEndedAt] = useState('')
  const [habitId, setHabitId] = useState('')
  const [tagIds, setTagIds] = useState<string[]>([])
  const [error, setError] = useState('')
  const tags = usePrototypeStore((state) => state.tags)
  const addOrReuseTag = usePrototypeStore((state) => state.addOrReuseTag)
  const remove = usePrototypeStore((state) => state.deleteTimedActivity)
  const backfill = usePrototypeStore((state) => state.backfillTimedActivity)
  useEffect(() => {
    if (!deleting) return
    cancelDeleteButton.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setDeleting(null) }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [deleting])

  const dayStart = new Date(`${dateKey}T00:00:00`).getTime()
  const dayEnd = new Date(dayStart)
  dayEnd.setDate(dayEnd.getDate() + 1)
  const endMs = dayEnd.getTime()
  const segments = useMemo(() => activities.filter((item) => item.endedAt && new Date(item.startedAt).getTime() < endMs && new Date(item.endedAt).getTime() > dayStart)
    .sort((a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime()), [activities, dayStart, endMs])

  const openNew = () => {
    setCreating(true); setTitle(''); setHabitId(''); setTagIds([]); setError('')
    if (dateKey === getLocalDateKey()) {
      const end = new Date()
      setStartedAt(localInput(new Date(end.getTime() - 30 * 60_000).toISOString()))
      setEndedAt(localInput(end.toISOString()))
    } else {
      setStartedAt(`${dateKey}T09:00`); setEndedAt(`${dateKey}T09:30`)
    }
  }
  const save = (event: React.FormEvent) => {
    event.preventDefault()
    if (!title.trim() || !startedAt || !endedAt) { setError('填写名称和起止时间'); return }
    const start = new Date(startedAt)
    const end = new Date(endedAt)
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start > end || end > new Date()) { setError('结束时间需晚于开始时间，且不能晚于现在'); return }
    const success = backfill(title, start.toISOString(), end.toISOString(), tagIds, habitId || undefined)
    if (success) setCreating(false)
    else setError('未能保存时间段')
  }

  return (
    <section aria-label="时间表" className="rounded-[var(--radius-card)] border border-soft bg-card p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-primary">时间表</h2>
        <div className="flex items-center gap-2">
          <button type="button" onClick={openNew} className="rounded-lg border border-soft px-3 py-1.5 text-xs text-primary">补录时间段</button>
        </div>
      </div>
      <div className="mt-4 flex justify-between text-[10px] text-muted"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div>
      <div className="mt-1 space-y-3">
        {segments.length ? segments.map((item) => {
          const start = Math.max(dayStart, new Date(item.startedAt).getTime())
          const end = Math.min(endMs, new Date(item.endedAt!).getTime())
          const left = ((start - dayStart) / (endMs - dayStart)) * 100
          const width = Math.max(((end - start) / (endMs - dayStart)) * 100, 0.4)
          const minutes = Math.round((new Date(item.endedAt!).getTime() - new Date(item.startedAt).getTime()) / 60_000)
          const startLabel = start === dayStart ? '00:00' : time.format(new Date(start))
          const endLabel = end === endMs ? '24:00' : time.format(new Date(end))
          return <div key={item.id}>
          <button type="button" onClick={(event) => setDetailTarget({ kind: 'timer', id: item.id, trigger: event.currentTarget, actions: [
            { label: '编辑时间段', onSelect: () => setEditingTimer(item) },
            { label: '删除时间段', onSelect: () => setDeleting(item) },
          ] })} className="block w-full text-left" aria-label={`查看 ${item.title} 计时详情`}>
            <span className="flex flex-wrap items-baseline justify-between gap-1 text-xs text-primary"><strong>{item.title}</strong><span className="text-secondary">{startLabel}–{endLabel} · 共 {minutes} 分钟{item.endReason === 'auto' ? ' · 自动结束' : ''}</span></span>
            <span className="relative mt-1 block h-7 rounded-md bg-subtle" style={{ backgroundImage: 'linear-gradient(to right, transparent calc(25% - 1px), var(--color-border-soft, #ddd) 25%, transparent calc(25% + 1px), transparent calc(50% - 1px), var(--color-border-soft, #ddd) 50%, transparent calc(50% + 1px), transparent calc(75% - 1px), var(--color-border-soft, #ddd) 75%, transparent calc(75% + 1px))' }}>
              <span className="absolute inset-y-1 rounded bg-accent-strong" style={{ left: `${left}%`, width: `${width}%` }} />
            </span>
          </button>
          </div>
        }) : <p className="py-4 text-center text-xs text-secondary">这一天没有时间段</p>}
      </div>

      {detailTarget ? <RecordDetailDialog target={detailTarget} onClose={closeDetail} /> : null}
      {deleting ? <div role="alertdialog" aria-modal="true" aria-label="删除时间段确认" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
        <div className="w-full max-w-sm rounded-2xl border border-soft bg-card p-5 shadow-2xl">
          <p className="text-sm font-semibold text-primary">删除「{deleting.title}」时间段？</p>
          <p className="mt-2 text-xs text-secondary">关联记录与 Karma 将按现有规则一并更新。</p>
          <div className="mt-5 flex justify-end gap-2"><button ref={cancelDeleteButton} type="button" onClick={() => setDeleting(null)} className="rounded-lg px-3 py-2 text-xs text-secondary">取消</button><button type="button" onClick={() => { remove(deleting.id); setDeleting(null) }} className="rounded-lg bg-negative px-3 py-2 text-xs font-semibold text-white">确认删除</button></div>
        </div>
      </div> : null}

      {editingTimer ? <TimedActivityEditDialog key={editingTimer.id} activity={editingTimer} onClose={() => setEditingTimer(null)} onDelete={() => { setDeleting(editingTimer); setEditingTimer(null) }} /> : null}

      {creating ? <div role="dialog" aria-modal="true" aria-label="补录时间段" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
        <form onSubmit={save} className="w-full max-w-md space-y-3 rounded-2xl border border-soft bg-card p-5 shadow-2xl">
          <h3 className="text-base font-semibold text-primary">补录时间段</h3>
          <label className="block text-xs text-secondary">名称<input value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1 w-full rounded-lg border border-soft bg-subtle px-3 py-2 text-sm text-primary" /></label>
          <label className="block text-xs text-secondary">关联习惯<select value={habitId} onChange={(event) => setHabitId(event.target.value)} className="mt-1 w-full rounded-lg border border-soft bg-subtle px-3 py-2 text-sm text-primary"><option value="">不关联（事件）</option>{habits.filter((habit) => habit.timed).map((habit) => <option key={habit.id} value={habit.id}>{habit.name}</option>)}</select></label>
          <label className="block text-xs text-secondary">开始<input type="datetime-local" value={startedAt} onChange={(event) => setStartedAt(event.target.value)} className="mt-1 w-full rounded-lg border border-soft bg-subtle px-3 py-2 text-sm text-primary" /></label>
          <label className="block text-xs text-secondary">结束<input type="datetime-local" value={endedAt} onChange={(event) => setEndedAt(event.target.value)} className="mt-1 w-full rounded-lg border border-soft bg-subtle px-3 py-2 text-sm text-primary" /></label>
          {!habitId ? <TagMultiSelect label="标签" tags={tags} selectedTagIds={tagIds} onChange={setTagIds} onCreate={addOrReuseTag} /> : null}
          {error ? <p role="alert" className="text-xs text-negative">{error}</p> : null}
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setCreating(false)} className="rounded-lg px-3 py-2 text-xs text-secondary">取消</button><button type="submit" className="rounded-lg bg-accent-strong px-4 py-2 text-xs font-medium text-white">保存</button></div>
        </form>
      </div> : null}
    </section>
  )
}
