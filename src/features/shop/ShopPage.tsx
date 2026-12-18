import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { CheckIcon, PencilIcon } from '../../components/icons'
import { HabitLibraryIcon } from '../../components/icons/HabitLibraryIcon'
import {
  C2EmptyGardenScene,
  C2HarvestCornerScene,
  C2PostmarkStamp,
  C2Stamp,
} from '../../components/soft-doodle/C2ArtAssets'
import { HabitIconPickerPanel } from '../habits/components/HabitIconPickerPanel'
import { RecordTicketOrnament } from '../records/components/RecordTicketOrnament'
import { selectKarmaTotal, usePrototypeStore } from '../../stores/usePrototypeStore'
import { findShopAsset, shopAssets, type AssetKind } from './shopCatalog'
import { BouquetPreview, ShopAssetThumbnail, WishArtwork } from './ShopArtwork'
import { inferredWishSemanticId } from './wishIcon'
import type { HabitVisualIconId, Wish } from '../../types/domain'

const kindTabs: { kind: AssetKind; label: string }[] = [
  { kind: 'flower', label: '花材' },
  { kind: 'ribbon', label: '丝带' },
  { kind: 'paper', label: '包装纸' },
  { kind: 'wrap', label: '包法' },
]
const quickCosts = [30, 50, 100, 200]

function formatShortDate(iso: string): string {
  const date = new Date(iso)
  const now = new Date()
  const month = date.getMonth() + 1
  const day = date.getDate()
  return date.getFullYear() === now.getFullYear()
    ? `${month}月${day}日`
    : `${date.getFullYear()}年${month}月${day}日`
}

function ShopDialog({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const panel = useRef<HTMLDivElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])
  useEffect(() => {
    previousFocus.current = document.activeElement as HTMLElement
    const frame = requestAnimationFrame(() => {
      const target =
        panel.current?.querySelector<HTMLElement>('input') ??
        panel.current?.querySelector<HTMLElement>('button')
      target?.focus()
    })
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onCloseRef.current()
      if (event.key !== 'Tab' || !panel.current) return
      const controls = Array.from(
        panel.current.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled)',
        ),
      )
      if (!controls.length) return
      const first = controls[0]!
      const last = controls[controls.length - 1]!
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('keydown', onKeyDown)
      previousFocus.current?.focus()
    }
  }, [])
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-0 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-soft bg-card p-5 pb-[calc(1.25rem+var(--kl-safe-bottom))] text-primary shadow-xl sm:rounded-2xl sm:p-6"
      >
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="grid size-10 place-items-center rounded-lg text-secondary hover:bg-subtle"
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

function WishForm({
  wish,
  onClose,
  onSaved,
}: {
  wish?: Wish
  onClose: () => void
  onSaved: (
    name: string,
    cost: number,
    note: string,
    iconId: HabitVisualIconId | '',
  ) => boolean
}) {
  const [name, setName] = useState(wish?.name ?? '')
  const [cost, setCost] = useState(wish ? String(wish.cost) : '')
  const [note, setNote] = useState(wish?.note ?? '')
  const [iconId, setIconId] = useState<HabitVisualIconId | ''>(
    wish?.iconId ?? '',
  )
  const [isIconPickerOpen, setIsIconPickerOpen] = useState(false)
  const [error, setError] = useState('')
  const previewIconId: HabitVisualIconId = iconId || inferredWishSemanticId(name)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amount = Number(cost)
    if (!name.trim()) return setError('输入愿望名称')
    if (!Number.isSafeInteger(amount) || amount <= 0)
      return setError('输入大于 0 的整数 Karma')
    if (onSaved(name, amount, note, iconId)) onClose()
    else setError('保存失败，请重试')
  }
  return (
    <ShopDialog title={wish ? '编辑愿望' : '新愿望'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="wish-name" className="block text-sm font-medium">
            愿望名称
          </label>
          <div className="mt-2 grid grid-cols-[2.75rem_minmax(0,1fr)] items-start gap-2.5">
            <button
              type="button"
              onClick={() => setIsIconPickerOpen((open) => !open)}
              aria-label="选择愿望图标"
              aria-expanded={isIconPickerOpen}
              className="group flex w-11 flex-col items-center gap-1 rounded-xl text-secondary transition-transform hover:text-accent-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong active:scale-95"
            >
              <span className="relative flex size-11 items-center justify-center rounded-xl border border-soft bg-page group-hover:border-accent group-hover:bg-subtle group-focus-visible:border-accent-strong group-active:bg-accent-soft">
                <HabitLibraryIcon iconId={previewIconId} className="size-8" />
                <span className="absolute -bottom-1 -right-1 flex size-4 items-center justify-center rounded-full border border-soft bg-card text-secondary group-hover:text-accent-strong">
                  <PencilIcon className="size-2.5" />
                </span>
              </span>
              <span className="whitespace-nowrap text-[10px] leading-3">
                换图标
              </span>
            </button>
            <input
              id="wish-name"
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                setError('')
              }}
              maxLength={80}
              placeholder="想实现的事"
              className="h-11 w-full rounded-xl border border-soft bg-page px-3 text-primary outline-none focus:border-accent"
            />
          </div>
          {isIconPickerOpen && (
            <div className="mt-2">
              {iconId !== '' && (
                <div className="mb-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setIconId('')
                      setIsIconPickerOpen(false)
                    }}
                    className="rounded-lg px-2 py-1 text-xs text-secondary hover:bg-subtle hover:text-primary"
                  >
                    恢复自动
                  </button>
                </div>
              )}
              <HabitIconPickerPanel
                habitName={name}
                selectedIconId={previewIconId}
                onSelect={(nextIconId) => {
                  setIconId(nextIconId)
                  setIsIconPickerOpen(false)
                }}
              />
            </div>
          )}
        </div>
        <div>
          <label className="block text-sm font-medium">
            所需 Karma
            <input
              value={cost}
              onChange={(event) => {
                setCost(event.target.value)
                setError('')
              }}
              type="number"
              min="1"
              step="1"
              placeholder="输入点数"
              className="mt-2 w-full rounded-xl border border-soft bg-page px-3 py-2.5 text-primary outline-none focus:border-accent"
            />
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            {quickCosts.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setCost(String(value))
                  setError('')
                }}
                className={`min-h-9 rounded-lg border px-3 text-sm ${
                  cost === String(value)
                    ? 'border-accent bg-accent-soft text-accent-strong'
                    : 'border-soft bg-card text-secondary hover:bg-subtle'
                }`}
              >
                {value}
              </button>
            ))}
          </div>
        </div>
        <label className="block">
          <span className="sr-only">备注</span>
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={4}
            placeholder="备注"
            className="w-full resize-y rounded-xl border border-soft bg-page px-3 py-2.5 text-primary outline-none focus:border-accent"
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-negative">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 rounded-xl px-4 text-sm text-secondary hover:bg-subtle"
          >
            取消
          </button>
          <button
            type="submit"
            className="min-h-10 rounded-xl bg-accent-strong px-5 text-sm font-medium text-white"
          >
            保存
          </button>
        </div>
      </form>
    </ShopDialog>
  )
}

export function ShopPage() {
  const karma = usePrototypeStore(selectKarmaTotal)
  const wishes = usePrototypeStore((state) => state.wishes)
  const entries = usePrototypeStore((state) => state.karmaEntries)
  const checkIns = usePrototypeStore((state) => state.checkIns)
  const unlocks = usePrototypeStore((state) => state.floristryUnlocks)
  const bouquet = usePrototypeStore((state) => state.bouquet)
  const addWish = usePrototypeStore((state) => state.addWish)
  const updateWish = usePrototypeStore((state) => state.updateWish)
  const deleteWish = usePrototypeStore((state) => state.deleteWish)
  const redeemWish = usePrototypeStore((state) => state.redeemWish)
  const fulfillWish = usePrototypeStore((state) => state.fulfillWish)
  const unlockAsset = usePrototypeStore((state) => state.unlockFloristryAsset)
  const selectAsset = usePrototypeStore((state) => state.selectBouquetAsset)
  const [tab, setTab] = useState<'wishes' | 'flowers'>('wishes')
  const [activeCategory, setActiveCategory] = useState<AssetKind>('flower')
  const [dialog, setDialog] = useState<{
    type: 'create' | 'edit' | 'redeem' | 'delete' | 'fulfill'
    id?: string
  } | null>(null)
  const [flowerIndex, setFlowerIndex] = useState(0)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<{
    id: number
    text: string
    error: boolean
  } | null>(null)
  const toastSequence = useRef(0)

  function showToast(text: string, error = false) {
    toastSequence.current += 1
    setToast({ id: toastSequence.current, text, error })
  }
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2800)
    return () => window.clearTimeout(timer)
  }, [toast])

  const selectedWish = dialog?.id
    ? wishes.find((wish) => wish.id === dialog.id)
    : undefined
  const pending = wishes.filter((wish) => !wish.redeemedAt)
  const tickets = wishes
    .filter((wish) => wish.redeemedAt && !wish.fulfilledAt)
    .sort((a, b) => (b.redeemedAt ?? '').localeCompare(a.redeemedAt ?? ''))
  const fulfilled = wishes
    .filter((wish) => wish.fulfilledAt)
    .sort((a, b) => (b.fulfilledAt ?? '').localeCompare(a.fulfilledAt ?? ''))
  const affordableCount = pending.filter(
    (w) => Number.isSafeInteger(w.cost) && w.cost > 0 && karma >= w.cost,
  ).length
  const karmaHistory = [
    ...entries.map((entry) => ({
      id: entry.id,
      label: entry.source.label,
      points: entry.points,
      at: entry.occurredAt,
    })),
    ...checkIns.map((checkIn) => ({
      id: checkIn.id,
      label: '习惯打卡',
      points: checkIn.karmaPoints,
      at: checkIn.occurredAt,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at))

  async function confirmRedeem() {
    if (!selectedWish || busy) return
    setBusy(true)
    try {
      await redeemWish(selectedWish.id)
      setDialog(null)
      showToast('愿望已兑换')
    } catch (cause) {
      setDialog(null)
      showToast(
        cause instanceof Error ? cause.message : '兑换失败，请重试',
        true,
      )
    } finally {
      setBusy(false)
    }
  }
  async function confirmFulfill() {
    if (!selectedWish || busy) return
    setBusy(true)
    try {
      await fulfillWish(selectedWish.id)
      setDialog(null)
      showToast('愿望已实现')
    } catch (cause) {
      setDialog(null)
      showToast(
        cause instanceof Error ? cause.message : '标记失败，请重试',
        true,
      )
    } finally {
      setBusy(false)
    }
  }
  async function handleAsset(id: string, kind: AssetKind, owned: boolean) {
    if (busy) return
    if (!owned) {
      setBusy(true)
      try {
        await unlockAsset(id)
        showToast('素材已解锁，可选择搭配')
      } catch (cause) {
        showToast(
          cause instanceof Error ? cause.message : '解锁失败，请重试',
          true,
        )
      } finally {
        setBusy(false)
      }
      return
    }
    if (selectAsset(id, kind === 'flower' ? flowerIndex : undefined)) {
      showToast('花束已更新')
    }
  }

  const activeCategoryAssets = shopAssets
    .filter((asset) => asset.kind === activeCategory)
    .sort(
      (a, b) =>
        Number(
          b.cost === 0 || unlocks.some((item) => item.assetId === b.id),
        ) -
        Number(a.cost === 0 || unlocks.some((item) => item.assetId === a.id)),
    )

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 lg:space-y-6">
      {/* Editorial Top Header */}
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="sd-editorial-heading text-[26px] font-semibold tracking-tight text-primary lg:text-[32px]">
            收获
          </h1>
          <p className="mt-0.5 text-xs text-secondary lg:text-sm">
            把坚持，兑换成喜欢的生活
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDialog({ type: 'create' })}
          className="inline-flex h-9 shrink-0 items-center rounded-full bg-accent-strong px-4 text-xs font-semibold text-white transition-colors hover:bg-accent active:scale-95 sm:h-10 sm:text-sm"
        >
          + 新愿望
        </button>
      </header>

      {/* Task 04: Compact Warm Karma Balance Strip (replaces tall 280px card on mobile) */}
      <section
        aria-label="可用 Karma 余额"
        className="sd-harvest-hero relative z-30 px-4 py-3.5 sm:px-6 sm:py-4 lg:px-8 lg:py-5"
      >
        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold tracking-[0.14em] text-accent uppercase">
              可用 Karma
            </p>
            <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
              <p className="text-3xl font-bold leading-none text-accent-strong tabular-nums sm:text-4xl lg:text-5xl">
                {karma}
              </p>
              <span className="rounded-full bg-white/85 px-2.5 py-0.5 text-[11px] font-medium text-accent-strong sm:text-xs">
                {affordableCount > 0
                  ? `可兑换 ${affordableCount} 个愿望`
                  : '继续积攒小确幸'}
              </span>
            </div>
            <details className="group relative mt-1.5 text-xs">
              <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-full py-0.5 text-xs font-medium text-secondary transition-colors hover:text-accent-strong">
                Karma 明细 <span aria-hidden="true">›</span>
              </summary>
              <div className="absolute left-0 top-full z-30 mt-2 max-h-48 w-[min(20rem,80vw)] space-y-2 overflow-auto rounded-xl border border-soft bg-card p-3 text-primary shadow-lg">
                {karmaHistory.length ? (
                  karmaHistory.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex justify-between gap-3 text-xs"
                    >
                      <span className="min-w-0 truncate">
                        {entry.label} ·{' '}
                        {new Date(entry.at).toLocaleDateString('zh-CN')}
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {entry.points > 0 ? '+' : ''}
                        {entry.points}
                      </span>
                    </div>
                  ))
                ) : (
                  <p>暂无 Karma 记录</p>
                )}
              </div>
            </details>
          </div>
          <C2HarvestCornerScene className="h-[4.5rem] w-24 shrink-0 sm:h-28 sm:w-36 lg:h-36 lg:w-48" />
        </div>
      </section>

      {/* Main Tabs: Wishes / Floristry */}
      <div
        role="tablist"
        aria-label="收获内容"
        className="flex gap-6 border-b border-soft/80"
      >
        {(
          [
            ['wishes', '愿望'],
            ['flowers', '插花'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={`relative pb-2.5 text-sm transition-colors ${
              tab === value
                ? 'font-semibold text-primary after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-accent-strong'
                : 'font-medium text-secondary hover:text-primary'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {toast && (
        <div
          key={toast.id}
          role="status"
          className={`pointer-events-none fixed top-4 right-4 z-[70] flex max-w-[min(22rem,calc(100vw-2rem))] items-center gap-2.5 rounded-2xl border border-soft bg-card px-4 py-2.5 text-sm shadow-lg ${
            toast.error ? 'text-negative' : 'text-accent-strong'
          }`}
        >
          {!toast.error && (
            <C2Stamp text="已收好" size={34} className="shrink-0" />
          )}
          <span className="font-medium">{toast.text}</span>
        </div>
      )}

      {tab === 'wishes' ? (
        <div role="tabpanel" className="space-y-5 lg:space-y-6">
          {/* State 1: Pending Wishes (待兑换) */}
          {pending.length ? (
            <section aria-label="待兑换愿望" className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-xs font-semibold text-secondary sm:text-sm">
                  待兑换 · {pending.length}
                </h2>
                <span className="text-[11px] text-muted">
                  攒够点数即可兑换
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4">
                {pending.map((wish) => {
                  const validCost =
                    Number.isSafeInteger(wish.cost) && wish.cost > 0
                  const enough = validCost && karma >= wish.cost
                  const progressPct = validCost
                    ? Math.round(
                        Math.max(0, Math.min(karma / wish.cost, 1)) * 100,
                      )
                    : 0
                  return (
                    <article
                      key={wish.id}
                      className="sd-card-bright relative flex min-w-0 flex-col p-3.5 sm:p-5"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <WishArtwork name={wish.name} iconId={wish.iconId} />
                        <div className="min-w-0 flex-1 pr-7">
                          <h3 className="break-words text-[15px] font-semibold leading-snug text-primary sm:text-base">
                            {wish.name}
                          </h3>
                          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-secondary tabular-nums">
                            <span className="font-semibold text-accent-strong">
                              {validCost
                                ? `${wish.cost} Karma`
                                : '价格无效，请编辑'}
                            </span>
                            <span aria-hidden="true" className="text-muted">
                              ·
                            </span>
                            <span>{formatShortDate(wish.createdAt)}许下</span>
                          </p>
                          {wish.note ? (
                            <p className="mt-1.5 line-clamp-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-secondary">
                              {wish.note}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <div className="mt-3 border-t border-dashed border-soft/90 pt-3">
                        {enough ? (
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-positive">
                              <CheckIcon className="size-3.5 shrink-0" />
                              <span>点数已够，随时可兑</span>
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setDialog({ type: 'redeem', id: wish.id })
                              }
                              className="inline-flex h-9 shrink-0 items-center rounded-xl bg-accent-strong px-4 text-xs font-semibold text-white transition-colors hover:bg-accent active:scale-95 sm:text-sm"
                            >
                              立即兑换
                            </button>
                          </div>
                        ) : validCost ? (
                          <div>
                            <div
                              role="progressbar"
                              aria-label={`${wish.name}兑换能力`}
                              aria-valuemin={0}
                              aria-valuemax={wish.cost}
                              aria-valuenow={Math.max(
                                0,
                                Math.min(karma, wish.cost),
                              )}
                              className="h-1.5 overflow-hidden rounded-full bg-subtle"
                            >
                              <span
                                className="block h-full rounded-full bg-accent transition-all"
                                style={{ width: `${progressPct}%` }}
                              />
                            </div>
                            <div className="mt-1.5 flex items-center justify-between text-[11.5px] text-secondary tabular-nums">
                              <span>已攒 {progressPct}%</span>
                              <span>还差 {wish.cost - karma} Karma</span>
                            </div>
                          </div>
                        ) : null}
                      </div>

                      <details className="absolute right-2.5 top-2.5 z-20">
                        <summary
                          aria-label={`${wish.name}更多操作`}
                          className="grid size-8 cursor-pointer list-none place-items-center rounded-lg text-lg text-muted transition-colors hover:bg-subtle hover:text-primary"
                        >
                          ···
                        </summary>
                        <div className="absolute right-0 z-20 mt-1 w-28 rounded-xl border border-soft bg-card p-1 shadow-md">
                          <button
                            type="button"
                            onClick={() =>
                              setDialog({ type: 'edit', id: wish.id })
                            }
                            className="block w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-primary hover:bg-subtle"
                          >
                            编辑
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDialog({ type: 'delete', id: wish.id })
                            }
                            className="block w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-negative hover:bg-subtle"
                          >
                            删除
                          </button>
                        </div>
                      </details>
                    </article>
                  )
                })}
              </div>
            </section>
          ) : wishes.length ? (
            <p className="py-6 text-center text-xs text-secondary">
              当前没有待兑换愿望
            </p>
          ) : (
            <div className="sd-card-bright flex flex-col items-center px-6 py-10 text-center">
              <C2EmptyGardenScene className="h-24 w-40" />
              <h2 className="sd-editorial-heading mt-3 text-lg font-semibold text-primary">
                还没有愿望
              </h2>
              <p className="mt-1 max-w-sm text-xs text-secondary sm:text-sm">
                写下一件让你心情变好的小事，慢慢攒够点数去实现它。
              </p>
            </div>
          )}

          {/* State 2: Redeemed Wish Tickets (待实现奖票 — strictly distinct from Pending) */}
          {tickets.length > 0 && (
            <section aria-label="待实现奖票" className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-xs font-semibold text-secondary sm:text-sm">
                  待实现奖票 · {tickets.length}
                </h2>
                <span className="text-[11px] text-muted">
                  已兑换，去享受它吧
                </span>
              </div>
              <div className="grid gap-3 lg:grid-cols-2 lg:gap-4">
                {tickets.map((wish) => (
                  <article
                    key={wish.id}
                    className="sd-ticket-paper relative min-w-0 overflow-visible rounded-[20px] border border-[#e6dccb] p-4 sm:p-5"
                    style={{ boxShadow: 'var(--sd-shadow-calm)' }}
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -left-2.5 top-1/2 z-10 size-5 -translate-y-1/2 rounded-full border-r border-[#e6dccb] bg-page"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-2.5 top-1/2 z-10 size-5 -translate-y-1/2 rounded-full border-l border-[#e6dccb] bg-page"
                    />
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 items-start gap-3">
                        <WishArtwork
                          name={wish.name}
                          iconId={wish.iconId}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <h3 className="break-words text-[15px] font-semibold leading-snug text-primary sm:text-base">
                            {wish.name}
                          </h3>
                          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-secondary tabular-nums">
                            <span>{wish.cost} Karma</span>
                            <span aria-hidden="true" className="text-muted">
                              ·
                            </span>
                            <span className="font-medium text-accent-strong">
                              {wish.redeemedAt
                                ? `${formatShortDate(wish.redeemedAt)}已兑换`
                                : '已兑换'}
                            </span>
                          </p>
                          {wish.note ? (
                            <p className="mt-1.5 line-clamp-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-secondary">
                              {wish.note}
                            </p>
                          ) : null}
                        </div>
                      </div>
                      <C2PostmarkStamp className="h-11 w-20 shrink-0 sm:h-12 sm:w-24" />
                    </div>
                    <RecordTicketOrnament
                      kind="dashed"
                      className="my-3 opacity-55"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-muted tabular-nums">
                        {formatShortDate(wish.createdAt)}许下
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDialog({ type: 'fulfill', id: wish.id })
                        }
                        className="inline-flex h-9 shrink-0 items-center rounded-xl border border-accent/25 bg-accent-soft px-4 text-xs font-semibold text-accent-strong transition-colors hover:bg-accent/20 active:scale-95 sm:text-sm"
                      >
                        标记已实现
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* State 3: Fulfilled Wishes (已实现) */}
          <details className="border-t border-soft/80 pt-3">
            <summary className="flex min-h-9 cursor-pointer items-center justify-between text-xs font-semibold text-secondary hover:text-primary sm:text-sm">
              <span>已实现 {fulfilled.length ? `· ${fulfilled.length}` : ''}</span>
            </summary>
            <div className="mt-2.5 space-y-2">
              {fulfilled.length ? (
                fulfilled.map((wish) => (
                  <div
                    key={wish.id}
                    className="sd-card-quiet px-3.5 py-2.5 text-sm"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <WishArtwork
                          name={wish.name}
                          iconId={wish.iconId}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <span className="block break-words text-sm font-medium text-primary">
                            {wish.name}
                          </span>
                          <span className="text-[11.5px] text-secondary tabular-nums">
                            {wish.cost} Karma
                            {wish.fulfilledAt
                              ? ` · ${formatShortDate(wish.fulfilledAt)}已实现`
                              : ''}
                          </span>
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-positive">
                        <CheckIcon className="size-3.5" />
                        <span>已实现</span>
                      </span>
                    </div>
                    {wish.note ? (
                      <p className="mt-1.5 pl-[54px] whitespace-pre-wrap break-words text-xs text-secondary">
                        {wish.note}
                      </p>
                    ) : null}
                  </div>
                ))
              ) : (
                <p className="py-2 text-xs text-muted">暂无已实现愿望</p>
              )}
            </div>
          </details>
        </div>
      ) : (
        /* Task 05: Visual Creative Bouquet Studio */
        <div
          role="tabpanel"
          className="grid items-start gap-3.5 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-5"
        >
          {/* Always-visible Sticky Bouquet Preview Stage */}
          <section
            aria-label="花束实时预览"
            className="sd-ticket-paper sticky top-2 z-20 rounded-[20px] border border-[#e6dccb] px-4 py-3 text-center lg:top-6 lg:p-6"
            style={{ boxShadow: 'var(--sd-shadow-calm)' }}
          >
            <div className="flex items-baseline justify-between gap-2 text-left">
              <h2 className="sd-editorial-heading text-base font-semibold text-primary lg:text-xl">
                我的花束
              </h2>
              <p className="min-w-0 truncate text-[11.5px] text-secondary lg:text-xs">
                {bouquet.flowerIds
                  .map((id) => findShopAsset(id)?.name)
                  .join(' · ')}
              </p>
            </div>

            <div className="mt-1">
              <BouquetPreview
                bouquet={bouquet}
                compact
                selectedStemIndex={
                  activeCategory === 'flower' ? flowerIndex : null
                }
                onSelectStem={(index) => {
                  setFlowerIndex(index)
                  setActiveCategory('flower')
                }}
              />
            </div>

            {/* Stem Selector Pills (only shown when editing flowers) */}
            {activeCategory === 'flower' ? (
              <div
                role="group"
                aria-label="选择要搭配的花枝"
                className="mt-1.5 flex justify-center gap-1.5"
              >
                {[0, 1, 2].map((index) => {
                  const selected = flowerIndex === index
                  const stemFlowerName = findShopAsset(
                    bouquet.flowerIds[index] ?? '',
                  )?.name
                  return (
                    <button
                      key={index}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setFlowerIndex(index)}
                      className={`inline-flex h-8 items-center gap-1 rounded-full border px-3 text-xs transition-colors ${
                        selected
                          ? 'border-accent bg-accent-soft font-semibold text-accent-strong'
                          : 'border-soft bg-card/85 font-medium text-secondary hover:bg-subtle hover:text-primary'
                      }`}
                    >
                      <span>第 {index + 1} 支</span>
                      {stemFlowerName ? (
                        <span className="hidden text-[11px] opacity-80 sm:inline">
                          · {stemFlowerName}
                        </span>
                      ) : null}
                    </button>
                  )
                })}
              </div>
            ) : null}
          </section>

          {/* Visual Thumbnail Swatch Tray with 4 Category Tabs */}
          <section
            aria-label="花束素材搭配"
            className="sd-card-bright min-w-0 p-3.5 sm:p-5"
          >
            <div
              role="tablist"
              aria-label="花束素材分类"
              className="grid grid-cols-4 gap-1 rounded-xl bg-subtle p-1"
            >
              {kindTabs.map(({ kind, label }) => {
                const active = activeCategory === kind
                return (
                  <button
                    key={kind}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveCategory(kind)}
                    className={`rounded-lg py-2 text-xs transition-all sm:text-[13px] ${
                      active
                        ? 'bg-card font-semibold text-accent-strong shadow-xs'
                        : 'font-medium text-secondary hover:text-primary'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-3">
              {activeCategoryAssets.map((asset) => {
                const owned =
                  asset.cost === 0 ||
                  unlocks.some((item) => item.assetId === asset.id)
                const active =
                  activeCategory === 'flower'
                    ? bouquet.flowerIds[flowerIndex] === asset.id
                    : activeCategory === 'ribbon'
                      ? bouquet.ribbonId === asset.id
                      : activeCategory === 'paper'
                        ? bouquet.paperId === asset.id
                        : bouquet.wrapId === asset.id

                return (
                  <button
                    key={asset.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => void handleAsset(asset.id, activeCategory, owned)}
                    disabled={busy || (!owned && karma < asset.cost)}
                    className={`relative flex min-w-0 flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center transition-all active:scale-[0.98] disabled:opacity-45 sm:p-3 ${
                      active
                        ? 'border-accent-strong bg-accent-soft/85'
                        : 'border-soft bg-page/75 hover:border-accent/40 hover:bg-subtle/60'
                    }`}
                  >
                    {active ? (
                      <span
                        aria-hidden="true"
                        className="absolute right-1.5 top-1.5 grid size-4 place-items-center rounded-full bg-accent-strong text-white"
                      >
                        <CheckIcon className="size-2.5" />
                      </span>
                    ) : null}

                    <span className="grid size-12 place-items-center rounded-xl border border-soft/60 bg-card">
                      <ShopAssetThumbnail
                        assetId={asset.id}
                        kind={activeCategory}
                      />
                    </span>

                    <span className="w-full break-words text-xs font-semibold leading-tight text-primary">
                      {asset.name}
                    </span>

                    <span
                      className={`text-[10.5px] leading-none tabular-nums ${
                        active
                          ? 'font-semibold text-accent-strong'
                          : 'text-secondary'
                      }`}
                    >
                      {owned
                        ? active
                          ? '使用中'
                          : '已拥有'
                        : `${asset.cost} 点解锁`}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        </div>
      )}

      {dialog?.type === 'create' && (
        <WishForm
          onClose={() => setDialog(null)}
          onSaved={(name, cost, note, iconId) => {
            const saved = addWish(name, cost, note, iconId || undefined)
            if (saved) showToast('愿望已添加')
            return saved
          }}
        />
      )}
      {dialog?.type === 'edit' && selectedWish && (
        <WishForm
          wish={selectedWish}
          onClose={() => setDialog(null)}
          onSaved={(name, cost, note, iconId) => {
            const saved = updateWish(selectedWish.id, name, cost, note, iconId)
            if (saved) showToast('愿望已更新')
            return saved
          }}
        />
      )}
      {dialog?.type === 'redeem' && selectedWish && (
        <ShopDialog
          title="兑换愿望"
          onClose={() => {
            if (!busy) setDialog(null)
          }}
        >
          <p className="font-medium">{selectedWish.name}</p>
          <p className="mt-2 text-sm text-secondary">
            消耗 {selectedWish.cost} Karma · 兑换后余额{' '}
            {karma - selectedWish.cost}
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setDialog(null)}
              className="min-h-10 rounded-xl px-4 text-sm text-secondary"
            >
              取消
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void confirmRedeem()}
              className="min-h-10 rounded-xl bg-accent-strong px-5 text-sm font-medium text-white disabled:opacity-50"
            >
              {busy ? '兑换中…' : '确认兑换'}
            </button>
          </div>
        </ShopDialog>
      )}
      {dialog?.type === 'fulfill' && selectedWish && (
        <ShopDialog
          title="标记已实现"
          onClose={() => {
            if (!busy) setDialog(null)
          }}
        >
          <p className="font-medium">{selectedWish.name}</p>
          <p className="mt-2 text-sm text-secondary">
            确认这个愿望已经实现？
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setDialog(null)}
              className="min-h-10 rounded-xl px-4 text-sm text-secondary"
            >
              取消
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void confirmFulfill()}
              className="min-h-10 rounded-xl bg-accent-strong px-5 text-sm font-medium text-white disabled:opacity-50"
            >
              {busy ? '处理中…' : '确认已实现'}
            </button>
          </div>
        </ShopDialog>
      )}
      {dialog?.type === 'delete' && selectedWish && (
        <ShopDialog title="删除愿望" onClose={() => setDialog(null)}>
          <p className="text-sm text-secondary">删除“{selectedWish.name}”？</p>
          <div className="mt-6 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDialog(null)}
              className="min-h-10 rounded-xl px-4 text-sm text-secondary"
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => {
                deleteWish(selectedWish.id)
                setDialog(null)
                showToast('愿望已删除')
              }}
              className="min-h-10 rounded-xl bg-accent-strong px-5 text-sm font-medium text-white"
            >
              删除
            </button>
          </div>
        </ShopDialog>
      )}
    </div>
  )
}
