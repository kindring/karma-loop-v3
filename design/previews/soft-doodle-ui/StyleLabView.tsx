import { useState } from 'react'
import { HabitLibraryIcon } from '../../../src/components/icons/HabitLibraryIcon'
import { WeeklyLandscape } from '../../../src/components/icons/WeeklyLandscape'
import { RecordTicketOrnament } from '../../../src/features/records/components/RecordTicketOrnament'
import {
  LivingMetaphorIcon,
  NavHabitsIcon,
  NavRecordsIcon,
  NavSettingsIcon,
  NavShopIcon,
  NavTodayIcon,
  SproutMascot,
} from './assets'
import { METAPHOR_CATALOG } from './metaphorCatalog'
import {
  DoodleSurface,
  PlaygroundModal,
  StampBadge,
  type FeedbackNotice,
} from './primitives'
import {
  FEEDBACK_OPTIONS,
  ICON_OPTIONS,
  PAPER_OPTIONS,
  STROKE_OPTIONS,
  type FeedbackMode,
  type IconMode,
  type PaperMode,
  type StrokeMode,
  type StyleConfig,
} from './types'

export function StyleLabView({
  config,
  focusSection = 'all',
  onChangeConfig,
  onNotify,
}: {
  config: StyleConfig
  focusSection?: 'all' | 'strokes-papers' | 'icons-feedback' | 'assets'
  onChangeConfig: (patch: Partial<StyleConfig>) => void
  onNotify: (notice: Omit<FeedbackNotice, 'id'>) => void
}) {
  const [sampleModalOpen, setSampleModalOpen] = useState(false)
  const [inputVal, setInputVal] = useState('晨间散步 20 分钟')
  const [stampCounter, setStampCounter] = useState(0)
  const showStrokesPapers = focusSection === 'all' || focusSection === 'strokes-papers'
  const showIconsFeedback = focusSection === 'all' || focusSection === 'icons-feedback'
  const showAssets = focusSection === 'all' || focusSection === 'assets'

  return (
    <div className="mx-auto max-w-[1140px] space-y-10 pb-14">
      <header className="space-y-2">
        <span className="inline-block rounded-full bg-subtle px-2.5 py-0.5 text-[11px] font-medium text-secondary">
          四维美术实验与资产审计 · 示例数据
        </span>
        <h1 className="sd-editorial-heading text-3xl font-semibold text-primary">
          Soft Doodle UI 风格实验室
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-secondary">
          同一组件在标准与手绘方案下的直观对照；点击任一实验卡片即可将其设为当前全局方案，直接切到「今日 / 周报 / 收获」查看完整页面效果。
        </p>
      </header>

      {/* Experiment 1 & 2: Stroke & Paper comparison */}
      {showStrokesPapers && (
        <>
      <section className="space-y-3" aria-label="实验一：线条笔触对比">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold text-primary">1. 线条笔触对比（同一卡片容器）</h2>
          <span className="text-xs text-secondary">描边仅作用于装饰层，文字与按钮始终保持锐利</span>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {STROKE_OPTIONS.map((opt, idx) => {
            const active = config.stroke === opt.id
            return (
              <DoodleSurface
                key={opt.id}
                stroke={opt.id as StrokeMode}
                paper="clean"
                seed={(idx % 3) as 0 | 1 | 2}
                accentStroke={active}
                className="p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-primary">{opt.label}</p>
                    <p className="mt-0.5 text-xs text-secondary">{opt.hint}</p>
                  </div>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeConfig({ stroke: opt.id })}
                    className={`sd-btn sd-btn-compact ${active ? 'sd-btn-primary' : 'sd-btn-soft'}`}
                  >
                    {active ? '已启用' : '试用'}
                  </button>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-soft pt-3 text-sm">
                  <span className="font-medium text-primary">晨间阅读 20 分钟</span>
                  <span className="font-semibold text-positive tabular-nums">+15 Karma</span>
                </div>
                <p className="mt-1 text-xs text-secondary">
                  本周已完成 4 / 5 天 · 保持从容节奏
                </p>
              </DoodleSurface>
            )
          })}
        </div>
      </section>

      {/* Experiment 2: Paper surface comparison */}
      <section className="space-y-3" aria-label="实验二：纸面纹理对比">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold text-primary">2. 纸面纹理对比（文字可读性与纸感）</h2>
          <span className="text-xs text-secondary">纯 CSS 方格 + 内联轻量纤维纸纹，无外部断链</span>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {PAPER_OPTIONS.map((opt, idx) => {
            const active = config.paper === opt.id
            return (
              <DoodleSurface
                key={opt.id}
                stroke="hand"
                paper={opt.id as PaperMode}
                seed={(idx % 3) as 0 | 1 | 2}
                accentStroke={active}
                className="p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-primary">{opt.label}</p>
                    <p className="mt-0.5 text-xs text-secondary">{opt.hint}</p>
                  </div>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeConfig({ paper: opt.id })}
                    className={`sd-btn sd-btn-compact ${active ? 'sd-btn-primary' : 'sd-btn-soft'}`}
                  >
                    {active ? '已启用' : '试用'}
                  </button>
                </div>
                <blockquote className="mt-4 border-l-2 border-accent/50 pl-3 text-sm leading-relaxed text-primary">
                  「傍晚绕着河边走了 35 分钟，风从树梢吹过来，顺路买了一束小雏菊。」
                </blockquote>
                <p className="mt-2 text-xs text-secondary tabular-nums">
                  2026-12-03 19:20 · 弱化正文保持清晰对比
                </p>
              </DoodleSurface>
            )
          })}
        </div>
      </section>
        </>
      )}

      {/* Experiment 3 & 4: Icon & Feedback comparison */}
      {showIconsFeedback && (
        <>
      <section className="space-y-3" aria-label="实验三：图标风格对比">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold text-primary">
            3. 图标表现对比（6 个原创生活隐喻 SVG）
          </h2>
          <span className="text-xs text-secondary">
            统一 48×48 viewBox · 书本 / 种子 / 植物 / 票据 / 印章 / 礼物
          </span>
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {ICON_OPTIONS.map((opt) => {
            const active = config.icon === opt.id
            return (
              <DoodleSurface
                key={opt.id}
                stroke="standard"
                paper="clean"
                className={`p-5 ${active ? 'ring-2 ring-accent-strong' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-primary">{opt.label}</p>
                    <p className="mt-0.5 text-xs text-secondary">{opt.hint}</p>
                  </div>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeConfig({ icon: opt.id as IconMode })}
                    className={`sd-btn sd-btn-compact ${active ? 'sd-btn-primary' : 'sd-btn-soft'}`}
                  >
                    {active ? '已启用' : '试用'}
                  </button>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-3 border-t border-soft pt-4">
                  {METAPHOR_CATALOG.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col items-center gap-1.5 rounded-xl bg-subtle/45 px-2 py-2.5 text-center"
                    >
                      <LivingMetaphorIcon
                        metaphor={item.id}
                        mode={opt.id as IconMode}
                        className="size-12 text-primary"
                      />
                      <span className="text-xs font-medium text-primary">{item.name}</span>
                    </div>
                  ))}
                </div>
              </DoodleSurface>
            )
          })}
        </div>
      </section>

      {/* Experiment 4: Completion & emotional feedback comparison */}
      <section className="space-y-3" aria-label="实验四：完成反馈对比">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold text-primary">4. 完成状态与反馈表达对比</h2>
          <span className="text-xs text-secondary">全部保持非阻断、无内疚感、支持撤销</span>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {FEEDBACK_OPTIONS.map((opt) => {
            const active = config.feedback === opt.id
            return (
              <DoodleSurface
                key={opt.id}
                stroke="standard"
                paper="grain"
                className={`p-5 ${active ? 'ring-2 ring-accent-strong' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-primary">{opt.label}</p>
                    <p className="mt-0.5 text-xs text-secondary">{opt.hint}</p>
                  </div>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      onChangeConfig({ feedback: opt.id as FeedbackMode })
                      setStampCounter((c) => c + 1)
                      onNotify({
                        title: `已打卡 · 晨间阅读`,
                        subtitle:
                          opt.id === 'illustration'
                            ? '今天又多了一点小秩序'
                            : '记录已稳稳保存',
                        karmaDelta: '+15 Karma',
                        undoLabel: '撤销',
                        onUndo: () => {},
                      })
                    }}
                    className={`sd-btn sd-btn-compact ${active ? 'sd-btn-primary' : 'sd-btn-soft'}`}
                  >
                    触发预览
                  </button>
                </div>

                <div className="mt-4 flex min-h-20 items-center gap-3 rounded-2xl border border-soft bg-card px-3.5 py-3">
                  {opt.id === 'plain' && (
                    <span
                      aria-hidden="true"
                      className="grid size-9 shrink-0 place-items-center rounded-full text-positive"
                      style={{ backgroundColor: 'var(--sd-tone-positive-bg)' }}
                    >
                      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </span>
                  )}
                  {opt.id === 'stamp' && (
                    <StampBadge
                      key={stampCounter}
                      kind="round-complete"
                      animated
                      className="size-12 shrink-0"
                    />
                  )}
                  {opt.id === 'illustration' && (
                    <SproutMascot mood="happy" className="size-12 shrink-0 text-accent-strong" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-primary">晨间阅读已完成</p>
                    <p className="text-xs text-positive font-medium">+15 Karma · 可撤销</p>
                  </div>
                </div>
              </DoodleSurface>
            )
          })}
        </div>
      </section>
        </>
      )}

      {/* L0 - L3 Hierarchy Comparison */}
      {focusSection === 'all' && (
        <>
      <section className="space-y-3" aria-label="L0 至 L3 四级表达对照">
        <h2 className="text-lg font-semibold text-primary">
          5. L0–L3 四级表达克制阶梯（共享同一套主题与控件底座）
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <DoodleSurface stroke="standard" paper="clean" className="p-4">
            <span className="rounded-md bg-subtle px-2 py-0.5 text-[11px] font-semibold text-secondary">
              L0 纯功能
            </span>
            <h3 className="mt-2 text-sm font-semibold text-primary">设置 / 表单弹窗</h3>
            <p className="mt-1 text-xs leading-relaxed text-secondary">
              纯白底、1px 清晰边框、零装饰噪声，保证输入效率。
            </p>
          </DoodleSurface>

          <DoodleSurface stroke="standard" paper="clean" className="p-4">
            <span className="rounded-md bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-strong">
              L1 温暖功能
            </span>
            <h3 className="mt-2 text-sm font-semibold text-primary">今日清单 / 习惯卡</h3>
            <p className="mt-1 text-xs leading-relaxed text-secondary">
              柔和暖底托白卡 + 轻贴纸图标，一键打卡零阻力。
            </p>
          </DoodleSurface>

          <DoodleSurface stroke="hand" paper="grid" seed={1} className="p-4">
            <span className="rounded-md bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-strong">
              L2 手账叙事
            </span>
            <h3 className="mt-2 text-sm font-semibold text-primary">周报 / 记录票据</h3>
            <p className="mt-1 text-xs leading-relaxed text-secondary">
              浅方格或棉纸颗粒 + 固定种子手绘描边与邮戳。
            </p>
          </DoodleSurface>

          <DoodleSurface stroke="crayon" paper="grain" seed={2} accentStroke className="p-4">
            <span className="rounded-md bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-strong">
              L3 情感资产
            </span>
            <h3 className="mt-2 text-sm font-semibold text-primary">收获 / 里程碑 / 空态</h3>
            <p className="mt-1 text-xs leading-relaxed text-secondary">
              花束与原创小芽轻插画、手绘奖票，传递温暖收获感。
            </p>
          </DoodleSurface>
        </div>
      </section>

      {/* Base Component States Matrix */}
      <section className="space-y-3" aria-label="基础组件与状态验证">
        <h2 className="text-lg font-semibold text-primary">
          6. 基础控件状态（默认 / 悬停 / 键盘焦点 / 禁用 / 错误 / 加载 / 弹窗）
        </h2>
        <DoodleSurface stroke="standard" paper="clean" className="space-y-5 p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <button type="button" className="sd-btn sd-btn-primary">
              主按钮（≥44px）
            </button>
            <button type="button" className="sd-btn sd-btn-soft">
              柔和强调按钮
            </button>
            <button type="button" className="sd-btn sd-btn-ghost">
              次要描边按钮
            </button>
            <button type="button" disabled className="sd-btn sd-btn-primary">
              禁用态
            </button>
            <button
              type="button"
              onClick={() => setSampleModalOpen(true)}
              className="sd-btn sd-btn-soft"
            >
              打开无毛玻璃弹窗
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <label className="block">
              <span className="text-xs font-semibold text-secondary">标准输入（Tab 可见焦点环）</span>
              <input
                type="text"
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                className="sd-input mt-1.5"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-negative">错误状态示例</span>
              <input
                type="text"
                defaultValue="0"
                aria-invalid="true"
                className="sd-input sd-input-error mt-1.5"
              />
              <span className="mt-1 block text-xs text-negative">请输入大于 0 的金额</span>
            </label>
            <div className="rounded-2xl border border-soft bg-subtle/60 p-3.5">
              <p className="text-xs font-semibold text-secondary">加载 / 同步状态</p>
              <div className="mt-2 flex items-center gap-2 text-sm text-primary">
                <span className="size-3.5 animate-pulse rounded-full bg-accent" aria-hidden="true" />
                <span>正在同步今日记录…</span>
              </div>
              <p className="mt-1 text-xs text-muted">开启「减少动态」时脉冲自动停止</p>
            </div>
          </div>
        </DoodleSurface>
      </section>
        </>
      )}

      {/* Complete Asset Inventory (Reused + New) */}
      {showAssets && (
      <section className="space-y-3" aria-label="美术资产目录">
        <h2 className="text-lg font-semibold text-primary">
          7. 美术资产清单一览（已复用现有原创 + 本轮新增样例）
        </h2>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Reused Existing Assets */}
          <DoodleSurface stroke="standard" paper="clean" className="space-y-4 p-5">
            <div>
              <h3 className="text-sm font-semibold text-primary">已复用现有原创资产</h3>
              <p className="mt-0.5 text-xs text-secondary">
                来自 <code className="rounded bg-subtle px-1 py-0.5 font-mono text-[11px]">public/</code> 与 <code className="rounded bg-subtle px-1 py-0.5 font-mono text-[11px]">src/components/icons/</code>，保留原有线条与语义
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="flex flex-col items-center rounded-xl bg-subtle/50 p-3 text-center">
                <img src="/karma-assets/bouquet.svg" alt="花束" className="h-14 w-16 object-contain" />
                <span className="mt-1.5 text-[11px] font-medium">bouquet.svg</span>
              </div>
              <div className="flex flex-col items-center rounded-xl bg-subtle/50 p-3 text-center">
                <img src="/karma-assets/empty-wishes.svg" alt="空愿望礼盒" className="h-14 w-16 object-contain" />
                <span className="mt-1.5 text-[11px] font-medium">empty-wishes.svg</span>
              </div>
              <div className="flex flex-col items-center justify-center rounded-xl bg-subtle/50 p-3 text-center">
                <div className="w-20">
                  <WeeklyLandscape />
                </div>
                <span className="mt-1.5 text-[11px] font-medium">WeeklyLandscape</span>
              </div>
              <div className="flex flex-col items-center rounded-xl bg-subtle/50 p-3 text-center">
                <StampBadge kind="round-complete" className="size-12" />
                <span className="mt-1.5 text-[11px] font-medium">round-complete</span>
              </div>
              <div className="flex flex-col items-center rounded-xl bg-subtle/50 p-3 text-center">
                <StampBadge kind="rectangle-postmark" className="size-12" />
                <span className="mt-1.5 text-[11px] font-medium">postmark</span>
              </div>
              <div className="flex flex-col items-center rounded-xl bg-subtle/50 p-3 text-center">
                <StampBadge kind="achievement-seal" className="size-12" />
                <span className="mt-1.5 text-[11px] font-medium">achievement-seal</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-subtle/50 px-3.5 py-2.5">
              <span className="text-xs font-medium text-secondary">习惯库既有图标：</span>
              {['flower-pink', 'flower-blue', 'flower-orange', 'star-gold', 'bear-yellow', 'bunny-lilac', 'moon-blue'].map(
                (id) => (
                  <HabitLibraryIcon key={id} iconId={id} className="size-6" />
                ),
              )}
            </div>
            <div className="rounded-xl bg-subtle/50 px-3.5 py-2.5">
              <p className="mb-1 text-xs font-medium text-secondary">既有票据分隔线（RecordTicketOrnament）：</p>
              <RecordTicketOrnament kind="diamond" className="opacity-75" />
            </div>
          </DoodleSurface>

          {/* New Original Living-Metaphor Assets */}
          <DoodleSurface stroke="hand" paper="grain" seed={0} className="space-y-4 p-5">
            <div>
              <h3 className="text-sm font-semibold text-primary">本轮新增原创生活隐喻 SVG 样例</h3>
              <p className="mt-0.5 text-xs text-secondary">
                命名规范 <code className="rounded bg-subtle px-1 py-0.5 font-mono text-[11px]">sd-*</code>，统一圆角线帽与主题墨色适配，无任何竞品复制
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {METAPHOR_CATALOG.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col items-center rounded-xl border border-soft bg-card/90 p-3 text-center"
                >
                  <LivingMetaphorIcon
                    metaphor={item.id}
                    mode={config.icon}
                    className="size-12 text-primary"
                  />
                  <span className="mt-1 text-xs font-semibold text-primary">{item.name}</span>
                  <span className="text-[10px] text-muted">{item.assetName}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-soft bg-card/90 px-4 py-3">
              <div className="flex items-center gap-2.5">
                <SproutMascot mood="calm" className="size-11 text-accent-strong" />
                <SproutMascot mood="happy" className="size-11 text-accent-strong" />
                <SproutMascot mood="rest" className="size-11 text-accent-strong" />
              </div>
              <div className="text-right">
                <p className="text-xs font-semibold text-primary">
                  原创陪伴小芽 <code className="rounded bg-subtle px-1 py-0.5 font-mono text-[11px]">sd-mascot-sprout</code>
                </p>
                <p className="text-[11px] text-secondary">平静 / 开心 / 休息三态 · 仅用于情感节点</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-soft bg-card/90 px-4 py-2.5">
              <span className="text-xs font-medium text-secondary">统一导航线性图标（替换单字方块）：</span>
              <div className="flex items-center gap-3 text-accent-strong">
                <NavTodayIcon className="size-5" />
                <NavHabitsIcon className="size-5" />
                <NavRecordsIcon className="size-5" />
                <NavShopIcon className="size-5" />
                <NavSettingsIcon className="size-5" />
              </div>
            </div>
          </DoodleSurface>
        </div>
      </section>
      )}

      <PlaygroundModal
        title="柔和弹窗容器示例（无重阴影、无毛玻璃）"
        isOpen={sampleModalOpen}
        onClose={() => setSampleModalOpen(false)}
      >
        <p className="text-sm leading-relaxed text-secondary">
          使用轻量半透明暖黑遮罩与 `var(--sd-shadow-float)`，ESC 可关闭，关闭按钮保持 44×44px 点击热区。
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setSampleModalOpen(false)}
            className="sd-btn sd-btn-ghost"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => {
              setSampleModalOpen(false)
              onNotify({ title: '已确认操作', subtitle: '弹窗交互正常' })
            }}
            className="sd-btn sd-btn-primary"
          >
            确认
          </button>
        </div>
      </PlaygroundModal>
    </div>
  )
}
