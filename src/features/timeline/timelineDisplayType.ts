import type { ExtendedTimelineItem } from '../../lib/recordManagement'
import type { TimelineTypeFilter } from './components/TimelineFilterBar'

type DisplayType = Exclude<TimelineTypeFilter, 'all'>

export function getTimelineDisplayType(item: ExtendedTimelineItem): DisplayType {
  if (item.checkInGroup) return 'check-in'
  if (item.timedActivity?.endedAt) return 'timer'
  return item.type
}
