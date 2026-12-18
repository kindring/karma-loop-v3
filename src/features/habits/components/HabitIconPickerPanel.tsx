import { useEffect, useMemo, useState } from 'react'
import { HabitLibraryIcon } from '../../../components/icons/HabitLibraryIcon'
import { normalizeStoredHabitIconId } from '../../../components/icons/habitIconCatalog'
import {
  DEFAULT_ART_PACK_ID,
  getLifeAssetDeliveryStatus,
  getLifeSemanticAsset,
  LIFE_SEMANTIC_CATALOG,
  LIFE_SEMANTIC_CATEGORIES,
  normalizeHabitIconSemanticId,
  recommendLifeAssetsByHabitName,
  searchLifeAssets,
  type LifeSemanticAssetDefinition,
  type LifeSemanticCategoryId,
} from '../../../lib/artAssets'
import { useArtPackStore } from '../../../stores/useArtPackStore'
import type { HabitVisualIconId } from '../../../types/domain'

interface HabitIconPickerPanelProps {
  habitName: string
  selectedIconId: HabitVisualIconId
  onSelect: (nextIconId: HabitVisualIconId) => void
}

function toStoredId(item: LifeSemanticAssetDefinition): HabitVisualIconId {
  return (item.legacyIconId ?? item.id) as HabitVisualIconId
}

export function HabitIconPickerPanel({
  habitName,
  selectedIconId,
  onSelect,
}: HabitIconPickerPanelProps) {
  const activePackId = useArtPackStore((state) => state.activePackId)
  const packs = useArtPackStore((state) => state.packs)
  const recentIconIds = useArtPackStore((state) => state.recentIconIds)
  const recordRecentIcon = useArtPackStore((state) => state.recordRecentIcon)
  const ensureLoaded = useArtPackStore((state) => state.ensureLoaded)

  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<LifeSemanticCategoryId | 'all'>('all')

  useEffect(() => {
    void ensureLoaded()
  }, [ensureLoaded])

  const activePack = packs[activePackId] ?? packs[DEFAULT_ART_PACK_ID] ?? null
  const normalizedSelected = normalizeHabitIconSemanticId(selectedIconId)

  // Only show officially delivered icons in the formal picker (never expose placeholder/missing slots)
  const officialIdSet = useMemo(() => {
    const ids = new Set<string>()
    for (const item of LIFE_SEMANTIC_CATALOG) {
      if (item.priority === 'builtin') {
        ids.add(item.id)
      } else if (activePack && getLifeAssetDeliveryStatus(item, activePack) === 'official') {
        ids.add(item.id)
      }
    }
    return ids
  }, [activePack])

  const recommendations = useMemo(() => {
    if (!habitName.trim()) return []
    return recommendLifeAssetsByHabitName(habitName, 8)
      .filter((item) => officialIdSet.has(item.id))
      .slice(0, 5)
  }, [habitName, officialIdSet])

  const recentItems = useMemo(() => {
    const items: LifeSemanticAssetDefinition[] = []
    for (const rawId of recentIconIds) {
      const def = getLifeSemanticAsset(rawId)
      if (def && officialIdSet.has(def.id) && !items.some((x) => x.id === def.id)) {
        items.push(def)
      }
    }
    return items.slice(0, 6)
  }, [recentIconIds, officialIdSet])

  const visibleCategories = useMemo(
    () =>
      LIFE_SEMANTIC_CATEGORIES.filter((cat) =>
        LIFE_SEMANTIC_CATALOG.some(
          (item) => item.lifeCategory === cat.id && officialIdSet.has(item.id),
        ),
      ),
    [officialIdSet],
  )

  const filteredItems = useMemo(
    () =>
      searchLifeAssets({ category, query }).filter((item) =>
        officialIdSet.has(item.id),
      ),
    [category, query, officialIdSet],
  )

  const handlePick = (item: LifeSemanticAssetDefinition) => {
    const stored = normalizeStoredHabitIconId(toStoredId(item))
    recordRecentIcon(stored)
    onSelect(stored)
  }

  return (
    <div
      className="mt-2 space-y-2.5 rounded-xl border border-soft bg-subtle/40 p-2.5"
      aria-label="习惯图标"
    >
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="搜索图标，如 喝水、阅读、跑步"
        aria-label="搜索习惯图标"
        className="h-9 w-full rounded-lg border border-soft bg-card px-3 text-xs text-primary placeholder:text-muted focus:border-accent focus:outline-none"
      />

      {recommendations.length > 0 && !query.trim() && (
        <div>
          <p className="mb-1 text-[11px] font-medium text-secondary">推荐</p>
          <div className="flex flex-wrap gap-1.5">
            {recommendations.map((item) => {
              const isSelected = normalizedSelected === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handlePick(item)}
                  aria-label={item.label}
                  aria-pressed={isSelected}
                  className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs transition-colors ${
                    isSelected
                      ? 'border-accent-strong bg-accent-soft text-accent-strong'
                      : 'border-soft bg-card text-primary hover:bg-subtle'
                  }`}
                >
                  <HabitLibraryIcon iconId={toStoredId(item)} className="size-5" />
                  <span>{item.label}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {recentItems.length > 0 && !query.trim() && (
        <div>
          <p className="mb-1 text-[11px] font-medium text-secondary">最近使用</p>
          <div className="flex flex-wrap gap-1">
            {recentItems.map((item) => {
              const isSelected = normalizedSelected === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handlePick(item)}
                  aria-label={item.label}
                  aria-pressed={isSelected}
                  title={item.label}
                  className={`flex size-10 items-center justify-center rounded-lg border transition-colors ${
                    isSelected
                      ? 'border-accent-strong bg-accent-soft'
                      : 'border-soft bg-card hover:bg-subtle'
                  }`}
                >
                  <HabitLibraryIcon iconId={toStoredId(item)} className="size-6" />
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
        <button
          type="button"
          onClick={() => setCategory('all')}
          className={`min-h-8 shrink-0 rounded-full px-3 py-1 text-xs transition-colors ${
            category === 'all'
              ? 'bg-accent-strong font-medium text-white'
              : 'bg-card text-secondary hover:bg-subtle'
          }`}
        >
          全部
        </button>
        {visibleCategories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategory(cat.id)}
            className={`min-h-8 shrink-0 rounded-full px-3 py-1 text-xs transition-colors ${
              category === cat.id
                ? 'bg-accent-strong font-medium text-white'
                : 'bg-card text-secondary hover:bg-subtle'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {filteredItems.length > 0 ? (
        <div className="grid max-h-48 grid-cols-4 gap-1 overflow-y-auto pr-0.5">
          {filteredItems.map((item) => {
            const isSelected = normalizedSelected === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handlePick(item)}
                aria-label={item.label}
                aria-pressed={isSelected}
                className={`flex min-w-0 flex-col items-center gap-1 rounded-lg p-1.5 text-[11px] transition-colors ${
                  isSelected
                    ? 'bg-accent-soft font-medium text-accent-strong ring-1 ring-accent-strong/50'
                    : 'text-secondary hover:bg-card hover:text-primary'
                }`}
              >
                <HabitLibraryIcon iconId={toStoredId(item)} className="size-8" />
                <span className="max-w-full truncate leading-tight">{item.label}</span>
              </button>
            )
          })}
        </div>
      ) : (
        <p className="py-3 text-center text-xs text-muted">未找到匹配图标</p>
      )}
    </div>
  )
}
