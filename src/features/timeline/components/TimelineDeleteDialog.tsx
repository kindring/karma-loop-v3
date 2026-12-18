import { useEffect, useRef } from 'react'
import { CloseIcon, TrashIcon } from '../../../components/icons'
import type { ExtendedTimelineItem } from '../../../lib/recordManagement'

interface TimelineDeleteDialogProps {
  isOpen: boolean
  item: ExtendedTimelineItem | null
  onClose: () => void
  onConfirm: () => void
}

export function TimelineDeleteDialog({
  isOpen,
  item,
  onClose,
  onConfirm,
}: TimelineDeleteDialogProps) {
  const cancelButton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!isOpen) return
    cancelButton.current?.focus()
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen || !item) return null

  const isCheckIn = item.type === 'check-in'
  const isTransaction = item.type === 'transaction'

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="timeline-delete-title"
      aria-describedby="timeline-delete-description"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      {/* 遮罩背景 */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* 对话框主体 */}
      <div className="relative w-full max-w-sm rounded-2xl border border-soft bg-card p-6 shadow-2xl transition-all">
        <div className="flex items-center justify-between border-b border-soft pb-3">
          <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
            <TrashIcon className="size-5" />
            <h2 id="timeline-delete-title" className="text-base font-semibold text-primary">
              {isCheckIn ? '撤销打卡确认' : '删除时间线记录'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-muted hover:bg-subtle hover:text-primary transition-colors cursor-pointer"
          >
            <CloseIcon className="size-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {/* 目标项预览 */}
          <div className="rounded-xl bg-subtle p-3 text-xs">
            <p className="font-semibold text-primary">
              {isCheckIn
                ? `打卡 · ${item.title}`
                : isTransaction
                  ? `支出 · ${item.title}：−¥${Math.abs(item.amount ?? 0).toFixed(2)}`
                  : `事件：${item.title}`}
            </p>
            {item.note ? (
              <p className="mt-1 text-muted truncate">{item.note}</p>
            ) : null}
          </div>

          <p
            id="timeline-delete-description"
            className="text-xs text-secondary leading-relaxed"
          >
            {isCheckIn ? (
              <>
                撤销后，本次打卡记录及其获得的 Karma（
                <span className="font-semibold text-positive">
                  +{item.karmaPoints ?? 0} 分
                </span>
                ）将被移除，今日打卡次数将同步减少。确认撤销吗？
              </>
            ) : (
              <>
                删除后，此记录及其带来的关联 Karma（
                <span
                  className={`font-semibold ${
                    (item.karmaPoints ?? 0) > 0
                      ? 'text-positive'
                      : (item.karmaPoints ?? 0) < 0
                        ? 'text-negative'
                        : 'text-muted'
                  }`}
                >
                  {(item.karmaPoints ?? 0) > 0
                    ? `+${item.karmaPoints}`
                    : (item.karmaPoints ?? 0)}{' '}
                  分
                </span>
                ）将被同步撤销并联动更新总分。此操作无法撤销。
              </>
            )}
          </p>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            ref={cancelButton}
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-xs font-semibold text-secondary hover:bg-subtle hover:text-primary transition-colors cursor-pointer"
          >
            取消
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-700 transition-all cursor-pointer active:scale-95"
          >
            {isCheckIn ? '确认撤销' : '确认删除'}
          </button>
        </div>
      </div>
    </div>
  )
}
