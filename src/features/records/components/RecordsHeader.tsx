import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  DownloadIcon,
  EventIcon,
  FileTextIcon,
  HabitCheckIcon,
  MoneyIcon,
} from '../../../components/icons'

interface RecordsHeaderProps {
  onAddTransaction: () => void
  onAddEvent: () => void
  onExport: () => void
  canBatchMerge: boolean
  onStartBatchMerge: () => void
}

export function RecordsHeader({
  onAddTransaction,
  onAddEvent,
  onExport,
  canBatchMerge,
  onStartBatchMerge,
}: RecordsHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])

  return (
    <header className="flex items-center justify-between gap-3">
      <h1 className="sd-editorial-heading text-[26px] font-semibold tracking-tight text-primary lg:text-[32px]">
        记录
      </h1>

      {/* Mobile / Tablet (< 1024px): lightweight 回顾 entry + quiet ··· menu */}
      <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
        <Link
          to="/records/weekly"
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-soft/90 bg-gradient-to-br from-card to-[#fbf5e4] px-3 text-[13px] font-semibold text-accent-strong transition-colors hover:bg-subtle"
        >
          <FileTextIcon className="size-3.5 shrink-0" />
          <span>回顾</span>
        </Link>

        <div ref={menuRef} className="relative">
          <button
            type="button"
            aria-label="更多记录操作"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
            className="grid size-9 place-items-center rounded-full border border-soft bg-card/85 text-base text-secondary transition-colors hover:bg-subtle hover:text-primary"
          >
            ···
          </button>
          {menuOpen ? (
            <div className="absolute right-0 top-full z-30 mt-1.5 w-40 rounded-2xl border border-soft bg-card p-1.5 shadow-lg">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  onExport()
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-primary hover:bg-subtle"
              >
                <DownloadIcon className="size-4 text-accent-strong" />
                <span>导出记录</span>
              </button>
              {canBatchMerge ? (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    onStartBatchMerge()
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-primary hover:bg-subtle"
                >
                  <HabitCheckIcon className="size-4 text-accent-strong" />
                  <span>批量合并打卡</span>
                </button>
              ) : null}
              <div className="my-1 border-t border-soft/70" />
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  onAddTransaction()
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-primary hover:bg-subtle"
              >
                <MoneyIcon className="size-4 text-secondary" />
                <span>记一笔</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  onAddEvent()
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-primary hover:bg-subtle"
              >
                <EventIcon className="size-4 text-secondary" />
                <span>记录事件</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Desktop (>= 1024px): preserved quick action buttons */}
      <div className="hidden shrink-0 flex-wrap items-center gap-2.5 lg:flex">
        <button
          type="button"
          onClick={onExport}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-soft bg-card px-3 py-2 text-xs font-semibold text-secondary shadow-xs transition-all hover:bg-subtle hover:text-primary active:scale-95"
          title="导出记录数据"
        >
          <DownloadIcon className="size-3.5 text-secondary" />
          <span>导出</span>
        </button>
        <button
          type="button"
          onClick={onAddTransaction}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:bg-accent-strong hover:shadow active:scale-95"
        >
          <MoneyIcon className="size-3.5" />
          <span>记一笔</span>
        </button>
        <button
          type="button"
          onClick={onAddEvent}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-soft bg-card px-3.5 py-2 text-xs font-semibold text-primary shadow-xs transition-all hover:bg-subtle hover:text-accent active:scale-95"
        >
          <EventIcon className="size-3.5" />
          <span>记录事件</span>
        </button>
      </div>
    </header>
  )
}
