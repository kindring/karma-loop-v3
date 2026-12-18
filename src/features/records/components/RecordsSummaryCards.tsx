import type { RecordsSummaryData } from '../../../lib/recordManagement'

export interface FilteredRecordsSummary {
  count: number
  expense: number
  karma: number
}

interface RecordsSummaryCardsProps {
  summary: RecordsSummaryData
  filteredSummary: FilteredRecordsSummary
  isFiltered: boolean
  onExpenseClick: () => void
}

function formatSigned(points: number): string {
  return `${points > 0 ? '+' : ''}${points}`
}

export function RecordsSummaryCards({
  summary,
  filteredSummary,
  isFiltered,
  onExpenseClick,
}: RecordsSummaryCardsProps) {
  if (isFiltered) {
    return (
      <section
        aria-label="当前筛选记录摘要"
        className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl border border-accent/25 bg-card/85 px-3.5 py-2.5 text-xs text-secondary"
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
          <span className="rounded-md bg-accent-soft px-1.5 py-0.5 text-[11px] font-semibold text-accent-strong">
            当前筛选
          </span>
          <span>
            <strong className="font-semibold text-primary">
              {filteredSummary.count}
            </strong>{' '}
            条
          </span>
          <span aria-hidden="true" className="text-muted">
            ·
          </span>
          <button
            type="button"
            onClick={onExpenseClick}
            aria-label={`当前筛选支出 ¥${filteredSummary.expense.toFixed(2)}，查看支出报表`}
            className="rounded-sm font-semibold text-primary underline decoration-accent/45 underline-offset-2 hover:text-accent-strong focus-visible:outline-2 focus-visible:outline-accent-strong"
          >
            筛选支出 ¥{filteredSummary.expense.toFixed(2)}
          </button>
          <span aria-hidden="true" className="text-muted">
            ·
          </span>
          <span>
            筛选 Karma{' '}
            <strong className="font-semibold text-positive">
              {formatSigned(filteredSummary.karma)}
            </strong>
          </span>
        </div>
        <span className="shrink-0 text-[11.5px] text-muted tabular-nums">
          全量 {summary.totalRecordCount} 条
        </span>
      </section>
    )
  }

  return (
    <section
      aria-label="今日与全量累计记录摘要"
      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl border border-soft/65 bg-card/75 px-3.5 py-2.5 text-xs text-secondary"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
        <span className="rounded-md bg-subtle px-1.5 py-0.5 text-[11px] font-medium text-primary">
          今日 {summary.todayRecordCount} 条
        </span>
        <span aria-hidden="true" className="text-muted">
          ·
        </span>
        <button
          type="button"
          onClick={onExpenseClick}
          aria-label={`全量累计支出 ¥${summary.totalExpense.toFixed(2)}，查看支出报表`}
          className="rounded-sm font-semibold text-primary underline decoration-accent/45 underline-offset-2 hover:text-accent-strong focus-visible:outline-2 focus-visible:outline-accent-strong"
        >
          累计支出 ¥{summary.totalExpense.toFixed(2)}
        </button>
        <span aria-hidden="true" className="text-muted">
          ·
        </span>
        <span>
          累计 Karma{' '}
          <strong className="font-semibold text-positive">
            {formatSigned(summary.totalKarmaFromRecords)}
          </strong>
        </span>
      </div>
      <span className="shrink-0 text-[11.5px] text-muted tabular-nums">
        全量 {summary.totalRecordCount} 条
      </span>
    </section>
  )
}
