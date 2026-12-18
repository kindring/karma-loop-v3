import { useEffect, useRef, useState } from 'react'
import { getLocalDateKey } from '../../lib/date'
import { HabitPlanCard } from './components/HabitPlanCard'
import { ActiveVisionsCard } from './components/ActiveVisionsCard'
import { TodaySummary } from './components/TodaySummary'
import { TodayTimeline } from './components/TodayTimeline'
import { ActiveTimers } from './components/ActiveTimers'

export function DashboardPage() {
  const currentDateKey = useRef(getLocalDateKey())
  const [, setCurrentDateKey] = useState(currentDateKey.current)
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() =>
    currentDateKey.current,
  )
  useEffect(() => {
    const timer = window.setInterval(() => {
      const today = getLocalDateKey()
      if (today === currentDateKey.current) return
      const previousToday = currentDateKey.current
      currentDateKey.current = today
      setCurrentDateKey(today)
      setSelectedDateKey((previous) => previous === previousToday ? today : previous)
    }, 30_000)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <>
      {/* GAP-HDR-001: Unified clean top header without double cards */}
      <TodaySummary selectedDateKey={selectedDateKey} onSelectDate={setSelectedDateKey} />
      <ActiveTimers />

      {/* Main content grid with quick check-ins and the selected day's timeline */}
      <div className="mt-5 grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(18rem,0.85fr)]">
        <div className="min-w-0 space-y-5">
          <HabitPlanCard
            selectedDateKey={selectedDateKey}
            onResetToday={() => setSelectedDateKey(getLocalDateKey())}
          />
          <ActiveVisionsCard />
        </div>
        <TodayTimeline
          selectedDateKey={selectedDateKey}
          onResetToday={() => setSelectedDateKey(getLocalDateKey())}
        />
      </div>
    </>
  )
}
