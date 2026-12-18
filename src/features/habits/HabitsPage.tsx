import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CalendarIcon, PlanIcon, PlusIcon, TagIcon } from '../../components/icons'
import { C2EmptyGardenScene } from '../../components/soft-doodle/C2ArtAssets'
import { TagManagementModal } from '../../components/TagManagementModal'
import { calculateHabitProgress } from '../../lib/habitProgress'
import { useLongPressReorder } from '../../lib/useLongPressReorder'
import { useBackHandler } from '../../lib/native/backButton'
import { usePrototypeStore } from '../../stores/usePrototypeStore'
import type { Habit, HabitPlan } from '../../types/domain'
import { VisionsPanel } from '../visions/VisionsPanel'
import { DeleteConfirmDialog } from './components/DeleteConfirmDialog'
import { HabitCard } from './components/HabitCard'
import { HabitCalendar } from './components/HabitCalendar'
import { HabitTotalCalendar } from './components/HabitTotalCalendar'
import { HabitFormModal } from './components/HabitFormModal'
import { HabitPlanTabs, type HabitPlanScope } from './components/HabitPlanTabs'
import { PlanFormModal } from './components/PlanFormModal'

export function HabitsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab: 'habits' | 'visions' =
    searchParams.get('tab') === 'visions' ? 'visions' : 'habits'
  const [, setTodayKey] = useState(() => new Date().toDateString())
  useEffect(() => {
    const timer = window.setInterval(() => setTodayKey(new Date().toDateString()), 30_000)
    return () => window.clearInterval(timer)
  }, [])
  const habitPlans = usePrototypeStore((state) => state.habitPlans)
  const independentHabits = usePrototypeStore((state) => state.independentHabits)
  const checkIns = usePrototypeStore((state) => state.checkIns)
  const visionsCount = usePrototypeStore(
    (state) => state.visions.filter((item) => item.status !== 'done').length,
  )
  const activePlanId = usePrototypeStore((state) => state.activePlanId)
  const setActivePlanId = usePrototypeStore((state) => state.setActivePlanId)
  const addHabit = usePrototypeStore((state) => state.addHabit)
  const updateHabit = usePrototypeStore((state) => state.updateHabit)
  const deleteHabit = usePrototypeStore((state) => state.deleteHabit)
  const restoreHabit = usePrototypeStore((state) => state.restoreHabit)
  const reorderHabits = usePrototypeStore((state) => state.reorderHabits)
  const addHabitPlan = usePrototypeStore((state) => state.addHabitPlan)
  const updateHabitPlan = usePrototypeStore((state) => state.updateHabitPlan)
  const deleteHabitPlan = usePrototypeStore((state) => state.deleteHabitPlan)
  const [showArchived, setShowArchived] = useState(false)
  const { draggingId: draggingHabitId, getItemProps: getHabitDragProps } =
    useLongPressReorder({
      dataAttr: 'data-habit-reorder-id',
      groupAttr: 'data-habit-reorder-group',
      onReorder: (activeId, overId, group) => {
        if (group) reorderHabits(group, activeId, overId)
      },
    })

  const rawPlanParam = searchParams.get('plan')
  const selectedScope: HabitPlanScope =
    !rawPlanParam
      ? 'all'
      : rawPlanParam === 'independent'
        ? 'independent'
        : habitPlans.some((p) => p.id === rawPlanParam)
          ? rawPlanParam
          : 'all'
  const selectedPlan =
    selectedScope !== 'all' && selectedScope !== 'independent'
      ? habitPlans.find((p) => p.id === selectedScope)
      : undefined

  const handleSelectScope = (scope: HabitPlanScope) => {
    if (scope === 'all') {
      setSearchParams({})
    } else if (scope === 'independent') {
      setSearchParams({ plan: 'independent' })
      setActivePlanId('')
    } else {
      setSearchParams({ plan: scope })
      setActivePlanId(scope)
    }
  }

  const [moreMenuOpen, setMoreMenuOpen] = useState(false)
  const moreMenuRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!moreMenuOpen) return
    const onPointerDown = (event: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) {
        setMoreMenuOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMoreMenuOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [moreMenuOpen])

  // Tag Modal State
  const [isTagModalOpen, setIsTagModalOpen] = useState(false)

  // Habit Modal State
  const [isHabitModalOpen, setIsHabitModalOpen] = useState(false)
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null)

  // Plan Modal State
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false)
  const [editingPlan, setEditingPlan] = useState<HabitPlan | null>(null)

  // Delete Confirm State
  const [deletingHabit, setDeletingHabit] = useState<Habit | null>(null)
  const [deletingPlan, setDeletingPlan] = useState<HabitPlan | null>(null)
  const [calendarHabitId, setCalendarHabitId] = useState<string | null>(null)
  const [showTotalCalendar, setShowTotalCalendar] = useState(false)
  useBackHandler(Boolean(calendarHabitId), () => setCalendarHabitId(null))
  useBackHandler(showTotalCalendar, () => setShowTotalCalendar(false))

  const handleOpenNewHabit = () => {
    setEditingHabit(null)
    setIsHabitModalOpen(true)
  }

  const handleOpenEditHabit = (habit: Habit) => {
    setEditingHabit(habit)
    setIsHabitModalOpen(true)
  }

  const handleHabitSubmit = (
    habitData: Omit<Habit, 'id'>,
    targetPlanId: string,
  ) => {
    if (editingHabit) {
      updateHabit(editingHabit.id, habitData, targetPlanId)
    } else {
      addHabit(targetPlanId, habitData)
    }
    if (targetPlanId !== activePlanId) {
      setActivePlanId(targetPlanId)
    }
    if (selectedScope !== 'all') {
      const targetScope: HabitPlanScope = targetPlanId || 'independent'
      if (targetScope !== selectedScope) {
        setSearchParams({ plan: targetScope })
      }
    }
  }

  const handleOpenNewPlan = () => {
    setEditingPlan(null)
    setIsPlanModalOpen(true)
  }

  const handleOpenEditPlan = (plan: HabitPlan) => {
    setEditingPlan(plan)
    setIsPlanModalOpen(true)
  }

  const handlePlanSubmit = (data: {
    name: string
    description?: string
    schedule: NonNullable<HabitPlan['schedule']>
    sortOrder: number
  }) => {
    if (editingPlan) {
      updateHabitPlan(editingPlan.id, data)
    } else {
      const newPlanId = addHabitPlan(
        data.name,
        data.description,
        data.schedule.period,
        data.sortOrder,
      )
      handleSelectScope(newPlanId)
    }
  }

  const now = new Date()
  const activeIndependentHabits = independentHabits.filter((h) => !h.archivedAt)
  const habits = (selectedPlan ? selectedPlan.habits : independentHabits).filter(
    (h) => !h.archivedAt,
  )
  const allHabits = [
    ...habitPlans.flatMap((plan) => plan.habits),
    ...independentHabits,
  ]
  const archivedHabitItems = [
    ...habitPlans.flatMap((plan) =>
      plan.habits
        .filter((h) => Boolean(h.archivedAt))
        .map((habit) => ({ habit, planName: plan.name })),
    ),
    ...independentHabits
      .filter((h) => Boolean(h.archivedAt))
      .map((habit) => ({ habit, planName: '独立习惯' })),
  ]
  const allHabitGroups = [
    ...habitPlans
      .map((plan) => {
        const activePlanHabits = plan.habits.filter((h) => !h.archivedAt)
        const planSchedule = plan.schedule ?? { period: 'week' as const, interval: 1 }
        const completedCount = activePlanHabits.filter((habit) => {
          const progress = calculateHabitProgress(habit, checkIns, now, planSchedule)
          return progress.periodTarget > 0 && progress.periodProgress >= progress.periodTarget
        }).length
        return {
          id: plan.id,
          scope: plan.id as HabitPlanScope,
          title: plan.name,
          habits: activePlanHabits,
          completedCount,
        }
      })
      .filter((group) => group.habits.length > 0),
    ...(activeIndependentHabits.length > 0
      ? [
          {
            id: 'independent',
            scope: 'independent' as HabitPlanScope,
            title: '独立习惯',
            habits: activeIndependentHabits,
            completedCount: activeIndependentHabits.filter((habit) => {
              const progress = calculateHabitProgress(habit, checkIns, now, habit.schedule)
              return progress.periodTarget > 0 && progress.periodProgress >= progress.periodTarget
            }).length,
          },
        ]
      : []),
  ]
  const defaultModalPlanId =
    selectedScope === 'independent'
      ? ''
      : selectedPlan
        ? selectedPlan.id
        : activePlanId || habitPlans[0]?.id || ''
  const calendarHabit = allHabits.find((habit) => habit.id === calendarHabitId)

  if (showTotalCalendar) {
    return (
      <HabitTotalCalendar
        habits={allHabits}
        onBack={() => setShowTotalCalendar(false)}
      />
    )
  }

  return (
    <div className="space-y-4 lg:space-y-5">
      {calendarHabit ? (
        <HabitCalendar
          key={calendarHabit.id}
          habit={calendarHabit}
          onBack={() => setCalendarHabitId(null)}
          onEdit={handleOpenEditHabit}
          onDelete={(habit) => setDeletingHabit(habit)}
        />
      ) : (
        <>
          {/* 1. 紧凑标题与主操作（移动端低频入口收进「···」；桌面端保留快捷按钮） */}
          <header className="flex items-center justify-between gap-3">
            <h1 className="sd-editorial-heading text-[26px] font-semibold tracking-tight text-primary lg:text-[32px]">
              {activeTab === 'visions' ? '长期愿景' : '习惯'}
            </h1>

            {activeTab === 'habits' ? (
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowTotalCalendar(true)}
                  className="hidden items-center gap-1.5 rounded-xl border border-soft bg-card px-3 py-2 text-xs font-medium text-secondary transition-colors hover:bg-subtle hover:text-primary lg:inline-flex"
                >
                  <CalendarIcon className="size-4 text-accent-strong" />
                  <span>总月历</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsTagModalOpen(true)}
                  className="hidden items-center gap-1.5 rounded-xl border border-soft bg-card px-3 py-2 text-xs font-medium text-secondary transition-colors hover:bg-subtle hover:text-primary lg:inline-flex"
                  title="管理全局标签与 Karma"
                >
                  <TagIcon className="size-4 text-accent-strong" />
                  <span>管理标签</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenNewHabit}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-accent-strong px-3.5 text-[13px] font-semibold text-white transition-all hover:bg-accent active:scale-95 lg:h-10 lg:rounded-xl lg:px-4 lg:text-sm"
                >
                  <PlusIcon className="size-3.5 lg:size-4" />
                  <span>新建</span>
                </button>

                <div ref={moreMenuRef} className="relative lg:hidden">
                  <button
                    type="button"
                    aria-label="更多习惯管理选项"
                    aria-expanded={moreMenuOpen}
                    onClick={() => setMoreMenuOpen((open) => !open)}
                    className="grid size-9 place-items-center rounded-full border border-soft bg-card/85 text-base text-secondary transition-colors hover:bg-subtle hover:text-primary"
                  >
                    ···
                  </button>
                  {moreMenuOpen ? (
                    <div className="absolute right-0 top-full z-30 mt-1.5 w-36 rounded-2xl border border-soft bg-card p-1.5 shadow-lg">
                      <button
                        type="button"
                        onClick={() => {
                          setMoreMenuOpen(false)
                          setShowTotalCalendar(true)
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-primary hover:bg-subtle"
                      >
                        <CalendarIcon className="size-4 text-accent-strong" />
                        <span>总月历</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMoreMenuOpen(false)
                          setIsTagModalOpen(true)
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-primary hover:bg-subtle"
                      >
                        <TagIcon className="size-4 text-accent-strong" />
                        <span>管理标签</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMoreMenuOpen(false)
                          handleOpenNewPlan()
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-primary hover:bg-subtle"
                      >
                        <PlanIcon className="size-4 text-accent-strong" />
                        <span>新建计划</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </header>

          {/* 2. 习惯 / 长期愿景轻量切换 */}
          <div
            role="tablist"
            aria-label="习惯页视图"
            className="flex gap-6 border-b border-soft/80"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'habits'}
              onClick={() => setSearchParams({})}
              className={`relative pb-2.5 text-sm transition-colors ${
                activeTab === 'habits'
                  ? 'font-semibold text-primary after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-accent-strong'
                  : 'font-medium text-secondary hover:text-primary'
              }`}
            >
              习惯
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'visions'}
              onClick={() => setSearchParams({ tab: 'visions' })}
              className={`relative inline-flex items-center gap-1.5 pb-2.5 text-sm transition-colors ${
                activeTab === 'visions'
                  ? 'font-semibold text-primary after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-accent-strong'
                  : 'font-medium text-secondary hover:text-primary'
              }`}
            >
              <span>长期愿景</span>
              {visionsCount > 0 ? (
                <span className="text-xs font-normal text-muted tabular-nums">
                  {visionsCount}
                </span>
              ) : null}
            </button>
          </div>

          {activeTab === 'visions' ? (
            <VisionsPanel />
          ) : (
            <>
              {/* 3. 计划选择（默认「全部」；点选具体计划时下方呈现周期概览） */}
              <HabitPlanTabs
                selectedScope={selectedScope}
                onSelectScope={handleSelectScope}
                onNewPlan={handleOpenNewPlan}
                onEditPlan={handleOpenEditPlan}
                onDeletePlan={(plan) => setDeletingPlan(plan)}
              />

              {/* 5. 紧凑习惯列表（全部视图按所属计划轻量分组展开；单计划视图直接列示） */}
              {selectedScope === 'all' ? (
                allHabitGroups.length > 0 ? (
                  <div className="space-y-4 lg:space-y-5">
                    {allHabitGroups.map((group) => (
                      <section key={group.id} aria-label={group.title} className="space-y-1.5">
                        <button
                          type="button"
                          onClick={() => handleSelectScope(group.scope)}
                          className="group flex w-full items-center justify-between px-1 py-0.5 text-left transition-colors"
                        >
                          <span className="text-xs font-semibold tracking-wide text-secondary group-hover:text-accent-strong">
                            {group.title}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted tabular-nums group-hover:text-accent-strong">
                            <span>
                              {group.completedCount} / {group.habits.length}
                            </span>
                            <span aria-hidden="true" className="text-xs leading-none opacity-70">
                              ›
                            </span>
                          </span>
                        </button>
                        <div className="sd-card-bright divide-y divide-soft/55 overflow-hidden lg:grid lg:grid-cols-2 lg:items-stretch lg:gap-5 lg:divide-y-0 lg:overflow-visible lg:border-0 lg:bg-transparent lg:shadow-none xl:grid-cols-3">
                          {group.habits.map((habit) => (
                            <div
                              key={habit.id}
                              {...getHabitDragProps(habit.id, group.id)}
                              className={`transition-transform ${
                                draggingHabitId === habit.id
                                  ? 'relative z-10 scale-[1.02] rounded-2xl ring-2 ring-accent/50 shadow-md touch-none'
                                  : ''
                              }`}
                            >
                              <HabitCard
                                habit={habit}
                                onEdit={handleOpenEditHabit}
                                onDelete={(h) => setDeletingHabit(h)}
                                onOpenCalendar={(h) => setCalendarHabitId(h.id)}
                              />
                            </div>
                          ))}
                        </div>
                      </section>
                    ))}
                    <p className="pt-0.5 text-center text-[11px] text-muted">
                      轻点查看月历与编辑 · 长按计划或习惯卡片可拖拽排序
                    </p>
                  </div>
                ) : (
                  <div className="sd-card-bright px-6 py-10 text-center">
                    <C2EmptyGardenScene className="mx-auto h-24 w-36" />
                    <h3 className="mt-4 text-base font-semibold text-primary">
                      暂无习惯
                    </h3>
                    <p className="mx-auto mt-1 max-w-sm text-xs text-secondary">
                      添加一个习惯，设定周期目标与 Karma 奖励，开始有秩序的每一天。
                    </p>
                    <button
                      type="button"
                      onClick={handleOpenNewHabit}
                      className="mt-5 inline-flex items-center gap-2 rounded-xl bg-accent-strong px-4 py-2 text-xs font-medium text-white shadow-sm transition-all hover:bg-accent"
                    >
                      <PlusIcon className="size-4" />
                      <span>添加第一个习惯</span>
                    </button>
                  </div>
                )
              ) : habits.length > 0 ? (
                <div className="space-y-2">
                  <div className="sd-card-bright divide-y divide-soft/55 overflow-hidden lg:grid lg:grid-cols-2 lg:items-stretch lg:gap-5 lg:divide-y-0 lg:overflow-visible lg:border-0 lg:bg-transparent lg:shadow-none xl:grid-cols-3">
                    {habits.map((habit) => {
                      const groupKey = selectedPlan ? selectedPlan.id : 'independent'
                      return (
                        <div
                          key={habit.id}
                          {...getHabitDragProps(habit.id, groupKey)}
                          className={`transition-transform ${
                            draggingHabitId === habit.id
                              ? 'relative z-10 scale-[1.02] rounded-2xl ring-2 ring-accent/50 shadow-md touch-none'
                              : ''
                          }`}
                        >
                          <HabitCard
                            habit={habit}
                            onEdit={handleOpenEditHabit}
                            onDelete={(h) => setDeletingHabit(h)}
                            onOpenCalendar={(h) => setCalendarHabitId(h.id)}
                          />
                        </div>
                      )
                    })}
                  </div>
                  <p className="pt-0.5 text-center text-[11px] text-muted">
                    轻点查看月历与编辑 · 长按计划或习惯卡片可拖拽排序
                  </p>
                </div>
              ) : (
                <div className="sd-card-bright px-6 py-10 text-center">
                  <C2EmptyGardenScene className="mx-auto h-24 w-36" />
                  <h3 className="mt-4 text-base font-semibold text-primary">
                    {selectedPlan ? '当前计划暂无习惯' : '暂无独立习惯'}
                  </h3>
                  <p className="mx-auto mt-1 max-w-sm text-xs text-secondary">
                    添加一个习惯，设定周期目标与 Karma 奖励，开始有秩序的每一天。
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenNewHabit}
                    className="mt-5 inline-flex items-center gap-2 rounded-xl bg-accent-strong px-4 py-2 text-xs font-medium text-white shadow-sm transition-all hover:bg-accent"
                  >
                    <PlusIcon className="size-4" />
                    <span>添加第一个习惯</span>
                  </button>
                </div>
              )}

              {archivedHabitItems.length > 0 ? (
                <section className="sd-card-bright overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowArchived((prev) => !prev)}
                    className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-secondary transition-colors hover:bg-subtle/60 hover:text-primary"
                  >
                    <span>已归档习惯（{archivedHabitItems.length}）</span>
                    <span className="text-muted">{showArchived ? '收起' : '展开复原'}</span>
                  </button>
                  {showArchived ? (
                    <div className="divide-y divide-soft/60 border-t border-soft/60">
                      {archivedHabitItems.map(({ habit, planName }) => (
                        <div
                          key={habit.id}
                          className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium text-primary">
                              {habit.name}
                            </div>
                            <div className="text-[11px] text-muted">
                              原属：{planName} · 历史打卡已完整保留
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setCalendarHabitId(habit.id)}
                              className="rounded-lg border border-soft bg-subtle/60 px-2.5 py-1 text-xs font-medium text-secondary hover:bg-subtle hover:text-primary"
                            >
                              月历
                            </button>
                            <button
                              type="button"
                              onClick={() => restoreHabit(habit.id)}
                              className="rounded-lg bg-accent-strong px-3 py-1 text-xs font-semibold text-white hover:bg-accent"
                            >
                              复原
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </section>
              ) : null}
            </>
          )}
        </>
      )}

      {/* Modals & Dialogs (kept mounted even inside HabitCalendar so detail Edit/Delete work seamlessly) */}
      <HabitFormModal
        isOpen={isHabitModalOpen}
        initialHabit={editingHabit}
        initialPlanId={defaultModalPlanId}
        plans={habitPlans}
        onClose={() => setIsHabitModalOpen(false)}
        onSubmit={handleHabitSubmit}
      />

      <PlanFormModal
        isOpen={isPlanModalOpen}
        initialPlan={editingPlan}
        defaultSortOrder={
          editingPlan
            ? Math.max(
                0,
                habitPlans.findIndex((plan) => plan.id === editingPlan.id),
              )
            : habitPlans.length
        }
        onClose={() => setIsPlanModalOpen(false)}
        onSubmit={handlePlanSubmit}
      />

      <DeleteConfirmDialog
        isOpen={Boolean(deletingHabit)}
        title="归档习惯"
        message={`确定要归档习惯「${deletingHabit?.name}」吗？所有历史打卡记录将被完整保留，你随时可以在底部「已归档习惯」中复原它。`}
        onConfirm={() => {
          if (deletingHabit) {
            if (calendarHabitId === deletingHabit.id) setCalendarHabitId(null)
            deleteHabit(deletingHabit.id)
            setDeletingHabit(null)
          }
        }}
        onCancel={() => setDeletingHabit(null)}
      />

      <DeleteConfirmDialog
        isOpen={Boolean(deletingPlan)}
        title="删除习惯计划"
        message={`确定要删除计划「${deletingPlan?.name}」吗？该操作将同时移除该计划与其下习惯配置。`}
        onConfirm={() => {
          if (deletingPlan) {
            if (selectedScope === deletingPlan.id) {
              setSearchParams({})
            }
            deleteHabitPlan(deletingPlan.id)
            setDeletingPlan(null)
          }
        }}
        onCancel={() => setDeletingPlan(null)}
      />

      <TagManagementModal
        isOpen={isTagModalOpen}
        onClose={() => setIsTagModalOpen(false)}
      />
    </div>
  )
}
