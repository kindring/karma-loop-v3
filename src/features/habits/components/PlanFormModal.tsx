import { useEffect, useState } from 'react'
import { CloseIcon, PlanIcon } from '../../../components/icons'
import type { HabitPeriod, HabitPlan } from '../../../types/domain'

interface PlanFormModalProps {
  isOpen: boolean
  initialPlan?: HabitPlan | null
  defaultSortOrder?: number
  onClose: () => void
  onSubmit: (data: {
    name: string
    description?: string
    schedule: { period: HabitPeriod; interval: 1 }
    sortOrder: number
  }) => void
}

const SORT_ORDER_OPTIONS = Array.from({ length: 100 }, (_, i) => i)

export function PlanFormModal({
  isOpen,
  initialPlan,
  defaultSortOrder = 0,
  onClose,
  onSubmit,
}: PlanFormModalProps) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [period, setPeriod] = useState<HabitPeriod>('week')
  const [sortOrder, setSortOrder] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    if (isOpen) {
      setName(initialPlan?.name ?? '')
      setDescription(initialPlan?.description ?? '')
      setPeriod(initialPlan?.schedule?.period ?? 'week')
      const fallback = Math.max(0, Math.min(99, Math.floor(defaultSortOrder)))
      const initialOrder =
        typeof initialPlan?.sortOrder === 'number' &&
        Number.isFinite(initialPlan.sortOrder)
          ? Math.max(0, Math.min(99, Math.floor(initialPlan.sortOrder)))
          : fallback
      setSortOrder(initialOrder)
      setError('')
    }
  }, [isOpen, initialPlan, defaultSortOrder])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const isEditing = Boolean(initialPlan)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('请输入计划名称')
      return
    }
    onSubmit({
      name: name.trim(),
      description: description.trim() || undefined,
      schedule: { period, interval: 1 },
      sortOrder,
    })
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-modal-title"
    >
      <div
        className="w-full max-w-md rounded-2xl bg-card p-6 shadow-2xl border border-soft text-primary"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-soft">
          <div className="flex items-center gap-2 font-semibold text-base">
            <PlanIcon className="size-5 text-accent-strong" />
            <h3 id="plan-modal-title">
              {isEditing ? '编辑习惯计划' : '新建习惯计划'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-secondary hover:text-primary hover:bg-subtle transition-colors"
            aria-label="关闭"
          >
            <CloseIcon className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-secondary mb-1.5">
              计划名称 <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                if (error) setError('')
              }}
              placeholder="例如：健康生活、深度专注、晨间秩序..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-soft bg-subtle text-primary text-sm focus:outline-none focus:border-accent"
              autoFocus
            />
            {error && <p className="mt-1 text-xs text-rose-500">{error}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-secondary mb-1.5">计划周期</label>
              <select
                value={period}
                onChange={(e) => setPeriod(e.target.value as HabitPeriod)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-soft bg-subtle text-primary text-sm focus:outline-none focus:border-accent"
              >
                <option value="day">每天</option>
                <option value="week">每周</option>
                <option value="month">每月</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="plan-sort-order"
                className="block text-xs font-semibold text-secondary mb-1.5"
              >
                排序序号 (0-99)
              </label>
              <select
                id="plan-sort-order"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-soft bg-subtle text-primary text-sm tabular-nums focus:outline-none focus:border-accent"
              >
                {SORT_ORDER_OPTIONS.map((num) => (
                  <option key={num} value={num}>
                    {num}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-secondary">序号唯一，冲突项自动下移</p>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-secondary mb-1.5">
              计划愿景或描述 (选填)
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="用温和、可持续的节奏照顾自己与目标..."
              rows={3}
              className="w-full px-3.5 py-2.5 rounded-xl border border-soft bg-subtle text-primary text-sm focus:outline-none focus:border-accent resize-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-soft">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-secondary rounded-xl hover:bg-subtle transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-medium text-white bg-accent-strong hover:bg-accent active:scale-95 rounded-xl transition-all shadow-sm"
            >
              {isEditing ? '保存修改' : '创建计划'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
