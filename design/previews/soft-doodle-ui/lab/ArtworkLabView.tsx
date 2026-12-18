import { useEffect, useMemo, useState } from 'react'
import { ArtAssetView } from '../../../../src/components/soft-doodle/ArtAssetView'
import {
  DEFAULT_ART_PACK_ID,
  DEFAULT_GROWTH_STAGE_RULE,
  GROWTH_STAGES,
  LIFE_SEMANTIC_CATALOG,
  LIFE_SEMANTIC_CATEGORIES,
  SEMANTIC_ASSET_REGISTRY,
  auditLifeCatalogCoverage,
  getLifeAssetDeliveryStatus,
  loadAllArtPackManifests,
  resolveArtAsset,
  resolveGrowthStage,
  searchLifeAssets,
  validateArtPackManifest,
  type ArtPackManifest,
  type AssetCategory,
  type AssetDeliveryStatus,
  type AssetFallbackReason,
  type LifeSemanticCategoryId,
} from '../../../../src/lib/artAssets'
import { APP_THEMES } from '../types'
import { HabitIconPickerPrototype } from './HabitIconPickerPrototype'

const PREVIEW_SIZES = [24, 32, 48, 64, 104, 256] as const

const STAGE1_CATEGORY_TABS: ReadonlyArray<{ id: 'all' | AssetCategory; label: string }> = [
  { id: 'all', label: '全部语义' },
  { id: 'habit', label: '习惯 · 成长' },
  { id: 'status', label: '状态' },
  { id: 'object', label: '物件' },
  { id: 'scene', label: '场景' },
]

const COUNT_PRESETS = [
  { count: 0, label: '0 次 (S1)' },
  { count: 1, label: '1 次 (S2)' },
  { count: 3, label: '3 次 (S3)' },
  { count: 6, label: '6 次 (S4)' },
  { count: 12, label: '12 次 (S5)' },
  { count: 21, label: '21 次 (S6)' },
] as const

const FALLBACK_LABELS: Record<AssetFallbackReason, { text: string; tone: string }> = {
  none: { text: '当前包直出', tone: 'bg-accent-soft text-accent-strong' },
  'pack-missing-asset': { text: '缺资产 → 回退默认包', tone: 'bg-amber-50 text-amber-800' },
  'pack-missing-stage': { text: '缺阶段 → 回退默认包', tone: 'bg-amber-50 text-amber-800' },
  'default-missing-fallback-icon': { text: '无可用资源 → 功能图标兜底', tone: 'bg-rose-50 text-negative' },
  'unregistered-semantic-id': { text: '未注册 ID → 功能图标兜底', tone: 'bg-rose-50 text-negative' },
  'runtime-load-error': { text: '图片 404 → 运行时兜底图标', tone: 'bg-rose-50 text-negative' },
}

const DELIVERY_STATUS_META: Record<AssetDeliveryStatus, { label: string; cls: string }> = {
  official: { label: '正式素材', cls: 'bg-emerald-50 text-positive' },
  placeholder: { label: '占位素材', cls: 'bg-amber-50 text-amber-800' },
  missing: { label: '待生产 · 兜底中', cls: 'bg-subtle text-secondary' },
}

export type ArtworkLabTab = 'life-library' | 'picker' | 'gaps' | 'stage1'
export type ArtworkLabFocus = 'all' | 'overview' | 'series' | 'scales' | 'fallback'

export function ArtworkLabView({
  initialTab = 'life-library',
  initialPackId = DEFAULT_ART_PACK_ID,
  initialAssetId = 'habit.hydration',
  initialCount = 6,
  focus = 'all',
  initialPickerOpen = true,
}: {
  initialTab?: ArtworkLabTab
  initialPackId?: string
  initialAssetId?: string
  initialCount?: number
  focus?: ArtworkLabFocus
  initialPickerOpen?: boolean
}) {
  const [labTab, setLabTab] = useState<ArtworkLabTab>(initialTab)
  const [packs, setPacks] = useState<ArtPackManifest[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activePackId, setActivePackId] = useState(initialPackId)
  const [enableDefaultFallback, setEnableDefaultFallback] = useState(true)

  // Stage 2 Life Library State
  const [lifeCategory, setLifeCategory] = useState<'all' | LifeSemanticCategoryId>('all')
  const [lifeQuery, setLifeQuery] = useState('')
  const [onlyOfficialLife, setOnlyOfficialLife] = useState(() => {
    if (typeof window === 'undefined') return false
    return new URLSearchParams(window.location.search).get('onlyOfficial') === '1'
  })
  const [selectedLifeId, setSelectedLifeId] = useState('life.book_open')
  const [gapFilter, setGapFilter] = useState<'p0' | 'all'>('p0')

  // Stage 1 Growth & Fallback State
  const [stage1Category, setStage1Category] = useState<'all' | AssetCategory>('all')
  const [selectedSemanticId, setSelectedSemanticId] = useState(initialAssetId)
  const [recordCount, setRecordCount] = useState(initialCount)
  const [runtimeBrokenHit, setRuntimeBrokenHit] = useState(false)

  useEffect(() => {
    let mounted = true
    void loadAllArtPackManifests()
      .then((loaded) => {
        if (!mounted) return
        setPacks(loaded)
        setLoading(false)
      })
      .catch((cause) => {
        if (!mounted) return
        setError(cause instanceof Error ? cause.message : '素材包加载失败')
        setLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [])

  const defaultPack = useMemo(
    () => packs.find((p) => p.isDefault) ?? packs.find((p) => p.packId === DEFAULT_ART_PACK_ID) ?? null,
    [packs],
  )
  const activePack = useMemo(
    () => packs.find((p) => p.packId === activePackId) ?? defaultPack,
    [packs, activePackId, defaultPack],
  )
  const inkPack = useMemo(
    () => packs.find((p) => p.packId === 'ink-sketch-minimal') ?? null,
    [packs],
  )
  const probePack = useMemo(
    () => packs.find((p) => p.packId === 'fallback-probe') ?? null,
    [packs],
  )
  const effectiveDefaultPack = enableDefaultFallback ? defaultPack : null

  const lifeCoverage = useMemo(
    () => auditLifeCatalogCoverage(activePack),
    [activePack],
  )

  const filteredLifeItems = useMemo(() => {
    const base = searchLifeAssets({ query: lifeQuery, category: lifeCategory })
    if (!onlyOfficialLife) return base
    return base.filter((item) => getLifeAssetDeliveryStatus(item, activePack) === 'official')
  }, [lifeQuery, lifeCategory, onlyOfficialLife, activePack])

  const selectedLifeDef =
    LIFE_SEMANTIC_CATALOG.find((item) => item.id === selectedLifeId) ??
    LIFE_SEMANTIC_CATALOG[0]!
  const selectedLifeStatus = getLifeAssetDeliveryStatus(selectedLifeDef, activePack)

  const filteredStage1Defs = useMemo(
    () =>
      stage1Category === 'all'
        ? SEMANTIC_ASSET_REGISTRY
        : SEMANTIC_ASSET_REGISTRY.filter((def) => def.category === stage1Category),
    [stage1Category],
  )

  const selectedStage1Def =
    SEMANTIC_ASSET_REGISTRY.find((def) => def.id === selectedSemanticId) ??
    SEMANTIC_ASSET_REGISTRY[0]!

  const stageInfo = useMemo(() => resolveGrowthStage(recordCount), [recordCount])
  const resolvedStage1 = useMemo(
    () =>
      resolveArtAsset({
        semanticId: selectedStage1Def.id,
        recordCount,
        activePack,
        defaultPack: effectiveDefaultPack,
      }),
    [selectedStage1Def.id, recordCount, activePack, effectiveDefaultPack],
  )
  const integrityReports = useMemo(
    () => packs.map((pack) => validateArtPackManifest(pack)),
    [packs],
  )
  const progressiveDefs = useMemo(
    () => SEMANTIC_ASSET_REGISTRY.filter((def) => def.kind === 'progressive'),
    [],
  )

  if (loading) {
    return (
      <div className="mx-auto max-w-[1220px] py-16 text-center text-sm text-secondary">
        正在加载美术资产包清单（manifest.json）…
      </div>
    )
  }

  if (error || packs.length === 0) {
    return (
      <div className="mx-auto max-w-[1220px] rounded-2xl border border-soft bg-white p-8 text-center text-sm text-negative">
        {error || '未找到可用素材包'}
      </div>
    )
  }

  const showSection = (name: Exclude<ArtworkLabFocus, 'all'>) =>
    focus === 'all' || focus === name

  const displayedGaps =
    gapFilter === 'p0'
      ? lifeCoverage.productionGaps.filter((g) => g.priority === 'p0')
      : lifeCoverage.productionGaps

  return (
    <div className="mx-auto max-w-[1220px] space-y-6 pb-14 text-primary">
      {/* Lab Header & Pack / Sub-view Controls */}
      <section className="v2-hero-card v2-hero-B p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold tracking-[0.18em] text-accent uppercase">
                ARTWORK LAB · STAGE 1 + STAGE 2
              </span>
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
                正式素材 / 占位素材 / 缺口明确区分 · 不以低质 SVG 充当终稿
              </span>
            </div>
            <h1 className="sd-editorial-heading mt-1.5 text-2xl font-semibold text-primary sm:text-3xl">
              生活语义美术资产库与习惯图标实验室
            </h1>
            <p className="mt-1 text-sm leading-relaxed text-secondary">
              覆盖 12 大生活分类共 {LIFE_SEMANTIC_CATALOG.length} 项语义（优先生产 P0 {lifeCoverage.p0Total} 项）+ 3 套 6 阶段成长序列；静态身份图标与成长展示序列完全解耦。
            </p>
          </div>

          <div className="flex flex-col items-end gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-soft bg-white px-3 py-2 text-xs font-medium text-primary">
              <input
                type="checkbox"
                checked={enableDefaultFallback}
                onChange={(e) => setEnableDefaultFallback(e.target.checked)}
                className="accent-[var(--color-accent-strong)]"
              />
              <span>启用默认包回退</span>
            </label>
            <p className="text-[11px] text-muted">
              成长规则：<code className="font-mono">{DEFAULT_GROWTH_STAGE_RULE.ruleId}</code>
            </p>
          </div>
        </div>

        {/* Sub-view Navigation + Pack Switcher */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-soft/75 pt-4">
          <div role="tablist" aria-label="Artwork Lab 功能区" className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['life-library', `生活素材库 (${LIFE_SEMANTIC_CATALOG.length})`],
                ['picker', '习惯图标选择器原型'],
                ['gaps', `生产缺口清单 (P0 剩 ${lifeCoverage.p0Total - lifeCoverage.p0Official})`],
                ['stage1', '成长序列与回退 (Stage 1)'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={labTab === id}
                onClick={() => setLabTab(id)}
                className={`min-h-9 rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                  labTab === id
                    ? 'bg-accent-strong text-white'
                    : 'border border-soft bg-white text-secondary hover:text-primary'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-secondary">素材包：</span>
            {packs.map((pack) => {
              const active = activePack?.packId === pack.packId
              return (
                <button
                  key={pack.packId}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActivePackId(pack.packId)}
                  className={`min-h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-accent-strong bg-accent-soft text-accent-strong'
                      : 'border-soft bg-white text-secondary hover:text-primary'
                  }`}
                >
                  {pack.name.split('（')[0]}
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {/* ==================== TAB A: STAGE 2 LIFE SEMANTIC ASSET LIBRARY (74) ==================== */}
      {labTab === 'life-library' && (
        <div className="space-y-5">
          {/* Coverage Summary Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="v2-card-bright p-4">
              <p className="text-xs text-secondary">总规划生活语义</p>
              <p className="mt-1 text-2xl font-bold text-primary tabular-nums">
                {lifeCoverage.totalSelectable} <span className="text-xs font-normal text-muted">项 · 12 类</span>
              </p>
            </div>
            <div className="v2-card-bright p-4">
              <p className="text-xs text-secondary">正式可用素材</p>
              <p className="mt-1 text-2xl font-bold text-positive tabular-nums">
                {lifeCoverage.officialCount}{' '}
                <span className="text-xs font-normal text-secondary">（含 8 自由装饰）</span>
              </p>
            </div>
            <div className="v2-card-bright p-4">
              <p className="text-xs text-secondary">占位验证映射</p>
              <p className="mt-1 text-2xl font-bold text-amber-700 tabular-nums">
                {lifeCoverage.placeholderCount}{' '}
                <span className="text-xs font-normal text-secondary">待替换 AI 终稿</span>
              </p>
            </div>
            <div className="v2-card-bright p-4">
              <p className="text-xs text-secondary">P0 高频优先缺口</p>
              <p className="mt-1 text-2xl font-bold text-accent-strong tabular-nums">
                {lifeCoverage.p0Total - lifeCoverage.p0Official}{' '}
                <span className="text-xs font-normal text-secondary">/ {lifeCoverage.p0Total} 待正式出图</span>
              </p>
            </div>
          </div>

          {/* Search & 12-Category Browser + Right Inspector */}
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
            <section aria-label="生活语义素材库浏览" className="v2-card-bright space-y-4 p-5">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={lifeQuery}
                  onChange={(e) => setLifeQuery(e.target.value)}
                  placeholder="按名称、关键词或语义 ID 检索 74 项生活素材…"
                  aria-label="检索生活语义素材"
                  className="h-10 min-w-[220px] flex-1 rounded-xl border border-soft bg-subtle/35 px-3.5 text-xs text-primary outline-none focus:border-accent-strong focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setOnlyOfficialLife((prev) => !prev)}
                  className={`h-10 rounded-xl px-3 text-xs font-semibold transition-colors ${
                    onlyOfficialLife
                      ? 'bg-emerald-700 text-white'
                      : 'border border-soft bg-white text-secondary hover:text-primary'
                  }`}
                >
                  仅看正式图 ({lifeCoverage.officialCount})
                </button>
                <span className="text-xs text-muted tabular-nums">
                  显示 {filteredLifeItems.length} 项
                </span>
              </div>

              {/* 12 Category Pills */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setLifeCategory('all')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                    lifeCategory === 'all'
                      ? 'bg-accent-strong text-white'
                      : 'bg-subtle/60 text-secondary hover:text-primary'
                  }`}
                >
                  全部 ({LIFE_SEMANTIC_CATALOG.length})
                </button>
                {LIFE_SEMANTIC_CATEGORIES.map((cat) => {
                  const stat = lifeCoverage.byCategory.find((c) => c.categoryId === cat.id)
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setLifeCategory(cat.id)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                        lifeCategory === cat.id
                          ? 'bg-accent-strong text-white'
                          : 'bg-subtle/60 text-secondary hover:text-primary'
                      }`}
                    >
                      {cat.label}
                      <span className="ml-1 opacity-70">{stat?.total ?? 0}</span>
                    </button>
                  )
                })}
              </div>

              {/* Scrollable Semantic Grid */}
              <div className="grid max-h-[540px] grid-cols-2 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-3">
                {filteredLifeItems.map((item) => {
                  const active = item.id === selectedLifeDef.id
                  const status = getLifeAssetDeliveryStatus(item, activePack)
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedLifeId(item.id)}
                      className={`flex flex-col items-start gap-2 rounded-2xl border p-3 text-left transition-all ${
                        active
                          ? 'border-accent-strong bg-accent-soft/45 ring-1 ring-accent-strong/30'
                          : 'border-soft/80 bg-white hover:bg-subtle/40'
                      }`}
                    >
                      <div className="flex w-full items-start justify-between gap-2">
                        <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-subtle/40">
                          <ArtAssetView
                            semanticId={item.id}
                            size={38}
                            activePack={activePack}
                            defaultPack={effectiveDefaultPack}
                          />
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${DELIVERY_STATUS_META[status].cls}`}>
                            {DELIVERY_STATUS_META[status].label}
                          </span>
                          {item.priority === 'p0' && (
                            <span className="rounded bg-accent-soft px-1.5 py-0.5 font-mono text-[9px] font-bold text-accent-strong">
                              P0 优先
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="min-w-0 w-full">
                        <p className="truncate text-xs font-semibold text-primary">{item.label}</p>
                        <p className="mt-0.5 truncate font-mono text-[10px] text-muted">{item.id}</p>
                      </div>
                    </button>
                  )
                })}
              </div>
            </section>

            {/* Right: Selected Life Asset Inspector (Static vs Growth + 24-256px + 5 Themes) */}
            <section aria-label="生活语义详情检查器" className="v2-card-bright space-y-5 p-5">
              <div className="flex items-start gap-4 border-b border-soft/75 pb-4">
                <div className="grid size-24 shrink-0 place-items-center rounded-2xl border border-soft/75 bg-subtle/25">
                  <ArtAssetView
                    semanticId={selectedLifeDef.id}
                    size={84}
                    activePack={activePack}
                    defaultPack={effectiveDefaultPack}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold text-primary">{selectedLifeDef.label}</h2>
                    <code className="rounded bg-subtle px-2 py-0.5 font-mono text-[11px] text-accent-strong">
                      {selectedLifeDef.id}
                    </code>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-secondary">
                    {selectedLifeDef.description}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${DELIVERY_STATUS_META[selectedLifeStatus].cls}`}>
                      {DELIVERY_STATUS_META[selectedLifeStatus].label}
                    </span>
                    <span className="rounded-full bg-subtle px-2 py-0.5 text-[10px] font-medium text-secondary">
                      兜底图标：{selectedLifeDef.fallbackIconId}
                    </span>
                    {selectedLifeDef.linkedGrowthId && (
                      <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent-strong">
                        关联成长：{selectedLifeDef.linkedGrowthId}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Keywords */}
              <div>
                <p className="text-[11px] font-semibold text-secondary">本地推荐与检索关键词</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {selectedLifeDef.keywords.map((kw) => (
                    <span
                      key={kw}
                      className="rounded-full border border-soft bg-subtle/40 px-2.5 py-0.5 text-[11px] text-primary"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              </div>

              {/* Static vs Linked Growth Decoupled Preview */}
              <div className="rounded-2xl border border-soft/75 bg-subtle/25 p-3.5">
                <p className="text-xs font-semibold text-primary">
                  静态身份图标 ↔ 关联成长序列（独立预览）
                </p>
                <div className="mt-2.5 grid grid-cols-2 gap-3">
                  <div className="flex items-center gap-2.5 rounded-xl bg-white p-2.5 ring-1 ring-soft/60">
                    <ArtAssetView
                      semanticId={selectedLifeDef.id}
                      size={44}
                      activePack={activePack}
                      defaultPack={effectiveDefaultPack}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-primary">列表静态身份</p>
                      <p className="truncate text-[10px] text-secondary">固定辨识不跳变</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 rounded-xl bg-white p-2.5 ring-1 ring-soft/60">
                    <ArtAssetView
                      semanticId={selectedLifeDef.linkedGrowthId ?? 'growth.generic'}
                      recordCount={12}
                      size={44}
                      activePack={activePack}
                      defaultPack={effectiveDefaultPack}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-primary">
                        {selectedLifeDef.linkedGrowthId ? '专属成长 S5' : '通用成长 S5'}
                      </p>
                      <p className="truncate font-mono text-[10px] text-secondary">
                        {selectedLifeDef.linkedGrowthId ?? 'growth.generic'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* 6-Size Scale Bar (24 / 32 / 48 / 64 / 104 / 256px compact strip) */}
              <div>
                <p className="text-xs font-semibold text-secondary">多尺寸预览（24 – 104px · 含 256px 放大检视）</p>
                <div className="mt-2 flex flex-wrap items-end gap-2.5">
                  {[24, 32, 48, 64, 104].map((px) => (
                    <div
                      key={px}
                      className="flex flex-col items-center gap-1 rounded-xl border border-soft/75 bg-white p-2"
                    >
                      <ArtAssetView
                        semanticId={selectedLifeDef.id}
                        size={px}
                        activePack={activePack}
                        defaultPack={effectiveDefaultPack}
                      />
                      <span className="font-mono text-[10px] text-muted">{px}px</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* 5 Theme Mini Swatches */}
              <div>
                <p className="text-xs font-semibold text-secondary">五套功能主题适配</p>
                <div className="mt-2 grid grid-cols-5 gap-2">
                  {APP_THEMES.map((theme) => (
                    <div
                      key={theme.id}
                      className="flex flex-col items-center rounded-xl border border-black/10 p-2"
                      style={{ backgroundColor: theme.colors[0] }}
                    >
                      <div className="grid size-11 place-items-center rounded-lg bg-white">
                        <ArtAssetView
                          semanticId={selectedLifeDef.id}
                          size={34}
                          activePack={activePack}
                          defaultPack={effectiveDefaultPack}
                        />
                      </div>
                      <span className="mt-1 text-[10px] font-medium" style={{ color: theme.colors[2] }}>
                        {theme.name.slice(0, 3)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {selectedLifeDef.promptSubject && (
                <div className="rounded-xl border border-soft bg-subtle/30 p-3 text-[11px]">
                  <p className="font-semibold text-primary">AI 绘本彩铅出图主体描述（prompts.json）</p>
                  <p className="mt-1 font-mono leading-relaxed text-secondary">
                    {selectedLifeDef.promptSubject}
                  </p>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ==================== TAB B: HABIT ICON PICKER PROTOTYPE ==================== */}
      {labTab === 'picker' && (
        <HabitIconPickerPrototype
          activePack={activePack}
          defaultPack={effectiveDefaultPack}
          initialOpen={initialPickerOpen}
        />
      )}

      {/* ==================== TAB C: PRODUCTION GAP CHECKLIST (P0 24 / ALL 66) ==================== */}
      {labTab === 'gaps' && (
        <section aria-label="素材生产缺口清单" className="v2-card-bright space-y-5 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-soft/75 pb-4">
            <div>
              <h2 className="sd-editorial-heading text-xl font-semibold text-primary">
                AI 素材生产缺口清单（区分正式 / 占位 / 待出图）
              </h2>
              <p className="mt-1 text-xs text-secondary">
                所有条目均来自 <code className="font-mono">art-source/c2-soft-pencil/prompts.json</code> 与 <code className="font-mono">LIFE_SEMANTIC_CATALOG</code>；AI 产出 PNG/WebP 后只需放图并更新 manifest 即可完成替换。
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setGapFilter('p0')}
                className={`min-h-8 rounded-lg px-3 text-xs font-semibold ${
                  gapFilter === 'p0' ? 'bg-accent-strong text-white' : 'bg-subtle text-secondary'
                }`}
              >
                P0 高频优先 ({lifeCoverage.p0Total})
              </button>
              <button
                type="button"
                onClick={() => setGapFilter('all')}
                className={`min-h-8 rounded-lg px-3 text-xs font-semibold ${
                  gapFilter === 'all' ? 'bg-accent-strong text-white' : 'bg-subtle text-secondary'
                }`}
              >
                全部缺口 ({lifeCoverage.productionGaps.length})
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-soft text-[11px] text-muted">
                  <th className="py-2 pr-3">预览（含兜底）</th>
                  <th className="py-2 pr-3">语义 ID</th>
                  <th className="py-2 pr-3">名称 / 分类</th>
                  <th className="py-2 pr-3">优先级</th>
                  <th className="py-2 pr-3">当前状态</th>
                  <th className="py-2">AI 绘图主体提示（C2 柔边彩铅）</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-soft/70">
                {displayedGaps.map((gap) => {
                  const catMeta = LIFE_SEMANTIC_CATEGORIES.find((c) => c.id === gap.lifeCategory)
                  return (
                    <tr key={gap.id} className="hover:bg-subtle/25">
                      <td className="py-2.5 pr-3">
                        <ArtAssetView
                          semanticId={gap.id}
                          size={32}
                          activePack={activePack}
                          defaultPack={effectiveDefaultPack}
                        />
                      </td>
                      <td className="py-2.5 pr-3 font-mono font-semibold text-accent-strong">
                        {gap.id}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="font-semibold text-primary">{gap.label}</span>
                        <span className="ml-1.5 text-secondary">· {catMeta?.label}</span>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                            gap.priority === 'p0'
                              ? 'bg-accent-soft text-accent-strong'
                              : 'bg-subtle text-secondary'
                          }`}
                        >
                          {gap.priority}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${DELIVERY_STATUS_META[gap.status].cls}`}>
                          {DELIVERY_STATUS_META[gap.status].label}
                        </span>
                      </td>
                      <td className="py-2.5 font-mono text-[11px] text-secondary">
                        {gap.promptSubject ?? '按统一 C2 风格规范待补写细化提示词'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ==================== TAB D: STAGE 1 GROWTH SERIES, SCALES & FALLBACK ==================== */}
      {labTab === 'stage1' && (
        <div className="space-y-6">
          {showSection('overview') && (
            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
              <section aria-label="Stage 1 语义浏览" className="v2-card-bright p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-primary">
                    Stage 1 核心注册表 · {filteredStage1Defs.length} 项
                  </h2>
                  <div className="flex flex-wrap gap-1">
                    {STAGE1_CATEGORY_TABS.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setStage1Category(tab.id)}
                        className={`rounded-lg px-2 py-1 text-[11px] font-medium ${
                          stage1Category === tab.id
                            ? 'bg-accent-strong text-white'
                            : 'bg-subtle/70 text-secondary'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {filteredStage1Defs.map((def) => {
                    const res = resolveArtAsset({
                      semanticId: def.id,
                      recordCount,
                      activePack,
                      defaultPack: effectiveDefaultPack,
                    })
                    const badge = FALLBACK_LABELS[res.fallbackReason]
                    const isSelected = def.id === selectedStage1Def.id
                    return (
                      <button
                        key={def.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedSemanticId(def.id)}
                        className={`flex items-center gap-3 rounded-2xl border p-3 text-left transition-all ${
                          isSelected
                            ? 'border-accent-strong bg-accent-soft/45 ring-1 ring-accent-strong/30'
                            : 'border-soft bg-white hover:bg-subtle/50'
                        }`}
                      >
                        <div className="grid size-14 shrink-0 place-items-center rounded-xl bg-subtle/40">
                          <ArtAssetView
                            semanticId={def.id}
                            recordCount={recordCount}
                            size={48}
                            activePack={activePack}
                            defaultPack={effectiveDefaultPack}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-primary">
                            {def.label}
                          </span>
                          <p className="truncate font-mono text-[11px] text-muted">{def.id}</p>
                          <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${badge.tone}`}>
                            {badge.text}
                          </span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </section>

              <section aria-label="成长模拟与风格对照" className="v2-card-bright space-y-4 p-5">
                <div className="flex items-center gap-4 border-b border-soft/75 pb-4">
                  <ArtAssetView
                    semanticId={selectedStage1Def.id}
                    recordCount={recordCount}
                    size={84}
                    activePack={activePack}
                    defaultPack={effectiveDefaultPack}
                  />
                  <div>
                    <h2 className="text-lg font-semibold text-primary">{selectedStage1Def.label}</h2>
                    <code className="text-xs text-accent-strong">{selectedStage1Def.id}</code>
                    <p className="mt-1 text-xs text-secondary">{resolvedStage1.src ?? `fallback:${resolvedStage1.fallbackIconId}`}</p>
                  </div>
                </div>
                <div className="rounded-2xl border border-soft/75 bg-subtle/35 p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-primary">
                      模拟记录 {stageInfo.count} 次 → Stage {stageInfo.stage}（{stageInfo.title}）
                    </span>
                    <div className="flex gap-1">
                      {COUNT_PRESETS.map((preset) => (
                        <button
                          key={preset.count}
                          type="button"
                          onClick={() => setRecordCount(preset.count)}
                          className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                            recordCount === preset.count ? 'bg-accent-strong text-white' : 'bg-white text-secondary'
                          }`}
                        >
                          {preset.count}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    value={recordCount}
                    onChange={(e) => setRecordCount(Number(e.target.value))}
                    className="mt-2.5 w-full accent-[var(--color-accent-strong)]"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    { title: 'C2 柔边彩铅', pack: defaultPack, fallback: null },
                    { title: '极简淡墨手账', pack: inkPack, fallback: defaultPack },
                    { title: '纯功能图标', pack: null, fallback: null },
                  ].map((col) => (
                    <div key={col.title} className="flex flex-col items-center rounded-2xl border border-soft/75 bg-subtle/20 p-3 text-center">
                      <ArtAssetView
                        semanticId={selectedStage1Def.id}
                        recordCount={recordCount}
                        size={56}
                        activePack={col.pack}
                        defaultPack={col.fallback}
                      />
                      <span className="mt-2 text-xs font-semibold text-primary">{col.title}</span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {showSection('series') && (
            <section className="v2-card-bright space-y-4 p-5">
              <h2 className="sd-editorial-heading text-xl font-semibold text-primary">
                三套 6 阶段成长序列（Stage 1–6）
              </h2>
              {progressiveDefs.map((def) => (
                <div key={def.id} className="rounded-2xl border border-soft/75 bg-subtle/20 p-4">
                  <div className="mb-2.5 flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-primary">{def.label}</h3>
                    <code className="rounded bg-white px-2 py-0.5 font-mono text-[11px] text-accent-strong">
                      {def.id}
                    </code>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                    {GROWTH_STAGES.map((stage) => {
                      const threshold = DEFAULT_GROWTH_STAGE_RULE.thresholds.find((t) => t.stage === stage)!
                      const isCurrent = stage === stageInfo.stage
                      return (
                        <button
                          key={stage}
                          type="button"
                          onClick={() => {
                            setSelectedSemanticId(def.id)
                            setRecordCount(threshold.minRecords)
                          }}
                          className={`flex flex-col items-center rounded-xl border bg-white p-2.5 text-center ${
                            isCurrent ? 'border-accent-strong ring-2 ring-accent-strong/30' : 'border-soft/75'
                          }`}
                        >
                          <span className="text-[10px] font-mono text-muted">S{stage} · {threshold.hint}</span>
                          <ArtAssetView
                            semanticId={def.id}
                            recordCount={threshold.minRecords}
                            size={64}
                            activePack={activePack}
                            defaultPack={effectiveDefaultPack}
                            className="my-1.5"
                          />
                          <span className="text-xs font-semibold text-primary">
                            {def.stageLabels?.[stage]}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </section>
          )}

          {showSection('scales') && (
            <section className="v2-card-bright p-5">
              <h2 className="sd-editorial-heading text-xl font-semibold text-primary">
                六档真实像素尺寸（24 – 256px）
              </h2>
              <div className="mt-4 flex flex-wrap items-end gap-4">
                {PREVIEW_SIZES.map((px) => (
                  <div key={px} className="flex flex-col items-center gap-2 rounded-2xl border border-soft/75 bg-subtle/20 p-3">
                    <div
                      className="grid place-items-center rounded-xl border border-dashed border-soft bg-white"
                      style={{ width: Math.max(px + 12, 48), height: Math.max(px + 12, 48) }}
                    >
                      <ArtAssetView
                        semanticId={selectedStage1Def.id}
                        recordCount={recordCount}
                        size={px}
                        activePack={activePack}
                        defaultPack={effectiveDefaultPack}
                      />
                    </div>
                    <span className="font-mono text-xs text-secondary">{px}px</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {showSection('fallback') && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <section className="v2-card-bright space-y-2.5 p-5">
                <h2 className="text-base font-semibold text-primary">缺失与 404 断链三级回退验证</h2>
                {[
                  { title: '缺资产 → 默认包', semanticId: 'habit.reading', count: 6, pack: inkPack, fallback: defaultPack },
                  { title: '缺阶段 → 默认包同阶', semanticId: 'habit.hydration', count: 6, pack: inkPack, fallback: defaultPack },
                  { title: '无默认包 → 功能图标', semanticId: 'habit.reading', count: 6, pack: probePack, fallback: null },
                  { title: '404 断链 → 运行时兜底', semanticId: 'status.completed', count: 0, pack: probePack, fallback: null, trackRuntime: true },
                ].map((item) => {
                  const res = resolveArtAsset({ semanticId: item.semanticId, recordCount: item.count, activePack: item.pack, defaultPack: item.fallback })
                  const rk: AssetFallbackReason = item.trackRuntime && runtimeBrokenHit ? 'runtime-load-error' : res.fallbackReason
                  return (
                    <div key={item.title} className="flex items-center gap-3 rounded-xl border border-soft/75 bg-subtle/25 p-3">
                      <ArtAssetView
                        semanticId={item.semanticId}
                        recordCount={item.count}
                        size={40}
                        activePack={item.pack}
                        defaultPack={item.fallback}
                        onRuntimeError={item.trackRuntime ? () => setRuntimeBrokenHit(true) : undefined}
                      />
                      <div className="min-w-0 flex-1 text-xs">
                        <p className="font-semibold text-primary">{item.title}</p>
                        <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${FALLBACK_LABELS[rk].tone}`}>
                          {FALLBACK_LABELS[rk].text}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </section>
              <section className="v2-card-bright space-y-2.5 p-5">
                <h2 className="text-base font-semibold text-primary">素材包完整性校验</h2>
                {integrityReports.map((r) => (
                  <div key={r.packId} className="rounded-xl border border-soft/80 bg-white p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-primary">{r.name}</span>
                      <span className="font-mono font-semibold text-accent-strong">{r.coveredAssets}/{r.totalRegistered}</span>
                    </div>
                    {r.missingAssets.length > 0 && <p className="mt-1 text-[11px] text-secondary">缺失：{r.missingAssets.join(', ')}</p>}
                    {r.placeholderAssets.length > 0 && <p className="mt-1 text-[11px] text-amber-800">含 {r.placeholderAssets.length} 项占位标注</p>}
                  </div>
                ))}
              </section>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
