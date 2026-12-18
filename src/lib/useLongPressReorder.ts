import { useEffect, useRef, useState } from 'react'

interface UseLongPressReorderOptions {
  /** Data attribute name to identify draggable items (e.g. 'data-plan-reorder-id') */
  dataAttr: string
  /** Optional grouping attribute so items only swap within the same group */
  groupAttr?: string
  /** Long-press activation delay in ms (default 320ms) */
  delayMs?: number
  /** Callback invoked when the dragged item moves over another sibling item */
  onReorder: (activeId: string, overId: string, group?: string) => void
}

/**
 * Lightweight long-press pointer drag-to-reorder hook (works on touch & desktop mouse).
 * Cancels cleanly if pointer moves >8px before the long-press timer triggers so normal
 * scrolling and tapping are never interrupted.
 */
export function useLongPressReorder({
  dataAttr,
  groupAttr,
  delayMs = 320,
  onReorder,
}: UseLongPressReorderOptions) {
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const draggingIdRef = useRef<string | null>(null)
  const draggingGroupRef = useRef<string | undefined>(undefined)
  const timerRef = useRef<number | null>(null)
  const startPosRef = useRef<{ x: number; y: number } | null>(null)
  const suppressClickUntilRef = useRef<number>(0)
  const onReorderRef = useRef(onReorder)
  onReorderRef.current = onReorder

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  useEffect(() => {
    const endDrag = () => {
      clearTimer()
      startPosRef.current = null
      if (draggingIdRef.current) {
        suppressClickUntilRef.current = Date.now() + 250
        draggingIdRef.current = null
        draggingGroupRef.current = undefined
        setDraggingId(null)
      }
    }

    const handlePointerMove = (event: PointerEvent) => {
      if (!draggingIdRef.current) {
        if (!startPosRef.current) return
        const dx = event.clientX - startPosRef.current.x
        const dy = event.clientY - startPosRef.current.y
        if (Math.hypot(dx, dy) > 8) {
          clearTimer()
          startPosRef.current = null
        }
        return
      }
      if (event.cancelable) event.preventDefault()
      const el = document.elementFromPoint(event.clientX, event.clientY)
      const target = el?.closest?.(`[${dataAttr}]`) as HTMLElement | null
      if (!target) return
      const overId = target.getAttribute(dataAttr)
      if (!overId || overId === draggingIdRef.current) return
      if (groupAttr) {
        const targetGroup = target.getAttribute(groupAttr) ?? undefined
        if (targetGroup !== draggingGroupRef.current) return
      }
      onReorderRef.current(
        draggingIdRef.current,
        overId,
        draggingGroupRef.current,
      )
    }

    const handlePointerUp = () => endDrag()
    const handlePointerCancel = () => endDrag()

    window.addEventListener('pointermove', handlePointerMove, { passive: false })
    window.addEventListener('pointerup', handlePointerUp)
    window.addEventListener('pointercancel', handlePointerCancel)
    return () => {
      clearTimer()
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('pointercancel', handlePointerCancel)
    }
  }, [dataAttr, groupAttr])

  const getItemProps = (id: string, group?: string) => ({
    [dataAttr]: id,
    ...(groupAttr && group !== undefined ? { [groupAttr]: group } : {}),
    onPointerDown: (event: React.PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return
      // Don't hijack clicks on buttons/inputs inside a card unless the item itself is a button
      const targetEl = event.target as HTMLElement | null
      if (
        targetEl &&
        event.currentTarget !== targetEl &&
        targetEl.closest('button, input, select, textarea, a') &&
        !event.currentTarget.matches('button')
      ) {
        return
      }
      clearTimer()
      startPosRef.current = { x: event.clientX, y: event.clientY }
      timerRef.current = window.setTimeout(() => {
        draggingIdRef.current = id
        draggingGroupRef.current = group
        setDraggingId(id)
        try {
          navigator.vibrate?.(12)
        } catch {
          // ignore vibrate unsupported
        }
      }, delayMs)
    },
    onClickCapture: (event: React.MouseEvent) => {
      if (Date.now() < suppressClickUntilRef.current) {
        event.preventDefault()
        event.stopPropagation()
      }
    },
  })

  return {
    draggingId,
    isDragging: draggingId !== null,
    getItemProps,
  }
}
