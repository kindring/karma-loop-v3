import { findShopAsset } from '../../features/shop/shopCatalog'
import type { PersistentData } from '../storage'

/**
 * Pure local transaction engine for offline mode (Phase 1B).
 * Mirrors server/db.mjs applyShopAction & fulfillWish invariants identically:
 * balance check, duplicate-redemption guard, and shop Karma ledger entries.
 */
export function applyLocalShopAction(
  data: PersistentData,
  type: 'wish' | 'asset' | 'fulfill',
  id: string,
  nowIso = new Date().toISOString(),
): PersistentData {
  const wishes = data.wishes ?? []
  const floristryUnlocks = data.floristryUnlocks ?? []

  if (type === 'fulfill') {
    const target = wishes.find((item) => item.id === id)
    if (!target?.redeemedAt || target.fulfilledAt) {
      throw new Error('奖票不存在或已兑现')
    }
    return {
      ...data,
      wishes: wishes.map((item) =>
        item.id === id ? { ...item, fulfilledAt: nowIso } : item,
      ),
    }
  }

  const wish = type === 'wish' ? wishes.find((item) => item.id === id) : null
  const asset = type === 'asset' ? findShopAsset(id) : null
  const cost = type === 'wish' ? wish?.cost : asset?.cost
  const recordId = `${type}:${id}`

  if (
    !Number.isSafeInteger(cost) ||
    !cost ||
    cost <= 0 ||
    (type === 'wish' && (!wish || wish.redeemedAt)) ||
    (type === 'asset' &&
      (!asset || floristryUnlocks.some((item) => item.assetId === id))) ||
    data.karmaEntries.some(
      (item) => item.source?.type === 'shop' && item.source.recordId === recordId,
    )
  ) {
    throw new Error('目标已兑换或不存在')
  }

  const balance =
    data.checkIns.reduce((sum, item) => sum + item.karmaPoints, 0) +
    data.karmaEntries.reduce((sum, item) => sum + item.points, 0)
  if (!Number.isFinite(balance) || balance < cost) {
    throw new Error('Karma 不足')
  }

  const name = type === 'wish' ? wish!.name : asset!.name
  const nextWishes =
    type === 'wish'
      ? wishes.map((item) =>
          item.id === id ? { ...item, redeemedAt: nowIso } : item,
        )
      : wishes
  const nextUnlocks =
    type === 'asset'
      ? [{ assetId: id, cost, unlockedAt: nowIso }, ...floristryUnlocks]
      : floristryUnlocks

  return {
    ...data,
    wishes: nextWishes,
    floristryUnlocks: nextUnlocks,
    karmaEntries: [
      {
        id: `shop-${type}-${id}`,
        points: -cost,
        source: { type: 'shop', recordId, label: name },
        detail: type === 'wish' ? `兑换愿望：${name}` : `解锁插花素材：${name}`,
        occurredAt: nowIso,
      },
      ...data.karmaEntries,
    ],
  }
}
