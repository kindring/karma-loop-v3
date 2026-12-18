import type { HabitIconId } from '../../types/domain'

export type AssetKind = 'static' | 'progressive' | 'state' | 'composite'

export type AssetCategory = 'habit' | 'status' | 'object' | 'scene'

export type LifeSemanticCategoryId =
  | 'learning'
  | 'diet'
  | 'fitness'
  | 'sleep'
  | 'creative'
  | 'work'
  | 'order'
  | 'mind'
  | 'social'
  | 'finance'
  | 'nature'
  | 'decor'

export type ProductionPriority = 'p0' | 'p1' | 'builtin'

export type AssetDeliveryStatus = 'official' | 'placeholder' | 'missing'

export interface LifeSemanticCategoryMeta {
  id: LifeSemanticCategoryId
  label: string
  description: string
}

export interface LifeSemanticAssetDefinition {
  id: string
  label: string
  lifeCategory: LifeSemanticCategoryId
  keywords: readonly string[]
  selectable: boolean
  priority: ProductionPriority
  fallbackIconId: HabitIconId
  legacyIconId?: HabitIconId
  linkedGrowthId?: 'habit.hydration' | 'habit.reading' | 'growth.generic'
  description: string
  promptSubject?: string
}

export interface LifeCatalogCoverageReport {
  packId: string
  packName: string
  totalSelectable: number
  officialCount: number
  placeholderCount: number
  missingCount: number
  p0Total: number
  p0Official: number
  p0Placeholder: number
  p0Missing: number
  byCategory: Array<{
    categoryId: LifeSemanticCategoryId
    label: string
    total: number
    official: number
    placeholder: number
    missing: number
  }>
  productionGaps: Array<{
    id: string
    label: string
    lifeCategory: LifeSemanticCategoryId
    priority: ProductionPriority
    status: AssetDeliveryStatus
    promptSubject?: string
  }>
}

export type GrowthStageNumber = 1 | 2 | 3 | 4 | 5 | 6

export type SupportedAssetFormat = 'svg' | 'png' | 'webp'

export interface SemanticAssetDefinition {
  id: string
  category: AssetCategory
  kind: AssetKind
  label: string
  description: string
  fallbackIconId: HabitIconId
  stageLabels?: Record<GrowthStageNumber, string>
}

export interface StaticPackAssetEntry {
  kind: 'static'
  src: string
  format?: SupportedAssetFormat
  placeholder?: boolean
  note?: string
}

export interface ProgressivePackAssetEntry {
  kind: 'progressive'
  stages: Partial<Record<`${GrowthStageNumber}`, string>>
  format?: SupportedAssetFormat
  placeholder?: boolean
  note?: string
}

/** Reserved for future phase (state-driven assets, e.g. idle/active/completed). */
export interface StatePackAssetEntry {
  kind: 'state'
  states: Record<string, string>
  placeholder?: boolean
  note?: string
}

/** Reserved for future phase (layered composite scenes). */
export interface CompositePackAssetEntry {
  kind: 'composite'
  layers: Array<{ semanticId: string; zIndex: number }>
  placeholder?: boolean
  note?: string
}

export type PackAssetEntry =
  | StaticPackAssetEntry
  | ProgressivePackAssetEntry
  | StatePackAssetEntry
  | CompositePackAssetEntry

export interface ArtPackManifest {
  schemaVersion: 1
  packId: string
  name: string
  version: string
  author: string
  style: string
  description: string
  isDefault?: boolean
  assets: Record<string, PackAssetEntry>
}

export interface GrowthStageThreshold {
  stage: GrowthStageNumber
  minRecords: number
  title: string
  hint: string
}

export interface GrowthStageRule {
  ruleId: string
  version: string
  thresholds: readonly GrowthStageThreshold[]
}

export interface GrowthStageResult {
  stage: GrowthStageNumber
  count: number
  title: string
  hint: string
  currentMin: number
  nextMin: number | null
  recordsToNext: number
  progressToNext: number
}

export type AssetFallbackReason =
  | 'none'
  | 'pack-missing-asset'
  | 'pack-missing-stage'
  | 'default-missing-fallback-icon'
  | 'unregistered-semantic-id'
  | 'runtime-load-error'

export interface ResolvedArtAsset {
  semanticId: string
  kind: AssetKind
  label: string
  requestedPackId: string
  resolvedPackId: string | null
  resolvedPackVersion: string | null
  relativePath: string | null
  src: string | null
  stage?: GrowthStageNumber
  stageLabel?: string
  fallbackReason: AssetFallbackReason
  fallbackIconId: HabitIconId
  isPlaceholder: boolean
  note?: string
}

export interface PackIntegrityIssue {
  semanticId: string
  detail: string
}

export interface PackIntegrityReport {
  packId: string
  name: string
  version: string
  valid: boolean
  metadataErrors: string[]
  totalRegistered: number
  coveredAssets: number
  missingAssets: string[]
  missingStages: Array<{ semanticId: string; stages: GrowthStageNumber[] }>
  kindMismatches: PackIntegrityIssue[]
  invalidPaths: PackIntegrityIssue[]
  unknownSemanticIds: string[]
  placeholderAssets: string[]
}
