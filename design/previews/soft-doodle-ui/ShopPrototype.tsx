import { useState } from 'react'
import { RecordTicketOrnament } from '../../../src/features/records/components/RecordTicketOrnament'
import { LivingMetaphorIcon, SproutMascot } from './assets'
import { INITIAL_MOCK_WISHES, type MockWish } from './mockData'
import {
  DoodleSurface,
  PlaygroundModal,
  StampBadge,
  type FeedbackNotice,
} from './primitives'
import type { StyleConfig } from './types'

const FLOWER_OPTIONS = [
  { id: 'flower-daisy', name: '白雏菊', cost: 0 },
  { id: 'flower-rose', name: '粉玫瑰', cost: 0 },
  { id: 'flower-tulip', name: '郁金香', cost: 30 },
] as const

const PAPER_OPTIONS = [
  { id: 'paper-kraft', name: '牛皮纸', color: '#d7ba92' },
  { id: 'paper-white', name: '雾白纸', color: '#f1f0e9' },
  { id: 'paper-pink', name: '浅棠粉', color: '#f5dce4' },
] as const

const RIBBON_OPTIONS = [
  { id: 'ribbon-cotton', name: '棉麻带', color: '#b59672' },
  { id: 'ribbon-linen', name: '亚麻棕', color: '#b98d72' },
  { id: 'ribbon-satin', name: '玫粉缎带', color: '#d67a9f' },
] as const

export function ShopPrototype({
  config,
  initialTab = 'wishes',
  onNotify,
}: {
  config: StyleConfig
  initialTab?: 'wishes' | 'flowers' | 'empty'
  onNotify: (notice: Omit<FeedbackNotice, 'id'>) => void
}) {
  const [tab, setTab] = useState<'wishes' | 'flowers' | 'empty'>(initialTab)
  const [karma, setKarma] = useState(215)
  const [wishes, setWishes] = useState<MockWish[]>(INITIAL_MOCK_WISHES)
  const [redeemTarget, setRedeemTarget] = useState<MockWish | null>(null)
  const [flowerSlot, setFlowerSlot] = useState(0)
  const [bouquetFlowers, setBouquetFlowers] = useState<string[]>([
    'flower-daisy',
    'flower-rose',
    'flower-tulip',
  ])
  const [paperId, setPaperId] = useState<string>('paper-kraft')
  const [ribbonId, setRibbonId] = useState<string>('ribbon-cotton')

  const pending = wishes.filter((w) => !w.redeemedAt)
  const tickets = wishes.filter((w) => w.redeemedAt && !w.fulfilledAt)
  const fulfilled = wishes.filter((w) => w.fulfilledAt)

  const confirmRedeem = () => {
    if (!redeemTarget) return
    const target = redeemTarget
    setKarma((v) => Math.max(0, v - target.cost))
    setWishes((list) =>
      list.map((item) =>
        item.id === target.id ? { ...item, redeemedAt: '2026-12-03' } : item,
      ),
    )
    setRedeemTarget(null)
    onNotify({
      title: `愿望已兑换成奖票`,
      subtitle: target.name,
      karmaDelta: `-${target.cost} Karma`,
    })
  }

  const markFulfilled = (wish: MockWish) => {
    setWishes((list) =>
      list.map((item) =>
        item.id === wish.id ? { ...item, fulfilledAt: '2026-12-03' } : item,
      ),
    )
    onNotify({
      title: `心愿已实现`,
      subtitle: `好好享受「${wish.name}」`,
    })
  }

  const activePaper = PAPER_OPTIONS.find((p) => p.id === paperId) ?? PAPER_OPTIONS[0]
  const activeRibbon = RIBBON_OPTIONS.find((r) => r.id === ribbonId) ?? RIBBON_OPTIONS[0]

  return (
    <div className="mx-auto max-w-[1060px] space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="inline-block rounded-full bg-subtle px-2.5 py-0.5 text-[11px] font-medium text-secondary">
            L3 情感资产层 · 示例数据
          </span>
          <h1 className="sd-editorial-heading mt-1.5 text-3xl font-semibold text-primary">
            收获
          </h1>
          <p className="mt-1 text-sm text-secondary">
            把每一天的温和坚持，兑换成真正喜欢的生活片刻。
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNotify({ title: '原型预览：打开新愿望弹窗' })}
          className="sd-btn sd-btn-primary"
        >
          + 许个新愿望
        </button>
      </div>

      {/* Hero Karma Banner reusing bouquet.svg */}
      <section className="relative overflow-hidden rounded-[var(--sd-radius-card)] bg-accent-strong px-5 py-6 text-white sm:px-8 sm:py-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-20 bottom-0 size-44 rounded-t-full bg-white/8"
        />
        <div className="relative z-10 max-w-[65%]">
          <p className="text-sm text-white/85">可用 Karma</p>
          <p className="mt-1 text-4xl font-semibold tabular-nums sm:text-5xl">{karma}</p>
          <p className="mt-3 text-xs text-white/80">
            复用既有手绘花束资产 <code className="rounded bg-white/15 px-1.5 py-0.5">bouquet.svg</code> · 随五套主题切换底色
          </p>
        </div>
        <img
          src="/karma-assets/bouquet.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute right-2 bottom-0 h-32 w-36 object-contain sm:right-8 sm:h-44 sm:w-52"
        />
      </section>

      {/* Tabs */}
      <div role="tablist" aria-label="收获原型标签页" className="flex gap-6 border-b border-soft">
        {(
          [
            ['wishes', '愿望与奖票'],
            ['flowers', '插花工坊'],
            ['empty', '空状态预览'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`min-h-11 border-b-2 px-1 text-sm font-semibold transition-colors ${
              tab === id
                ? 'border-accent-strong text-accent-strong'
                : 'border-transparent text-secondary hover:text-primary'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'wishes' && (
        <div className="space-y-7">
          {/* Pending Wishes */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {pending.map((wish, idx) => {
              const enough = karma >= wish.cost
              const ratio = Math.min(100, Math.round((karma / wish.cost) * 100))
              return (
                <DoodleSurface
                  key={wish.id}
                  as="article"
                  stroke={config.stroke}
                  paper={config.paper}
                  seed={(idx % 3) as 0 | 1 | 2}
                  className="p-4 sm:p-5"
                >
                  <div className="grid grid-cols-[68px_minmax(0,1fr)] gap-3.5 sm:grid-cols-[76px_minmax(0,1fr)]">
                    <div className="grid size-[68px] shrink-0 place-items-center rounded-2xl bg-subtle/75 text-accent-strong sm:size-[76px]">
                      {config.icon === 'line' ? (
                        <svg
                          aria-hidden="true"
                          className="size-12 fill-none stroke-current stroke-[2.2] [stroke-linecap:round] [stroke-linejoin:round]"
                        >
                          <use href={`/karma-assets/wish-icons.svg#${wish.iconKey}`} />
                        </svg>
                      ) : (
                        <LivingMetaphorIcon
                          metaphor={wish.metaphor}
                          mode={config.icon}
                          className="size-14 text-primary"
                        />
                      )}
                    </div>

                    <div className="flex min-w-0 flex-col">
                      <h2 className="break-words text-base font-semibold leading-snug text-primary">
                        {wish.name}
                      </h2>
                      <p className="mt-1 text-sm font-medium text-accent-strong tabular-nums">
                        {wish.cost} Karma
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed text-secondary">
                        {wish.note}
                      </p>

                      <div className="mt-auto pt-4">
                        {enough ? (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-positive">已攒够，可以兑换</span>
                            <button
                              type="button"
                              onClick={() => setRedeemTarget(wish)}
                              className="sd-btn sd-btn-primary sd-btn-compact px-4"
                            >
                              兑换愿望
                            </button>
                          </div>
                        ) : (
                          <div>
                            <div
                              role="progressbar"
                              aria-label={`${wish.name}进度`}
                              aria-valuemin={0}
                              aria-valuemax={wish.cost}
                              aria-valuenow={karma}
                              className="h-2 overflow-hidden rounded-full bg-accent-soft"
                            >
                              <div
                                className="h-full rounded-full bg-accent transition-all"
                                style={{ width: `${ratio}%` }}
                              />
                            </div>
                            <p className="mt-1.5 text-right text-xs text-secondary tabular-nums">
                              已积累 {ratio}% · 还差 {wish.cost - karma} Karma
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </DoodleSurface>
              )
            })}
          </div>

          {/* Redeemed Tickets (Perforated L2/L3 Ticket style) */}
          {tickets.length > 0 && (
            <section aria-label="待实现奖票" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-primary">
                  待实现奖票 <span className="text-sm font-normal text-secondary">· {tickets.length}</span>
                </h2>
                <span className="text-xs text-secondary">手绘虚线撕边 · 兑现后加盖印章</span>
              </div>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {tickets.map((wish) => (
                  <DoodleSurface
                    key={wish.id}
                    as="article"
                    stroke={config.stroke === 'standard' ? 'standard' : config.stroke}
                    paper="grain"
                    dashed
                    accentStroke
                    className="sd-ticket-card"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 -left-2 z-10 size-4 -translate-y-1/2 rounded-full border-r border-soft bg-page"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 -right-2 z-10 size-4 -translate-y-1/2 rounded-full border-l border-soft bg-page"
                    />
                    <div className="p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span className="inline-block rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent-strong">
                          已兑换 · 待实现
                        </span>
                        <h3 className="mt-2 break-words text-base font-semibold text-primary">
                          {wish.name}
                        </h3>
                        <p className="mt-1 text-xs text-secondary">{wish.note}</p>
                      </div>
                      <StampBadge kind="rectangle-postmark" className="size-16 shrink-0 opacity-85" />
                    </div>
                    <RecordTicketOrnament kind="dashed" className="my-3 opacity-60" />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-secondary tabular-nums">
                        {wish.cost} Karma · 兑换于 {wish.redeemedAt}
                      </span>
                      <button
                        type="button"
                        onClick={() => markFulfilled(wish)}
                        className="sd-btn sd-btn-primary sd-btn-compact px-4"
                      >
                        标记已实现
                      </button>
                    </div>
                    </div>
                  </DoodleSurface>
                ))}
              </div>
            </section>
          )}

          {/* Fulfilled Archive */}
          <section className="border-t border-soft pt-4">
            <h2 className="text-sm font-semibold text-secondary">
              已实现 · {fulfilled.length}
            </h2>
            <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {fulfilled.map((wish) => (
                <div
                  key={wish.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-soft bg-card/85 px-4 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-primary">{wish.name}</p>
                    <p className="mt-0.5 text-xs text-secondary">
                      实现于 {wish.fulfilledAt} · {wish.cost} Karma
                    </p>
                  </div>
                  <StampBadge kind="round-complete" className="size-11 shrink-0" />
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'flowers' && (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <DoodleSurface
            stroke={config.stroke}
            paper="grain"
            seed={1}
            className="p-6 text-center"
          >
            <h2 className="sd-editorial-heading text-xl font-semibold text-primary">
              我的小花束
            </h2>
            <p className="mt-1 text-xs text-secondary">
              复用 <code className="rounded bg-subtle px-1 py-0.5 font-mono text-[11px]">flowers.svg</code> 花材，自由试搭花束与纸材
            </p>
            <div className="relative mx-auto mt-4 h-64 w-64 max-w-full">
              <div
                className="absolute inset-x-6 top-16 h-44 rounded-b-3xl"
                style={{
                  background: activePaper.color,
                  clipPath: 'polygon(8% 0, 92% 0, 78% 100%, 24% 100%)',
                }}
              />
              {bouquetFlowers.map((flowerId, idx) => (
                <svg
                  key={`${flowerId}-${idx}`}
                  viewBox="0 0 80 100"
                  aria-hidden="true"
                  className="absolute z-10 h-28 w-20"
                  style={{
                    left: `${idx * 25 + 10}%`,
                    top: `${idx === 1 ? 6 : 18}%`,
                    transform: `rotate(${(idx - 1) * 16}deg)`,
                  }}
                >
                  <use href={`/karma-assets/flowers.svg#${flowerId}`} />
                </svg>
              ))}
              <div
                className="absolute top-[168px] left-[98px] z-20 h-5 w-14 -rotate-6 rounded-full"
                style={{ background: activeRibbon.color }}
              />
            </div>
            <p className="text-xs text-secondary">
              {bouquetFlowers
                .map((id) => FLOWER_OPTIONS.find((f) => f.id === id)?.name)
                .join(' · ')}{' '}
              / {activePaper.name} / {activeRibbon.name}
            </p>
          </DoodleSurface>

          <DoodleSurface stroke="standard" paper="clean" className="space-y-5 p-5">
            <div>
              <h3 className="text-sm font-semibold text-primary">选择要替换的花位</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {[0, 1, 2].map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    aria-pressed={flowerSlot === slot}
                    onClick={() => setFlowerSlot(slot)}
                    className={`min-h-11 rounded-xl px-4 text-sm font-medium ${
                      flowerSlot === slot
                        ? 'bg-accent-soft text-accent-strong'
                        : 'bg-subtle text-secondary hover:text-primary'
                    }`}
                  >
                    第 {slot + 1} 支
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-primary">花材</h3>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {FLOWER_OPTIONS.map((flower) => {
                  const active = bouquetFlowers[flowerSlot] === flower.id
                  return (
                    <button
                      key={flower.id}
                      type="button"
                      onClick={() =>
                        setBouquetFlowers((prev) =>
                          prev.map((id, i) => (i === flowerSlot ? flower.id : id)),
                        )
                      }
                      className={`flex min-h-12 items-center gap-2.5 rounded-xl border px-3 text-sm font-medium ${
                        active
                          ? 'border-accent-strong bg-accent-soft text-accent-strong'
                          : 'border-soft bg-page text-primary hover:bg-subtle'
                      }`}
                    >
                      <svg viewBox="0 0 80 100" aria-hidden="true" className="size-7 shrink-0">
                        <use href={`/karma-assets/flowers.svg#${flower.id}`} />
                      </svg>
                      <span>{flower.name}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <h3 className="text-sm font-semibold text-primary">包装纸</h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {PAPER_OPTIONS.map((paper) => (
                    <button
                      key={paper.id}
                      type="button"
                      onClick={() => setPaperId(paper.id)}
                      className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 text-xs font-medium ${
                        paperId === paper.id
                          ? 'border-accent-strong bg-accent-soft text-accent-strong'
                          : 'border-soft bg-card text-secondary'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="size-4 rounded-full border border-black/10"
                        style={{ backgroundColor: paper.color }}
                      />
                      {paper.name}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-primary">丝带</h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {RIBBON_OPTIONS.map((ribbon) => (
                    <button
                      key={ribbon.id}
                      type="button"
                      onClick={() => setRibbonId(ribbon.id)}
                      className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 text-xs font-medium ${
                        ribbonId === ribbon.id
                          ? 'border-accent-strong bg-accent-soft text-accent-strong'
                          : 'border-soft bg-card text-secondary'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="size-4 rounded-full border border-black/10"
                        style={{ backgroundColor: ribbon.color }}
                      />
                      {ribbon.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </DoodleSurface>
        </div>
      )}

      {tab === 'empty' && (
        <DoodleSurface
          stroke={config.stroke}
          paper={config.paper}
          seed={2}
          className="flex flex-col items-center px-6 py-12 text-center"
        >
          <div className="flex items-end gap-4">
            <img
              src="/karma-assets/empty-wishes.svg"
              alt=""
              aria-hidden="true"
              className="h-24 w-28 object-contain"
            />
            <SproutMascot mood="calm" className="size-16 text-accent-strong" />
          </div>
          <h2 className="sd-editorial-heading mt-4 text-xl font-semibold text-primary">
            还没有写下想实现的愿望
          </h2>
          <p className="mt-1.5 max-w-sm text-sm text-secondary">
            可以是一件微小但让你心情变好的事：一杯热饮、一本想读的书，或一个放空的下午。
          </p>
          <button
            type="button"
            onClick={() => setTab('wishes')}
            className="sd-btn sd-btn-primary mt-5"
          >
            写下第一个愿望
          </button>
        </DoodleSurface>
      )}

      <PlaygroundModal
        title="兑换愿望（确认）"
        isOpen={Boolean(redeemTarget)}
        onClose={() => setRedeemTarget(null)}
      >
        {redeemTarget && (
          <div className="space-y-4">
            <p className="text-base font-semibold text-primary">{redeemTarget.name}</p>
            <p className="text-sm text-secondary">
              将消耗 <strong className="text-primary">{redeemTarget.cost} Karma</strong>，兑换后余额{' '}
              <strong className="text-accent-strong">{karma - redeemTarget.cost} Karma</strong>。
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRedeemTarget(null)}
                className="sd-btn sd-btn-ghost"
              >
                再想想
              </button>
              <button
                type="button"
                onClick={confirmRedeem}
                className="sd-btn sd-btn-primary"
              >
                确认兑换
              </button>
            </div>
          </div>
        )}
      </PlaygroundModal>
    </div>
  )
}
