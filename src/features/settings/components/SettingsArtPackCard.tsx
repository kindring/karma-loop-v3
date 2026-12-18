import { useEffect } from 'react'
import { CheckIcon } from '../../../components/icons'
import type { FormalArtPackId } from '../../../lib/artAssets'
import { useArtPackStore } from '../../../stores/useArtPackStore'

interface ArtPackOption {
  id: FormalArtPackId
  title: string
  subtitle: string
  previews: readonly { src: string; label: string }[]
}

const ART_PACK_OPTIONS: readonly ArtPackOption[] = [
  {
    id: 'c2-minimal-doodle',
    title: '绒边蜡笔手账',
    subtitle: '圆润柔和的粉彩填色与绒边蜡笔轮廓',
    previews: [
      { src: 'assets/life-book-open.webp', label: '阅读' },
      { src: 'assets/life-water-glass.webp', label: '喝水' },
      { src: 'assets/life-coffee-drip.webp', label: '咖啡' },
      { src: 'assets/life-potted-plant.webp', label: '绿植' },
    ],
  },
  {
    id: 'c2-soft-pencil',
    title: '彩铅绘本精绘',
    subtitle: '暖阳手绘彩铅质感与丰富绘本细节',
    previews: [
      { src: 'assets/life-book-open.webp', label: '阅读' },
      { src: 'assets/life-water-glass.webp', label: '喝水' },
      { src: 'assets/life-coffee-drip.webp', label: '咖啡' },
      { src: 'assets/life-potted-plant.webp', label: '绿植' },
    ],
  },
]

export function SettingsArtPackCard() {
  const activePackId = useArtPackStore((state) => state.activePackId)
  const setActivePackId = useArtPackStore((state) => state.setActivePackId)
  const ensureLoaded = useArtPackStore((state) => state.ensureLoaded)

  useEffect(() => {
    void ensureLoaded()
  }, [ensureLoaded])

  const activeOption =
    ART_PACK_OPTIONS.find((item) => item.id === activePackId) ??
    ART_PACK_OPTIONS[0]!

  return (
    <div className="space-y-4">
      {/* 画风大尺寸实时预览画廊 */}
      <section
        aria-label="图标画风实时预览"
        className="sd-hero-sunlit overflow-hidden p-4 sm:p-5"
      >
        <p className="text-[11px] font-semibold tracking-[0.14em] text-accent uppercase">
          当前画风预览
        </p>
        <h2 className="sd-editorial-heading mt-0.5 text-lg font-semibold text-primary">
          {activeOption.title}
        </h2>
        <p className="mt-0.5 text-xs text-secondary">{activeOption.subtitle}</p>
        <div className="mt-3.5 grid grid-cols-4 gap-2">
          {activeOption.previews.map(({ src, label }) => (
            <div
              key={src}
              className="flex flex-col items-center gap-1.5 rounded-2xl border border-soft/70 bg-card/90 py-3"
            >
              <img
                src={`/art-packs/${activeOption.id}/${src}`}
                alt={label}
                width={48}
                height={48}
                draggable={false}
                className="size-11 object-contain select-none sm:size-12"
              />
              <span className="text-[11px] text-secondary">{label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 画风包切换 */}
      <section className="sd-card-bright p-4 sm:p-5">
        <h3 className="text-sm font-semibold text-primary">选择图标画风</h3>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {ART_PACK_OPTIONS.map((option) => {
            const isSelected = activePackId === option.id
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setActivePackId(option.id)}
                className={`min-w-0 rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-strong ${
                  isSelected
                    ? 'border-accent-strong bg-accent-soft/80'
                    : 'border-soft bg-page/55 hover:bg-subtle'
                }`}
              >
                <span className="flex items-center justify-between gap-2 text-sm font-semibold text-primary">
                  <span>{option.title}</span>
                  {isSelected && (
                    <span className="inline-flex items-center gap-0.5 text-xs font-medium text-accent-strong">
                      <CheckIcon className="size-3.5" />
                      当前使用
                    </span>
                  )}
                </span>
                <span className="mt-1 block text-xs text-secondary">
                  {option.subtitle}
                </span>
                <span
                  className="mt-3 flex items-center gap-2 rounded-lg bg-card/85 px-2.5 py-2"
                  aria-hidden="true"
                >
                  {option.previews.map(({ src }) => (
                    <img
                      key={src}
                      src={`/art-packs/${option.id}/${src}`}
                      alt=""
                      width={32}
                      height={32}
                      loading="lazy"
                      draggable={false}
                      className="size-8 shrink-0 object-contain select-none"
                    />
                  ))}
                </span>
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}
