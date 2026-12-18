import { useState } from 'react'
import { HabitLibraryIcon } from '../../components/icons/HabitLibraryIcon'
import {
  C2LifeObject,
  C2StudioFlower,
} from '../../components/soft-doodle/C2ArtAssets'
import {
  DEFAULT_ART_PACK_ID,
  getLifeSemanticAsset,
  resolveArtAsset,
  SEMANTIC_ASSET_REGISTRY,
} from '../../lib/artAssets'
import { useArtPackStore } from '../../stores/useArtPackStore'
import type { Bouquet } from '../../types/domain'
import { findShopAsset, type AssetKind } from './shopCatalog'
import { WISH_KIND_TO_SEMANTIC_ID, wishIconForName } from './wishIcon'

const paperPalette: Record<string, { fill: string; stroke: string }> = {
  'paper-kraft': { fill: '#edd0a4', stroke: '#b58457' },
  'paper-white': { fill: '#f7f4ec', stroke: '#c5b8a5' },
  'paper-pink': { fill: '#fae2e5', stroke: '#d699a3' },
}

const ribbonColors: Record<string, string> = {
  'ribbon-cotton': '#c99b73',
  'ribbon-linen': '#b88361',
  'ribbon-satin': '#e58aa4',
}

export function WishArtwork({
  name,
  iconId,
  size = 'card',
}: {
  name: string
  iconId?: string
  size?: 'card' | 'sm'
}) {
  const kind = wishIconForName(name)
  const hookActivePackId = useArtPackStore((state) => state.activePackId)
  const hookPacks = useArtPackStore((state) => state.packs)
  const activePackId =
    typeof window === 'undefined'
      ? useArtPackStore.getState().activePackId
      : hookActivePackId
  const packs =
    typeof window === 'undefined' ? useArtPackStore.getState().packs : hookPacks
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  const wrapperClass =
    size === 'sm'
      ? 'grid size-11 shrink-0 place-items-center rounded-xl bg-page/80'
      : 'grid size-14 shrink-0 place-items-center rounded-2xl bg-page/80 sm:size-16'
  const explicitIconId = iconId?.trim()

  if (explicitIconId) {
    return (
      <span className={wrapperClass} aria-hidden="true">
        <HabitLibraryIcon
          iconId={explicitIconId}
          className={size === 'sm' ? 'size-9' : 'size-12 sm:size-14'}
        />
      </span>
    )
  }

  const semanticId = WISH_KIND_TO_SEMANTIC_ID[kind]
  const lifeDef = getLifeSemanticAsset(semanticId)
  const activePack = packs[activePackId] ?? null
  const defaultPack = packs[DEFAULT_ART_PACK_ID] ?? null

  let resolvedSrc: string | null = null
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
      resolvedSrc = resolved.src
    }
  }

  return (
    <span className={wrapperClass} aria-hidden="true">
      {resolvedSrc ? (
        <img
          src={resolvedSrc}
          alt=""
          width={size === 'sm' ? 36 : 56}
          height={size === 'sm' ? 36 : 56}
          draggable={false}
          className={
            size === 'sm'
              ? 'size-9 object-contain select-none'
              : 'size-12 object-contain select-none sm:size-14'
          }
          onError={() => setFailedSrc(resolvedSrc)}
        />
      ) : (
        <C2LifeObject
          asset={kind}
          size={size === 'sm' ? 36 : 56}
          className={size === 'sm' ? 'size-9' : 'size-12 sm:size-14'}
        />
      )}
    </span>
  )
}

export function FlowerArtwork({
  assetId,
  className = '',
}: {
  assetId: string
  className?: string
}) {
  return (
    <C2StudioFlower
      flowerId={assetId}
      className={`h-9 w-7 shrink-0 ${className}`}
    />
  )
}

/** 插花创作托盘四类素材的统一视觉缩略图（复用现有花朵、丝带与包装纸色板及包法轮廓） */
export function ShopAssetThumbnail({
  assetId,
  kind,
}: {
  assetId: string
  kind: AssetKind
}) {
  if (kind === 'flower') {
    return <C2StudioFlower flowerId={assetId} className="h-11 w-9 shrink-0" />
  }

  if (kind === 'ribbon') {
    const color = ribbonColors[assetId] ?? ribbonColors['ribbon-cotton']!
    return (
      <svg
        viewBox="0 0 48 48"
        aria-hidden="true"
        className="size-10 shrink-0"
      >
        <g filter="url(#cp-fill-tooth)">
          <rect x="13" y="18" width="22" height="5.5" rx="2.75" fill={color} />
          <path
            d="M23 20.5c-7.5-5.5-13-2.5-11 3 1.8 4.8 7.2 2.8 11-3ZM25 20.5c7.5-5.5 13-2.5 11 3-1.8 4.8-7.2 2.8-11-3Z"
            fill={color}
          />
          <path
            d="M22 22.5l-4.5 13M26 22.5l5 12.5"
            stroke={color}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </g>
      </svg>
    )
  }

  if (kind === 'paper') {
    const paper = paperPalette[assetId] ?? paperPalette['paper-kraft']!
    return (
      <svg
        viewBox="0 0 48 48"
        aria-hidden="true"
        className="size-10 shrink-0"
      >
        <rect
          x="8"
          y="8"
          width="32"
          height="32"
          rx="8"
          fill={paper.fill}
          stroke={paper.stroke}
          strokeWidth="1.6"
        />
        <path
          d="M14 34 L34 14 M22 36 L36 22"
          stroke={paper.stroke}
          strokeOpacity="0.38"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </svg>
    )
  }

  const wrapOutline =
    assetId === 'wrap-layered'
      ? 'M8 18 L24 41 L40 18 L32 12 L24 17 L16 12 Z'
      : assetId === 'wrap-spiral'
        ? 'M10 17 L24 41 L38 17 L34 11 L14 11 Z'
        : 'M12 18 L24 41 L36 18 L30 13 H18 Z'

  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="size-10 shrink-0">
      <path
        d={wrapOutline}
        fill="#efe3cf"
        stroke="#b58457"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M15 21 L24 27 L33 21"
        fill="none"
        stroke="#b58457"
        strokeWidth="1.2"
        strokeOpacity="0.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function BouquetPreview({
  bouquet,
  compact = false,
  selectedStemIndex = null,
  onSelectStem,
}: {
  bouquet: Bouquet
  compact?: boolean
  selectedStemIndex?: number | null
  onSelectStem?: (index: number) => void
}) {
  const paper = paperPalette[bouquet.paperId] ?? paperPalette['paper-kraft']!
  const ribbonColor =
    ribbonColors[bouquet.ribbonId] ?? ribbonColors['ribbon-cotton']!

  const backPath =
    bouquet.wrapId === 'wrap-layered'
      ? 'M42 108l78 114 78-114-34-24-44 20-44-20-34 24Z'
      : bouquet.wrapId === 'wrap-spiral'
        ? 'M46 102l74 120 74-112-16-24-58 8-58-10-16 18Z'
        : 'M52 104l68 118 68-118-24-18H76l-24 18Z'

  const frontPath =
    bouquet.wrapId === 'wrap-layered'
      ? 'M56 116l64 106 64-106-64 26-64-26Z'
      : bouquet.wrapId === 'wrap-spiral'
        ? 'M60 112l60 110 62-104-62 20-60-26Z'
        : 'M64 114l56 108 56-108-56 22-56-22Z'

  const slotPositions = [
    { left: '19%', top: '14%', rot: -15 },
    { left: '34%', top: '6%', rot: 0 },
    { left: '49%', top: '14%', rot: 15 },
  ]

  const containerSize = compact
    ? 'h-48 w-48 lg:h-64 lg:w-64'
    : 'h-64 w-64'
  const flowerSize = compact
    ? 'h-24 w-[4.5rem] lg:h-32 lg:w-24'
    : 'h-32 w-24'

  return (
    <div
      className={`relative mx-auto max-w-full ${containerSize}`}
      role="img"
      aria-label={`花束：${bouquet.flowerIds.map((id) => findShopAsset(id)?.name).join('、')}，${findShopAsset(bouquet.ribbonId)?.name}，${findShopAsset(bouquet.paperId)?.name}，${findShopAsset(bouquet.wrapId)?.name}`}
    >
      <svg
        viewBox="0 0 240 240"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 size-full"
      >
        <g filter="url(#cp-fill-tooth)">
          <path d={backPath} fill={paper.fill} />
          <path d={backPath} fill="url(#cp-hatch-light)" />
        </g>
      </svg>

      {bouquet.flowerIds.map((id, index) => {
        const pos = slotPositions[index] ?? slotPositions[1]!
        const isSelected = selectedStemIndex === index
        const stemName = findShopAsset(id)?.name ?? `第 ${index + 1} 支`
        if (onSelectStem) {
          return (
            <button
              key={`${id}-${index}`}
              type="button"
              onClick={() => onSelectStem(index)}
              aria-label={`编辑第 ${index + 1} 支花（${stemName}）`}
              aria-pressed={isSelected}
              className="group absolute z-10 cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-accent-strong"
              style={{
                left: pos.left,
                top: pos.top,
                transform: `rotate(${pos.rot}deg)`,
              }}
            >
              {isSelected ? (
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute left-1/2 top-0.5 -translate-x-1/2 rounded-full bg-accent-soft/45 ring-2 ring-accent-strong/70 ${
                    compact ? 'size-12 lg:size-16' : 'size-16'
                  }`}
                />
              ) : null}
              <C2StudioFlower
                flowerId={id}
                className={`relative z-[1] ${flowerSize}`}
              />
            </button>
          )
        }
        return (
          <div
            key={`${id}-${index}`}
            className="pointer-events-none absolute z-10"
            style={{
              left: pos.left,
              top: pos.top,
              transform: `rotate(${pos.rot}deg)`,
            }}
          >
            <C2StudioFlower flowerId={id} className={flowerSize} />
          </div>
        )
      })}

      <svg
        viewBox="0 0 240 240"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 size-full"
      >
        <g filter="url(#cp-fill-tooth)">
          <path d={frontPath} fill={paper.fill} opacity="0.96" />
          <path d={frontPath} fill="url(#cp-hatch-light)" />
        </g>
        <g
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter="url(#cp-grain-soft)"
        >
          <path
            d="M64 114l56 108 56-108"
            stroke={paper.stroke}
            strokeWidth="1.45"
          />
          <path
            d="M68 116l52 20 52-20"
            stroke={paper.stroke}
            strokeWidth="1.0"
            opacity="0.7"
          />
        </g>
        <g filter="url(#cp-fill-tooth)">
          <rect
            x="97"
            y="156"
            width="46"
            height="9"
            rx="4.5"
            fill={ribbonColor}
          />
          <path
            d="M119 161c-15-9-25-4-22 5 3 8 14 5 22-5ZM121 161c15-9 25-4 22 5-3 8-14 5-22-5Z"
            fill={ribbonColor}
          />
          <path
            d="M118 164l-9 20M122 164l10 19"
            stroke={ribbonColor}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
        </g>
        <g
          fill="none"
          stroke="#8a5a42"
          strokeWidth="1.05"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.52"
          filter="url(#cp-grain-soft)"
        >
          <path d="M119 161c-14-8-23-3.5-20.5 4.5 2.5 7 12.5 4.5 20.5-4.5ZM121 161c14-8 23-3.5 20.5 4.5-2.5 7-12.5 4.5-20.5-4.5Z" />
        </g>
      </svg>
    </div>
  )
}
