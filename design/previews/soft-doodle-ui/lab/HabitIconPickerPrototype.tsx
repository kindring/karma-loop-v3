import { useMemo, useState } from 'react'
import { ArtAssetView } from '../../../../src/components/soft-doodle/ArtAssetView'
import {
  LIFE_SEMANTIC_CATALOG,
  LIFE_SEMANTIC_CATEGORIES,
  getLifeAssetDeliveryStatus,
  getLifeSemanticAsset,
  normalizeHabitIconSemanticId,
  recommendLifeAssetsByHabitName,
  resolveGrowthStage,
  searchLifeAssets,
  type ArtPackManifest,
  type AssetDeliveryStatus,
  type LifeSemanticCategoryId,
} from '../../../../src/lib/artAssets'

const SAMPLE_HABIT_NAMES = [
  '晨间阅读 20 分钟',
  '喝够温水',
  '傍晚出门散步',
  '23:00 前放下手机',
  '每天冥想 10 分钟',
  '弹吉他练习',
  '每日记账复盘',
  '给阳台迷迭香浇水',
] as const

const LEGACY_TEST_IDS = [
  { raw: 'flower-pink', note: '旧 ID · 粉花' },
  { raw: 'flower-yellow', note: '历史别名 → 小熊' },
  { raw: 'bunny-lilac', note: '旧 ID · 小兔' },
  { raw: 'moon-blue', note: '旧 ID · 月亮' },
] as const

const STATUS_BADGE: Record<AssetDeliveryStatus, { label: string; cls: string }> = {
  official: { label: '正式', cls: 'bg-emerald-50 text-positive' },
  placeholder: { label: '占位', cls: 'bg-amber-50 text-amber-800' },
  missing: { label: '缺图兜底', cls: 'bg-subtle text-secondary' },
}

export function HabitIconPickerPrototype({
  activePack,
  defaultPack,
  initialOpen = true,
  initialHabitName = '晨间阅读 20 分钟',
}: {
  activePack: ArtPackManifest | null
  defaultPack: ArtPackManifest | null
  initialOpen?: boolean
  initialHabitName?: string
}) {
  const [habitName, setHabitName] = useState(initialHabitName)
  const [habitDesc, setHabitDesc] = useState('静下心读完一个小节')
  const [selectedIconId, setSelectedIconId] = useState('life.book_open')
  const [pickerOpen, setPickerOpen] = useState(initialOpen)
  const [searchQuery, setSearchQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState<'all' | LifeSemanticCategoryId>('all')
  const [recentIds, setRecentIds] = useState<string[]>([
    'life.book_open',
    'life.water_glass',
    'life.sneaker',
    'decor.flower_pink',
    'life.lamp_warm',
  ])
  const [savedLog, setSavedLog] = useState<string | null>(null)
  const [previewCount, setPreviewCount] = useState(8)

  const normalizedId = normalizeHabitIconSemanticId(selectedIconId)
  const selectedDef = getLifeSemanticAsset(normalizedId) ?? LIFE_SEMANTIC_CATALOG[0]!
  const selectedStatus = getLifeAssetDeliveryStatus(selectedDef, activePack ?? defaultPack)

  const recommendations = useMemo(
    () => recommendLifeAssetsByHabitName(habitName, 5),
    [habitName],
  )

  const filteredOptions = useMemo(
    () => searchLifeAssets({ query: searchQuery, category: activeCategory }),
    [searchQuery, activeCategory],
  )

  const recentItems = useMemo(
    () =>
      recentIds
        .map((id) => getLifeSemanticAsset(id))
        .filter((item): item is NonNullable<typeof item> => Boolean(item)),
    [recentIds],
  )

  const handleSelectIcon = (nextId: string) => {
    setSelectedIconId(nextId)
    setRecentIds((prev) => [nextId, ...prev.filter((id) => id !== nextId)].slice(0, 6))
  }

  const stageInfo = resolveGrowthStage(previewCount)

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)]">
      {/* Left: Simulated Habit Form with On-Demand Icon Picker */}
      <section aria-label="习惯图标选择器交互原型" className="v2-card-bright p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-soft/75 pb-3.5">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-accent uppercase">
              HABIT ICON PICKER PROTOTYPE
            </p>
            <h2 className="sd-editorial-heading mt-0.5 text-xl font-semibold text-primary">
              新建习惯 · 按需展开图标选择器
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setPickerOpen((open) => !open)}
            className="min-h-8 rounded-lg border border-soft bg-subtle/50 px-3 text-xs font-semibold text-primary hover:bg-subtle"
          >
            {pickerOpen ? '收起选择器（看默认态）' : '展开选择器'}
          </button>
        </div>

        {/* Sample quick-fill habit names */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="text-muted">试填习惯名测本地推荐：</span>
          {SAMPLE_HABIT_NAMES.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setHabitName(sample)
                setSavedLog(null)
              }}
              className={`rounded-full px-2.5 py-1 transition-colors ${
                habitName === sample
                  ? 'bg-accent-soft font-semibold text-accent-strong'
                  : 'bg-subtle/60 text-secondary hover:text-primary'
              }`}
            >
              {sample}
            </button>
          ))}
        </div>

        {/* Faithful HabitFormModal header layout: default shows ONLY current icon + change trigger + name/desc */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!habitName.trim()) return
            setSavedLog(`已模拟保存「${habitName.trim()}」（图标：${selectedDef.label} · ${selectedDef.id}，不强制选图标即可保存）`)
            setPickerOpen(false)
          }}
          className="mt-4 space-y-4"
        >
          <div className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-3 gap-y-2.5">
            <button
              type="button"
              onClick={() => setPickerOpen((open) => !open)}
              aria-expanded={pickerOpen}
              aria-label="选择习惯图标"
              className="group row-span-2 flex w-12 flex-col items-center gap-1 rounded-xl text-secondary transition-colors hover:text-accent-strong"
            >
              <span
                className={`grid size-12 place-items-center rounded-2xl border transition-colors ${
                  pickerOpen
                    ? 'border-accent-strong bg-accent-soft/50'
                    : 'border-soft bg-white group-hover:border-accent'
                }`}
              >
                <ArtAssetView
                  semanticId={selectedIconId}
                  size={36}
                  activePack={activePack}
                  defaultPack={defaultPack}
                />
              </span>
              <span className="whitespace-nowrap text-[11px] font-medium">换图标</span>
            </button>

            <input
              type="text"
              aria-label="习惯名称"
              value={habitName}
              onChange={(e) => {
                setHabitName(e.target.value)
                setSavedLog(null)
              }}
              placeholder="输入习惯名称（例如：晨间阅读、喝温水、跑步）"
              className="h-11 w-full rounded-xl border border-soft bg-white px-3.5 text-sm text-primary outline-none focus:border-accent-strong"
            />
            <input
              type="text"
              aria-label="习惯说明"
              value={habitDesc}
              onChange={(e) => setHabitDesc(e.target.value)}
              placeholder="习惯说明"
              className="h-10 w-full rounded-xl border border-soft bg-subtle/30 px-3.5 text-sm text-primary outline-none focus:border-accent"
            />
          </div>

          {/* On-Demand Expandable Picker Panel */}
          {pickerOpen && (
            <div
              aria-label="习惯图标选择面板"
              className="space-y-3.5 rounded-2xl border border-soft bg-subtle/25 p-4"
            >
              {/* Search + Current Status */}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜索生活物件或关键词（如：书、喝水、跑步、冥想、猫、小熊）"
                  aria-label="搜索习惯图标"
                  className="h-10 min-w-[200px] flex-1 rounded-xl border border-soft bg-white px-3 text-xs text-primary outline-none focus:border-accent-strong"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="min-h-9 rounded-lg px-2.5 text-xs font-medium text-secondary hover:bg-white"
                  >
                    清空
                  </button>
                )}
              </div>

              {/* Local Keyword Recommendations (auto-derived from habitName) */}
              {!searchQuery && recommendations.length > 0 && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-accent-strong">
                      按习惯名「{habitName.trim()}」本地推荐
                    </span>
                    <span className="text-muted">纯本地关键词匹配 · 零延迟</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {recommendations.map((item) => {
                      const active = normalizedId === item.id
                      const st = getLifeAssetDeliveryStatus(item, activePack ?? defaultPack)
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => handleSelectIcon(item.id)}
                          className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs transition-all ${
                            active
                              ? 'border-accent-strong bg-accent-soft text-accent-strong ring-1 ring-accent-strong/30'
                              : 'border-soft bg-white text-primary hover:bg-subtle/60'
                          }`}
                        >
                          <ArtAssetView
                            semanticId={item.id}
                            size={28}
                            activePack={activePack}
                            defaultPack={defaultPack}
                          />
                          <span className="font-medium">{item.label}</span>
                          <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${STATUS_BADGE[st].cls}`}>
                            {STATUS_BADGE[st].label}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Recently Used */}
              {!searchQuery && recentItems.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold text-secondary">最近使用</p>
                  <div className="flex flex-wrap gap-1.5">
                    {recentItems.map((item) => {
                      const active = normalizedId === item.id
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => handleSelectIcon(item.id)}
                          className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs ${
                            active
                              ? 'border-accent-strong bg-accent-soft font-semibold text-accent-strong'
                              : 'border-soft bg-white text-secondary hover:text-primary'
                          }`}
                        >
                          <ArtAssetView
                            semanticId={item.id}
                            size={22}
                            activePack={activePack}
                            defaultPack={defaultPack}
                          />
                          <span>{item.label}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* 12 Category Tabs including Free Decor */}
              <div
                role="tablist"
                aria-label="生活语义分类"
                className="flex flex-wrap gap-1 border-t border-soft/75 pt-3"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeCategory === 'all'}
                  onClick={() => setActiveCategory('all')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    activeCategory === 'all'
                      ? 'bg-accent-strong text-white'
                      : 'bg-white text-secondary hover:text-primary'
                  }`}
                >
                  全部 ({LIFE_SEMANTIC_CATALOG.length})
                </button>
                {LIFE_SEMANTIC_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={activeCategory === cat.id}
                    onClick={() => setActiveCategory(cat.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      activeCategory === cat.id
                        ? 'bg-accent-strong text-white'
                        : 'bg-white text-secondary hover:text-primary'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Icon Grid */}
              <div className="grid max-h-60 grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4">
                {filteredOptions.map((item) => {
                  const active = normalizedId === item.id
                  const st = getLifeAssetDeliveryStatus(item, activePack ?? defaultPack)
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSelectIcon(item.id)}
                      className={`relative flex flex-col items-center gap-1 rounded-xl border p-2 text-center transition-all ${
                        active
                          ? 'border-accent-strong bg-accent-soft/60 ring-1 ring-accent-strong/40'
                          : 'border-soft/80 bg-white hover:bg-subtle/40'
                      }`}
                    >
                      <span
                        className={`absolute top-1 right-1 rounded-full px-1.5 py-0.2 text-[9px] font-semibold ${STATUS_BADGE[st].cls}`}
                      >
                        {STATUS_BADGE[st].label}
                      </span>
                      <div className="mt-1 grid size-10 place-items-center">
                        <ArtAssetView
                          semanticId={item.id}
                          size={34}
                          activePack={activePack}
                          defaultPack={defaultPack}
                        />
                      </div>
                      <span className="w-full truncate text-[11px] font-medium text-primary">
                        {item.label}
                      </span>
                    </button>
                  )
                })}
                {filteredOptions.length === 0 && (
                  <p className="col-span-full py-6 text-center text-xs text-secondary">
                    没有匹配的素材语义，可切换到「自由装饰」选用经典图标。
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-soft/75 pt-3">
            <span className="text-xs text-secondary">
              当前已选：<strong className="text-primary">{selectedDef.label}</strong>（
              <code className="font-mono text-[11px]">{selectedDef.id}</code>）
            </span>
            <button type="submit" className="sd-btn sd-btn-primary sd-btn-compact px-5">
              保存习惯（原型演示）
            </button>
          </div>
          {savedLog && (
            <p role="status" className="rounded-xl bg-accent-soft/60 px-3 py-2 text-xs font-medium text-accent-strong">
              {savedLog}
            </p>
          )}
        </form>
      </section>

      {/* Right: Static Identity vs Linked Growth Decoupling & Legacy Compatibility */}
      <div className="space-y-4">
        {/* Live Habit List Row Preview */}
        <section className="v2-card-bright space-y-3 p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-primary">
              今日列表预览（静态身份图标 · 稳定辨识）
            </h3>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS_BADGE[selectedStatus].cls}`}>
              {STATUS_BADGE[selectedStatus].label}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-soft/75 bg-subtle/20 p-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <ArtAssetView
                semanticId={selectedIconId}
                size={46}
                activePack={activePack}
                defaultPack={defaultPack}
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-primary">
                  {habitName.trim() || '未命名习惯'}
                </p>
                <p className="mt-0.5 text-xs text-secondary">
                  今日待完成 · 本周 3/5 天
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-xl bg-accent-strong px-3.5 py-2 text-xs font-semibold text-white">
              打卡
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-secondary">
            列表始终保持稳定的静态身份图标，不因打卡次数跳变导致扫视迷失；更换图标或素材包不影响历史记录与积分。
          </p>
        </section>

        {/* Independent Linked Growth Preview */}
        <section className="v2-card-bright space-y-3 p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-primary">
              详情 / 周月回顾关联成长序列（与身份图标独立）
            </h3>
            <code className="rounded bg-subtle px-1.5 py-0.5 font-mono text-[10px] text-accent-strong">
              {selectedDef.linkedGrowthId ?? '纯静态 / 可选 growth.generic'}
            </code>
          </div>
          <div className="flex items-center gap-4 rounded-2xl border border-soft/75 bg-subtle/20 p-3.5">
            <ArtAssetView
              semanticId={selectedDef.linkedGrowthId ?? 'growth.generic'}
              recordCount={previewCount}
              size={68}
              activePack={activePack}
              defaultPack={defaultPack}
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-primary">
                {selectedDef.linkedGrowthId
                  ? `专属关联序列 · Stage ${stageInfo.stage}（${stageInfo.title}）`
                  : `无专属序列 · 默认展示通用成长 Stage ${stageInfo.stage}`}
              </p>
              <input
                type="range"
                min={0}
                max={25}
                value={previewCount}
                onChange={(e) => setPreviewCount(Number(e.target.value))}
                aria-label="模拟习惯累计打卡次数"
                className="mt-2 w-full accent-[var(--color-accent-strong)]"
              />
              <p className="mt-0.5 text-[11px] text-secondary tabular-nums">
                模拟累计打卡 {previewCount} 次（独立成长规则，不改变列表静态图标）
              </p>
            </div>
          </div>
        </section>

        {/* Legacy HabitIconId Compatibility Probe */}
        <section className="v2-card-quiet space-y-2.5 p-4">
          <h3 className="text-xs font-semibold text-primary">
            历史习惯旧 ID 兼容验证（点击试切）
          </h3>
          <div className="grid grid-cols-2 gap-2">
            {LEGACY_TEST_IDS.map((legacy) => {
              const mapped = normalizeHabitIconSemanticId(legacy.raw)
              return (
                <button
                  key={legacy.raw}
                  type="button"
                  onClick={() => handleSelectIcon(legacy.raw)}
                  className="flex items-center gap-2 rounded-xl border border-soft bg-white p-2 text-left text-xs hover:bg-subtle/50"
                >
                  <ArtAssetView
                    semanticId={legacy.raw}
                    size={28}
                    activePack={activePack}
                    defaultPack={defaultPack}
                  />
                  <div className="min-w-0">
                    <p className="truncate font-mono text-[10px] font-semibold text-primary">
                      {legacy.raw} → {mapped.replace('decor.', '')}
                    </p>
                    <p className="truncate text-[10px] text-secondary">{legacy.note}</p>
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
