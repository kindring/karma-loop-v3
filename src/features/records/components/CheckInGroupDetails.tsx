import { formatDateTime } from '../../../lib/date'
import { formatSignedKarma } from '../../../lib/recordTags'
import type { CheckInDisplay } from '../../../lib/checkInGroups'
import type { CheckIn, Habit } from '../../../types/domain'
import type { TimedActivity } from '../../../types/domain'
import { formatTimedActivityDetail } from '../../../lib/recordManagement'

interface Props {
  group: CheckInDisplay
  habits: Habit[]
  onUndo: (item: CheckIn) => void
  onOpenMember?: (item: CheckIn, trigger: HTMLElement) => void
  onSplit?: (groupId: string) => void
  timedActivities?: Record<string, TimedActivity>
}

export function CheckInGroupDetails({ group, habits, onUndo, onOpenMember, onSplit, timedActivities }: Props) {
  if (!group.groupId) return null
  return (
    <details className="mt-2 text-xs text-secondary">
      <summary className="cursor-pointer font-medium text-accent">
        查看 {group.members.length} 次打卡
      </summary>
      <ul className="mt-2 space-y-2 border-t border-soft pt-2">
        {group.members.map((item) => (
          <li key={item.id} className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              {onOpenMember ? <button type="button" className="font-medium text-primary underline-offset-2 hover:underline" onClick={(event) => onOpenMember(item, event.currentTarget)}>
                {habits.find((habit) => habit.id === item.habitId)?.name ??
                  '习惯打卡'}
              </button> : <span className="font-medium text-primary">{habits.find((habit) => habit.id === item.habitId)?.name ?? '习惯打卡'}</span>}
              <span className="ml-2">{formatDateTime(item.occurredAt)}</span>
              <span className="ml-2">{formatSignedKarma(item.karmaPoints)} Karma</span>
              {item.note ? <p className="mt-0.5">{item.note}</p> : null}
              {timedActivities?.[item.id] ? (
                <p className="mt-0.5">{formatTimedActivityDetail(timedActivities[item.id]!)}</p>
              ) : null}
            </div>
            {!onOpenMember ? <button
              type="button"
              onClick={() => onUndo(item)}
              className="shrink-0 text-negative"
            >
              撤销
            </button> : null}
          </li>
        ))}
      </ul>
      {onSplit ? (
        <button
          type="button"
          onClick={() => onSplit(group.groupId!)}
          className="mt-2 text-accent"
        >
          解除合并
        </button>
      ) : null}
    </details>
  )
}
