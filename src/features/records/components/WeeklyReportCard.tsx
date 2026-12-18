import type { WeeklyReport } from '../../../lib/weeklyReport'
import { Link } from 'react-router-dom'
import {
  C2BotanicalSprig,
  C2WeeklyHorizonScene,
} from '../../../components/soft-doodle/C2ArtAssets'

export function WeeklyReportCard({ report }: { report: WeeklyReport }) {
  return (
    <section
      aria-label="本周周报"
      className="sd-hero-sunlit overflow-hidden p-4 sm:p-5"
    >
      <C2BotanicalSprig className="pointer-events-none absolute -top-1 right-2 h-9 w-20 opacity-75" />
      <div className="relative z-[1] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-primary">本周</h2>
              <p className="text-xs text-secondary">
                {report.start} 至 {report.end}
              </p>
            </div>
            <p className="text-sm text-secondary">
              消费金额{' '}
              <strong className="text-lg font-semibold text-primary tabular-nums">
                ¥{report.expenseAmount.toFixed(2)}
              </strong>
            </p>
          </div>
          <div className="mt-3.5 border-t border-soft/75 pt-3">
            <h3 className="text-xs font-medium text-secondary">完成的习惯</h3>
            {report.habits.length ? (
              <ul className="mt-2 flex flex-wrap gap-2">
                {report.habits.map((habit) => (
                  <li
                    key={habit.habitId}
                    className="rounded-lg bg-white/85 px-3 py-1.5 text-sm text-primary ring-1 ring-soft/70"
                  >
                    {habit.name}{' '}
                    <span className="text-xs text-secondary tabular-nums">
                      {habit.checkInCount} 次
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-secondary">本周暂无打卡</p>
            )}
          </div>
          <Link
            to="/records/weekly"
            className="mt-4 inline-flex rounded-full bg-accent-soft px-4 py-2 text-sm font-semibold text-accent-strong transition-colors hover:bg-subtle"
          >
            回顾这一周 →
          </Link>
        </div>

        <C2WeeklyHorizonScene className="hidden h-20 w-36 shrink-0 self-end sm:block" />
      </div>
    </section>
  )
}
