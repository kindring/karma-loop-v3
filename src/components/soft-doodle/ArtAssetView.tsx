import { useState } from 'react'
import { HabitLibraryIcon } from '../icons/HabitLibraryIcon'
import {
  getLifeSemanticAsset,
  normalizeHabitIconSemanticId,
  resolveArtAsset,
  SEMANTIC_ASSET_REGISTRY,
  type ArtPackManifest,
  type ResolvedArtAsset,
  type SemanticAssetDefinition,
} from '../../lib/artAssets'

export interface ArtAssetViewProps {
  semanticId: string
  recordCount?: number
  size?: number
  activePack: ArtPackManifest | null
  defaultPack?: ArtPackManifest | null
  className?: string
  alt?: string
  /** Optional debug callback when runtime image fails and falls back to functional icon. */
  onRuntimeError?: (resolved: ResolvedArtAsset) => void
}

/**
 * Decoupled Art Asset Renderer (AA-005 / AA2-006).
 * Supports Stage 1 progressive/static semantic IDs, Stage 2 74 life/decor semantic IDs,
 * AND legacy HabitIconIds ('flower-pink', 'flower-yellow', etc.) through the single resolver & fallback pipeline.
 */
export function ArtAssetView({
  semanticId,
  recordCount = 0,
  size = 48,
  activePack,
  defaultPack = null,
  className = '',
  alt = '',
  onRuntimeError,
}: ArtAssetViewProps) {
  const isStage1Registered = SEMANTIC_ASSET_REGISTRY.some((item) => item.id === semanticId)
  const lifeDef = !isStage1Registered ? getLifeSemanticAsset(semanticId) : undefined
  const effectiveSemanticId = isStage1Registered
    ? semanticId
    : lifeDef
      ? normalizeHabitIconSemanticId(semanticId)
      : semanticId

  const effectiveRegistry: readonly SemanticAssetDefinition[] = lifeDef
    ? [
        ...SEMANTIC_ASSET_REGISTRY,
        {
          id: lifeDef.id,
          category: 'object',
          kind: 'static',
          label: lifeDef.label,
          description: lifeDef.description,
          fallbackIconId: lifeDef.fallbackIconId,
        },
      ]
    : SEMANTIC_ASSET_REGISTRY

  const resolved = resolveArtAsset({
    semanticId: effectiveSemanticId,
    recordCount,
    activePack,
    defaultPack,
    registry: effectiveRegistry,
  })

  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const hasRuntimeError = Boolean(resolved.src && failedSrc === resolved.src)
  const shouldShowFallbackIcon = !resolved.src || hasRuntimeError

  if (shouldShowFallbackIcon) {
    return (
      <span
        className={`inline-grid shrink-0 place-items-center ${className}`}
        style={{ width: size, height: size }}
        data-asset-semantic={semanticId}
        data-asset-fallback={hasRuntimeError ? 'runtime-load-error' : resolved.fallbackReason}
      >
        <HabitLibraryIcon
          iconId={resolved.fallbackIconId}
          className="h-[84%] w-[84%]"
        />
      </span>
    )
  }

  return (
    <img
      src={resolved.src!}
      width={size}
      height={size}
      alt={alt}
      aria-hidden={alt ? undefined : 'true'}
      draggable={false}
      data-asset-semantic={semanticId}
      data-asset-pack={resolved.resolvedPackId ?? ''}
      data-asset-fallback={resolved.fallbackReason}
      className={`inline-block shrink-0 object-contain select-none ${className}`}
      style={{ width: size, height: size }}
      onError={() => {
        setFailedSrc(resolved.src)
        if (onRuntimeError) {
          onRuntimeError({
            ...resolved,
            fallbackReason: 'runtime-load-error',
          })
        }
      }}
    />
  )
}
