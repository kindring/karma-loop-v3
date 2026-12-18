import {
  CPencilMorningScene,
  CPencilObject,
  CPencilStamp,
} from './cPencilArtwork'
import {
  PENCIL_ASSETS,
  PENCIL_VARIANTS,
  type PencilAssetId,
  type PencilStrokeVariant,
} from './v2Types'

const SCALES: ReadonlyArray<{ px: number; usage: string }> = [
  { px: 24, usage: '行内微图标 / 标签' },
  { px: 32, usage: '紧凑列表 / 票据头' },
  { px: 48, usage: '习惯行主物件' },
  { px: 104, usage: '细节放大检验' },
]

export function CPencilLabView({
  activeVariant,
  onSelectVariant,
  slice = 'all',
}: {
  activeVariant: PencilStrokeVariant
  onSelectVariant: (variant: PencilStrokeVariant) => void
  slice?: 'all' | 'part1' | 'part2' | 'part3'
}) {
  const visibleAssets =
    slice === 'part1'
      ? PENCIL_ASSETS.slice(0, 3)
      : slice === 'part2'
        ? PENCIL_ASSETS.slice(3, 6)
        : slice === 'part3'
          ? []
          : PENCIL_ASSETS

  const showStampAndScene = slice === 'all' || slice === 'part3'

  return (
    <div className="mx-auto max-w-[1200px] space-y-8 pb-14">
      <header className="space-y-2">
        <span className="inline-block rounded-full bg-white px-3 py-1 text-xs font-semibold text-accent-strong shadow-xs">
          C2 柔边彩铅专项实验 · 完全相同造型与填色，仅对比描边策略
        </span>
        <h1 className="text-2xl font-bold tracking-tight text-primary sm:text-3xl">
          C1 / C2 / C3 多尺寸实际表现对照（24px · 32px · 48px · 104px）
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-secondary">
          不使用全局降透明或模糊滤镜；通过同色系深彩铅描边、轻细内部线、非关键边轻断开与轻微溢色，让物件呈现真实彩铅绘本的温和呼吸感，同时检验小尺寸可读性。
        </p>

        {/* Variant summary cards */}
        <div className="grid grid-cols-1 gap-3 pt-2 md:grid-cols-3">
          {PENCIL_VARIANTS.map((v) => {
            const active = activeVariant === v.id
            return (
              <button
                key={v.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectVariant(v.id)}
                className={`v2-card-bright p-4 text-left transition-all ${
                  active ? 'ring-2 ring-accent-strong' : 'hover:border-accent/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-primary">
                    {v.code} · {v.name}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      active
                        ? 'bg-accent-strong text-white'
                        : 'bg-subtle text-secondary'
                    }`}
                  >
                    {active ? '融合页已选用' : '应用到融合页'}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-secondary">{v.summary}</p>
              </button>
            )
          })}
        </div>
      </header>

      {/* Multi-scale asset comparison rows */}
      <section className="space-y-4" aria-label="七项重点资产多尺寸对照">
        {visibleAssets.map((asset) => (
          <div key={asset.id} className="v2-card-bright overflow-hidden p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-soft/75 pb-2.5">
              <div className="flex items-baseline gap-2">
                <h2 className="text-base font-bold text-primary">{asset.name}</h2>
                <span className="text-xs text-secondary">{asset.metaphor}</span>
              </div>
              <span className="text-[11px] text-muted">
                从左到右：24px → 32px → 48px → 104px 实际像素尺寸
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
              {PENCIL_VARIANTS.map((v) => {
                const highlight = v.id === 'C2'
                return (
                  <div
                    key={v.id}
                    className={`rounded-2xl border p-3.5 ${
                      highlight
                        ? 'border-accent/40 bg-[#fffefb]'
                        : 'border-soft/75 bg-[#fbfaf7]'
                    }`}
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-xs font-bold text-primary">
                        {v.code} · {v.name}
                      </span>
                      {highlight && (
                        <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent-strong">
                          推荐方向
                        </span>
                      )}
                    </div>
                    <div className="flex items-end justify-between gap-2 rounded-xl bg-white px-3 py-3">
                      {SCALES.map((s) => (
                        <div key={s.px} className="flex flex-col items-center gap-1.5">
                          <div
                            className="grid place-items-center"
                            style={{ minHeight: 104 }}
                          >
                            <CPencilObject
                              asset={asset.id as PencilAssetId}
                              variant={v.id}
                              size={s.px}
                              label={`${v.code} ${asset.name} ${s.px}px`}
                            />
                          </div>
                          <span className="font-mono text-[10px] text-muted">{s.px}px</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        ))}

        {/* Priority Asset #7: Status Stamp across 24 / 32 / 48 / 104px */}
        {showStampAndScene && (
          <div className="v2-card-bright overflow-hidden p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-soft/75 pb-2.5">
              <div className="flex items-baseline gap-2">
                <h2 className="text-base font-bold text-primary">状态印章</h2>
                <span className="text-xs text-secondary">习惯已完成 / 票据盖章反馈</span>
              </div>
              <span className="text-[11px] text-muted">
                从左到右：24px → 32px → 48px → 104px 实际像素尺寸
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
              {PENCIL_VARIANTS.map((v) => {
                const highlight = v.id === 'C2'
                return (
                  <div
                    key={v.id}
                    className={`rounded-2xl border p-3.5 ${
                      highlight
                        ? 'border-accent/40 bg-[#fffefb]'
                        : 'border-soft/75 bg-[#fbfaf7]'
                    }`}
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-xs font-bold text-primary">
                        {v.code} · {v.name}
                      </span>
                      {highlight && (
                        <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent-strong">
                          推荐方向
                        </span>
                      )}
                    </div>
                    <div className="flex items-end justify-between gap-2 rounded-xl bg-white px-3 py-3">
                      {SCALES.map((s) => (
                        <div key={s.px} className="flex flex-col items-center gap-1.5">
                          <div className="grid place-items-center" style={{ minHeight: 104 }}>
                            <CPencilStamp variant={v.id} size={s.px} />
                          </div>
                          <span className="font-mono text-[10px] text-muted">{s.px}px</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Morning Scene (B's natural windowsill rendered in C1 / C2 / C3) */}
        {showStampAndScene && (
          <div className="v2-card-bright p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-soft/75 pb-2.5">
              <div>
                <h2 className="text-base font-bold text-primary">
                  自然生活晨光窗台场景（B 场景隐喻 × C1/C2/C3 笔触）
                </h2>
                <p className="mt-0.5 text-xs text-secondary">
                  用于 A+B+C2 融合今日页的顶部情感问候区
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {PENCIL_VARIANTS.map((v) => (
                <div
                  key={v.id}
                  className={`flex flex-col items-center rounded-2xl border p-4 ${
                    v.id === 'C2'
                      ? 'border-accent/40 bg-[#fffefb]'
                      : 'border-soft/75 bg-[#fbfaf7]'
                  }`}
                >
                  <span className="mb-2 text-xs font-bold text-primary">
                    {v.code} · {v.name}
                  </span>
                  <div className="flex w-full justify-center rounded-xl bg-white py-3">
                    <CPencilMorningScene variant={v.id} className="h-24 w-40" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
