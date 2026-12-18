import { EventIcon, HabitCheckIcon, MoneyIcon } from '../../../components/icons'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'

function ActionIcon({ type }: { type: 'habit' | 'money' | 'event' }) {
  if (type === 'money') {
    return <MoneyIcon />
  }
  if (type === 'event') {
    return <EventIcon />
  }
  return <HabitCheckIcon />
}

export function QuickActions() {
  const notifyComingSoon = usePrototypeStore((state) => state.notifyComingSoon)

  const scrollToHabits = () => {
    document
      .getElementById('today-habits')
      ?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <section className="rounded-[var(--radius-card)] border border-soft bg-card p-5 md:p-6">
      <p className="text-xs font-semibold tracking-wider text-muted uppercase">
        Quick record
      </p>
      <h2 className="mt-1 text-lg font-semibold">快速记录</h2>
      <div className="mt-5 grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={scrollToHabits}
          className="quick-action quick-action-primary"
        >
          <ActionIcon type="habit" />
          <span>习惯打卡</span>
        </button>
        <button
          type="button"
          onClick={() => notifyComingSoon('记一笔')}
          className="quick-action"
        >
          <ActionIcon type="money" />
          <span>记一笔</span>
        </button>
        <button
          type="button"
          onClick={() => notifyComingSoon('记录事件')}
          className="quick-action"
        >
          <ActionIcon type="event" />
          <span>记录事件</span>
        </button>
      </div>
    </section>
  )
}
