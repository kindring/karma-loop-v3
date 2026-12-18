import { MOCK_TIMELINE_BY_DATE } from '../mockData'
import { TicketCardV2 } from './TicketModalV2'
import {
  V2EmotionalHeroCard,
  V2LivingObject,
  V2MorningVignette,
  V2StatusStamp,
} from './v2Artwork'
import { ART_DIRECTIONS, type ArtDirectionId, type V2ObjectId } from './v2Types'

const OBJECT_ROWS: ReadonlyArray<{ id: V2ObjectId; name: string; scene: string }> = [
  { id: 'reading', name: '晨读与热茶', scene: '书本 · 阅读习惯' },
  { id: 'water', name: '柠檬薄荷水杯', scene: '喝水 · 多次打卡' },
  { id: 'walk', name: '晴天帆布鞋', scene: '散步 · 户外节奏' },
  { id: 'sleep', name: '暖灯与弯月', scene: '早睡 · 夜间收尾' },
]

export function V2AssetShowcase({
  activeDirection,
  onSelectDirection,
  focus = 'all',
}: {
  activeDirection: ArtDirectionId
  onSelectDirection: (dir: ArtDirectionId) => void
  focus?: 'all' | 'stickers' | 'frames-stamps' | 'tickets'
}) {
  const sampleExpense = MOCK_TIMELINE_BY_DATE['2026-12-03']![0]!
  const sampleHabit = MOCK_TIMELINE_BY_DATE['2026-12-03']![2]!

  return (
    <div className="mx-auto max-w-[1180px] space-y-10 pb-14">
      <header className="space-y-2">
        <span className="inline-block rounded-full bg-white px-3 py-1 text-xs font-semibold text-accent-strong shadow-xs">
          V2 美术资产放大对照 · 手绘的是生活物件，而非整个软件界面
        </span>
        <h1 className="text-2xl font-bold tracking-tight text-primary sm:text-3xl">
          三套美术方向独立放大对比（A 清新手账 / B 自然生活 / C 彩铅绘本）
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-secondary">
          三套方案共用完全一致的功能主题色、页面结构与信息层级，差异集中在
          <strong className="font-semibold text-primary">
            原创生活物件画风、笔触与填色媒介、情感边框表达、状态印章和纸质票据细节
          </strong>
          。
        </p>
      </header>

      {/* 1. Zoomed Living-Object Stickers (104×104px) */}
      {(focus === 'all' || focus === 'stickers') && (
        <section className="space-y-4" aria-label="原创生活物件放大对比">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold text-primary">
              1. 原创生活物件贴纸放大对比（104×104px）
            </h2>
            <span className="text-xs text-secondary">
              美术辅助色与五套功能主题分离，在明亮白底上保持自然生命力
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {ART_DIRECTIONS.map((dir) => {
              const selected = activeDirection === dir.id
              return (
                <div
                  key={dir.id}
                  className={`v2-card-bright p-5 ${selected ? 'ring-2 ring-accent-strong' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-primary">
                        {dir.code} · {dir.name}
                      </p>
                      <p className="mt-0.5 text-xs text-secondary">{dir.tagline}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectDirection(dir.id)}
                      className={`sd-btn sd-btn-compact ${selected ? 'sd-btn-primary' : 'sd-btn-soft'}`}
                    >
                      {selected ? '当前方案' : '切到今日看'}
                    </button>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 border-t border-soft/75 pt-4">
                    {OBJECT_ROWS.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-col items-center rounded-2xl bg-[#fbfaf7] px-2 py-4 text-center"
                      >
                        <V2LivingObject
                          object={item.id}
                          direction={dir.id}
                          className="size-24"
                          label={`${dir.name} ${item.name}`}
                        />
                        <span className="mt-2 text-xs font-semibold text-primary">
                          {item.name}
                        </span>
                        <span className="text-[11px] text-muted">{item.scene}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* 2. Emotional Hand-Drawn Borders + Morning Vignettes + Status Stamps Zoomed */}
      {(focus === 'all' || focus === 'frames-stamps') && (
        <section className="space-y-6" aria-label="手绘情感边框与状态印章放大对比">
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold text-primary">
                2. 情感手绘边框与晨光场景放大对比（仅用于情感焦点卡片）
              </h2>
              <span className="text-xs text-secondary">
                告别统一路径扰动矩形：和纸胶带 / 开放枝叶角饰 / 双层干彩铅绘本框
              </span>
            </div>
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              {ART_DIRECTIONS.map((dir) => (
                <V2EmotionalHeroCard
                  key={dir.id}
                  direction={dir.id}
                  className="p-5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[11px] font-bold tracking-wider text-accent uppercase">
                        {dir.code}
                      </span>
                      <h3 className="mt-0.5 text-base font-bold text-primary">{dir.name}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-secondary">
                        {dir.summary}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-center rounded-2xl bg-subtle/35 py-3">
                    <V2MorningVignette direction={dir.id} className="h-24 w-40" />
                  </div>
                </V2EmotionalHeroCard>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold text-primary">
                3. 状态印章放大对比（104×104px）
              </h2>
              <span className="text-xs text-secondary">
                A 模切糖果印章贴 · B 植物花环墨印 · C 彩铅星芒圆章
              </span>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {ART_DIRECTIONS.map((dir) => (
                <div
                  key={dir.id}
                  className="v2-card-bright flex items-center justify-between gap-4 p-5"
                >
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-primary">
                      {dir.code} · {dir.name}
                    </p>
                    <p className="text-xs text-secondary">
                      {dir.id === 'A'
                        ? '锯齿白边贴纸章，清新明快'
                        : dir.id === 'B'
                          ? '手绘叶片花环墨印，自然呼吸'
                          : '彩铅星芒与双环笔触，温暖绘本'}
                    </p>
                  </div>
                  <V2StatusStamp direction={dir.id} className="size-24 shrink-0" />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 3. Upgraded Record Ticket Modal Preview (Paper texture strictly reserved here!) */}
      {(focus === 'all' || focus === 'tickets') && (
        <section className="space-y-4" aria-label="生活票据弹窗放大对比">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold text-primary">
              4. 升级版生活票据弹窗对比（纸纹仅用于真正具有纸张隐喻的票据）
            </h2>
            <span className="text-xs text-secondary">
              保留齿孔/锯齿小票结构，结合各方向贴纸与状态印章提升质感
            </span>
          </div>
          <div className="grid grid-cols-1 justify-items-center gap-6 lg:grid-cols-3">
            {ART_DIRECTIONS.map((dir) => (
              <div key={dir.id} className="flex w-full flex-col items-center gap-3">
                <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-primary shadow-xs">
                  {dir.code} · {dir.name}（消费小票）
                </span>
                <TicketCardV2 entry={sampleExpense} direction={dir.id} />
              </div>
            ))}
          </div>

          <div className="pt-2">
            <p className="mb-3 text-center text-xs font-medium text-secondary">
              习惯打卡票根示例（{ART_DIRECTIONS.find((d) => d.id === activeDirection)?.name}）
            </p>
            <div className="flex justify-center">
              <TicketCardV2 entry={sampleHabit} direction={activeDirection} />
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
