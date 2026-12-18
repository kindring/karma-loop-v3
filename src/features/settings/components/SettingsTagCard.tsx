import { SparklesIcon, TagIcon } from '../../../components/icons'
import { formatSignedKarma } from '../../../lib/recordTags'
import {
  resolveTagGroupId,
  UNGROUPED_TAG_GROUP_ID,
} from '../../../lib/tagManagement'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'
import type { Tag } from '../../../types/domain'

interface SettingsTagCardProps {
  tags: Tag[]
  onManageTags: () => void
}

export function SettingsTagCard({ tags, onManageTags }: SettingsTagCardProps) {
  const tagGroups = usePrototypeStore((state) => state.tagGroups)
  const transactionBaseKarma = usePrototypeStore(
    (state) => state.transactionBaseKarma,
  )
  const setTransactionBaseKarma = usePrototypeStore(
    (state) => state.setTransactionBaseKarma,
  )

  const activeTags = tags.filter((t) => !t.archivedAt)
  const incentiveCount = activeTags.filter((t) => t.karmaPoints !== 0).length

  // Group active tags by tagGroups + ungrouped
  const groupedSections = [
    ...tagGroups.map((group) => ({
      id: group.id,
      name: group.name,
      items: activeTags
        .filter((tag) => resolveTagGroupId(tag, tagGroups) === group.id)
        .slice(0, 6),
    })),
    {
      id: UNGROUPED_TAG_GROUP_ID,
      name: '未分组',
      items: activeTags
        .filter(
          (tag) =>
            resolveTagGroupId(tag, tagGroups) === UNGROUPED_TAG_GROUP_ID,
        )
        .slice(0, 6),
    },
  ].filter((section) => section.items.length > 0)

  return (
    <section className="sd-card-bright space-y-4 p-5">
      <div className="flex flex-col justify-between gap-3 border-b border-soft pb-3.5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2.5">
          <div className="rounded-lg bg-accent-soft p-2 text-accent-strong">
            <TagIcon className="size-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-primary">我的标签</h2>
            <p className="mt-0.5 text-xs text-secondary">
              管理习惯、记账与生活记录使用的标签
            </p>
            <p className="mt-1 text-[11px] text-muted tabular-nums">
              共 {activeTags.length} 个标签 · {tagGroups.length} 个领域分组 ·{' '}
              {incentiveCount} 个已启用激励
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onManageTags}
          className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-xl border border-soft bg-subtle px-3.5 py-2 text-xs font-medium text-primary shadow-2xs transition-all hover:border-accent hover:bg-card active:scale-95 sm:self-auto"
        >
          <TagIcon className="size-3.5 text-accent-strong" />
          <span>管理标签与领域</span>
        </button>
      </div>

      {/* 记账基础 Karma 配置 */}
      <div className="space-y-2 rounded-xl border border-soft/70 bg-subtle/40 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-primary">
              记账基础 Karma 奖励
            </div>
            <p className="mt-0.5 text-[11px] text-secondary">
              每记一笔消费自动获得的基础 Karma（与所选标签点数叠加，设为 0 关闭）
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {[0, 1, 2, 5].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setTransactionBaseKarma(preset)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  transactionBaseKarma === preset
                    ? 'bg-accent-strong text-white'
                    : 'border border-soft bg-card text-secondary hover:bg-subtle hover:text-primary'
                }`}
              >
                {preset === 0 ? '关闭' : `+${preset}`}
              </button>
            ))}
            <input
              type="number"
              min={0}
              max={100}
              step={1}
              aria-label="自定义记账基础 Karma"
              value={transactionBaseKarma}
              onChange={(event) => {
                const parsed = Number.parseInt(event.target.value, 10)
                if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
                  setTransactionBaseKarma(parsed)
                }
              }}
              className="w-14 rounded-lg border border-soft bg-card px-2 py-1 text-center text-xs font-semibold text-primary outline-none focus:border-accent"
            />
          </div>
        </div>
      </div>

      {/* 按分组展示常用标签 */}
      {groupedSections.length > 0 ? (
        <div className="space-y-2.5 pt-0.5">
          {groupedSections.map((section) => (
            <div
              key={section.id}
              className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3"
            >
              <span className="w-20 shrink-0 text-[11px] font-semibold text-muted">
                {section.name}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {section.items.map((tag) => (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={onManageTags}
                    className="inline-flex items-center gap-1.5 rounded-full border border-soft/75 bg-subtle/50 px-2.5 py-1 text-xs transition-colors hover:border-accent hover:bg-subtle"
                  >
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: tag.color }}
                    />
                    <span className="font-medium text-primary">#{tag.name}</span>
                    {tag.karmaPoints !== 0 ? (
                      <span
                        className={`inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-semibold ${
                          tag.karmaPoints > 0
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                            : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400'
                        }`}
                      >
                        <SparklesIcon className="size-2.5" />
                        {formatSignedKarma(tag.karmaPoints)}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted">
          还没有标签，点击「管理标签与领域」创建你的第一个标签。
        </p>
      )}
    </section>
  )
}
