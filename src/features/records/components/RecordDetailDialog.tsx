import { useEffect, useRef, useState } from 'react'
import { formatDateTime } from '../../../lib/date'
import { formatEventDuration } from '../../../lib/recordManagement'
import { formatRecordDuration, getRecordDetail, type RecordDetailSelection } from '../../../lib/recordDetail'
import { getTransactionCategoryPaths } from '../../../lib/transactionSubcategories'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'
import { EventIcon, HabitCheckIcon, MoneyIcon, RunningIcon } from '../../../components/icons'
import { C2PostmarkStamp, C2Stamp } from '../../../components/soft-doodle/C2ArtAssets'
import { RecordTicketOrnament } from './RecordTicketOrnament'

export type RecordDetailAction = { label: string; onSelect: () => void }
export type RecordDetailTarget = RecordDetailSelection & { trigger: HTMLElement; actions?: RecordDetailAction[] }

function ExpenseCategoryIcon({ category }: { category?: string }) {
  if (category !== '餐饮' && category !== '交通' && category !== '日用' && category !== '购物') {
    return <MoneyIcon className="size-8" />
  }

  return <svg viewBox="0 0 24 24" className="size-8" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    {category === '餐饮' ? <>
      <path d="M4 3v7a3 3 0 0 0 3 3v8M7 3v10M10 3v7a3 3 0 0 1-3 3M17 21V3c-3 2-4 5-4 9h4" />
    </> : category === '交通' ? <>
      <path d="m5 14 1.5-6a2 2 0 0 1 2-1.5h7a2 2 0 0 1 2 1.5l1.5 6M5 14h14v5H5zM7 19v2M17 19v2M7.5 16.5h1M15.5 16.5h1" />
    </> : <>
      <path d="M5 8h14l-1 13H6L5 8ZM9 9V6a3 3 0 0 1 6 0v3" />
    </>}
  </svg>
}

export function RecordDetailDialog({ target, onClose }: { target: RecordDetailTarget; onClose: () => void }) {
  const actions = target.actions ?? []
  const transactions = usePrototypeStore((state) => state.transactions)
  const eventRecords = usePrototypeStore((state) => state.eventRecords)
  const checkIns = usePrototypeStore((state) => state.checkIns)
  const timedActivities = usePrototypeStore((state) => state.timedActivities)
  const habitPlans = usePrototypeStore((state) => state.habitPlans)
  const independentHabits = usePrototypeStore((state) => state.independentHabits)
  const tags = usePrototypeStore((state) => state.tags)
  const [menuOpen, setMenuOpen] = useState(false)
  const dialog = useRef<HTMLElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const firstAction = useRef<HTMLButtonElement>(null)
  const habits = [...independentHabits, ...habitPlans.flatMap((plan) => plan.habits)]
  const detail = getRecordDetail(target, transactions, eventRecords, checkIns, habits, tags, timedActivities, habitPlans)

  useEffect(() => {
    closeButton.current?.focus()
    return () => {
      if (target.trigger.isConnected) target.trigger.focus()
    }
  }, [target.trigger])

  useEffect(() => {
    if (menuOpen) firstAction.current?.focus()
  }, [menuOpen])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        if (menuOpen) {
          setMenuOpen(false)
          menuButton.current?.focus()
        } else onClose()
      }
      if (event.key === 'Tab') {
        const buttons = Array.from(dialog.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') ?? [])
        if (!buttons.length) return
        const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
        if (event.shiftKey && current <= 0) {
          event.preventDefault()
          buttons[buttons.length - 1]?.focus()
        } else if (!event.shiftKey && current === buttons.length - 1) {
          event.preventDefault()
          buttons[0]?.focus()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [menuOpen, onClose])

  useEffect(() => {
    if (!detail) onClose()
  }, [detail, onClose])

  if (!detail) return null

  const themes = {
    expense: { name: 'DAILY RECEIPT', icon: <MoneyIcon className="size-5" /> },
    event: { name: 'LITTLE MOMENT', icon: <EventIcon className="size-5" /> },
    habit: { name: 'HABIT STAMP', icon: <HabitCheckIcon className="size-5" /> },
    timer: { name: 'TIME TICKET', icon: <RunningIcon className="size-5" /> },
  }
  const theme = themes[detail.kind]
  const title = detail.kind === 'expense' ? `¥${detail.record.amount.toFixed(2)}` :
    detail.kind === 'event' || detail.kind === 'timer' ? detail.record.title : detail.habitName
  const note = detail.kind === 'timer'
    ? detail.note
    : 'note' in detail.record
      ? detail.record.note
      : undefined
  const hasAuxiliary = Boolean(note) || detail.tags.length > 0
  const expensePaths = detail.kind === 'expense' ? getTransactionCategoryPaths(detail.record) : []
  const expenseNote = detail.kind === 'expense' && detail.record.note?.trim() ? detail.record.note : undefined
  const expenseStacked = detail.kind === 'expense' && ((title.length >= 8 && detail.category.length >= 8) || title.length >= 12)
  const expenseCategory = detail.kind === 'expense' ? <div className="record-detail-expense-category text-xs leading-relaxed text-[var(--color-text-secondary)]">
    <span aria-hidden="true" className="pointer-events-none flex size-5 shrink-0 items-center justify-center text-[var(--color-accent)] opacity-45 [&>svg]:size-5">
      <ExpenseCategoryIcon category={expensePaths.length === 1 ? expensePaths[0]?.category : undefined} />
    </span>
    <span className="min-w-0 break-words text-right [overflow-wrap:anywhere]">{detail.category}</span>
  </div> : null
  const started = detail.kind === 'timer' ? formatDateTime(detail.record.startedAt) : ''
  const ended = detail.kind === 'timer' ? formatDateTime(detail.record.endedAt!) : ''
  const occurred = detail.kind === 'expense' ? formatDateTime(detail.record.occurredAt) : ''
  const receiptNumber = occurred ? `${occurred.slice(5, 7)}${occurred.slice(8, 10)}-${occurred.slice(11, 13)}${occurred.slice(14, 16)}` : ''

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className="record-detail-shadow w-[calc(100%_-_32px)] max-w-[380px]">
      <section ref={dialog} role="dialog" aria-modal="true" aria-labelledby="record-detail-title" className={`record-detail-paper record-detail-${detail.kind} max-h-[calc(100dvh-32px)] w-full overflow-y-auto p-5`}>
        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5 text-sm font-semibold text-[var(--color-text-secondary)]">
            <span className="flex size-7 shrink-0 items-center justify-center text-[var(--color-accent-strong)] [&>svg]:size-4">{theme.icon}</span>
            {detail.kind === 'event' ? <span className="record-detail-ticket-label">{theme.name}</span> : <h2 id="record-detail-title" className="record-detail-ticket-label">{theme.name}</h2>}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {actions.length > 0 ? <div className="relative">
              <button ref={menuButton} type="button" aria-label="更多操作" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)} className="record-detail-action flex size-9 items-center justify-center rounded-full text-lg font-bold leading-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]">···</button>
              {menuOpen ? <div role="menu" className="record-detail-menu absolute right-0 top-full z-10 mt-1 min-w-28 rounded-xl border p-1 shadow-lg">
                {actions.map((action, index) => <button ref={index === 0 ? firstAction : undefined} key={action.label} type="button" role="menuitem" onClick={() => { onClose(); action.onSelect() }} className="record-detail-action block w-full rounded-md px-3 py-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]">{action.label}</button>)}
              </div> : null}
            </div> : null}
            <button ref={closeButton} type="button" aria-label="关闭" onClick={onClose} className="record-detail-action flex size-9 items-center justify-center rounded-full text-xl leading-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]">×</button>
          </div>
        </div>
        <RecordTicketOrnament kind="primary" className="record-ticket-header-line mt-1" />
        {detail.kind === 'habit' ? <>
          <div className="record-detail-inset mt-3 grid grid-cols-[minmax(0,1fr)_82px] items-start gap-x-2 sm:grid-cols-[minmax(0,1fr)_92px] sm:gap-x-3">
            <p className="min-w-0 break-words text-[1.7rem] font-bold leading-tight tracking-tight [overflow-wrap:anywhere]">{title}</p>
            <div className="row-span-2 flex justify-end">
              {detail.stamp === 'postmark' ? (
                <C2PostmarkStamp topText="HABIT" bottomText="已打卡" className="h-14 w-24" />
              ) : (
                <C2Stamp
                  text={detail.stamp === 'achievement' ? '已达成' : '已完成'}
                  size={78}
                />
              )}
            </div>
            {(detail.ordinal !== null || detail.tags.length > 0) ? <div className="mt-3 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 text-sm leading-relaxed">
              {detail.ordinal !== null ? <span className="text-[var(--color-text-secondary)]">第 {detail.ordinal} 次</span> : null}
              {detail.tags.length > 0 ? <div className="flex flex-wrap gap-1.5" aria-label="标签">
                {detail.tags.map((tag) => <span key={tag.id} className="rounded-full bg-[var(--color-accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--color-accent-strong)]">{tag.name}</span>)}
              </div> : null}
            </div> : null}
          </div>
          {note ? <p className="record-detail-inset mt-4 whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--color-text-secondary)] [overflow-wrap:anywhere]">{note}</p> : null}
        </> : detail.kind === 'expense' ? <>
          <div className={`record-detail-expense-main mt-3 ${expenseStacked ? 'record-detail-expense-main-stacked' : ''}`}>
            <p className={`min-w-0 font-bold leading-tight tracking-tight text-[var(--color-accent-strong)] tabular-nums ${title.length >= 12 ? 'record-detail-expense-amount-long' : ''}`}>{title}</p>
            {!expenseStacked ? expenseCategory : null}
            {expenseNote ? <p className="record-detail-expense-note whitespace-pre-wrap break-words text-sm font-normal leading-relaxed text-[var(--color-text-secondary)] [overflow-wrap:anywhere]">{expenseNote}</p> : null}
            {expenseStacked ? expenseCategory : null}
          </div>
          {detail.tags.length > 0 ? <div className="record-detail-inset mt-3 flex flex-wrap gap-1.5" aria-label="标签">
            {detail.tags.map((tag) => <span key={tag.id} className="record-detail-expense-tag px-2 py-0.5 text-xs">{tag.name}</span>)}
          </div> : null}
        </> : <>
          {detail.kind === 'timer' ? <div className="record-detail-inset mt-3 flex items-center justify-between gap-3">
            <p className="min-w-0 break-words text-[1.7rem] font-bold leading-tight tracking-tight [overflow-wrap:anywhere]">{title}</p>
          </div> : null}
          {detail.kind === 'timer' && note ? <p className="record-detail-inset mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--color-text-secondary)] [overflow-wrap:anywhere]">{note}</p> : null}
          {detail.kind === 'event' ? <h2 id="record-detail-title" className="record-detail-inset mt-3 min-w-0 break-words text-[1.7rem] font-bold leading-tight tracking-tight [overflow-wrap:anywhere]">{title}</h2> : null}
          {detail.kind === 'event' && detail.record.startedAt ? <p className="record-detail-inset mt-3 break-words text-sm text-[var(--color-text-secondary)]">{formatEventDuration(detail.record.startedAt, detail.record.occurredAt)}</p> : null}
          {detail.kind === 'event' && hasAuxiliary ? <div className="record-detail-inset mt-3 space-y-3 text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {note ? <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{note}</p> : null}
            {detail.tags.length > 0 ? <div className="flex flex-wrap gap-1.5" aria-label="标签">
              {detail.tags.map((tag) => <span key={tag.id} className="rounded-full bg-[var(--color-accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--color-accent-strong)]">{tag.name}</span>)}
            </div> : null}
          </div> : null}
        </>}
        {detail.kind === 'timer' ? <div className="record-detail-time-ticket mt-4">
          <RecordTicketOrnament kind="double" className="record-ticket-main-line mb-3" />
          <div className="record-detail-inset record-detail-time-flow flex items-center gap-3 tabular-nums">
            <time dateTime={detail.record.startedAt} className="font-semibold">{started.slice(11)}</time>
            <div className="flex min-w-0 flex-1 flex-col items-center gap-0.5">
              <span className="text-center text-[0.7rem] font-medium leading-tight text-[var(--color-accent-strong)]">总耗时 {formatRecordDuration(detail.minutes)}</span>
              <RecordTicketOrnament kind="travelArrow" className="record-ticket-arrow" />
            </div>
            <time dateTime={detail.record.endedAt} className="font-semibold">{ended.slice(11)}</time>
          </div>
          {detail.pausedSeconds > 0 ? (
            <div className="record-detail-inset mt-2 space-y-1 rounded-lg bg-[var(--color-accent-soft)]/50 px-3 py-2 text-xs text-[var(--color-text-secondary)] tabular-nums">
              <p className="leading-relaxed">
                {started.slice(11)} 开始 · {detail.pauseLabels.join(' · ')} · {ended.slice(11)} 结束
              </p>
              <p className="font-medium text-[var(--color-text-primary)]">
                总耗时 {formatRecordDuration(detail.minutes)}，中途暂停 {detail.pausedSeconds} 秒
              </p>
            </div>
          ) : null}
          <RecordTicketOrnament kind="ruler" className="record-ticket-ruler mt-2" />
          <div className="record-detail-ticket-meta mt-3 text-xs leading-relaxed text-[var(--color-text-secondary)] tabular-nums">
            <RecordTicketOrnament kind="dashed" className="record-ticket-dashed mb-2" />
            <div className="record-detail-inset">
              <div className="flex items-start justify-between gap-2">
                {detail.record.endReason ? <p className="shrink-0">{detail.record.endReason === 'auto' ? '自动结束' : '手动结束'}</p> : null}
                <p className="min-w-0 flex-1 break-words text-right">{started.slice(0, 10)}{started.slice(0, 10) === ended.slice(0, 10) ? '' : ` → ${ended.slice(0, 10)}`}</p>
              </div>
              {detail.tags.length > 0 ? <div className="mt-2 flex flex-wrap gap-1.5" aria-label="标签">
                {detail.tags.map((tag) => <span key={tag.id} className="rounded-full bg-[var(--color-accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--color-accent-strong)]">{tag.name}</span>)}
              </div> : null}
            </div>
          </div>
        </div> : <div className={`record-detail-footer mt-4 ${detail.kind === 'habit' ? 'text-xs' : 'text-sm'} leading-relaxed text-[var(--color-text-secondary)] tabular-nums`}>
          <RecordTicketOrnament kind={detail.kind === 'expense' ? 'dashed' : detail.kind === 'event' ? 'diamond' : 'secondary'} className={`record-ticket-footer-line mb-3 ${detail.kind === 'expense' ? 'record-detail-expense-divider' : ''}`} />
          {detail.kind === 'habit' ? <div className="record-detail-inset flex items-center justify-between gap-3">
            <p className="min-w-0 break-words">{formatDateTime(detail.record.occurredAt)}</p>
            <p className="shrink-0 text-[var(--color-accent)]">{detail.record.karmaPoints > 0 ? '+' : ''}{detail.record.karmaPoints} Karma</p>
          </div> : detail.kind === 'expense' ? <div className="record-detail-inset flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
            <time dateTime={detail.record.occurredAt}>{occurred}</time>
            {receiptNumber ? <span>No. {receiptNumber}</span> : null}
          </div> : <p className="record-detail-inset">{formatDateTime(detail.record.occurredAt)}</p>}
        </div>}
      </section>
      </div>
    </div>
  )
}
