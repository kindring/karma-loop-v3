import type {
  ArtPackManifest,
  GrowthStageNumber,
  GrowthStageResult,
  GrowthStageRule,
  PackAssetEntry,
  PackIntegrityIssue,
  PackIntegrityReport,
  ResolvedArtAsset,
  SemanticAssetDefinition,
} from './types'

export const GROWTH_STAGES: readonly GrowthStageNumber[] = [1, 2, 3, 4, 5, 6] as const

const ALLOWED_EXTENSIONS = new Set(['svg', 'png', 'webp'])

/**
 * AA-001: Stable Semantic ID Registry.
 * Business components reference semantic IDs only, never raw pack file paths.
 */
export const SEMANTIC_ASSET_REGISTRY: readonly SemanticAssetDefinition[] = [
  {
    id: 'habit.hydration',
    category: 'habit',
    kind: 'progressive',
    label: '饮水成长',
    description: '从第一滴清露到盈满柠檬薄荷水杯的 6 阶段饮水成长序列',
    fallbackIconId: 'flower-blue',
    stageLabels: {
      1: '初见水滴',
      2: '半杯清露',
      3: '柠檬温水',
      4: '润泽薄荷',
      5: '晴日冰饮',
      6: '丰盈甘泉',
    },
  },
  {
    id: 'habit.reading',
    category: 'habit',
    kind: 'progressive',
    label: '阅读成长',
    description: '从翻开扉页到茶香书桌藏书阁的 6 阶段阅读成长序列',
    fallbackIconId: 'flower-pink',
    stageLabels: {
      1: '翻开扉页',
      2: '轻夹书签',
      3: '暖茶伴读',
      4: '批注生花',
      5: '书架渐满',
      6: '窗台书阁',
    },
  },
  {
    id: 'growth.generic',
    category: 'habit',
    kind: 'progressive',
    label: '通用成长',
    description: '种子破土、舒展叶片直至向阳盛开的通用 6 阶段成长序列',
    fallbackIconId: 'flower-orange',
    stageLabels: {
      1: '落土种子',
      2: '破土新芽',
      3: '双叶初展',
      4: '抽枝拔节',
      5: '含苞待放',
      6: '向阳盛开',
    },
  },
  {
    id: 'status.completed',
    category: 'status',
    kind: 'static',
    label: '已完成印章',
    description: '打卡、目标达成或心愿实现的轻柔印章状态资产',
    fallbackIconId: 'star-gold',
  },
  {
    id: 'object.sneaker',
    category: 'object',
    kind: 'static',
    label: '散步帆布鞋',
    description: '傍晚出门散步与户外活动生活物件',
    fallbackIconId: 'flower-orange',
  },
  {
    id: 'object.lamp',
    category: 'object',
    kind: 'static',
    label: '晚间暖台灯',
    description: '睡前放下手机与晚间安静秩序物件',
    fallbackIconId: 'moon-blue',
  },
  {
    id: 'object.gift',
    category: 'object',
    kind: 'static',
    label: '心愿小礼盒',
    description: '收获与自我奖励生活物件',
    fallbackIconId: 'flower-purple',
  },
  {
    id: 'scene.morning_windowsill',
    category: 'scene',
    kind: 'static',
    label: '晨光窗台场景',
    description: '太阳、热茶与盆栽组成的自然晨光生活微场景',
    fallbackIconId: 'star-gold',
  },
] as const

export function getSemanticAssetDefinition(
  semanticId: string,
  registry: readonly SemanticAssetDefinition[] = SEMANTIC_ASSET_REGISTRY,
): SemanticAssetDefinition | undefined {
  return registry.find((item) => item.id === semanticId)
}

/**
 * AA-004: Independent Growth Stage Mapping Rule (decoupled from any Art Pack).
 */
export const DEFAULT_GROWTH_STAGE_RULE: GrowthStageRule = {
  ruleId: 'karma-loop.growth.v1',
  version: '1.0.0',
  thresholds: [
    { stage: 1, minRecords: 0, title: '起步 · 初芽', hint: '0 次记录' },
    { stage: 2, minRecords: 1, title: '萌动 · 初现', hint: '1–2 次记录' },
    { stage: 3, minRecords: 3, title: '渐进 · 舒展', hint: '3–5 次记录' },
    { stage: 4, minRecords: 6, title: '成势 · 丰润', hint: '6–11 次记录' },
    { stage: 5, minRecords: 12, title: '丰盈 · 积淀', hint: '12–20 次记录' },
    { stage: 6, minRecords: 21, title: '盛放 · 圆满', hint: '21 次及以上' },
  ],
}

export function resolveGrowthStage(
  recordCount: number,
  rule: GrowthStageRule = DEFAULT_GROWTH_STAGE_RULE,
): GrowthStageResult {
  const safeCount =
    Number.isFinite(recordCount) && recordCount > 0 ? Math.floor(recordCount) : 0
  const sorted = [...rule.thresholds].sort((a, b) => a.minRecords - b.minRecords)
  let current = sorted[0]!
  let next: (typeof sorted)[number] | undefined

  for (let i = 0; i < sorted.length; i += 1) {
    const candidate = sorted[i]!
    if (safeCount >= candidate.minRecords) {
      current = candidate
      next = sorted[i + 1]
    } else {
      break
    }
  }

  const nextMin = next ? next.minRecords : null
  const recordsToNext = nextMin === null ? 0 : Math.max(0, nextMin - safeCount)
  const span = nextMin === null ? 1 : Math.max(1, nextMin - current.minRecords)
  const progressToNext =
    nextMin === null
      ? 100
      : Math.min(100, Math.max(0, Math.round(((safeCount - current.minRecords) / span) * 100)))

  return {
    stage: current.stage,
    count: safeCount,
    title: current.title,
    hint: current.hint,
    currentMin: current.minRecords,
    nextMin,
    recordsToNext,
    progressToNext,
  }
}

export function isValidPackRelativePath(relativePath: unknown): relativePath is string {
  if (typeof relativePath !== 'string') return false
  const trimmed = relativePath.trim()
  if (!trimmed || trimmed.startsWith('/') || trimmed.startsWith('\\')) return false
  if (/^[a-zA-Z]+:/.test(trimmed)) return false
  if (trimmed.includes('..') || trimmed.includes('\\')) return false
  const dotIndex = trimmed.lastIndexOf('.')
  if (dotIndex <= 0) return false
  const ext = trimmed.slice(dotIndex + 1).toLowerCase()
  return ALLOWED_EXTENSIONS.has(ext)
}

export function buildPackAssetPublicUrl(
  packId: string,
  relativePath: string,
  baseUrl = '/art-packs',
): string {
  const cleanBase = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl
  return `${cleanBase}/${encodeURIComponent(packId)}/${relativePath}`
}

function extractEntryPath(
  entry: PackAssetEntry | undefined,
  stage?: GrowthStageNumber,
): { relativePath: string | null; missingStage: boolean } {
  if (!entry) return { relativePath: null, missingStage: false }
  if (entry.kind === 'static') {
    return {
      relativePath: isValidPackRelativePath(entry.src) ? entry.src : null,
      missingStage: false,
    }
  }
  if (entry.kind === 'progressive') {
    const key = `${stage ?? 1}` as `${GrowthStageNumber}`
    const candidate = entry.stages?.[key]
    if (!candidate) return { relativePath: null, missingStage: true }
    return {
      relativePath: isValidPackRelativePath(candidate) ? candidate : null,
      missingStage: false,
    }
  }
  return { relativePath: null, missingStage: false }
}

/**
 * AA-005: Deterministic 3-tier Art Asset Resolver:
 * Active Pack -> Default Pack -> Built-in Functional Icon Fallback.
 */
export function resolveArtAsset({
  semanticId,
  recordCount = 0,
  activePack,
  defaultPack = null,
  registry = SEMANTIC_ASSET_REGISTRY,
  growthRule = DEFAULT_GROWTH_STAGE_RULE,
  baseUrl = '/art-packs',
}: {
  semanticId: string
  recordCount?: number
  activePack: ArtPackManifest | null
  defaultPack?: ArtPackManifest | null
  registry?: readonly SemanticAssetDefinition[]
  growthRule?: GrowthStageRule
  baseUrl?: string
}): ResolvedArtAsset {
  const definition = getSemanticAssetDefinition(semanticId, registry)
  const requestedPackId = activePack?.packId ?? defaultPack?.packId ?? 'none'

  if (!definition) {
    return {
      semanticId,
      kind: 'static',
      label: semanticId,
      requestedPackId,
      resolvedPackId: null,
      resolvedPackVersion: null,
      relativePath: null,
      src: null,
      fallbackReason: 'unregistered-semantic-id',
      fallbackIconId: 'flower-pink',
      isPlaceholder: false,
    }
  }

  const stageInfo =
    definition.kind === 'progressive'
      ? resolveGrowthStage(recordCount, growthRule)
      : undefined
  const stage = stageInfo?.stage
  const stageLabel =
    stage && definition.stageLabels ? definition.stageLabels[stage] : stageInfo?.title

  // 1. Try Active Pack
  const activeEntry = activePack?.assets?.[semanticId]
  const activeMatchesKind = activeEntry?.kind === definition.kind
  const activeResult = activeMatchesKind
    ? extractEntryPath(activeEntry, stage)
    : { relativePath: null, missingStage: false }

  if (activePack && activeResult.relativePath) {
    return {
      semanticId,
      kind: definition.kind,
      label: definition.label,
      requestedPackId,
      resolvedPackId: activePack.packId,
      resolvedPackVersion: activePack.version,
      relativePath: activeResult.relativePath,
      src: buildPackAssetPublicUrl(activePack.packId, activeResult.relativePath, baseUrl),
      stage,
      stageLabel,
      fallbackReason: 'none',
      fallbackIconId: definition.fallbackIconId,
      isPlaceholder: Boolean(activeEntry?.placeholder),
      note: activeEntry?.note,
    }
  }

  // 2. Fallback to Default Pack (when distinct or activePack is null)
  const shouldCheckDefault =
    defaultPack && (!activePack || defaultPack.packId !== activePack.packId)
  if (shouldCheckDefault) {
    const defaultEntry = defaultPack.assets?.[semanticId]
    const defaultMatchesKind = defaultEntry?.kind === definition.kind
    const defaultResult = defaultMatchesKind
      ? extractEntryPath(defaultEntry, stage)
      : { relativePath: null, missingStage: false }

    if (defaultResult.relativePath) {
      return {
        semanticId,
        kind: definition.kind,
        label: definition.label,
        requestedPackId,
        resolvedPackId: defaultPack.packId,
        resolvedPackVersion: defaultPack.version,
        relativePath: defaultResult.relativePath,
        src: buildPackAssetPublicUrl(defaultPack.packId, defaultResult.relativePath, baseUrl),
        stage,
        stageLabel,
        fallbackReason: activeResult.missingStage
          ? 'pack-missing-stage'
          : 'pack-missing-asset',
        fallbackIconId: definition.fallbackIconId,
        isPlaceholder: Boolean(defaultEntry?.placeholder),
        note: defaultEntry?.note,
      }
    }
  }

  // 3. Final deterministic fallback to built-in functional icon
  return {
    semanticId,
    kind: definition.kind,
    label: definition.label,
    requestedPackId,
    resolvedPackId: null,
    resolvedPackVersion: null,
    relativePath: null,
    src: null,
    stage,
    stageLabel,
    fallbackReason: 'default-missing-fallback-icon',
    fallbackIconId: definition.fallbackIconId,
    isPlaceholder: false,
  }
}

/**
 * AA-006: Pack Manifest Integrity Validator.
 */
export function validateArtPackManifest(
  manifest: ArtPackManifest,
  registry: readonly SemanticAssetDefinition[] = SEMANTIC_ASSET_REGISTRY,
): PackIntegrityReport {
  const metadataErrors: string[] = []
  if (manifest.schemaVersion !== 1) metadataErrors.push('schemaVersion 必须为 1')
  if (!manifest.packId?.trim()) metadataErrors.push('缺少 packId')
  if (!manifest.name?.trim()) metadataErrors.push('缺少素材包名称 name')
  if (!manifest.version?.trim()) metadataErrors.push('缺少版本号 version')
  if (!manifest.author?.trim()) metadataErrors.push('缺少作者 author')

  const registeredById = new Map(registry.map((item) => [item.id, item]))
  const assets = manifest.assets ?? {}
  const missingAssets: string[] = []
  const missingStages: Array<{ semanticId: string; stages: GrowthStageNumber[] }> = []
  const kindMismatches: PackIntegrityIssue[] = []
  const invalidPaths: PackIntegrityIssue[] = []
  const unknownSemanticIds: string[] = []
  const placeholderAssets: string[] = []
  let coveredAssets = 0

  for (const id of Object.keys(assets)) {
    if (!registeredById.has(id)) {
      unknownSemanticIds.push(id)
    }
  }

  for (const def of registry) {
    const entry = assets[def.id]
    if (!entry) {
      missingAssets.push(def.id)
      continue
    }

    if (entry.placeholder) {
      placeholderAssets.push(def.id)
    }

    if (entry.kind !== def.kind) {
      kindMismatches.push({
        semanticId: def.id,
        detail: `期望类型为 ${def.kind}，实际为 ${entry.kind}`,
      })
      continue
    }

    if (entry.kind === 'static') {
      if (!isValidPackRelativePath(entry.src)) {
        invalidPaths.push({
          semanticId: def.id,
          detail: `非法静态资源路径：${String(entry.src)}`,
        })
      } else {
        coveredAssets += 1
      }
    } else if (entry.kind === 'progressive') {
      const missingForEntry: GrowthStageNumber[] = []
      let hasInvalidStagePath = false
      for (const stage of GROWTH_STAGES) {
        const rawPath = entry.stages?.[`${stage}`]
        if (!rawPath) {
          missingForEntry.push(stage)
        } else if (!isValidPackRelativePath(rawPath)) {
          hasInvalidStagePath = true
          invalidPaths.push({
            semanticId: def.id,
            detail: `Stage ${stage} 路径非法：${String(rawPath)}`,
          })
        }
      }
      if (missingForEntry.length > 0) {
        missingStages.push({ semanticId: def.id, stages: missingForEntry })
      } else if (!hasInvalidStagePath) {
        coveredAssets += 1
      }
    }
  }

  const valid =
    metadataErrors.length === 0 &&
    missingAssets.length === 0 &&
    missingStages.length === 0 &&
    kindMismatches.length === 0 &&
    invalidPaths.length === 0

  return {
    packId: manifest.packId,
    name: manifest.name,
    version: manifest.version,
    valid,
    metadataErrors,
    totalRegistered: registry.length,
    coveredAssets,
    missingAssets,
    missingStages,
    kindMismatches,
    invalidPaths,
    unknownSemanticIds,
    placeholderAssets,
  }
}
