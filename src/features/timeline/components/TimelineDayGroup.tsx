import type { ExtendedTimelineItem } from '../../../lib/recordManagement'
import {
  formatDayGroupHeader,
  type CompactDayItem,
} from '../../../lib/timelineGrouping'
import type { Habit } from '../../../types/domain'
import { TimelineNodeItem } from './TimelineNodeItem'
import type { RecordDetailTarget } from '../../records/components/RecordDetailDialog'
import type { RecordDetailSelection } from '../../../lib/recordDetail'
import {
  getTimelinePeriodLabel,
  type TimelinePeriodLabel,
} from '../timelinePeriods'

interface TimelineDayGroupProps {
  items: CompactDayItem[]
  dateKey: string
  showDateTitle?: boolean
  showPeriods?: boolean
  habits: Habit[]
  habitByItemId: ReadonlyMap<string, Habit>
  expenseIds: ReadonlySet<string>
  tagNamesByItemId: ReadonlyMap<string, string[]>
  onDelete: (item: ExtendedTimelineItem) => void
  onEdit: (selection: RecordDetailSelection) => void
  onOpenDetail: (target: RecordDetailTarget) => void
}

export function TimelineDayGroup({
  items,
  dateKey,
  showDateTitle = true,
  showPeriods = false,
  habits,
  habitByItemId,
  expenseIds,
  tagNamesByItemId,
  onDelete,
  onEdit,
  onOpenDetail,
}: TimelineDayGroupProps) {
  const groups: CompactDayItem[][] = []
  for (const entry of items) {
    const last = groups[groups.length - 1]
    if (last?.[0]?.axisAt === entry.axisAt) last.push(entry)
    else groups.push([entry])
  }

  // 按 6 个自然时段分组（仅输出有记录的时段，不改动原有真实时间顺序）
  const periods: { label: TimelinePeriodLabel; groups: CompactDayItem[][] }[] =
    []
  for (const group of groups) {
    const label = getTimelinePeriodLabel(group[0]!.axisAt)
    const last = periods[periods.length - 1]
    if (last?.label === label) last.groups.push(group)
    else periods.push({ label, groups: [group] })
  }

  return (
    <section aria-label={`${dateKey} 时间线`} className="py-1">
      {showDateTitle ? (
        <h2 className="mb-1.5 text-xs font-medium tracking-wide text-secondary">
          {formatDayGroupHeader(dateKey).displayDate}
        </h2>
      ) : null}

      {periods.map((period, periodIndex) => {
        const flatCount = period.groups.reduce(
          (sum, group) => sum + group.length,
          0,
        )
        let rendered = 0

        return (
          <div key={`${period.label}-${periodIndex}`}>
            {showPeriods ? (
              <div
                className={`relative flex items-center pl-[78px] ${
                  periodIndex === 0 ? 'mt-1.5 mb-0.5' : 'mt-4 mb-0.5'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="absolute left-[61px] size-1.5 rounded-full bg-accent/55"
                />
                <h3 className="text-[11px] font-medium tracking-wider text-muted">
                  {period.label}
                </h3>
              </div>
            ) : null}

            {/* 连续垂直时间轴，穿透 28px 图标列中心（40 + 10 + 14 = 64px） */}
            <ol className="relative before:absolute before:bottom-4 before:left-[64px] before:top-4 before:w-px before:bg-soft/85">
              {period.groups.map((group, groupIndex) => (
                <li key={`${group[0]!.axisAt}-${groupIndex}`}>
                  <ol>
                    {group.map(({ item, axisAt }, index) => {
                      rendered += 1
                      const isLastInPeriod = rendered === flatCount
                      return (
                        <TimelineNodeItem
                          key={`${item.type}-${item.id}`}
                          item={item}
                          habits={habits}
                          resolvedHabit={habitByItemId.get(item.id) ?? null}
                          expenseIds={expenseIds}
                          tagNames={tagNamesByItemId.get(item.id) ?? []}
                          axisAt={axisAt}
                          showTimeNode={index === 0}
                          isLastInPeriod={isLastInPeriod}
                          onDelete={onDelete}
                          onEdit={onEdit}
                          onOpenDetail={onOpenDetail}
                        />
                      )
                    })}
                  </ol>
                </li>
              ))}
            </ol>
          </div>
        )
      })}
    </section>
  )
}
