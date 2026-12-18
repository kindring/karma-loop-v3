import {
  selectKarmaTotal,
  selectTodayKarma,
  usePrototypeStore,
} from '../../../stores/usePrototypeStore'
import {
  C2BotanicalSprig,
  C2MorningScene,
} from '../../../components/soft-doodle/C2ArtAssets'
import { CompactHabitCalendar } from './CompactHabitCalendar'

const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  month: 'long',
  day: 'numeric',
  weekday: 'long',
})

function getMergedGreeting(date = new Date()) {
  const hour = date.getHours()
  if (hour < 11) {
    return '早上好，从今天的小事开启生活节奏。'
  }
  if (hour < 18) {
    return '下午好，留意每一次专注与温和的选择。'
  }
  return '晚上好，在安静中回看今天形成的节奏。'
}

function getShortGreeting(date = new Date()) {
  const hour = date.getHours()
  return hour < 11 ? '早上好' : hour < 18 ? '下午好' : '晚上好'
}

export function TodaySummary({
  selectedDateKey,
  onSelectDate,
}: {
  selectedDateKey: string
  onSelectDate: (dateKey: string) => void
}) {
  const karmaTotal = usePrototypeStore(selectKarmaTotal)
  const todayKarma = usePrototypeStore(selectTodayKarma)
  const todayKarmaText = `${todayKarma > 0 ? '+' : ''}${todayKarma}`

  return (
    <section className="animate-enter sd-hero-sunlit overflow-hidden p-3.5 sm:p-5 md:p-6">
      <C2BotanicalSprig className="pointer-events-none absolute -top-1 right-3 h-11 w-24 opacity-80" />

      {/* Mobile (< 640px) */}
      <div className="relative z-[1] flex items-center justify-between gap-3 sm:hidden">
        <div className="min-w-0">
          <p className="text-xs font-medium text-accent">
            {dateFormatter.format(new Date())}
          </p>
          <h1 className="mt-0.5 text-lg leading-tight font-semibold text-primary">
            {getShortGreeting()}
          </h1>
        </div>
        <div className="shrink-0 rounded-xl bg-accent-soft/85 px-3 py-1.5 text-right">
          <p className="text-[11px] leading-none font-medium text-accent-strong">
            今日 Karma
          </p>
          <p
            className="mt-0.5 text-lg leading-tight font-bold tabular-nums text-accent-strong"
            aria-live="polite"
          >
            {todayKarmaText}
          </p>
        </div>
      </div>

      {/* Tablet & Desktop (>= 640px) */}
      <div className="relative z-[1] hidden flex-wrap items-center justify-between gap-4 sm:flex">
        <div className="flex min-w-0 items-center gap-3.5">
          <C2MorningScene className="hidden h-16 w-28 shrink-0 md:block" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wider text-accent uppercase">
              <span>Today</span>
              <span className="text-muted">·</span>
              <span>{dateFormatter.format(new Date())}</span>
            </div>
            <h1 className="mt-1 text-base font-semibold text-primary md:text-xl">
              {getMergedGreeting()}
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-soft/80 bg-white/90 px-4 py-2">
          <div className="text-right">
            <p className="text-[0.65rem] font-bold tracking-wider text-muted uppercase">
              Karma
            </p>
            <p className="text-xl font-bold tracking-tight text-accent-strong tabular-nums">
              {karmaTotal}
            </p>
          </div>
          <div className="h-6 w-px bg-soft" />
          <span className="rounded-xl bg-accent-soft px-2.5 py-1 text-xs font-semibold text-positive tabular-nums">
            今日 {todayKarmaText}
          </span>
        </div>
      </div>

      <div className="relative z-[1]">
        <CompactHabitCalendar
          selectedDateKey={selectedDateKey}
          onSelectDate={onSelectDate}
        />
      </div>
    </section>
  )
}
