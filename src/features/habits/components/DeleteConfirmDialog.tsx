import { useEffect } from 'react'
import { CloseIcon, TrashIcon } from '../../../components/icons'

interface DeleteConfirmDialogProps {
  isOpen: boolean
  title: string
  message: string
  confirmText?: string
  onConfirm: () => void
  onCancel: () => void
}

export function DeleteConfirmDialog({
  isOpen,
  title,
  message,
  confirmText = '确认删除',
  onConfirm,
  onCancel,
}: DeleteConfirmDialogProps) {
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onCancel])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialog-title"
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-card p-6 shadow-2xl border border-soft text-primary"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-soft">
          <div className="flex items-center gap-2 text-rose-600 font-semibold text-base">
            <TrashIcon className="size-5" />
            <h3 id="dialog-title">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 rounded-lg text-secondary hover:text-primary hover:bg-subtle transition-colors"
            aria-label="关闭"
          >
            <CloseIcon className="size-4" />
          </button>
        </div>

        <p className="mt-4 text-sm text-secondary leading-relaxed">
          {message}
        </p>

        <div className="mt-6 flex items-center justify-end gap-3 pt-3 border-t border-soft">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-secondary rounded-xl hover:bg-subtle transition-colors"
          >
            取消
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 text-sm font-medium text-white bg-rose-600 hover:bg-rose-700 active:scale-95 rounded-xl transition-all shadow-sm"
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  )
}
