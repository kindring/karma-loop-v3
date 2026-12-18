import { useState } from 'react'
import { resolveHabitIconId } from './habitIconCatalog'
import {
  DEFAULT_ART_PACK_ID,
  getLifeSemanticAsset,
  resolveArtAsset,
  SEMANTIC_ASSET_REGISTRY,
} from '../../lib/artAssets'
import { useArtPackStore } from '../../stores/useArtPackStore'

const flowerColors: Record<string, { fill: string; stroke: string; aura: string }> = {
  'flower-pink': { fill: '#f8b5cd', stroke: '#c97896', aura: '#fde8f0' },
  'flower-blue': { fill: '#a4cbf9', stroke: '#5d8cc4', aura: '#e4f0fd' },
  'flower-purple': { fill: '#cfb2f7', stroke: '#8c6eb8', aura: '#f0e7fc' },
  'flower-orange': { fill: '#ffcf92', stroke: '#c98842', aura: '#fff0db' },
}

/**
 * Habit Library Icons (AA2-006).
 * - Renders official WebP assets from the active formal art pack for `life.*` semantic IDs
 *   (with automatic fallback to C2 SVG icons when unloaded or on load error).
 * - Preserves all 8 selectable legacy HabitIconIds and `decor.*` decorative icons.
 */
export function HabitLibraryIcon({ iconId, className = 'size-5' }: { iconId?: string; className?: string }) {
  const hookActivePackId = useArtPackStore((state) => state.activePackId)
  const hookPacks = useArtPackStore((state) => state.packs)
  const activePackId = typeof window === 'undefined' ? useArtPackStore.getState().activePackId : hookActivePackId
  const packs = typeof window === 'undefined' ? useArtPackStore.getState().packs : hookPacks
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  if (iconId && iconId.startsWith('life.')) {
    const lifeDef = getLifeSemanticAsset(iconId)
    const activePack = packs[activePackId] ?? null
    const defaultPack = packs[DEFAULT_ART_PACK_ID] ?? null
    if (lifeDef && (activePack || defaultPack)) {
      const resolved = resolveArtAsset({
        semanticId: lifeDef.id,
        recordCount: 0,
        activePack,
        defaultPack,
        registry: [
          ...SEMANTIC_ASSET_REGISTRY,
          {
            id: lifeDef.id,
            category: 'object',
            kind: 'static',
            label: lifeDef.label,
            description: lifeDef.description,
            fallbackIconId: lifeDef.fallbackIconId,
          },
        ],
      })
      if (resolved.src && failedSrc !== resolved.src) {
        return (
          <img
            src={resolved.src}
            alt=""
            aria-hidden="true"
            draggable={false}
            data-habit-art-pack={resolved.resolvedPackId ?? ''}
            data-habit-semantic={lifeDef.id}
            className={`inline-block shrink-0 object-contain select-none ${className}`}
            onError={() => setFailedSrc(resolved.src)}
          />
        )
      }
    }
  }

  const selected = resolveHabitIconId(iconId)
  const flower = flowerColors[selected]

  if (flower) {
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true" focusable="false" className={className}>
        <g filter="url(#cp-fill-tooth)">
          <circle cx="20" cy="20" r="17" fill={flower.aura} opacity="0.72" />
          <g fill={flower.fill}>
            <ellipse cx="20" cy="10.5" rx="6.2" ry="8.5" />
            <ellipse cx="29" cy="17" rx="6.2" ry="8.5" transform="rotate(72 29 17)" />
            <ellipse cx="25.8" cy="27.5" rx="6.2" ry="8.5" transform="rotate(144 25.8 27.5)" />
            <ellipse cx="14.2" cy="27.5" rx="6.2" ry="8.5" transform="rotate(216 14.2 27.5)" />
            <ellipse cx="11" cy="17" rx="6.2" ry="8.5" transform="rotate(288 11 17)" />
          </g>
          <g fill="url(#cp-hatch-light)">
            <ellipse cx="20" cy="10.5" rx="6.2" ry="8.5" />
            <ellipse cx="29" cy="17" rx="6.2" ry="8.5" transform="rotate(72 29 17)" />
            <ellipse cx="25.8" cy="27.5" rx="6.2" ry="8.5" transform="rotate(144 25.8 27.5)" />
            <ellipse cx="14.2" cy="27.5" rx="6.2" ry="8.5" transform="rotate(216 14.2 27.5)" />
            <ellipse cx="11" cy="17" rx="6.2" ry="8.5" transform="rotate(288 11 17)" />
          </g>
          <circle cx="20" cy="20" r="5.2" fill="#ffe285" />
        </g>
        <g fill="none" stroke={flower.stroke} strokeWidth="1.05" strokeLinecap="round" filter="url(#cp-grain-soft)">
          <ellipse cx="20" cy="10.5" rx="6.2" ry="8.5" />
          <ellipse cx="29" cy="17" rx="6.2" ry="8.5" transform="rotate(72 29 17)" />
          <ellipse cx="25.8" cy="27.5" rx="6.2" ry="8.5" transform="rotate(144 25.8 27.5)" />
          <ellipse cx="14.2" cy="27.5" rx="6.2" ry="8.5" transform="rotate(216 14.2 27.5)" />
          <ellipse cx="11" cy="17" rx="6.2" ry="8.5" transform="rotate(288 11 17)" />
          <circle cx="20" cy="20" r="5" stroke="#c7953c" strokeWidth="1.0" />
        </g>
      </svg>
    )
  }

  if (selected === 'star-gold') {
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true" focusable="false" className={className}>
        <g filter="url(#cp-fill-tooth)">
          <circle cx="20" cy="20" r="16.5" fill="#fff4cf" opacity="0.82" />
          <path d="M20 4 24.5 13.8 35 15.2 27.4 22.6 29.3 33.2 20 28.2 10.7 33.2 12.6 22.6 5 15.2 15.5 13.8Z" fill="#ffd96e" />
          <path d="M20 4 24.5 13.8 35 15.2 27.4 22.6 29.3 33.2 20 28.2 10.7 33.2 12.6 22.6 5 15.2 15.5 13.8Z" fill="url(#cp-hatch-light)" />
        </g>
        <path d="M20 4 24.5 13.8 35 15.2 27.4 22.6 29.3 33.2 20 28.2 10.7 33.2 12.6 22.6 5 15.2 15.5 13.8Z" fill="none" stroke="#bd8634" strokeWidth="1.2" strokeLinejoin="round" filter="url(#cp-grain-soft)" />
      </svg>
    )
  }

  if (selected === 'bear-yellow') {
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true" focusable="false" className={className}>
        <g filter="url(#cp-fill-tooth)">
          <circle cx="11" cy="11.5" r="6" fill="#f7cf86" />
          <circle cx="29" cy="11.5" r="6" fill="#f7cf86" />
          <ellipse cx="20" cy="23" rx="14.5" ry="13.5" fill="#f9d892" />
          <ellipse cx="20" cy="23" rx="14.5" ry="13.5" fill="url(#cp-hatch-light)" />
          <ellipse cx="20" cy="27.5" rx="5.6" ry="4" fill="#fff5da" />
        </g>
        <g fill="none" stroke="#b38246" strokeWidth="1.2" strokeLinecap="round" filter="url(#cp-grain-soft)">
          <circle cx="11" cy="11.5" r="5.8" />
          <circle cx="29" cy="11.5" r="5.8" />
          <ellipse cx="20" cy="23" rx="14.3" ry="13.3" />
        </g>
        <circle cx="14.8" cy="21.8" r="1.5" fill="#7c5e44" />
        <circle cx="25.2" cy="21.8" r="1.5" fill="#7c5e44" />
        <path d="M18 26.5 Q20 24.8 22 26.5 L20 28.8Z" fill="#7c5e44" />
      </svg>
    )
  }

  if (selected === 'bunny-lilac') {
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true" focusable="false" className={className}>
        <g filter="url(#cp-fill-tooth)">
          <ellipse cx="13.5" cy="11.5" rx="4.8" ry="9.5" transform="rotate(-14 13.5 11.5)" fill="#dac4f5" />
          <ellipse cx="26.5" cy="11.5" rx="4.8" ry="9.5" transform="rotate(14 26.5 11.5)" fill="#dac4f5" />
          <ellipse cx="20" cy="25" rx="13.5" ry="11.8" fill="#e6d7fa" />
          <ellipse cx="20" cy="25" rx="13.5" ry="11.8" fill="url(#cp-hatch-light)" />
        </g>
        <g fill="none" stroke="#8e73b5" strokeWidth="1.15" strokeLinecap="round" filter="url(#cp-grain-soft)">
          <ellipse cx="13.5" cy="11.5" rx="4.7" ry="9.3" transform="rotate(-14 13.5 11.5)" />
          <ellipse cx="26.5" cy="11.5" rx="4.7" ry="9.3" transform="rotate(14 26.5 11.5)" />
          <ellipse cx="20" cy="25" rx="13.4" ry="11.6" />
        </g>
        <circle cx="15.5" cy="24" r="1.45" fill="#6d548a" />
        <circle cx="24.5" cy="24" r="1.45" fill="#6d548a" />
        <path d="M18.5 28.8 20 30 21.5 28.8" fill="none" stroke="#9e6d8c" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" focusable="false" className={className}>
      <g filter="url(#cp-fill-tooth)">
        <circle cx="20" cy="20" r="16.5" fill="#e6effc" opacity="0.78" />
        <path d="M29.4 5.4A15.8 15.8 0 1 0 34.8 28.6 14.6 14.6 0 0 1 29.4 5.4Z" fill="#a2c6f2" />
        <path d="M29.4 5.4A15.8 15.8 0 1 0 34.8 28.6 14.6 14.6 0 0 1 29.4 5.4Z" fill="url(#cp-hatch-light)" />
      </g>
      <path d="M29.4 5.4A15.8 15.8 0 1 0 34.8 28.6 14.6 14.6 0 0 1 29.4 5.4Z" fill="none" stroke="#5d86bd" strokeWidth="1.2" strokeLinejoin="round" filter="url(#cp-grain-soft)" />
      <circle cx="10.5" cy="8" r="1.4" fill="#ffd96e" />
      <circle cx="33.5" cy="10.5" r="1.1" fill="#ffd96e" />
    </svg>
  )
}
