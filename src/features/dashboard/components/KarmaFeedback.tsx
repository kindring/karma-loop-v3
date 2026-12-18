import { useEffect } from 'react'
import { C2Stamp } from '../../../components/soft-doodle/C2ArtAssets'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'

export function KarmaFeedback() {
  const notification = usePrototypeStore((state) => state.notification)
  const clearNotification = usePrototypeStore(
    (state) => state.clearNotification,
  )
  const deleteTransaction = usePrototypeStore(
    (state) => state.deleteTransaction,
  )

  useEffect(() => {
    if (!notification) return
    const timeoutId = window.setTimeout(
      () => clearNotification(notification.id),
      notification.undoTransactionId ? 6000 : 2600,
    )
    return () => window.clearTimeout(timeoutId)
  }, [clearNotification, notification])

  if (!notification) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className={`karma-feedback ${notification.tone === 'success' ? 'karma-feedback-success' : ''}`}
    >
      {notification.tone === 'success' ? (
        <C2Stamp text="已完成" size={38} className="shrink-0" />
      ) : (
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-current/10 text-xs">
          ✓
        </span>
      )}
      <span>{notification.message}</span>
      {notification.undoTransactionId ? (
        <button
          type="button"
          onClick={() => deleteTransaction(notification.undoTransactionId!)}
          className="ml-2 text-sm font-semibold underline underline-offset-2"
        >
          撤销
        </button>
      ) : null}
    </div>
  )
}
