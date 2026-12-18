import { CheckIcon } from '../../../components/icons'
import { APP_THEMES } from '../../../lib/appTheme'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'

export function SettingsThemeCard() {
  const selectedTheme = usePrototypeStore(
    (state) => state.themeId ?? 'classic-green',
  )
  const setThemeId = usePrototypeStore((state) => state.setThemeId)
  const activeTheme =
    APP_THEMES.find((theme) => theme.id === selectedTheme) ?? APP_THEMES[0]!

  return (
    <div className="space-y-4">
      {/* 实时主题预览画布：即时呈现当前配色下的卡片、进度与四级按钮层级 */}
      <section
        aria-label="主题配色实时预览"
        className="sd-hero-sunlit overflow-hidden p-4 sm:p-5"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.14em] text-accent uppercase">
              实时预览
            </p>
            <h2 className="sd-editorial-heading mt-0.5 text-lg font-semibold text-primary">
              {activeTheme.name}
            </h2>
          </div>
          <span className="rounded-xl bg-accent-soft px-3 py-1.5 text-xs font-bold text-accent-strong tabular-nums">
            今日 +19
          </span>
        </div>

        <div className="mt-3.5 rounded-2xl border border-soft/75 bg-card/95 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-primary">喝一杯温水</p>
              <p className="mt-0.5 text-[11px] text-secondary tabular-nums">
                今日 2 次 · 本周 5/14 次
              </p>
            </div>
            <span className="inline-flex h-8 items-center rounded-xl border border-accent/25 bg-accent-soft px-3 text-xs font-semibold text-accent-strong">
              + 1
            </span>
          </div>
          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-subtle">
            <div className="h-full w-2/3 rounded-full bg-accent" />
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-soft/60 pt-2.5 text-xs">
            <span className="inline-flex items-center gap-1 font-medium text-positive">
              <CheckIcon className="size-3.5" />
              已完成状态
            </span>
            <span className="rounded-full bg-accent-strong px-3 py-1 font-semibold text-white">
              主按钮示例
            </span>
          </div>
        </div>
      </section>

      {/* 五套主题配色选择器 */}
      <section className="sd-card-bright p-4 sm:p-5">
        <h3 className="text-sm font-semibold text-primary">选择主题颜色</h3>
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {APP_THEMES.map((theme) => {
            const active = selectedTheme === theme.id
            return (
              <button
                key={theme.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setThemeId(theme.id)
                }}
                className={`min-w-0 rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-strong ${
                  active
                    ? 'border-accent-strong bg-accent-soft/80'
                    : 'border-soft bg-page/55 hover:bg-subtle'
                }`}
              >
                <span className="flex items-center justify-between gap-2 text-sm font-semibold text-primary">
                  <span>{theme.name}</span>
                  {active && (
                    <span className="inline-flex items-center gap-0.5 text-xs font-medium text-accent-strong">
                      <CheckIcon className="size-3.5" />
                      当前使用
                    </span>
                  )}
                </span>
                <span
                  className="mt-2 flex gap-1.5"
                  aria-label={`${theme.name}配色`}
                >
                  {theme.colors.map((color) => (
                    <span
                      key={color}
                      className="h-6 min-w-0 flex-1 rounded-md border border-black/10"
                      style={{ backgroundColor: color }}
                      title={color}
                      aria-label={color}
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
