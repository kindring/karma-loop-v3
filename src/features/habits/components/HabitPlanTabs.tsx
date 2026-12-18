import { useEffect, useRef, useState } from 'react'
import { EditIcon, PlanIcon, PlusIcon, TrashIcon } from '../../../components/icons'
import { calculateHabitProgress } from '../../../lib/habitProgress'
import { useLongPressReorder } from '../../../lib/useLongPressReorder'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'
import type { HabitPlan } from '../../../types/domain'

export type HabitPlanScope = 'all' | 'independent' | string

interface HabitPlanTabsProps {
  selectedScope: HabitPlanScope
  onSelectScope: (scope: HabitPlanScope) => void
  onNewPlan: () => void
  onEditPlan: (plan: HabitPlan) => void
  onDeletePlan: (plan: HabitPlan) => void
}

const periodEyebrowMap = {
  day: '每日计划',
  week: '每周计划',
  month: '每月计划',
} as const

const periodShortMap = {
  day: '今日已达成',
  week: '本周已达成',
  month: '本月已达成',
} as const

export function HabitPlanTabs({
  selectedScope,
  onSelectScope,
  onNewPlan,
  onEditPlan,
  onDeletePlan,
}: HabitPlanTabsProps) {
  const habitPlans = usePrototypeStore((state) => state.habitPlans)
  const independentHabits = usePrototypeStore((state) => state.independentHabits)
  const checkIns = usePrototypeStore((state) => state.checkIns)
  const reorderHabitPlans = usePrototypeStore((state) => state.reorderHabitPlans)
  const { draggingId: draggingPlanId, getItemProps: getPlanDragProps } =
    useLongPressReorder({
      dataAttr: 'data-plan-reorder-id',
      onReorder: (activeId, overId) => reorderHabitPlans(activeId, overId),
    })
  const [planMenuOpen, setPlanMenuOpen] = useState(false)
  const planMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!planMenuOpen) return
    const onPointerDown = (event: MouseEvent) => {
      if (planMenuRef.current && !planMenuRef.current.contains(event.target as Node)) {
        setPlanMenuOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPlanMenuOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [planMenuOpen])

  const isAllScope = selectedScope === 'all'
  const isIndependentScope = selectedScope === 'independent'
  const activePlan =
    !isAllScope && !isIndependentScope
      ? habitPlans.find((p) => p.id === selectedScope)
      : undefined
  const activeIndependentHabits = independentHabits.filter((h) => !h.archivedAt)
  const allHabitsCount =
    habitPlans.reduce(
      (sum, plan) => sum + plan.habits.filter((h) => !h.archivedAt).length,
      0,
    ) + activeIndependentHabits.length
  const now = new Date()

  // Calculate overall stats dynamically for whichever plan (or independent group) is selected
  const activeHabits = (activePlan ? activePlan.habits : independentHabits).filter(
    (h) => !h.archivedAt,
  )
  const progressResults = isAllScope
    ? []
    : activeHabits.map((h) =>
        calculateHabitProgress(
          h,
          checkIns,
          now,
          activePlan ? (activePlan.schedule ?? { period: 'week', interval: 1 }) : h.schedule,
        ),
      )
  const completedHabitsCount = progressResults.filter(
    (r) => r.periodTarget > 0 && r.periodProgress >= r.periodTarget,
  ).length
  const overviewPercent =
    activeHabits.length > 0
      ? Math.round((completedHabitsCount / activeHabits.length) * 100)
      : 0

  const planPeriod = activePlan?.schedule?.period ?? 'week'

  return (
    <div className="space-y-3.5">
      {/* 3. Plan Selection — single-row calm horizontal strip with default 「全部」 quick check-in scope */}
      <div className="flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="计划分组"
          className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5 scrollbar-none"
        >
          <button
            type="button"
            role="tab"
            aria-selected={isAllScope}
            onClick={() => {
              onSelectScope('all')
              setPlanMenuOpen(false)
            }}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] transition-colors ${
              isAllScope
                ? 'bg-accent-soft font-semibold text-accent-strong'
                : 'text-secondary hover:bg-subtle/70 hover:text-primary font-medium'
            }`}
          >
            <span>全部</span>
            <span className="text-xs opacity-70 tabular-nums">{allHabitsCount}</span>
          </button>
          {habitPlans.map((plan) => {
            const isActive = !isAllScope && !isIndependentScope && plan.id === activePlan?.id
            const isDragging = draggingPlanId === plan.id
            const activeCount = plan.habits.filter((h) => !h.archivedAt).length
            return (
              <button
                key={plan.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                title="长按拖拽可调整计划顺序"
                {...getPlanDragProps(plan.id)}
                onClick={() => {
                  onSelectScope(plan.id)
                  setPlanMenuOpen(false)
                }}
                className={`inline-flex h-8 shrink-0 select-none items-center gap-1.5 rounded-full px-3 text-[13px] transition-all ${
                  isDragging
                    ? 'scale-105 bg-accent-strong font-semibold text-white shadow-md ring-2 ring-accent/40 touch-none'
                    : isActive
                      ? 'bg-accent-soft font-semibold text-accent-strong'
                      : 'text-secondary hover:bg-subtle/70 hover:text-primary font-medium'
                }`}
              >
                <PlanIcon className="hidden size-3.5 lg:block" />
                <span>{plan.name}</span>
                <span className="text-xs opacity-70 tabular-nums">{activeCount}</span>
              </button>
            )
          })}
          <button
            type="button"
            role="tab"
            aria-selected={isIndependentScope}
            onClick={() => {
              onSelectScope('independent')
              setPlanMenuOpen(false)
            }}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] transition-colors ${
              isIndependentScope
                ? 'bg-accent-soft font-semibold text-accent-strong'
                : 'text-secondary hover:bg-subtle/70 hover:text-primary font-medium'
            }`}
          >
            <span>独立习惯</span>
            <span className="text-xs opacity-70 tabular-nums">{activeIndependentHabits.length}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onNewPlan}
          className="hidden shrink-0 items-center gap-1.5 rounded-xl border border-soft bg-card px-3 py-1.5 text-xs font-medium text-secondary transition-colors hover:bg-subtle hover:text-primary lg:inline-flex"
        >
          <PlusIcon className="size-3.5" />
          <span>新建计划</span>
        </button>
      </div>

      {/* 4. Current Plan Cycle Overview — shown only when inspecting a specific plan or independent group */}
      {!isAllScope ? (
        <section
          aria-label="当前周期概览"
          className="sd-hero-sunlit relative px-4 py-3.5 sm:px-5 sm:py-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold tracking-[0.12em] text-accent">
                {activePlan ? periodEyebrowMap[planPeriod] : '自由节奏'}
              </p>
              <h2 className="sd-editorial-heading mt-0.5 truncate text-[17px] font-semibold text-primary sm:text-lg">
                {activePlan ? activePlan.name : '独立习惯'}
              </h2>
              <p className="mt-0.5 line-clamp-1 text-xs text-secondary">
                {activePlan
                  ? activePlan.description || '当前周期正在温和推进中。'
                  : '不归属计划的日常小事，按各自周期独立计算进度。'}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <div className="text-right">
                <strong className="block text-xl font-bold leading-none text-accent-strong tabular-nums">
                  {completedHabitsCount} / {activeHabits.length}
                </strong>
                <span className="mt-1 block text-[11px] text-secondary">
                  {activePlan ? periodShortMap[planPeriod] : '本周期已达成'}
                </span>
              </div>

              {activePlan ? (
                <div ref={planMenuRef} className="relative">
                  <button
                    type="button"
                    aria-label="当前计划操作"
                    aria-expanded={planMenuOpen}
                    onClick={() => setPlanMenuOpen((open) => !open)}
                    className="grid size-8 place-items-center rounded-lg text-base text-muted transition-colors hover:bg-subtle hover:text-primary"
                  >
                    ···
                  </button>
                  {planMenuOpen ? (
                    <div className="absolute right-0 top-full z-20 mt-1 w-32 rounded-xl border border-soft bg-card p-1 shadow-lg">
                      <button
                        type="button"
                        onClick={() => {
                          setPlanMenuOpen(false)
                          onEditPlan(activePlan)
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-primary hover:bg-subtle"
                      >
                        <EditIcon className="size-3.5 text-secondary" />
                        <span>编辑计划</span>
                      </button>
                      {habitPlans.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setPlanMenuOpen(false)
                            onDeletePlan(activePlan)
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-negative hover:bg-subtle"
                        >
                          <TrashIcon className="size-3.5" />
                          <span>删除计划</span>
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>

          <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-soft/75">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                activeHabits.length > 0 && completedHabitsCount === activeHabits.length
                  ? 'bg-positive'
                  : 'bg-accent'
              }`}
              style={{ width: `${overviewPercent}%` }}
            />
          </div>
        </section>
      ) : null}
    </div>
  )
}
