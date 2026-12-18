import { useEffect, useRef } from 'react'
import { CloseIcon, TrashIcon } from '../../../components/icons'
import { formatSignedKarma } from '../../../lib/recordTags'
import type { EventRecord, Transaction } from '../../../types/domain'
import type { UnifiedRecord } from './RecordCard'

interface RecordDeleteDialogProps {
  isOpen: boolean
  item: UnifiedRecord | null
  onClose: () => void
  onConfirm: () => void
}

export function RecordDeleteDialog({
  isOpen,
  item,
  onClose,
  onConfirm,
}: RecordDeleteDialogProps) {
  const cancelButton = useRef<HTMLButtonElement>(null)
  // ESC 快捷键关闭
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

  const isTransaction = item.kind === 'transaction'
  const isCheckIn = item.kind === 'check-in'
  const record = item.data

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="delete-dialog-title"
      aria-describedby="delete-dialog-description"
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
            <h2 id="delete-dialog-title" className="text-base font-semibold text-primary">
              {isCheckIn ? '撤销打卡确认' : '删除记录确认'}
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
          {/* 目标记录预览 */}
          <div className="rounded-xl bg-subtle p-3 text-xs">
            <p className="font-semibold text-primary">
              {isTransaction
                ? `支出 · ${(record as Transaction).category}：−¥${(record as Transaction).amount.toFixed(2)}`
                : isCheckIn
                  ? `打卡 · ${item.habitName}`
                  : `事件：${(record as EventRecord).title}`}
            </p>
            {record.note ? (
              <p className="mt-1 text-muted truncate">{record.note}</p>
            ) : null}
          </div>

          <p id="delete-dialog-description" className="text-xs text-secondary leading-relaxed">
            {isCheckIn ? (
              <>
                撤销后，本次打卡记录及其带来的 Karma（
                <span
                  className={`font-semibold ${
                    item.karmaPoints > 0
                      ? 'text-positive'
                      : item.karmaPoints < 0
                        ? 'text-negative'
                        : 'text-muted'
                  }`}
                >
                  {formatSignedKarma(item.karmaPoints)} 分
                </span>
                ）将被移除，今日打卡次数将同步减少。确认撤销吗？
              </>
            ) : (
              <>
                删除后，此记录及其带来的关联 Karma（
                <span
                  className={`font-semibold ${
                    item.karmaPoints > 0
                      ? 'text-positive'
                      : item.karmaPoints < 0
                        ? 'text-negative'
                        : 'text-muted'
                  }`}
                >
                  {item.karmaPoints > 0 ? `+${item.karmaPoints}` : item.karmaPoints}{' '}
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
