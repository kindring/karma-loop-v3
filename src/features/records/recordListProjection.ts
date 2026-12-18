import { groupCheckIns } from '../../lib/checkInGroups'
import { withinRange, type DateRange } from '../../lib/expensePeriod'
import { formatTransactionCategory } from '../../lib/transactionSubcategories'
import type { CheckIn, EventRecord, Habit, KarmaEntry, Transaction } from '../../types/domain'
import type { UnifiedRecord } from './components/RecordCard'
import type { RecordTypeFilter } from './components/RecordsFilterBar'

interface RecordListProjectionInput {
  transactions: Transaction[]
  eventRecords: EventRecord[]
  checkIns: CheckIn[]
  habits: Habit[]
  karmaEntries: KarmaEntry[]
  typeFilter: RecordTypeFilter
  selectedTagId: string
  searchQuery: string
  range?: DateRange
}

export function projectVisibleRecords({ transactions, eventRecords, checkIns, habits, karmaEntries, typeFilter, selectedTagId, searchQuery, range }: RecordListProjectionInput): UnifiedRecord[] {
  const karmaMap = new Map<string, number>()
  for (const entry of karmaEntries) {
    if (entry.source.recordId) karmaMap.set(`${entry.source.type}:${entry.source.recordId}`, entry.points)
  }
  const unifiedList: UnifiedRecord[] = [
    ...transactions.map((tx): UnifiedRecord => ({ kind: 'transaction', data: tx, karmaPoints: karmaMap.get(`transaction:${tx.id}`) ?? 0 })),
    ...eventRecords.map((ev): UnifiedRecord => ({ kind: 'event', data: ev, karmaPoints: karmaMap.get(`event:${ev.id}`) ?? 0 })),
    ...groupCheckIns(checkIns.filter((item) => !range || withinRange(item.occurredAt, range))).map((group): UnifiedRecord => {
      const ci = group.members[0]!
      const habit = habits.find((h) => h.id === ci.habitId)
      return group.groupId
        ? { kind: 'check-in-group', data: ci, group, habitName: '合并打卡', karmaPoints: group.karmaPoints }
        : { kind: 'check-in', data: ci, habitName: habit?.name ?? '习惯打卡', karmaPoints: ci.karmaPoints }
    }),
  ]
  unifiedList.sort((a, b) => new Date(b.data.occurredAt).getTime() - new Date(a.data.occurredAt).getTime())
  const normalizedQuery = searchQuery.trim().toLowerCase()
  return unifiedList.filter((item) => {
    if (range && !withinRange(item.data.occurredAt, range)) return false
    if (typeFilter === 'expense' && (item.kind !== 'transaction' || item.data.type !== 'expense')) return false
    if (typeFilter === 'event' && item.kind !== 'event') return false
    if (typeFilter === 'checkin' && item.kind !== 'check-in' && item.kind !== 'check-in-group') return false
    const members = item.kind === 'check-in-group' ? item.group.members : [item.data]
    if (selectedTagId && !members.some((member) => member.tagIds?.includes(selectedTagId))) return false
    if (normalizedQuery) {
      if (item.kind === 'transaction') {
        const tx = item.data
        if (!formatTransactionCategory(tx).toLowerCase().includes(normalizedQuery) && !(tx.note?.toLowerCase().includes(normalizedQuery) ?? false) && !tx.amount.toString().includes(normalizedQuery)) return false
      } else if (item.kind === 'event') {
        const ev = item.data
        if (!ev.title.toLowerCase().includes(normalizedQuery) && !(ev.note?.toLowerCase().includes(normalizedQuery) ?? false)) return false
      } else {
        const matchHabit = members.some((member) => (habits.find((habit) => habit.id === (member as CheckIn).habitId)?.name ?? '习惯打卡').toLowerCase().includes(normalizedQuery))
        const matchNote = members.some((member) => member.note?.toLowerCase().includes(normalizedQuery))
        if (!matchHabit && !matchNote) return false
      }
    }
    return true
  })
}
