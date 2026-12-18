import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckIcon, TimerIcon } from '../../../components/icons'
import { getLocalDateKey } from '../../../lib/date'
import { filterVisions, VISION_HORIZON_LABELS } from '../../../lib/visions'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'
import type { Vision } from '../../../types/domain'
import {
  VisionCompleteModal,
  VisionProgressModal,
  VisionTimerModal,
} from '../../visions/VisionActionModals'

export function ActiveVisionsCard() {
  const visions = usePrototypeStore((state) => state.visions)
  const [progressVision, setProgressVision] = useState<Vision | null>(null)
  const [timerVision, setTimerVision] = useState<Vision | null>(null)
  const [completeVision, setCompleteVision] = useState<Vision | null>(null)

  const activeVisions = useMemo(
    () => filterVisions(visions, { status: 'active' }),
    [visions],
  )

  if (activeVisions.length === 0) return null

  return (
    <section
      aria-label="推进中的愿景"
      className="sd-card-quiet mobile-habit-card min-w-0 p-4 sm:p-5"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-primary">推进中的愿景</h2>
        <Link
          to="/habits?tab=visions"
          className="text-xs font-medium text-accent hover:underline"
        >
          全部愿景 →
        </Link>
      </div>

      <div className="divide-y divide-soft border-t border-soft">
        {activeVisions.map((vision) => (
          <div
            key={vision.id}
            className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-2.5 last:pb-0 sm:py-3"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="break-words text-sm font-medium text-primary">
                  {vision.title}
                </p>
                <span className="rounded-md bg-subtle px-1.5 py-0.5 text-[10px] text-secondary">
                  {VISION_HORIZON_LABELS[vision.horizon]}
                </span>
                {(vision.progressCount ?? 0) > 0 ? (
                  <span className="text-[11px] text-secondary">
                    推进 {vision.progressCount} 次
                  </span>
                ) : null}
                {vision.createdAt ? (
                  <span className="text-[10px] text-muted tabular-nums">
                    创建于 {getLocalDateKey(vision.createdAt)}
                  </span>
                ) : null}
              </div>
              {vision.note ? (
                <p className="mt-0.5 truncate text-xs text-secondary">
                  {vision.note}
                </p>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setProgressVision(vision)}
                className="rounded-lg bg-accent-soft px-2.5 py-1.5 text-xs font-medium text-accent-strong hover:bg-subtle"
              >
                推进
              </button>
              <button
                type="button"
                onClick={() => setTimerVision(vision)}
                aria-label={`为${vision.title}开始计时`}
                title="开始计时"
                className="inline-flex items-center justify-center rounded-lg border border-soft bg-card p-1.5 text-secondary hover:bg-subtle hover:text-primary"
              >
                <TimerIcon className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCompleteVision(vision)}
                aria-label={`完成${vision.title}`}
                title="标记完成"
                className="inline-flex items-center justify-center rounded-lg bg-emerald-500/15 p-1.5 text-positive hover:bg-emerald-500/25"
              >
                <CheckIcon className="size-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {progressVision ? (
        <VisionProgressModal
          vision={progressVision}
          onClose={() => setProgressVision(null)}
        />
      ) : null}
      {timerVision ? (
        <VisionTimerModal
          vision={timerVision}
          onClose={() => setTimerVision(null)}
        />
      ) : null}
      {completeVision ? (
        <VisionCompleteModal
          vision={completeVision}
          onClose={() => setCompleteVision(null)}
        />
      ) : null}
    </section>
  )
}
