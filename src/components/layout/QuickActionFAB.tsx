import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useBackHandler } from '../../lib/native/backButton'
import { EventIcon, MoneyIcon, PlusIcon, TargetIcon } from '../icons'
import { QuickEventModal } from '../QuickEventModal'
import { QuickExpenseModal } from '../QuickExpenseModal'
import { QuickTimerModal } from '../QuickTimerModal'
import { VisionFormModal } from '../../features/visions/VisionFormModal'

export function QuickActionFAB() {
  const { pathname, search } = useLocation()
  const [isOpen, setIsOpen] = useState(false)
  const [activeModal, setActiveModal] = useState<'money' | 'event' | 'timer' | 'vision' | null>(null)

  const hideAlways =
    pathname.startsWith('/records/weekly') || pathname.startsWith('/settings')

  const closeModal = () => {
    setActiveModal(null)
  }

  useBackHandler(isOpen, () => setIsOpen(false))

  useEffect(() => {
    setIsOpen(false)
  }, [pathname, search])

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false)
      }
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [])

  return (
    <>
      {!hideAlways && isOpen ? (
        <div
          className="fixed inset-0 z-40 bg-black/25 backdrop-blur-[2px]"
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
        />
      ) : null}
      {!hideAlways ? (
        <div className="fixed right-4 bottom-[var(--kl-fab-bottom)] z-40 flex flex-col items-end gap-3 lg:right-10 lg:bottom-10">
          {isOpen ? (
            <div className="animate-enter flex flex-col items-end gap-2.5 pb-2">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false)
                  setActiveModal('vision')
                }}
                className="flex items-center gap-3 rounded-2xl border border-soft bg-card px-4 py-2.5 shadow-lg"
              >
                <span className="text-sm font-semibold text-primary">记个愿景</span>
                <span className="grid size-9 place-items-center rounded-xl bg-subtle text-secondary">
                  <TargetIcon className="size-5" />
                </span>
              </button>
              <button type="button" onClick={() => { setIsOpen(false); setActiveModal('timer') }} className="flex items-center gap-3 rounded-2xl border border-soft bg-card px-4 py-2.5 shadow-lg">
                <span className="text-sm font-semibold text-primary">开始计时</span>
                <span className="grid size-9 place-items-center rounded-xl bg-subtle text-secondary"><EventIcon /></span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false)
                  setActiveModal('money')
                }}
                className="flex items-center gap-3 rounded-2xl border border-soft bg-card px-4 py-2.5 shadow-lg"
              >
                <span className="text-sm font-semibold text-primary">记一笔</span>
                <span className="grid size-9 place-items-center rounded-xl bg-subtle text-secondary">
                  <MoneyIcon />
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false)
                  setActiveModal('event')
                }}
                className="flex items-center gap-3 rounded-2xl border border-soft bg-card px-4 py-2.5 shadow-lg"
              >
                <span className="text-sm font-semibold text-primary">
                  记录事件
                </span>
                <span className="grid size-9 place-items-center rounded-xl bg-subtle text-secondary">
                  <EventIcon />
                </span>
              </button>
            </div>
          ) : null}
          <button
            type="button"
            aria-label={isOpen ? '收起快捷菜单' : '展开快捷记录'}
            aria-expanded={isOpen}
            onClick={() => setIsOpen((open) => !open)}
            className="grid size-[52px] place-items-center rounded-full bg-accent-strong text-white shadow-lg transition-colors hover:bg-accent lg:size-14 lg:shadow-xl"
          >
            <PlusIcon
              className={`size-6 transition-transform duration-300 ${isOpen ? 'rotate-45' : ''}`}
            />
          </button>
        </div>
      ) : null}

      <QuickExpenseModal
        isOpen={activeModal === 'money'}
        onClose={closeModal}
      />

      <QuickEventModal isOpen={activeModal === 'event'} onClose={closeModal} />
      <QuickTimerModal isOpen={activeModal === 'timer'} onClose={closeModal} />
      <VisionFormModal isOpen={activeModal === 'vision'} onClose={closeModal} />
    </>
  )
}
