import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { FeedbackMode, PaperMode, StrokeMode } from './types'
import { SproutMascot } from './assets'

/** Global hidden SVG filter definitions: ONLY applied to decorative SVG strokes, never to text or hit targets. */
export function DoodleFilterDefs() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className="pointer-events-none fixed h-0 w-0 overflow-hidden"
    >
      <defs>
        <filter id="sd-crayon-stroke" x="-4%" y="-4%" width="108%" height="108%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.65"
            numOctaves="2"
            seed="7"
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="1.4"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  )
}

/**
 * Deterministic 1:1 CSS-pixel organic rounded-rect path.
 * Shared identically by both the paper clip-path and the SVG stroke so there is strictly ONE unified edge.
 */
function buildOrganicRectPath(width: number, height: number, seed: 0 | 1 | 2): string {
  const inset = 1
  const w = Math.max(width, 40)
  const h = Math.max(height, 40)
  const r = Math.min(18, (w - inset * 2) / 3, (h - inset * 2) / 3)
  const x0 = inset
  const y0 = inset
  const x1 = w - inset
  const y1 = h - inset
  const k = r * 0.552

  // Deterministic subtle edge organicity (±0.55–0.85px) — never stretches corners
  const s = seed === 0 ? [0.65, -0.55, 0.55, -0.65] : seed === 1 ? [-0.6, 0.65, -0.55, 0.5] : [0.5, 0.6, -0.65, -0.5]
  const [tOff, rOff, bOff, lOff] = s as [number, number, number, number]

  const midX1 = x0 + (x1 - x0) * 0.34
  const midX2 = x0 + (x1 - x0) * 0.68
  const midY1 = y0 + (y1 - y0) * 0.36
  const midY2 = y0 + (y1 - y0) * 0.66

  const f = (n: number) => n.toFixed(1)

  return [
    `M ${f(x0 + r)} ${f(y0)}`,
    `C ${f(midX1)} ${f(y0 + tOff)}, ${f(midX2)} ${f(y0 - tOff * 0.7)}, ${f(x1 - r)} ${f(y0)}`,
    `C ${f(x1 - r + k)} ${f(y0)}, ${f(x1)} ${f(y0 + r - k)}, ${f(x1)} ${f(y0 + r)}`,
    `C ${f(x1 + rOff)} ${f(midY1)}, ${f(x1 - rOff * 0.7)} ${f(midY2)}, ${f(x1)} ${f(y1 - r)}`,
    `C ${f(x1)} ${f(y1 - r + k)}, ${f(x1 - r + k)} ${f(y1)}, ${f(x1 - r)} ${f(y1)}`,
    `C ${f(midX2)} ${f(y1 + bOff)}, ${f(midX1)} ${f(y1 - bOff * 0.7)}, ${f(x0 + r)} ${f(y1)}`,
    `C ${f(x0 + r - k)} ${f(y1)}, ${f(x0)} ${f(y1 - r + k)}, ${f(x0)} ${f(y1 - r)}`,
    `C ${f(x0 + lOff)} ${f(midY2)}, ${f(x0 - lOff * 0.7)} ${f(midY1)}, ${f(x0)} ${f(y0 + r)}`,
    `C ${f(x0)} ${f(y0 + r - k)}, ${f(x0 + r - k)} ${f(y0)}, ${f(x0 + r)} ${f(y0)} Z`,
  ].join(' ')
}

interface DoodleSurfaceProps {
  as?: 'section' | 'article' | 'div'
  stroke?: StrokeMode
  paper?: PaperMode
  seed?: 0 | 1 | 2
  accentStroke?: boolean
  dashed?: boolean
  className?: string
  children: ReactNode
  'aria-label'?: string
}

export function DoodleSurface({
  as: Tag = 'section',
  stroke = 'hand',
  paper = 'clean',
  seed = 0,
  accentStroke = false,
  dashed = false,
  className = '',
  children,
  'aria-label': ariaLabel,
}: DoodleSurfaceProps) {
  const hostRef = useRef<HTMLElement | null>(null)
  const [box, setBox] = useState<{ w: number; h: number }>({ w: 0, h: 0 })
  const isDoodleStroke = stroke === 'hand' || stroke === 'crayon'

  useLayoutEffect(() => {
    const el = hostRef.current
    if (!el || !isDoodleStroke) return

    const update = () => {
      const rect = el.getBoundingClientRect()
      const w = Math.round(rect.width)
      const h = Math.round(rect.height)
      if (w <= 0 || h <= 0) return
      setBox((prev) => (prev.w === w && prev.h === h ? prev : { w, h }))
    }
    update()
    const rafId = window.requestAnimationFrame(update)
    window.addEventListener('resize', update)

    if (typeof ResizeObserver === 'undefined') {
      return () => {
        window.cancelAnimationFrame(rafId)
        window.removeEventListener('resize', update)
      }
    }
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', update)
      observer.disconnect()
    }
  }, [isDoodleStroke])

  const paperClass =
    paper === 'grid'
      ? 'sd-paper-grid'
      : paper === 'grain'
        ? 'sd-paper-grain'
        : 'sd-paper-clean'

  const organicPath =
    isDoodleStroke && box.w > 0 && box.h > 0
      ? buildOrganicRectPath(box.w, box.h, seed)
      : ''

  if (!isDoodleStroke) {
    return (
      <Tag
        ref={(node: HTMLElement | null) => {
          hostRef.current = node
        }}
        aria-label={ariaLabel}
        className={`sd-surface sd-surface-standard ${paperClass} ${dashed ? 'border-dashed' : ''} ${className}`}
      >
        <div className="relative z-[1]">{children}</div>
      </Tag>
    )
  }

  return (
    <Tag
      ref={(node: HTMLElement | null) => {
        hostRef.current = node
      }}
      aria-label={ariaLabel}
      className={`sd-surface sd-surface-doodle ${className}`}
    >
      {/* Background clipped to the EXACT same organic pixel path as the SVG stroke -> strictly ONE unified edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0"
        style={{
          filter: 'drop-shadow(0 2px 7px color-mix(in srgb, var(--color-text-primary) 5.5%, transparent))',
        }}
      >
        <div
          className={`sd-paper-layer ${paperClass}`}
          style={organicPath ? { clipPath: `path('${organicPath}')` } : undefined}
        />
      </div>
      {organicPath && (
        <svg
          aria-hidden="true"
          focusable="false"
          viewBox={`0 0 ${box.w} ${box.h}`}
          preserveAspectRatio="none"
          className="sd-doodle-frame"
          style={{
            color: accentStroke ? 'var(--sd-ink-accent)' : 'var(--sd-ink-stroke)',
          }}
        >
          <path
            d={organicPath}
            fill="none"
            stroke="currentColor"
            strokeWidth={stroke === 'crayon' ? '1.75' : '1.5'}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={dashed ? '7 5' : undefined}
            vectorEffect="non-scaling-stroke"
            filter={stroke === 'crayon' ? 'url(#sd-crayon-stroke)' : undefined}
          />
        </svg>
      )}
      <div className="relative z-[1]">{children}</div>
    </Tag>
  )
}

/** Existing SVG stamp rendered cleanly with theme-aware tint mask or img */
export function StampBadge({
  kind,
  className = 'size-14',
  animated = false,
}: {
  kind: 'round-complete' | 'rectangle-postmark' | 'achievement-seal'
  className?: string
  animated?: boolean
}) {
  const srcMap = {
    'round-complete': '/round-complete.svg',
    'rectangle-postmark': '/rectangle-postmark.svg',
    'achievement-seal': '/achievement-seal.svg',
  }
  return (
    <img
      src={srcMap[kind]}
      alt=""
      aria-hidden="true"
      className={`pointer-events-none select-none object-contain ${animated ? 'sd-stamp-animate' : ''} ${className}`}
    />
  )
}

export interface FeedbackNotice {
  id: number
  title: string
  subtitle?: string
  karmaDelta?: string
  undoLabel?: string
  onUndo?: () => void
}

export function FeedbackToast({
  notice,
  mode,
  onDismiss,
}: {
  notice: FeedbackNotice | null
  mode: FeedbackMode
  onDismiss: () => void
}) {
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(onDismiss, notice.onUndo ? 5500 : 3000)
    return () => window.clearTimeout(timer)
  }, [notice, onDismiss])

  if (!notice) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="sd-toast-animate fixed right-3 bottom-20 z-50 w-[min(23rem,calc(100vw-1.5rem))] lg:right-6 lg:bottom-6"
    >
      <div
        className="sd-paper-grain flex items-center gap-3 rounded-2xl border border-soft px-4 py-3 text-primary"
        style={{ boxShadow: 'var(--sd-shadow-float)' }}
      >
        {mode === 'plain' && (
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-full text-positive"
            style={{ backgroundColor: 'var(--sd-tone-positive-bg)' }}
          >
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </span>
        )}
        {mode === 'stamp' && (
          <StampBadge kind="round-complete" animated className="size-11 shrink-0" />
        )}
        {mode === 'illustration' && (
          <SproutMascot mood="happy" className="size-11 shrink-0 text-accent-strong" />
        )}

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <p className="text-sm font-semibold text-primary">{notice.title}</p>
            {notice.karmaDelta && (
              <span className="text-xs font-semibold text-positive tabular-nums">
                {notice.karmaDelta}
              </span>
            )}
          </div>
          {notice.subtitle && (
            <p className="mt-0.5 text-xs text-secondary">{notice.subtitle}</p>
          )}
        </div>

        {notice.onUndo && (
          <button
            type="button"
            onClick={() => {
              notice.onUndo?.()
              onDismiss()
            }}
            className="min-h-9 shrink-0 rounded-lg px-2.5 text-xs font-semibold text-accent-strong hover:bg-accent-soft"
          >
            {notice.undoLabel ?? '撤销'}
          </button>
        )}
      </div>
    </div>
  )
}

export function PlaygroundModal({
  title,
  isOpen,
  onClose,
  children,
}: {
  title: string
  isOpen: boolean
  onClose: () => void
  children: ReactNode
}) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!isOpen) return
    closeRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-0 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="w-full max-w-md rounded-t-2xl border border-soft bg-card p-5 text-primary sm:rounded-2xl sm:p-6"
        style={{ boxShadow: 'var(--sd-shadow-float)' }}
      >
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-soft pb-3">
          <h2 className="text-base font-semibold text-primary">{title}</h2>
          <button
            ref={closeRef}
            type="button"
            aria-label="关闭"
            onClick={onClose}
            className="grid size-11 place-items-center rounded-xl text-secondary hover:bg-subtle hover:text-primary"
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
