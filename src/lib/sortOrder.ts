export function clampSortOrder(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') return undefined
  const num = Math.floor(Number(value))
  if (!Number.isFinite(num)) return undefined
  return Math.max(0, Math.min(99, num))
}

/**
 * Re-assign sequential 0-based `sortOrder` (clamped to 0..99) matching array order.
 */
export function reindexSortOrder<T extends { sortOrder?: number }>(
  items: T[],
): T[] {
  return items.map((item, idx) => ({
    ...item,
    sortOrder: Math.min(99, idx),
  }))
}

/**
 * Place `targetId` at `desiredOrder` (0..99) within `items`.
 * Guarantees every item in the group has a unique integer `sortOrder` in 0..99:
 * - When moving an existing item to a larger order (`previousOrder < desiredOrder`),
 *   colliding items shift UP (-1) so moving e.g. 0 -> 1 swaps positions cleanly.
 * - When moving to a smaller order or inserting a new item, colliding items shift
 *   DOWN (+1) in cascade.
 * Returns the list sorted ascending by `sortOrder`.
 */
export function placeWithUniqueSortOrder<
  T extends { id: string; sortOrder?: number },
>(
  items: T[],
  targetId: string,
  desiredOrder: number,
  previousOrder?: number,
): T[] {
  const targetIndex = items.findIndex((item) => item.id === targetId)
  const target = targetIndex >= 0 ? items[targetIndex] : undefined
  if (!target) return items

  const slot = clampSortOrder(desiredOrder) ?? 0
  const prevSlot = clampSortOrder(previousOrder)
  const direction: 1 | -1 =
    prevSlot !== undefined && slot > prevSlot ? -1 : 1

  const others = items.filter((item) => item.id !== targetId)

  // Ensure every other item starts with a distinct integer sortOrder in 0..99
  const occupied = new Map<number, T>()
  const normalizedOthers: Array<{ item: T; order: number }> = []
  for (let i = 0; i < items.length; i++) {
    const item = items[i]!
    if (item.id === targetId) continue
    let order = clampSortOrder(item.sortOrder) ?? Math.min(99, i)
    while (occupied.has(order) && order < 99) {
      order += 1
    }
    while (occupied.has(order) && order > 0) {
      order -= 1
    }
    occupied.set(order, item)
    normalizedOthers.push({ item, order })
  }

  const byOrder = new Map<number, T>()
  for (const entry of normalizedOthers) {
    byOrder.set(entry.order, entry.item)
  }

  let cursor = slot
  let displaced: T | undefined = byOrder.get(cursor)
  byOrder.set(cursor, target)
  let overflow = false

  while (displaced) {
    const nextSlot = cursor + direction
    if (nextSlot < 0 || nextSlot > 99) {
      overflow = true
      break
    }
    const nextDisplaced = byOrder.get(nextSlot)
    byOrder.set(nextSlot, displaced)
    cursor = nextSlot
    displaced = nextDisplaced
  }

  if (overflow) {
    const sortedOthers = normalizedOthers
      .sort((a, b) => a.order - b.order)
      .map((entry) => entry.item)
    const insertIdx = Math.max(0, Math.min(sortedOthers.length, slot))
    sortedOthers.splice(insertIdx, 0, target)
    return reindexSortOrder(sortedOthers)
  }

  // Silence unused variable lint if needed
  void others

  return [...byOrder.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([order, item]) => ({
      ...item,
      sortOrder: order,
    }))
}
