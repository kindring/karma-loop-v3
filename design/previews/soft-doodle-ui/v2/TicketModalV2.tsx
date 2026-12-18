import { useEffect, useRef } from 'react'
import { RecordTicketOrnament } from '../../../../src/features/records/components/RecordTicketOrnament'
import type { MockTimelineEntry } from '../mockData'
import { V2LivingObject, V2StatusStamp } from './v2Artwork'
import type { ArtDirectionId, V2ObjectId } from './v2Types'

function objectForEntry(entry: MockTimelineEntry): V2ObjectId {
  if (entry.kind === 'expense') return 'noodle'
  if (entry.kind === 'event') return 'rosemary'
  return 'reading'
}

export function TicketCardV2({
  entry,
  direction,
  onClose,
}: {
  entry: MockTimelineEntry
  direction: ArtDirectionId
  onClose?: () => void
}) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const isExpense = entry.kind === 'expense'
  const isCheckIn = entry.kind === 'check-in'
  const headerLabel = isExpense
    ? 'DAILY RECEIPT'
    : isCheckIn
      ? 'HABIT STAMP'
      : 'LITTLE MOMENT'

  useEffect(() => {
    if (!onClose) return
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="relative w-full max-w-[368px]"
      style={{ filter: 'drop-shadow(0 12px 24px rgba(54, 45, 38, 0.14))' }}
    >
      {direction === 'A' && (
        <span
          aria-hidden="true"
          className="v2-washi-tape z-20"
          style={{ top: '-9px', left: '50%', transform: 'translateX(-50%) rotate(-1.5deg)' }}
        />
      )}
      <section
        className={`v2-ticket-paper ${
          isExpense ? 'v2-ticket-scallop rounded-t-[20px]' : 'rounded-[20px]'
        } border border-[#e7dfd2] px-5 pt-5 ${isExpense ? '' : 'pb-5'} text-primary`}
      >

        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <V2LivingObject
              object={objectForEntry(entry)}
              direction={direction}
              className="size-10 shrink-0"
            />
            <div>
              <span className="block text-[10px] font-bold tracking-[0.2em] text-secondary uppercase">
                {headerLabel}
              </span>
              <span className="text-[11px] text-muted tabular-nums">
                {entry.dateKey} · {entry.time}
              </span>
            </div>
          </div>
          {onClose && (
            <button
              ref={closeRef}
              type="button"
              aria-label="关闭票据详情"
              onClick={onClose}
              className="grid size-10 place-items-center rounded-full text-lg text-secondary hover:bg-subtle hover:text-primary"
            >
              ×
            </button>
          )}
        </div>

        <RecordTicketOrnament kind="primary" className="mt-2.5 opacity-55" />

        {/* Main Body */}
        <div className="mt-4 flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            {entry.amount !== undefined ? (
              <>
                <p className="text-3xl font-bold tracking-tight text-accent-strong tabular-nums">
                  ¥{entry.amount.toFixed(2)}
                </p>
                <p className="mt-1 text-sm font-semibold text-primary">{entry.title}</p>
              </>
            ) : (
              <p className="text-xl font-bold leading-snug tracking-tight text-primary">
                {entry.title}
              </p>
            )}

            {entry.duration && (
              <p className="mt-1.5 inline-flex items-center rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent-strong">
                持续 {entry.duration}
              </p>
            )}

            {entry.note && (
              <p className="mt-2.5 text-sm leading-relaxed text-secondary">
                {entry.note}
              </p>
            )}
          </div>

          <V2StatusStamp
            direction={direction}
            text={isExpense ? '已入账' : isCheckIn ? '已完成' : '已留存'}
            className="size-16 shrink-0"
          />
        </div>

        {entry.tags && entry.tags.length > 0 && (
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {entry.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-soft bg-white/80 px-2.5 py-0.5 text-xs font-medium text-accent-strong"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        <RecordTicketOrnament kind="dashed" className="mt-4 opacity-55" />

        {/* Ticket Footer */}
        <div className="mt-2 flex items-center justify-between text-xs text-secondary tabular-nums">
          <span>{isExpense ? 'No. 1203-1218' : 'Karma Loop Journal'}</span>
          {entry.karma !== undefined && (
            <span className="font-semibold text-positive">+{entry.karma} Karma</span>
          )}
        </div>
      </section>
    </div>
  )
}

export function TicketModalV2({
  entry,
  direction,
  onClose,
}: {
  entry: MockTimelineEntry | null
  direction: ArtDirectionId
  onClose: () => void
}) {
  if (!entry) return null
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="生活票据详情"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <TicketCardV2 entry={entry} direction={direction} onClose={onClose} />
    </div>
  )
}
