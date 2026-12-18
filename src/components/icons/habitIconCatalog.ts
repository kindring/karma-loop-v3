import type { HabitIconId, HabitVisualIconId } from '../../types/domain'
import { getLifeSemanticAsset } from '../../lib/artAssets/lifeCatalog'

export const habitIconOptions: { id: HabitIconId; label: string }[] = [
  { id: 'flower-pink', label: '粉花' },
  { id: 'bear-yellow', label: '小熊' },
  { id: 'flower-blue', label: '蓝花' },
  { id: 'flower-purple', label: '紫花' },
  { id: 'flower-orange', label: '橙花' },
  { id: 'star-gold', label: '星星' },
  { id: 'moon-blue', label: '月亮' },
  { id: 'bunny-lilac', label: '小兔' },
]

export function resolveHabitIconId(iconId?: string): HabitIconId {
  if (iconId === 'flower-yellow') return 'bear-yellow'
  const direct = habitIconOptions.find((option) => option.id === iconId)?.id
  if (direct) return direct
  if (iconId) {
    const semantic = getLifeSemanticAsset(iconId)
    if (semantic) return semantic.legacyIconId ?? semantic.fallbackIconId
  }
  return 'flower-pink'
}

/** Preserves life.* semantic IDs while normalizing legacy/decor IDs for form storage. */
export function normalizeStoredHabitIconId(iconId?: string): HabitVisualIconId {
  if (!iconId) return 'flower-pink'
  if (iconId === 'flower-yellow') return 'bear-yellow'
  if (habitIconOptions.some((option) => option.id === iconId)) {
    return iconId as HabitIconId
  }
  const semantic = getLifeSemanticAsset(iconId)
  if (semantic) {
    if (semantic.legacyIconId) return semantic.legacyIconId
    return semantic.id as HabitVisualIconId
  }
  return 'flower-pink'
}

/** True only for legacy/decor flower icons (never misclassifies life.* icons as flowers). */
export function isLegacyFlowerIcon(iconId?: string): boolean {
  if (!iconId) return true
  if (iconId.startsWith('life.')) return false
  if (iconId === 'flower-yellow') return false
  if (iconId.startsWith('decor.flower_')) return true
  return resolveHabitIconId(iconId).startsWith('flower-')
}
