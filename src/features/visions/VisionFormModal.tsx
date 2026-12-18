import { useEffect, useState, type FormEvent } from 'react'
import { useVisualViewport } from '../../lib/useVisualViewport'
import { useBackHandler } from '../../lib/native/backButton'
import { CloseIcon } from '../../components/icons'
import { TagMultiSelect } from '../../components/TagMultiSelect'
import { VISION_HORIZON_LABELS, VISION_STATUS_LABELS } from '../../lib/visions'
import { usePrototypeStore } from '../../stores/usePrototypeStore'
import type { Vision, VisionHorizon, VisionStatus } from '../../types/domain'

interface VisionFormModalProps {
  isOpen: boolean
  initialVision?: Vision | null
  defaultStatus?: VisionStatus
  onClose: () => void
}

const horizons: VisionHorizon[] = ['week', 'month', 'long-term']
const statuses: VisionStatus[] = ['backlog', 'active', 'done']
const statusHint: Record<VisionStatus, string> = {
  backlog: '先收在愿景清单，不显示在今日首页',
  active: '立即显示在「今日」首页，方便持续推进',
  done: '直接归入已完成清单',
}

export function VisionFormModal({
  isOpen,
  initialVision,
  defaultStatus = 'backlog',
  onClose,
}: VisionFormModalProps) {
  const tags = usePrototypeStore((state) => state.tags)
  const addOrReuseTag = usePrototypeStore((state) => state.addOrReuseTag)
  const addVision = usePrototypeStore((state) => state.addVision)
  const updateVision = usePrototypeStore((state) => state.updateVision)

  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [horizon, setHorizon] = useState<VisionHorizon>('week')
  const [status, setStatus] = useState<VisionStatus>(defaultStatus)
  const [tagIds, setTagIds] = useState<string[]>([])
  const [error, setError] = useState('')
  useBackHandler(isOpen, onClose)

  useEffect(() => {
    if (!isOpen) return
    setTitle(initialVision?.title ?? '')
    setNote(initialVision?.note ?? '')
    setHorizon(initialVision?.horizon ?? 'week')
    setStatus(initialVision?.status ?? defaultStatus)
    setTagIds(initialVision?.tagIds ?? [])
    setError('')
  }, [isOpen, initialVision, defaultStatus])

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, onClose])

  const visibleViewport = useVisualViewport(isOpen)
  if (!isOpen) return null

  const isEditing = Boolean(initialVision)

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!title.trim()) {
      setError('请输入愿景或任务名称')
      return
    }
    const ok = initialVision
      ? updateVision(initialVision.id, { title, note, horizon, status, tagIds })
      : addVision({ title, note, horizon, status, tagIds })
    if (ok) onClose()
    else setError('未能保存，请检查内容')
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vision-form-title"
      className="fixed inset-x-0 top-0 z-50 flex h-[100dvh] items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      style={
        visibleViewport
          ? { top: visibleViewport.top, height: visibleViewport.height }
          : undefined
      }
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-b-0 border-soft bg-card text-primary shadow-2xl sm:max-h-[calc(100dvh-2rem)] sm:rounded-2xl sm:border-b"
        style={
          visibleViewport
            ? { maxHeight: Math.min(visibleViewport.height, 720) }
            : undefined
        }
      >
        <div className="flex shrink-0 items-center justify-between border-b border-soft px-5 py-3.5">
          <h2 id="vision-form-title" className="text-base font-semibold">
            {isEditing ? '编辑愿景' : '记个长期愿景'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="rounded-lg p-1.5 text-secondary hover:bg-subtle hover:text-primary"
          >
            <CloseIcon className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-secondary">想法 / 任务</span>
              <input
                autoFocus
                type="text"
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value)
                  setError('')
                }}
                placeholder="例如：本周写一篇关于睡眠节奏的文章"
                className="h-10 w-full min-w-0 rounded-xl border border-soft bg-subtle/50 px-3 text-sm text-primary focus:border-accent focus:outline-none"
              />
            </label>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-secondary">期望时段</span>
              <div role="group" aria-label="期望时段" className="grid grid-cols-3 gap-1.5 rounded-xl bg-subtle p-1">
                {horizons.map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={horizon === item}
                    onClick={() => setHorizon(item)}
                    className={`rounded-lg py-1.5 text-xs font-medium transition-colors ${
                      horizon === item
                        ? 'bg-card text-accent-strong shadow-xs'
                        : 'text-secondary hover:text-primary'
                    }`}
                  >
                    {VISION_HORIZON_LABELS[item]}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-secondary">当前状态</span>
              <div role="group" aria-label="当前状态" className="grid grid-cols-3 gap-1.5 rounded-xl bg-subtle p-1">
                {statuses.map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={status === item}
                    onClick={() => setStatus(item)}
                    className={`rounded-lg py-1.5 text-xs font-medium transition-colors ${
                      status === item
                        ? 'bg-card text-accent-strong shadow-xs'
                        : 'text-secondary hover:text-primary'
                    }`}
                  >
                    {VISION_STATUS_LABELS[item]}
                  </button>
                ))}
              </div>
              <p className="text-xs text-secondary" aria-live="polite">
                {statusHint[status]}
              </p>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-secondary">备注</span>
              <textarea
                rows={3}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="写下主题灵感、拆解思路或想记住的细节……"
                className="w-full min-w-0 resize-y rounded-xl border border-soft bg-subtle/50 px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
              />
            </label>

            <TagMultiSelect
              label="标签"
              tags={tags}
              selectedTagIds={tagIds}
              onChange={setTagIds}
              onCreate={addOrReuseTag}
            />

            {error ? (
              <p role="alert" className="text-xs text-negative">
                {error}
              </p>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-soft/75 bg-card px-5 pt-3 pb-[max(0.875rem,var(--kl-safe-bottom))]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-3.5 py-2 text-xs font-medium text-secondary hover:bg-subtle hover:text-primary"
            >
              取消
            </button>
            <button
              type="submit"
              className="rounded-xl bg-accent-strong px-4 py-2 text-xs font-semibold text-white hover:bg-accent"
            >
              {isEditing ? '保存' : '放入清单'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
