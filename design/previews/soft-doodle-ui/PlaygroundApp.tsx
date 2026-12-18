import { useCallback, useEffect, useRef, useState } from 'react'
import { DoodleFilterDefs, FeedbackToast, type FeedbackNotice } from './primitives'
import { ShopPrototype } from './ShopPrototype'
import { StyleLabView } from './StyleLabView'
import { TodayPrototype } from './TodayPrototype'
import {
  APP_THEMES,
  FEEDBACK_OPTIONS,
  ICON_OPTIONS,
  PAPER_OPTIONS,
  STROKE_OPTIONS,
  VIEW_OPTIONS,
  type FeedbackMode,
  type IconMode,
  type PaperMode,
  type PlaygroundView,
  type StrokeMode,
  type StyleConfig,
  type ThemeId,
} from './types'
import { WeeklyReportPrototype } from './WeeklyReportPrototype'
import { CPencilDefs } from './v2/cPencilArtwork'
import { CPencilLabView } from './v2/CPencilLabView'
import type { FusionPageId } from './v2/FusionShell'
import { ShopFusionPrototype } from './v2/ShopFusionPrototype'
import { TodayFusionPrototype } from './v2/TodayFusionPrototype'
import { TodayV2Prototype } from './v2/TodayV2Prototype'
import { V2ArtDefs } from './v2/v2Artwork'
import { V2AssetShowcase } from './v2/V2AssetShowcase'
import {
  ART_DIRECTIONS,
  type ArtDirectionId,
  type PencilStrokeVariant,
} from './v2/v2Types'
import { WeeklyFusionPrototype } from './v2/WeeklyFusionPrototype'
import {
  ArtworkLabView,
  type ArtworkLabFocus,
  type ArtworkLabTab,
} from './lab/ArtworkLabView'

type PlaygroundMode = 'art-lab' | 'c2-lab' | 'fusion' | 'v2-abc' | 'v1'
type V2SubView = 'today' | 'showcase'
type ShowcaseFocus = 'all' | 'stickers' | 'frames-stamps' | 'tickets'
type PencilLabSlice = 'all' | 'part1' | 'part2' | 'part3'

function readInitialState(): {
  mode: PlaygroundMode
  artLabTab: ArtworkLabTab
  artLabPickerOpen: boolean
  artLabPack: string
  artLabAsset: string
  artLabCount: number
  artLabFocus: ArtworkLabFocus
  fusionPage: FusionPageId
  pencilVariant: PencilStrokeVariant
  pencilSlice: PencilLabSlice
  v2SubView: V2SubView
  artDirection: ArtDirectionId
  showcaseFocus: ShowcaseFocus
  v2TicketOpen: boolean
  view: PlaygroundView
  config: StyleConfig
  expandControls: boolean
  demoToast: boolean
  shopTab: 'wishes' | 'flowers' | 'empty'
  labFocus: 'all' | 'strokes-papers' | 'icons-feedback' | 'assets'
} {
  const params = new URLSearchParams(window.location.search)
  const rawMode = params.get('mode')
  const rawVersion = params.get('version')
  const mode: PlaygroundMode =
    rawMode === 'art-lab' ||
    rawMode === 'c2-lab' ||
    rawMode === 'fusion' ||
    rawMode === 'v2-abc' ||
    rawMode === 'v1'
      ? rawMode
      : rawVersion === 'v1'
        ? 'v1'
        : rawVersion === 'v2'
          ? 'v2-abc'
          : 'art-lab'

  const rawArtTab = params.get('tab')
  const artLabTab: ArtworkLabTab =
    rawArtTab === 'picker' || rawArtTab === 'gaps' || rawArtTab === 'stage1'
      ? rawArtTab
      : 'life-library'
  const artLabPickerOpen = params.get('pickerOpen') !== '0'
  const artLabPack = params.get('pack') || 'c2-soft-pencil'
  const artLabAsset = params.get('asset') || 'habit.hydration'
  const rawCount = Number(params.get('count'))
  const artLabCount = Number.isFinite(rawCount) && rawCount >= 0 ? Math.min(35, Math.floor(rawCount)) : 6
  const rawArtFocus = params.get('section')
  const artLabFocus: ArtworkLabFocus =
    rawArtFocus === 'overview' ||
    rawArtFocus === 'series' ||
    rawArtFocus === 'scales' ||
    rawArtFocus === 'fallback'
      ? rawArtFocus
      : 'all'

  const rawPage = params.get('page')
  const fusionPage: FusionPageId =
    rawPage === 'weekly' || rawPage === 'shop' ? rawPage : 'today'

  const rawPencil = params.get('pencil')
  const pencilVariant: PencilStrokeVariant =
    rawPencil === 'C1' || rawPencil === 'C3' ? rawPencil : 'C2'

  const rawSlice = params.get('slice')
  const pencilSlice: PencilLabSlice =
    rawSlice === 'part1' || rawSlice === 'part2' || rawSlice === 'part3'
      ? rawSlice
      : 'all'

  const rawSub = params.get('subview')
  const v2SubView: V2SubView = rawSub === 'showcase' ? 'showcase' : 'today'

  const rawArt = params.get('art')
  const artDirection: ArtDirectionId =
    rawArt === 'B' || rawArt === 'C' ? rawArt : 'A'

  const rawFocus = params.get('focus')
  const showcaseFocus: ShowcaseFocus =
    rawFocus === 'stickers' || rawFocus === 'frames-stamps' || rawFocus === 'tickets'
      ? rawFocus
      : 'all'

  const v2TicketOpen = params.get('ticket') === '1'

  const view =
    VIEW_OPTIONS.find((item) => item.id === params.get('view'))?.id ?? 'today'
  const theme =
    (APP_THEMES.find((item) => item.id === params.get('theme'))?.id as ThemeId | undefined) ??
    'classic-green'
  const stroke =
    STROKE_OPTIONS.find((item) => item.id === params.get('stroke'))?.id ?? 'crayon'
  const paper =
    PAPER_OPTIONS.find((item) => item.id === params.get('paper'))?.id ?? 'grain'
  const icon =
    ICON_OPTIONS.find((item) => item.id === params.get('icon'))?.id ?? 'watercolor'
  const feedback =
    FEEDBACK_OPTIONS.find((item) => item.id === params.get('feedback'))?.id ??
    'stamp'
  const reducedMotion = params.get('reducedMotion') === '1'
  const expandControls = params.get('controls') === '1'
  const demoToast = params.get('demoToast') === '1'
  const rawShopTab = params.get('shopTab')
  const shopTab =
    rawShopTab === 'flowers' || rawShopTab === 'empty' ? rawShopTab : 'wishes'
  const rawLabFocus = params.get('labFocus')
  const labFocus =
    rawLabFocus === 'strokes-papers' ||
    rawLabFocus === 'icons-feedback' ||
    rawLabFocus === 'assets'
      ? rawLabFocus
      : 'all'
  return {
    mode,
    artLabTab,
    artLabPickerOpen,
    artLabPack,
    artLabAsset,
    artLabCount,
    artLabFocus,
    fusionPage,
    pencilVariant,
    pencilSlice,
    v2SubView,
    artDirection,
    showcaseFocus,
    v2TicketOpen,
    view,
    config: { theme, stroke, paper, icon, feedback, reducedMotion },
    expandControls,
    demoToast,
    shopTab,
    labFocus,
  }
}

export function PlaygroundApp() {
  const initial = readInitialState()
  const [mode, setMode] = useState<PlaygroundMode>(initial.mode)
  const [fusionPage, setFusionPage] = useState<FusionPageId>(initial.fusionPage)
  const [pencilVariant, setPencilVariant] = useState<PencilStrokeVariant>(initial.pencilVariant)
  const [v2SubView, setV2SubView] = useState<V2SubView>(initial.v2SubView)
  const [artDirection, setArtDirection] = useState<ArtDirectionId>(initial.artDirection)
  const [view, setView] = useState<PlaygroundView>(initial.view)
  const [config, setConfig] = useState<StyleConfig>(initial.config)
  const [controlsExpanded, setControlsExpanded] = useState(initial.expandControls)
  const [notice, setNotice] = useState<FeedbackNotice | null>(() =>
    initial.mode === 'v1' && initial.demoToast
      ? {
          id: 1,
          title: '已打卡 · 傍晚出门散步',
          subtitle: '今天又多了一点小秩序（示例交互）',
          karmaDelta: '+10 Karma',
          undoLabel: '撤销',
          onUndo: () => {},
        }
      : null,
  )
  const noticeSeq = useRef(1)

  useEffect(() => {
    document.documentElement.dataset.theme = config.theme
    document.documentElement.dataset.reducedMotion = config.reducedMotion ? 'true' : 'false'

    const params = new URLSearchParams()
    params.set('mode', mode)
    params.set('theme', config.theme)
    if (mode === 'fusion') {
      params.set('page', fusionPage)
      if (fusionPage === 'today') params.set('pencil', pencilVariant)
    } else if (mode === 'c2-lab') {
      params.set('pencil', pencilVariant)
    } else if (mode === 'v2-abc') {
      params.set('subview', v2SubView)
      params.set('art', artDirection)
    } else {
      params.set('view', view)
      params.set('stroke', config.stroke)
      params.set('paper', config.paper)
      params.set('icon', config.icon)
      params.set('feedback', config.feedback)
    }
    if (config.reducedMotion) params.set('reducedMotion', '1')
    window.history.replaceState(null, '', `?${params.toString()}`)
  }, [mode, fusionPage, pencilVariant, v2SubView, artDirection, view, config])

  const updateConfig = useCallback((patch: Partial<StyleConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }))
  }, [])

  const notify = useCallback((payload: Omit<FeedbackNotice, 'id'>) => {
    noticeSeq.current += 1
    setNotice({ ...payload, id: noticeSeq.current })
  }, [])

  const activeThemeMeta = APP_THEMES.find((t) => t.id === config.theme) ?? APP_THEMES[0]

  return (
    <div className="sd-root">
      <DoodleFilterDefs />
      <V2ArtDefs />
      <CPencilDefs />

      {/* Compact Sticky Playground Bar (strictly standalone, zero production nav entry) */}
      <header className="sticky top-0 z-40 border-b border-soft bg-white/95 px-3 py-2.5 sm:px-5">
        <div className="mx-auto flex max-w-[1220px] flex-wrap items-center justify-between gap-2">
          {/* Mode Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="切换实验模块"
              className="inline-flex flex-wrap items-center gap-0.5 rounded-xl border border-soft bg-subtle/60 p-0.5 text-xs font-semibold"
            >
              {(
                [
                  ['art-lab', 'Artwork Lab'],
                  ['fusion', '柔边彩铅原型'],
                  ['c2-lab', 'C1/C2/C3 对照'],
                  ['v2-abc', 'V2 A/B/C'],
                  ['v1', 'V1 历史'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={mode === id}
                  onClick={() => setMode(id)}
                  className={`min-h-8 rounded-lg px-2.5 transition-colors ${
                    mode === id
                      ? 'bg-accent-strong text-white'
                      : 'text-secondary hover:text-primary'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {mode === 'fusion' && (
              <nav aria-label="柔边原型页面切换" className="flex flex-wrap items-center gap-1">
                {(
                  [
                    ['today', '今日 · L1'],
                    ['weekly', '周报 · L2'],
                    ['shop', '收获 · L3'],
                  ] as const
                ).map(([pageId, label]) => (
                  <button
                    key={pageId}
                    type="button"
                    aria-current={fusionPage === pageId ? 'page' : undefined}
                    onClick={() => setFusionPage(pageId)}
                    className={`min-h-8 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                      fusionPage === pageId
                        ? 'border-accent-strong bg-accent-soft text-accent-strong'
                        : 'border-soft bg-white text-secondary hover:text-primary'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </nav>
            )}

            {mode === 'v2-abc' && (
              <div className="flex flex-wrap items-center gap-1">
                {ART_DIRECTIONS.map((dir) => (
                  <button
                    key={dir.id}
                    type="button"
                    aria-pressed={v2SubView === 'today' && artDirection === dir.id}
                    onClick={() => {
                      setArtDirection(dir.id)
                      setV2SubView('today')
                    }}
                    className={`min-h-8 rounded-lg border px-2.5 text-xs font-semibold ${
                      v2SubView === 'today' && artDirection === dir.id
                        ? 'border-accent-strong bg-accent-soft text-accent-strong'
                        : 'border-soft bg-white text-secondary'
                    }`}
                  >
                    {dir.id}. {dir.name}
                  </button>
                ))}
                <button
                  type="button"
                  aria-pressed={v2SubView === 'showcase'}
                  onClick={() => setV2SubView((c) => (c === 'showcase' ? 'today' : 'showcase'))}
                  className={`min-h-8 rounded-lg border px-2.5 text-xs font-semibold ${
                    v2SubView === 'showcase'
                      ? 'border-accent-strong bg-accent-soft text-accent-strong'
                      : 'border-soft bg-white text-secondary'
                  }`}
                >
                  放大对照
                </button>
              </div>
            )}

            {mode === 'v1' && (
              <nav aria-label="V1 原型页面切换" className="flex flex-wrap items-center gap-1">
                {VIEW_OPTIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setView(item.id)}
                    className={`min-h-8 rounded-lg px-2.5 text-xs font-semibold ${
                      view === item.id
                        ? 'bg-accent-soft text-accent-strong'
                        : 'text-secondary hover:bg-subtle'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </nav>
            )}
          </div>

          {/* 5 Confirmed Themes Swatch Switcher */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div
              role="group"
              aria-label="切换五套主题"
              className="flex flex-wrap items-center gap-1 rounded-xl border border-soft bg-subtle/50 p-1"
            >
              {APP_THEMES.map((theme) => {
                const active = config.theme === theme.id
                return (
                  <button
                    key={theme.id}
                    type="button"
                    aria-pressed={active}
                    title={`${theme.name}（${theme.colors.join(' / ')}）`}
                    onClick={() => updateConfig({ theme: theme.id })}
                    className={`flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-white text-primary ring-1 ring-accent-strong'
                        : 'text-secondary hover:bg-white/70'
                    }`}
                  >
                    <span className="flex items-center -space-x-1" aria-hidden="true">
                      {theme.colors.slice(0, 3).map((hex) => (
                        <span
                          key={hex}
                          className="size-3 rounded-full border border-black/15"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </span>
                    <span className="hidden xl:inline">{theme.name}</span>
                  </button>
                )
              })}
            </div>

            {mode === 'v1' && (
              <button
                type="button"
                aria-expanded={controlsExpanded}
                onClick={() => setControlsExpanded((v) => !v)}
                className="min-h-9 rounded-xl border border-soft bg-white px-3 text-xs font-semibold text-primary hover:bg-subtle"
              >
                {controlsExpanded ? '收起参数' : 'V1 参数'}
              </button>
            )}
          </div>
        </div>

        {/* V1 Collapsible Style Knobs */}
        {mode === 'v1' && controlsExpanded && (
          <div className="mx-auto mt-2.5 max-w-[1220px] border-t border-soft pt-2.5">
            <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-1 text-[11px] font-semibold text-secondary">笔触:</span>
                {STROKE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateConfig({ stroke: opt.id as StrokeMode })}
                    className={`min-h-8 rounded-lg px-2 text-xs font-medium ${
                      config.stroke === opt.id
                        ? 'bg-accent-soft text-accent-strong'
                        : 'bg-subtle/60 text-secondary'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-1 text-[11px] font-semibold text-secondary">纸面:</span>
                {PAPER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateConfig({ paper: opt.id as PaperMode })}
                    className={`min-h-8 rounded-lg px-2 text-xs font-medium ${
                      config.paper === opt.id
                        ? 'bg-accent-soft text-accent-strong'
                        : 'bg-subtle/60 text-secondary'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-1 text-[11px] font-semibold text-secondary">图标:</span>
                {ICON_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateConfig({ icon: opt.id as IconMode })}
                    className={`min-h-8 rounded-lg px-2 text-xs font-medium ${
                      config.icon === opt.id
                        ? 'bg-accent-soft text-accent-strong'
                        : 'bg-subtle/60 text-secondary'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-1 text-[11px] font-semibold text-secondary">反馈:</span>
                {FEEDBACK_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateConfig({ feedback: opt.id as FeedbackMode })}
                    className={`min-h-8 rounded-lg px-2 text-xs font-medium ${
                      config.feedback === opt.id
                        ? 'bg-accent-soft text-accent-strong'
                        : 'bg-subtle/60 text-secondary'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-secondary">
              <span className="font-semibold text-primary">当前主题：{activeThemeMeta.name}</span>
              {activeThemeMeta.colors.map((hex) => (
                <span key={hex} className="inline-flex items-center gap-1 font-mono">
                  <span
                    aria-hidden="true"
                    className="size-3 rounded border border-black/15"
                    style={{ backgroundColor: hex }}
                  />
                  {hex}
                </span>
              ))}
            </div>
          </div>
        )}
      </header>

      {/* Main Prototype Stage */}
      <main className="px-4 pt-5 sm:px-6 sm:pt-7">
        {mode === 'art-lab' && (
          <ArtworkLabView
            initialTab={initial.artLabTab}
            initialPackId={initial.artLabPack}
            initialAssetId={initial.artLabAsset}
            initialCount={initial.artLabCount}
            focus={initial.artLabFocus}
            initialPickerOpen={initial.artLabPickerOpen}
          />
        )}
        {mode === 'fusion' && fusionPage === 'today' && (
          <TodayFusionPrototype
            variant={pencilVariant}
            onChangeVariant={setPencilVariant}
            onNavigate={setFusionPage}
            initialToast={initial.demoToast}
            initialTicketOpen={initial.v2TicketOpen}
          />
        )}
        {mode === 'fusion' && fusionPage === 'weekly' && (
          <WeeklyFusionPrototype onNavigate={setFusionPage} />
        )}
        {mode === 'fusion' && fusionPage === 'shop' && (
          <ShopFusionPrototype
            initialTab={initial.shopTab}
            onNavigate={setFusionPage}
          />
        )}

        {mode === 'c2-lab' && (
          <CPencilLabView
            activeVariant={pencilVariant}
            slice={initial.pencilSlice}
            onSelectVariant={(v) => {
              setPencilVariant(v)
              setMode('fusion')
            }}
          />
        )}

        {mode === 'v2-abc' &&
          (v2SubView === 'showcase' ? (
            <V2AssetShowcase
              activeDirection={artDirection}
              focus={initial.showcaseFocus}
              onSelectDirection={(dir) => {
                setArtDirection(dir)
                setV2SubView('today')
              }}
            />
          ) : (
            <TodayV2Prototype
              key={artDirection}
              direction={artDirection}
              initialTicketOpen={initial.v2TicketOpen}
              initialToast={initial.demoToast}
            />
          ))}

        {mode === 'v1' && (
          <>
            {view === 'today' && (
              <TodayPrototype
                config={config}
                onNotify={notify}
                onNavigateView={setView}
              />
            )}
            {view === 'weekly' && (
              <WeeklyReportPrototype config={config} onNotify={notify} />
            )}
            {view === 'shop' && (
              <ShopPrototype
                config={config}
                initialTab={initial.shopTab}
                onNotify={notify}
              />
            )}
            {view === 'lab' && (
              <StyleLabView
                config={config}
                focusSection={initial.labFocus}
                onChangeConfig={updateConfig}
                onNotify={notify}
              />
            )}
          </>
        )}
      </main>

      {mode === 'v1' && (
        <FeedbackToast
          notice={notice}
          mode={config.feedback}
          onDismiss={() => setNotice(null)}
        />
      )}
    </div>
  )
}
