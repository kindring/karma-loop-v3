import { useEffect, useMemo, useState } from 'react'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'
import { getTimerPauseSummary } from '../../../lib/recordDetail'
import { formatElapsedTime } from './elapsedTime'

const clock = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })

export function ActiveTimers() {
  const activities = usePrototypeStore((state) => state.timedActivities)
  const finish = usePrototypeStore((state) => state.finishTimedActivity)
  const pause = usePrototypeStore((state) => state.pauseTimedActivity)
  const resume = usePrototypeStore((state) => state.resumeTimedActivity)
  const cancel = usePrototypeStore((state) => state.cancelTimedActivity)
  const postpone = usePrototypeStore((state) => state.postponeTimedActivity)
  const [now, setNow] = useState(() => new Date())
  const [selectedId, setSelectedId] = useState('')

  useEffect(() => {
    const tick = () => setNow(new Date())
    tick()
    const interval = window.setInterval(tick, 1000)
    return () => window.clearInterval(interval)
  }, [])

  const running = useMemo(() => activities.filter((item) => !item.endedAt).sort((a, b) =>
    (a.autoEndAt ? new Date(a.autoEndAt).getTime() : Infinity) -
    (b.autoEndAt ? new Date(b.autoEndAt).getTime() : Infinity)), [activities])
  if (!running.length) return null
  const selected = running.find((item) => item.id === selectedId) ?? running[0]!
  const isPaused = Boolean(selected.pausedAt)
  const elapsed = formatElapsedTime(selected.startedAt, now)
  const pauseSummary = getTimerPauseSummary(selected, now)

  return (
    <section aria-label="进行中的计时" className="mt-4 rounded-[var(--radius-card)] border border-accent/30 bg-card p-4 shadow-sm sm:mt-6">
      <div className="flex items-center gap-2">
        <p className="text-xs font-semibold text-accent-strong">
          {isPaused ? '已暂停' : '正在进行'}
        </p>
        {pauseSummary.pausedSeconds > 0 ? (
          <span className="text-xs text-secondary tabular-nums">
            · 中途暂停 {pauseSummary.pausedSeconds} 秒
          </span>
        ) : null}
      </div>
      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-primary">{selected.title}</h2>
        <span className="text-sm text-secondary tabular-nums">总耗时 {elapsed}</span>
      </div>
      <p className="mt-1 text-xs text-secondary">
        {isPaused
          ? `已于 ${clock.format(new Date(selected.pausedAt!))} 暂停（暂停期间不自动结束）`
          : selected.autoEndAt
            ? `自动结束 ${clock.format(new Date(selected.autoEndAt))}`
            : '手动结束'}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => finish(selected.id)} className="rounded-lg bg-accent-strong px-3 py-2 text-xs font-medium text-white">手动结束</button>
        {isPaused ? (
          <button type="button" onClick={() => resume(selected.id)} className="rounded-lg border border-accent-strong/60 bg-accent-soft px-3 py-2 text-xs font-medium text-accent-strong">继续计时</button>
        ) : (
          <button type="button" onClick={() => pause(selected.id)} className="rounded-lg border border-soft px-3 py-2 text-xs text-primary">暂停计时</button>
        )}
        {!isPaused ? (
          <>
            <button type="button" onClick={() => postpone(selected.id, 10)} className="rounded-lg border border-soft px-3 py-2 text-xs text-primary">10 分钟后结束</button>
            <button type="button" onClick={() => postpone(selected.id, 30)} className="rounded-lg border border-soft px-3 py-2 text-xs text-primary">30 分钟后结束</button>
          </>
        ) : null}
        <button type="button" onClick={() => cancel(selected.id)} className="rounded-lg px-3 py-2 text-xs text-negative">取消计时</button>
      </div>
      {running.length > 1 ? <div role="tablist" aria-label="其他计时项目" className="mt-4 flex flex-wrap gap-2 border-t border-soft pt-3">
        {running.map((item) => <button key={item.id} type="button" role="tab" aria-selected={item.id === selected.id} onClick={() => setSelectedId(item.id)} className={`rounded-full px-3 py-1 text-xs ${item.id === selected.id ? 'bg-accent-strong text-white' : 'bg-subtle text-secondary'}`}>{item.title}{item.pausedAt ? '（暂停）' : ''}</button>)}
      </div> : null}
    </section>
  )
}
