import type { PersistentData } from './storage'

const PAGED_RECORD_COLLECTIONS = [
  'transactions',
  'eventRecords',
  'checkIns',
  'timedActivities',
  'karmaEntries',
] as const

const NON_PAGED_COLLECTIONS = [
  'habitPlans',
  'independentHabits',
  'tags',
  'wishes',
  'visions',
  'floristryUnlocks',
] as const

/**
 * When Web cold-boots with partial paging (`pagingComplete === false`), local `base`
 * and `local` only contain the newest N records, while `remote` from `/api/data`
 * contains the full account history.
 *
 * This pure helper restores unloaded historical records from `remote` into a full
 * local snapshot so:
 * 1. ConflictDiffModal NEVER treats unloaded history as "deleted locally" (eliminating
 *    hundreds of phantom `仅服务端` diff rows).
 * 2. Choosing "keep local" in conflict resolution can NEVER accidentally wipe unloaded
 *    historical records on the server.
 */
export function fillUnloadedRecordsFromRemote(
  base: PersistentData | null,
  local: PersistentData,
  remote: PersistentData,
  isPagingComplete: boolean,
): PersistentData {
  if (isPagingComplete) return local

  const localRec = local as unknown as Record<string, unknown>
  const baseRec = (base ?? null) as unknown as Record<string, unknown> | null
  const remoteRec = remote as unknown as Record<string, unknown>
  const next: Record<string, unknown> = { ...localRec }

  for (const collection of PAGED_RECORD_COLLECTIONS) {
    const remoteList = Array.isArray(remoteRec[collection])
      ? (remoteRec[collection] as Array<{ id?: string }>)
      : []
    const localList = Array.isArray(localRec[collection])
      ? (localRec[collection] as Array<{ id?: string }>)
      : []
    const baseList =
      baseRec && Array.isArray(baseRec[collection])
        ? (baseRec[collection] as Array<{ id?: string }>)
        : []

    const localIds = new Set(
      localList.map((item) => item?.id).filter((id): id is string => Boolean(id)),
    )
    const baseIds = new Set(
      baseList.map((item) => item?.id).filter((id): id is string => Boolean(id)),
    )

    // Any record in remote that was neither in base nor in local was simply not paged in yet.
    const unloaded = remoteList.filter(
      (item) => item?.id && !localIds.has(item.id) && !baseIds.has(item.id),
    )
    if (unloaded.length > 0) {
      next[collection] = [...localList, ...unloaded]
    }
  }

  // Ensure non-paged collections also don't lose items if base was absent during partial boot
  if (!baseRec) {
    for (const collection of NON_PAGED_COLLECTIONS) {
      if (!Array.isArray(localRec[collection]) && Array.isArray(remoteRec[collection])) {
        next[collection] = remoteRec[collection]
      }
    }
  }

  return next as unknown as PersistentData
}
