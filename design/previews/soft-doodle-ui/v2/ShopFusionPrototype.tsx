import { useState } from 'react'
import { RecordTicketOrnament } from '../../../../src/features/records/components/RecordTicketOrnament'
import { INITIAL_MOCK_WISHES, type MockWish } from '../mockData'
import { PlaygroundModal } from '../primitives'
import {
  C2EmptyGardenScene,
  C2HarvestCornerScene,
  C2LifeObject,
  C2PostmarkStamp,
  C2StudioFlower,
  type C2WishArtId,
} from './c2ExtendedArtwork'
import { CPencilStamp } from './cPencilArtwork'
import { FusionShell, type FusionPageId } from './FusionShell'

const WISH_ART_MAP: Record<string, C2WishArtId> = {
  'w-1': 'coffee',
  'w-2': 'botanical-book',
  'w-3': 'valley-camp',
  'w-4': 'gift-parcel',
  'w-5': 'daisy-bouquet',
}

const STUDIO_FLOWERS = [
  { id: 'flower-daisy', name: '白雏菊', note: '清晨微风' },
  { id: 'flower-rose', name: '粉玫瑰', note: '柔暖花瓣' },
  { id: 'flower-tulip', name: '郁金香', note: '春日日光' },
] as const

const PAPER_OPTIONS = [
  { id: 'paper-kraft', name: '原木牛皮纸', fill: '#edd0a4', stroke: '#b58457' },
  { id: 'paper-white', name: '柔雾棉纸', fill: '#f7f4ec', stroke: '#c5b8a5' },
  { id: 'paper-pink', name: '浅杏桃粉', fill: '#fae2e5', stroke: '#d699a3' },
] as const

const RIBBON_OPTIONS = [
  { id: 'ribbon-coral', name: '暖陶土带', color: '#f29276' },
  { id: 'ribbon-sage', name: '灰松绿带', color: '#7eb478' },
  { id: 'ribbon-linen', name: '亚麻褐带', color: '#b98f6d' },
] as const

/**
 * L3 Harvest / Shop Prototype in confirmed A + B + C2「柔边彩铅」direction:
 * - Luminous theme-adaptive sunlit hero banner with C2 wrapped wildflower bouquet
 * - Clean pure-white wish cards with 64px C2 living objects
 * - Authentic warm cotton-paper perforated tickets with C2 postmark stamps
 * - Unified C2 flower studio & C2 empty garden illustration
 */
export function ShopFusionPrototype({
  initialTab = 'wishes',
  onNavigate,
}: {
  initialTab?: 'wishes' | 'flowers' | 'empty'
  onNavigate?: (page: FusionPageId) => void
}) {
  const [tab, setTab] = useState<'wishes' | 'flowers' | 'empty'>(initialTab)
  const [karma, setKarma] = useState(215)
  const [wishes, setWishes] = useState<MockWish[]>(INITIAL_MOCK_WISHES)
  const [redeemTarget, setRedeemTarget] = useState<MockWish | null>(null)
  const [newWishOpen, setNewWishOpen] = useState(false)
  const [newWishName, setNewWishName] = useState('')
  const [newWishCost, setNewWishCost] = useState('80')
  const [newWishNote, setNewWishNote] = useState('')

  const [flowerSlot, setFlowerSlot] = useState(0)
  const [bouquetFlowers, setBouquetFlowers] = useState<
    Array<'flower-daisy' | 'flower-rose' | 'flower-tulip'>
  >(['flower-daisy', 'flower-rose', 'flower-tulip'])
  const [paperId, setPaperId] = useState<string>('paper-kraft')
  const [ribbonId, setRibbonId] = useState<string>('ribbon-coral')

  const [toast, setToast] = useState<{
    title: string
    subtitle: string
    stamp: string
    karmaDelta?: string
  } | null>(null)

  const pending = wishes.filter((w) => !w.redeemedAt)
  const tickets = wishes.filter((w) => w.redeemedAt && !w.fulfilledAt)
  const fulfilled = wishes.filter((w) => w.fulfilledAt)

  const activePaper = PAPER_OPTIONS.find((p) => p.id === paperId) ?? PAPER_OPTIONS[0]
  const activeRibbon = RIBBON_OPTIONS.find((r) => r.id === ribbonId) ?? RIBBON_OPTIONS[0]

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
    setToast({
      title: '愿望已兑换成奖票',
      subtitle: target.name,
      stamp: '已出票',
      karmaDelta: `-${target.cost} Karma`,
    })
  }

  const markFulfilled = (wish: MockWish) => {
    setWishes((list) =>
      list.map((item) =>
        item.id === wish.id ? { ...item, fulfilledAt: '2026-12-03' } : item,
      ),
    )
    setToast({
      title: '心愿已实现',
      subtitle: `好好享受「${wish.name}」`,
      stamp: '已实现',
    })
  }

  return (
    <FusionShell
      activePage="shop"
      onNavigate={onNavigate}
      sidebarNote="L3 收获情感层：阳光花束、柔边彩铅愿望物件与棉纸奖票，把日常坚持兑换成温和喜悦。"
    >
      <div className="mx-auto max-w-[960px] space-y-6 text-primary">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="inline-block rounded-full bg-subtle px-2.5 py-0.5 text-[11px] font-medium text-secondary">
              L3 情感资产层 · 柔边彩铅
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
            onClick={() => setNewWishOpen(true)}
            className="sd-btn sd-btn-primary"
          >
            + 许个新愿望
          </button>
        </div>

        {/* Bright Theme-Adaptive Sunlit Hero Banner with C2 Bouquet Scene */}
        <section
          aria-label="可用 Karma 概览"
          className="v2-harvest-hero overflow-hidden px-5 py-5 sm:px-8 sm:py-6"
        >
          <div className="relative z-[1] flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="max-w-md">
              <p className="text-xs font-semibold tracking-[0.16em] text-accent uppercase">
                AVAILABLE KARMA
              </p>
              <div className="mt-1.5 flex items-baseline gap-3">
                <strong className="text-5xl font-bold leading-none text-accent-strong tabular-nums sm:text-[56px]">
                  {karma}
                </strong>
                <span className="rounded-full bg-white/85 px-3 py-1 text-xs font-semibold text-accent-strong">
                  可立即兑换 {pending.filter((w) => karma >= w.cost).length} 个愿望
                </span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-secondary">
                底色随五套主题柔光切换，前景花束保持明朗自然的 C2 柔边彩铅质感。
              </p>
              <div className="mt-3 flex flex-wrap gap-2 text-xs text-secondary">
                <span className="rounded-full bg-white/80 px-2.5 py-1">
                  愿望清单 <strong className="text-primary tabular-nums">{pending.length}</strong>
                </span>
                <span className="rounded-full bg-white/80 px-2.5 py-1">
                  待实现奖票 <strong className="text-primary tabular-nums">{tickets.length}</strong>
                </span>
                <span className="rounded-full bg-white/80 px-2.5 py-1">
                  已实现 <strong className="text-primary tabular-nums">{fulfilled.length}</strong>
                </span>
              </div>
            </div>

            <C2HarvestCornerScene className="h-36 w-44 shrink-0 self-end sm:h-44 sm:w-56 sm:self-center" />
          </div>
        </section>

        {/* Clean Tabs */}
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

        {/* TAB 1: Wishes + Cotton-Paper Tickets + Fulfilled Archive */}
        {tab === 'wishes' && (
          <div className="space-y-7">
            {/* Pending Wishes on Clean White Cards */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {pending.map((wish) => {
                const enough = karma >= wish.cost
                const ratio = Math.min(100, Math.round((karma / wish.cost) * 100))
                const artId: C2WishArtId = WISH_ART_MAP[wish.id] ?? 'gift-parcel'
                return (
                  <article key={wish.id} className="v2-card-bright p-4 sm:p-5">
                    <div className="grid grid-cols-[68px_minmax(0,1fr)] gap-3.5 sm:grid-cols-[74px_minmax(0,1fr)]">
                      <div className="grid size-[68px] shrink-0 place-items-center sm:size-[74px]">
                        <C2LifeObject asset={artId} size={68} />
                      </div>

                      <div className="flex min-w-0 flex-col">
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="break-words text-base font-semibold leading-snug text-primary">
                            {wish.name}
                          </h2>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-accent-strong tabular-nums">
                          {wish.cost} Karma
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-secondary">
                          {wish.note}
                        </p>

                        <div className="mt-auto pt-4">
                          {enough ? (
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className="rounded-full px-2.5 py-0.5 text-xs font-semibold text-positive"
                                style={{ backgroundColor: 'var(--sd-tone-positive-bg)' }}
                              >
                                已攒够，可兑换
                              </span>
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
                                className="h-2 overflow-hidden rounded-full bg-subtle"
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
                  </article>
                )
              })}
            </div>

            {/* True Paper Metaphor: Perforated Redeemed Wish Tickets */}
            {tickets.length > 0 && (
              <section aria-label="待实现奖票" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-primary">
                    待实现奖票 <span className="text-sm font-normal text-secondary">· {tickets.length}</span>
                  </h2>
                  <span className="text-xs text-secondary">
                    真实纸质奖票隐喻 · 兑现后加盖柔边印章
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {tickets.map((wish) => (
                    <article
                      key={wish.id}
                      className="v2-ticket-paper relative overflow-visible rounded-[20px] border border-[#e6dccb] p-5"
                      style={{ boxShadow: 'var(--v2-shadow-calm)' }}
                    >
                      {/* Left & Right ticket punch notches */}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 -left-2.5 z-10 size-5 -translate-y-1/2 rounded-full border-r border-[#e6dccb] bg-page"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 -right-2.5 z-10 size-5 -translate-y-1/2 rounded-full border-l border-[#e6dccb] bg-page"
                      />

                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <C2LifeObject
                            asset={WISH_ART_MAP[wish.id] ?? 'gift-parcel'}
                            size={48}
                            className="shrink-0"
                          />
                          <div className="min-w-0">
                            <span className="inline-block rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent-strong">
                              已兑换 · 待实现
                            </span>
                            <h3 className="mt-1.5 break-words text-base font-semibold text-primary">
                              {wish.name}
                            </h3>
                            <p className="mt-1 text-xs leading-relaxed text-secondary">
                              {wish.note}
                            </p>
                          </div>
                        </div>
                        <C2PostmarkStamp className="h-12 w-24 shrink-0" />
                      </div>

                      <RecordTicketOrnament kind="dashed" className="my-3.5 opacity-55" />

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
                    </article>
                  ))}
                </div>
              </section>
            )}

            {/* Fulfilled Archive */}
            <section className="space-y-3 border-t border-soft pt-5">
              <h2 className="text-sm font-semibold text-secondary">
                已实现的心愿 · {fulfilled.length}
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {fulfilled.map((wish) => (
                  <div
                    key={wish.id}
                    className="v2-card-quiet flex items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <C2LifeObject
                        asset={WISH_ART_MAP[wish.id] ?? 'daisy-bouquet'}
                        size={42}
                        className="shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-medium text-primary">{wish.name}</p>
                        <p className="mt-0.5 text-xs text-secondary tabular-nums">
                          实现于 {wish.fulfilledAt} · {wish.cost} Karma
                        </p>
                      </div>
                    </div>
                    <CPencilStamp variant="C2" text="已实现" size={48} className="shrink-0" />
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: C2 Unified Flower Studio */}
        {tab === 'flowers' && (
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
            <div className="v2-ticket-paper rounded-[22px] border border-[#e6dccb] p-6 text-center">
              <h2 className="sd-editorial-heading text-xl font-semibold text-primary">
                我的小花束
              </h2>
              <p className="mt-1 text-xs text-secondary">
                柔边彩铅花材自由试搭 · 与收获页主花束保持同一笔触语言
              </p>

              <div className="relative mx-auto mt-5 h-64 w-64 max-w-full">
                {/* Back Paper Cone */}
                <svg
                  viewBox="0 0 240 240"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 size-full"
                >
                  <g filter="url(#cp-fill-tooth)">
                    <path
                      d="M52 104l68 118 68-118-24-18H76l-24 18Z"
                      fill={activePaper.fill}
                    />
                    <path
                      d="M52 104l68 118 68-118-24-18H76l-24 18Z"
                      fill="url(#cp-hatch-light)"
                    />
                  </g>
                </svg>

                {/* Three Interactive C2 Flowers tucked naturally inside the cone */}
                {bouquetFlowers.map((flowerId, idx) => {
                  const slotPos = [
                    { left: '19%', top: '14%', rot: -15 },
                    { left: '34%', top: '6%', rot: 0 },
                    { left: '49%', top: '14%', rot: 15 },
                  ][idx] ?? { left: '34%', top: '6%', rot: 0 }
                  return (
                    <div
                      key={`${flowerId}-${idx}`}
                      className="pointer-events-none absolute z-10"
                      style={{
                        left: slotPos.left,
                        top: slotPos.top,
                        transform: `rotate(${slotPos.rot}deg)`,
                      }}
                    >
                      <C2StudioFlower flowerId={flowerId} className="h-32 w-24" />
                    </div>
                  )
                })}

                {/* Front Folded Paper + Ribbon Tie */}
                <svg
                  viewBox="0 0 240 240"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-20 size-full"
                >
                  <g filter="url(#cp-fill-tooth)">
                    <path
                      d="M64 114l56 108 56-108-56 22-56-22Z"
                      fill={activePaper.fill}
                      opacity="0.96"
                    />
                    <path
                      d="M64 114l56 108 56-108-56 22-56-22Z"
                      fill="url(#cp-hatch-light)"
                    />
                  </g>
                  <g fill="none" strokeLinecap="round" strokeLinejoin="round" filter="url(#cp-grain-soft)">
                    <path d="M64 114l56 108 56-108" stroke={activePaper.stroke} strokeWidth="1.45" />
                    <path d="M68 116l52 20 52-20" stroke={activePaper.stroke} strokeWidth="1.0" opacity="0.7" />
                  </g>
                  <g filter="url(#cp-fill-tooth)">
                    <rect x="97" y="156" width="46" height="9" rx="4.5" fill={activeRibbon.color} />
                    <path
                      d="M119 161c-15-9-25-4-22 5 3 8 14 5 22-5ZM121 161c15-9 25-4 22 5-3 8-14 5-22-5Z"
                      fill={activeRibbon.color}
                    />
                    <path
                      d="M118 164l-9 20M122 164l10 19"
                      stroke={activeRibbon.color}
                      strokeWidth="4.5"
                      strokeLinecap="round"
                    />
                  </g>
                  <g fill="none" stroke="#8a5a42" strokeWidth="1.05" strokeLinecap="round" strokeLinejoin="round" opacity="0.55" filter="url(#cp-grain-soft)">
                    <path d="M119 161c-14-8-23-3.5-20.5 4.5 2.5 7 12.5 4.5 20.5-4.5ZM121 161c14-8 23-3.5 20.5 4.5-2.5 7-12.5 4.5-20.5-4.5Z" />
                  </g>
                </svg>
              </div>

              <p className="mt-2 text-xs text-secondary">
                {bouquetFlowers
                  .map((id) => STUDIO_FLOWERS.find((f) => f.id === id)?.name)
                  .join(' · ')}{' '}
                / {activePaper.name} / {activeRibbon.name}
              </p>
            </div>

            <div className="v2-card-bright space-y-5 p-5 sm:p-6">
              <div>
                <h3 className="text-sm font-semibold text-primary">选择要替换的花位</h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {[0, 1, 2].map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      aria-pressed={flowerSlot === slot}
                      onClick={() => setFlowerSlot(slot)}
                      className={`min-h-11 rounded-xl px-4 text-sm font-medium transition-colors ${
                        flowerSlot === slot
                          ? 'bg-accent-soft text-accent-strong ring-1 ring-accent-strong/30'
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
                  {STUDIO_FLOWERS.map((flower) => {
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
                        className={`flex min-h-14 items-center gap-2.5 rounded-xl border px-3 text-left text-sm font-medium transition-colors ${
                          active
                            ? 'border-accent-strong bg-accent-soft text-accent-strong'
                            : 'border-soft bg-white text-primary hover:bg-subtle/60'
                        }`}
                      >
                        <C2StudioFlower flowerId={flower.id} className="h-10 w-8 shrink-0" />
                        <span>
                          <span className="block">{flower.name}</span>
                          <span className="block text-[11px] font-normal text-secondary">
                            {flower.note}
                          </span>
                        </span>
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
                        className={`flex min-h-10 items-center gap-2 rounded-xl border px-3 text-xs font-medium ${
                          paperId === paper.id
                            ? 'border-accent-strong bg-accent-soft text-accent-strong'
                            : 'border-soft bg-white text-secondary'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="size-4 rounded-full border border-black/10"
                          style={{ backgroundColor: paper.fill }}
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
                        className={`flex min-h-10 items-center gap-2 rounded-xl border px-3 text-xs font-medium ${
                          ribbonId === ribbon.id
                            ? 'border-accent-strong bg-accent-soft text-accent-strong'
                            : 'border-soft bg-white text-secondary'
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
            </div>
          </div>
        )}

        {/* TAB 3: Clean Bright Empty Garden State */}
        {tab === 'empty' && (
          <div className="v2-card-bright flex flex-col items-center px-6 py-12 text-center">
            <C2EmptyGardenScene className="h-32 w-48" />
            <h2 className="sd-editorial-heading mt-4 text-xl font-semibold text-primary">
              还没有写下想实现的愿望
            </h2>
            <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-secondary">
              可以是一件微小但让你心情变好的事：一杯热饮、一本想读的书，或一个安静放空的下午。
            </p>
            <button
              type="button"
              onClick={() => setTab('wishes')}
              className="sd-btn sd-btn-primary mt-5"
            >
              写下第一个愿望
            </button>
          </div>
        )}
      </div>

      {/* Redeem Confirmation Modal */}
      <PlaygroundModal
        title="兑换愿望（确认）"
        isOpen={Boolean(redeemTarget)}
        onClose={() => setRedeemTarget(null)}
      >
        {redeemTarget && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <C2LifeObject
                asset={WISH_ART_MAP[redeemTarget.id] ?? 'gift-parcel'}
                size={52}
                className="shrink-0"
              />
              <div>
                <p className="text-base font-semibold text-primary">{redeemTarget.name}</p>
                <p className="mt-0.5 text-xs text-secondary">{redeemTarget.note}</p>
              </div>
            </div>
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

      {/* New Wish Modal */}
      <PlaygroundModal
        title="许个新愿望"
        isOpen={newWishOpen}
        onClose={() => setNewWishOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const trimmed = newWishName.trim()
            const cost = Math.max(10, Number(newWishCost) || 60)
            if (!trimmed) return
            setWishes((prev) => [
              {
                id: `w-new-${Date.now()}`,
                name: trimmed,
                cost,
                iconKey: 'gift',
                metaphor: 'gift',
                note: newWishNote.trim() || '给认真生活的自己留一个小奖励。',
                createdAt: '2026-12-03',
              },
              ...prev,
            ])
            setNewWishName('')
            setNewWishNote('')
            setNewWishOpen(false)
            setTab('wishes')
            setToast({
              title: '新愿望已种下',
              subtitle: trimmed,
              stamp: '已收好',
            })
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-secondary">愿望名称</label>
            <input
              type="text"
              value={newWishName}
              onChange={(e) => setNewWishName(e.target.value)}
              placeholder="例如：去公园草坪看一整个下午的书"
              className="sd-input"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-secondary">需要 Karma</label>
            <input
              type="number"
              min="10"
              step="10"
              value={newWishCost}
              onChange={(e) => setNewWishCost(e.target.value)}
              className="sd-input tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-secondary">备注</label>
            <input
              type="text"
              value={newWishNote}
              onChange={(e) => setNewWishNote(e.target.value)}
              placeholder="写一点想象中的画面"
              className="sd-input"
            />
          </div>
          <button type="submit" className="sd-btn sd-btn-primary w-full">
            保存愿望
          </button>
        </form>
      </PlaygroundModal>

      {/* Non-blocking C2 Stamp Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-3 bottom-20 z-40 w-[min(22rem,calc(100vw-1.5rem))] lg:right-6 lg:bottom-6"
        >
          <div
            className="flex items-center gap-3 rounded-2xl border border-soft bg-white px-4 py-3 text-primary"
            style={{ boxShadow: 'var(--v2-shadow-ticket)' }}
          >
            <CPencilStamp variant="C2" text={toast.stamp} size={48} className="shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2">
                <p className="text-sm font-semibold text-primary">{toast.title}</p>
                {toast.karmaDelta && (
                  <span className="text-xs font-semibold text-accent-strong tabular-nums">
                    {toast.karmaDelta}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-secondary">{toast.subtitle}</p>
            </div>
            <button
              type="button"
              aria-label="关闭提示"
              onClick={() => setToast(null)}
              className="grid size-8 place-items-center rounded-full text-secondary hover:bg-subtle"
            >
              ×
            </button>
          </div>
        </div>
      )}
    </FusionShell>
  )
}
