import type { CheckIn } from '../types/domain'

export interface CheckInDisplay {
  id: string
  occurredAt: string
  members: CheckIn[]
  karmaPoints: number
  groupId?: string
}

export function groupCheckIns(checkIns: CheckIn[]): CheckInDisplay[] {
  const groups = new Map<string, CheckIn[]>()
  for (const item of checkIns) {
    if (!item.groupId) continue
    const members = groups.get(item.groupId) ?? []
    members.push(item)
    groups.set(item.groupId, members)
  }

  const displayed: CheckInDisplay[] = []
  const used = new Set<string>()
  for (const item of checkIns) {
    const members = item.groupId ? groups.get(item.groupId) : undefined
    if (item.groupId && members && members.length > 1) {
      if (used.has(item.groupId)) continue
      used.add(item.groupId)
      const sorted = [...members].sort((a, b) =>
        b.occurredAt.localeCompare(a.occurredAt),
      )
      displayed.push({
        id: item.groupId,
        groupId: item.groupId,
        occurredAt: sorted[0]!.occurredAt,
        members: sorted,
        karmaPoints: sorted.reduce(
          (sum, member) => sum + member.karmaPoints,
          0,
        ),
      })
    } else {
      displayed.push({
        id: item.id,
        occurredAt: item.occurredAt,
        members: [item],
        karmaPoints: item.karmaPoints,
      })
    }
  }
  return displayed.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
}
