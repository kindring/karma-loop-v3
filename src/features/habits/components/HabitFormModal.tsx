import { useEffect, useRef, useState } from 'react'
import { useVisualViewport } from '../../../lib/useVisualViewport'
import { useBackHandler } from '../../../lib/native/backButton'
import {
  CheckCircleIcon,
  CloseIcon,
  PencilIcon,
  PlusIcon,
  TimerIcon,
} from '../../../components/icons'
import { HabitLibraryIcon } from '../../../components/icons/HabitLibraryIcon'
import { normalizeStoredHabitIconId } from '../../../components/icons/habitIconCatalog'
import { HabitIconPickerPanel } from './HabitIconPickerPanel'
import { TagMultiSelect } from '../../../components/TagMultiSelect'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'
import type {
  Habit,
  HabitVisualIconId,
  HabitPeriod,
  HabitPlan,
} from '../../../types/domain'
import {
  countAfterPeriodChange,
  defaultTargetCount,
  modeFields,
  modeOf,
  normalizeKarmaInputText,
  parseHabitKarmaInput,
  parseHabitStreakInputs,
  targetValidationError,
  toggleKarmaSign,
  type CheckInMode,
} from '../habitFormLogic'

interface HabitFormModalProps {
  isOpen: boolean
  initialHabit?: Habit | null
  initialPlanId?: string
  plans: HabitPlan[]
  onClose: () => void
  onSubmit: (habitData: Omit<Habit, 'id'>, targetPlanId: string) => void
}

type TargetType = Habit['target']['type']
const periodLabel: Record<HabitPeriod, string> = {
  day: '每天',
  week: '每周',
  month: '每月',
}

const checkInModeDescription: Record<CheckInMode, string> = {
  normal: '点击一次即完成，如早睡。',
  count: '每次打卡累加次数，如喝水。',
  timed: '记录执行时长，如阅读。',
}

const SORT_ORDER_OPTIONS = Array.from({ length: 100 }, (_, i) => i)
const DAY_START_HOUR_OPTIONS = Array.from({ length: 24 }, (_, i) => i)

export function HabitFormModal({
  isOpen,
  initialHabit,
  initialPlanId,
  plans,
  onClose,
  onSubmit,
}: HabitFormModalProps) {
  const tags = usePrototypeStore((state) => state.tags)
  const independentHabits = usePrototypeStore((state) => state.independentHabits)
  const addOrReuseTag = usePrototypeStore((state) => state.addOrReuseTag)

  const [selectedPlanId, setSelectedPlanId] = useState('')
  const [name, setName] = useState('')
  const [iconId, setIconId] = useState<HabitVisualIconId>('flower-pink')
  const [isIconPickerOpen, setIsIconPickerOpen] = useState(false)
  const [description, setDescription] = useState('')
  const [period, setPeriod] = useState<HabitPeriod>('week')
  const [targetType, setTargetType] = useState<TargetType>('completion-days')
  const [targetCountInput, setTargetCountInput] = useState('3')
  const [targetCountWasEdited, setTargetCountWasEdited] = useState(false)
  const modalRef = useRef<HTMLDivElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])
  const [karmaPointsInput, setKarmaPointsInput] = useState('5')
  const [streakEnabled, setStreakEnabled] = useState(false)
  const [streakBonusInput, setStreakBonusInput] = useState('1')
  const [streakCapInput, setStreakCapInput] = useState('5')
  const [checkInMode, setCheckInMode] = useState<CheckInMode>('normal')
  const [allowTimedMultiple, setAllowTimedMultiple] = useState(false)
  const [rewardTiming, setRewardTiming] = useState<'start' | 'end'>('end')
  const [expectedDurationMinutes, setExpectedDurationMinutes] = useState('30')
  const [sortOrder, setSortOrder] = useState(0)
  const [dayStartHour, setDayStartHour] = useState(0)
  const [tagIds, setTagIds] = useState<string[]>([])
  const [moreOpen, setMoreOpen] = useState(false)
  const [error, setError] = useState('')
  const visibleViewport = useVisualViewport(isOpen)
  useBackHandler(isOpen, onClose)

  const originalPlanId = initialHabit
    ? (plans.find((plan) =>
        plan.habits.some((habit) => habit.id === initialHabit.id),
      )?.id ?? '')
    : ''

  useEffect(() => {
    if (!isOpen) return
    const planId = initialHabit
      ? originalPlanId
      : plans.some((plan) => plan.id === initialPlanId)
        ? (initialPlanId ?? '')
        : ''
    const planPeriod =
      plans.find((plan) => plan.id === planId)?.schedule?.period ?? 'week'
    setSelectedPlanId(planId)
    setName(initialHabit?.name ?? '')
    setIconId(normalizeStoredHabitIconId(initialHabit?.iconId))
    setIsIconPickerOpen(false)
    setDescription(initialHabit?.description ?? '')
    setPeriod(initialHabit?.schedule.period ?? 'week')
    setTargetType(initialHabit?.target.type ?? 'completion-days')
    setTargetCountInput(
      String(initialHabit?.target.count ?? defaultTargetCount(planPeriod)),
    )
    setTargetCountWasEdited(false)
    setKarmaPointsInput(String(initialHabit?.karmaPoints ?? 5))
    const hasStreak = Boolean(
      initialHabit?.streakBonusPerPeriod &&
      initialHabit.streakBonusPerPeriod >= 1 &&
      initialHabit.streakBonusCap &&
      initialHabit.streakBonusCap >= 1,
    )
    setStreakEnabled(hasStreak)
    setStreakBonusInput(String(initialHabit?.streakBonusPerPeriod ?? 1))
    setStreakCapInput(String(initialHabit?.streakBonusCap ?? 5))
    setCheckInMode(initialHabit ? modeOf(initialHabit) : 'normal')
    setAllowTimedMultiple(initialHabit?.allowMultipleCheckInsPerDay ?? false)
    setRewardTiming(initialHabit?.rewardTiming ?? 'end')
    setExpectedDurationMinutes(String(initialHabit?.expectedDurationMinutes ?? 30))
    const groupActiveHabits = (
      planId
        ? (plans.find((plan) => plan.id === planId)?.habits ?? [])
        : independentHabits
    ).filter((h) => !h.archivedAt)
    const fallbackOrder = initialHabit
      ? Math.max(
          0,
          groupActiveHabits.findIndex((h) => h.id === initialHabit.id),
        )
      : groupActiveHabits.length
    const resolvedOrder =
      typeof initialHabit?.sortOrder === 'number' &&
      Number.isFinite(initialHabit.sortOrder)
        ? Math.max(0, Math.min(99, Math.floor(initialHabit.sortOrder)))
        : Math.max(0, Math.min(99, fallbackOrder))
    setSortOrder(resolvedOrder)
    const resolvedStartHour =
      typeof initialHabit?.dayStartHour === 'number' &&
      Number.isFinite(initialHabit.dayStartHour)
        ? Math.max(0, Math.min(23, Math.floor(initialHabit.dayStartHour)))
        : 0
    setDayStartHour(resolvedStartHour)
    setTagIds(initialHabit?.tagIds ?? [])
    setMoreOpen(
      Boolean(
        initialHabit &&
        (initialHabit.karmaPoints !== 5 ||
          hasStreak ||
          resolvedStartHour > 0 ||
          initialHabit.tagIds.length ||
          (initialHabit.timed &&
            (initialHabit.rewardTiming === 'start' ||
              initialHabit.allowMultipleCheckInsPerDay))),
      ),
    )
    setError('')
  }, [isOpen, initialHabit, initialPlanId, plans, independentHabits, originalPlanId])

  useEffect(() => {
    if (!isOpen) return
    previousFocusRef.current = document.activeElement as HTMLElement | null
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab' || !modalRef.current) return
      const controls = Array.from(
        modalRef.current.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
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
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      previousFocusRef.current?.focus()
    }
  }, [isOpen])

  if (!isOpen) return null

  const isEditing = Boolean(initialHabit)
  const selectedPlan = plans.find((plan) => plan.id === selectedPlanId)
  const effectivePeriod = selectedPlan
    ? (selectedPlan.schedule?.period ?? 'week')
    : period
  const parsedTargetCount =
    targetCountInput.trim() === '' ? Number.NaN : Number(targetCountInput)
  const targetError = targetValidationError(
    parsedTargetCount,
    targetType,
    effectivePeriod,
    selectedPlanId,
    originalPlanId,
    initialHabit,
  )

  const handlePlanChange = (nextPlanId: string) => {
    const nextPeriod =
      plans.find((plan) => plan.id === nextPlanId)?.schedule?.period ?? period
    setSelectedPlanId(nextPlanId)
    setTargetCountInput((current) => {
      if (isEditing || targetCountWasEdited) return current
      return String(
        countAfterPeriodChange(
          Number(current) || 0,
          nextPeriod,
          isEditing,
          targetCountWasEdited,
        ),
      )
    })
    if (isEditing && !nextPlanId && selectedPlan)
      setPeriod(selectedPlan.schedule?.period ?? 'week')
    setError('')
  }

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!name.trim()) {
      setError('请输入习惯名称')
      return
    }
    if (targetError) return

    const expectedMinutes = Number(expectedDurationMinutes)
    if (checkInMode === 'timed' && (!Number.isSafeInteger(expectedMinutes) || expectedMinutes < 1)) {
      setError('请输入大于 0 的整数分钟数')
      return
    }

    const parsedKarma = parseHabitKarmaInput(karmaPointsInput)
    if (!parsedKarma.ok) {
      setMoreOpen(true)
      setError(parsedKarma.error)
      return
    }

    const parsedStreak = parseHabitStreakInputs(
      streakEnabled,
      streakBonusInput,
      streakCapInput,
    )
    if (!parsedStreak.ok) {
      setMoreOpen(true)
      setError(parsedStreak.error)
      return
    }

    const { timed, allowMultipleCheckInsPerDay } = modeFields(
      checkInMode,
      allowTimedMultiple,
    )
    onSubmit(
      {
        name: name.trim(),
        iconId,
        description: description.trim() || undefined,
        schedule: {
          period: effectivePeriod,
          interval: initialHabit?.schedule.interval ?? 1,
        },
        target: {
          type: targetType,
          count: parsedTargetCount,
        },
        karmaPoints: parsedKarma.value,
        allowMultipleCheckInsPerDay,
        timed,
        expectedDurationMinutes: timed ? expectedMinutes : undefined,
        rewardTiming: timed ? rewardTiming : undefined,
        streakBonusPerPeriod: parsedStreak.streakBonusPerPeriod,
        streakBonusCap: parsedStreak.streakBonusCap,
        dayStartHour: dayStartHour > 0 ? dayStartHour : undefined,
        sortOrder,
        tagIds,
      },
      selectedPlanId,
    )
    onClose()
  }

  const activeError = error || targetError

  return (
    <div
      className="fixed inset-x-0 top-0 z-50 flex h-[100dvh] items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      style={
        visibleViewport
          ? { top: visibleViewport.top, height: visibleViewport.height }
          : undefined
      }
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="habit-modal-title"
    >
      <div
        ref={modalRef}
        className="habit-form-modal flex max-h-full w-full max-w-md flex-col rounded-t-2xl border border-b-0 border-soft bg-card text-primary shadow-2xl sm:max-h-[720px] sm:rounded-2xl sm:border-b"
        style={
          visibleViewport
            ? { maxHeight: Math.min(visibleViewport.height, 720) }
            : undefined
        }
      >
        <div className="flex shrink-0 items-center justify-between border-b border-soft/70 px-5 py-2.5">
          <h3 id="habit-modal-title" className="text-base font-semibold">
            {isEditing ? '编辑习惯' : '新建习惯'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="grid size-11 -mr-2 place-items-center rounded-xl text-secondary hover:bg-subtle hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
            aria-label="关闭"
          >
            <CloseIcon className="size-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 py-3.5">
            <div>
              <div className="grid grid-cols-[3rem_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1.5">
                <button
                  type="button"
                  onClick={() => setIsIconPickerOpen((open) => !open)}
                  aria-label="选择习惯图标"
                  aria-expanded={isIconPickerOpen}
                  className="group row-span-2 flex w-12 flex-col items-center gap-1 self-center rounded-xl text-secondary transition-transform hover:text-accent-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong active:scale-95"
                >
                  <span className="relative flex size-12 items-center justify-center rounded-xl border border-soft bg-page group-hover:border-accent group-hover:bg-subtle group-focus-visible:border-accent-strong group-active:bg-accent-soft">
                    <HabitLibraryIcon iconId={iconId} className="size-8" />
                    <span className="absolute -bottom-1 -right-1 flex size-4 items-center justify-center rounded-full border border-soft bg-card text-secondary group-hover:text-accent-strong">
                      <PencilIcon className="size-2.5" />
                    </span>
                  </span>
                  <span className="whitespace-nowrap text-[10px] leading-3">
                    换图标
                  </span>
                </button>
                <input
                  id="habit-name"
                  type="text"
                  aria-label="习惯名称"
                  aria-invalid={Boolean(error && !name.trim())}
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value)
                    setError('')
                  }}
                  placeholder="输入习惯名称"
                  autoFocus
                  className={`h-10 min-w-0 w-full rounded-xl border bg-card px-3 text-sm font-medium text-primary focus:border-accent focus:outline-none ${error && !name.trim() ? 'border-negative' : 'border-soft'}`}
                />
                <input
                  id="habit-description"
                  type="text"
                  aria-label="习惯说明"
                  placeholder="习惯说明"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  className="h-9 w-full rounded-xl border border-soft/55 bg-subtle/45 px-3 text-xs text-secondary placeholder:text-muted focus:border-accent/60 focus:bg-card focus:text-primary focus:outline-none"
                />
              </div>
              {isIconPickerOpen && (
                <HabitIconPickerPanel
                  habitName={name}
                  selectedIconId={iconId}
                  onSelect={(nextIconId) => {
                    setIconId(nextIconId)
                    setIsIconPickerOpen(false)
                  }}
                />
              )}
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="habit-plan"
                className="w-16 shrink-0 text-xs font-medium text-muted"
              >
                所属计划
              </label>
              <select
                id="habit-plan"
                value={selectedPlanId}
                onChange={(event) => handlePlanChange(event.target.value)}
                className="h-9 min-w-0 flex-1 rounded-xl border border-soft/70 bg-subtle/40 px-3 text-sm text-primary focus:border-accent focus:bg-card focus:outline-none"
              >
                <option value="">独立习惯</option>
                {plans.map((plan) => (
                  <option key={plan.id} value={plan.id}>
                    {plan.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="habit-sort-order"
                className="w-16 shrink-0 text-xs font-medium text-muted"
              >
                排序序号
              </label>
              <select
                id="habit-sort-order"
                value={sortOrder}
                onChange={(event) => setSortOrder(Number(event.target.value))}
                className="h-9 w-24 shrink-0 rounded-xl border border-soft/70 bg-subtle/40 px-2.5 text-sm text-primary tabular-nums focus:border-accent focus:bg-card focus:outline-none"
              >
                {SORT_ORDER_OPTIONS.map((num) => (
                  <option key={num} value={num}>
                    {num}
                  </option>
                ))}
              </select>
              <span className="text-[11px] text-muted">
                同组唯一，冲突项自动下移
              </span>
            </div>

            <div
              className="flex flex-wrap items-center gap-1.5 sm:gap-2"
              role="group"
              aria-label="目标"
            >
              <span className="w-16 shrink-0 text-xs font-medium text-muted">目标</span>
              {selectedPlanId ? (
                <span className="shrink-0 text-sm text-secondary">
                  {periodLabel[effectivePeriod]}
                </span>
              ) : (
                <select
                  value={period}
                  onChange={(event) => {
                    const nextPeriod = event.target.value as HabitPeriod
                    setPeriod(nextPeriod)
                    setTargetCountInput((current) => {
                      if (isEditing || targetCountWasEdited) return current
                      return String(
                        countAfterPeriodChange(
                          Number(current) || 0,
                          nextPeriod,
                          isEditing,
                          targetCountWasEdited,
                        ),
                      )
                    })
                    setError('')
                  }}
                  aria-label="目标周期"
                  className="h-10 w-[4.75rem] shrink-0 rounded-xl border border-soft bg-card px-2 text-sm text-primary focus:border-accent focus:outline-none sm:w-20"
                >
                  <option value="day">每天</option>
                  <option value="week">每周</option>
                  <option value="month">每月</option>
                </select>
              )}
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max="365"
                step="1"
                aria-invalid={Boolean(targetError)}
                value={targetCountInput}
                onChange={(event) => {
                  setTargetCountInput(event.target.value)
                  setTargetCountWasEdited(true)
                  setError('')
                }}
                aria-label="目标数值"
                className={`h-10 w-[3.75rem] min-w-0 shrink-0 rounded-xl border bg-card px-1.5 text-center text-sm text-primary tabular-nums focus:border-accent focus:outline-none sm:w-[4.5rem] ${targetError ? 'border-negative' : 'border-soft'}`}
              />
              <select
                value={targetType}
                onChange={(event) => {
                  setTargetType(event.target.value as TargetType)
                  setError('')
                }}
                aria-label="目标单位"
                className="h-10 w-[3.75rem] min-w-0 shrink-0 rounded-xl border border-soft bg-card px-1.5 text-sm text-primary focus:border-accent focus:outline-none sm:w-[4.25rem]"
              >
                <option value="completion-days">天</option>
                <option value="check-in-count">次</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="w-16 shrink-0 text-xs font-medium text-muted">
                打卡方式
              </span>
              <div
                className="flex min-w-44 flex-1 rounded-xl bg-subtle p-1"
                role="group"
                aria-label="打卡方式"
              >
                {(
                  [
                    ['normal', '完成', CheckCircleIcon],
                    ['count', '计数', PlusIcon],
                    ['timed', '计时', TimerIcon],
                  ] as const
                ).map(([value, label, ModeIcon]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      if (value === 'timed' && checkInMode !== 'timed')
                        setAllowTimedMultiple(checkInMode === 'count')
                      setCheckInMode(value)
                    }}
                    aria-pressed={checkInMode === value}
                    className={`flex h-9 min-w-0 flex-1 items-center justify-center gap-1 rounded-lg px-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong ${checkInMode === value ? 'bg-card font-medium text-primary shadow-sm' : 'text-secondary hover:text-primary'}`}
                  >
                    <ModeIcon className="size-3.5 shrink-0" />
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <p
              className="min-h-4 text-xs leading-4 text-secondary"
              aria-live="polite"
            >
              {checkInModeDescription[checkInMode]}
            </p>
            {checkInMode === 'timed' ? (
              <div className="flex items-center gap-2">
                <label htmlFor="habit-expected-minutes" className="shrink-0 text-sm text-secondary">期望时长（分钟）</label>
                <input
                  id="habit-expected-minutes"
                  type="number"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  value={expectedDurationMinutes}
                  onChange={(event) => { setExpectedDurationMinutes(event.target.value); setError('') }}
                  className="h-10 w-24 min-w-0 rounded-xl border border-soft bg-card px-3 text-sm text-primary tabular-nums focus:border-accent focus:outline-none"
                />
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => setMoreOpen((open) => !open)}
              aria-expanded={moreOpen}
              className="flex min-h-10 w-full items-center justify-between border-t border-soft/65 pt-2.5 text-left text-xs font-medium text-secondary transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
            >
              <span className="text-accent-strong">更多设置</span>
              <span className="flex items-center gap-1.5 text-[11px] text-muted tabular-nums">
                {!moreOpen ? (
                  <span>
                    Karma {karmaPointsInput.startsWith('-') ? karmaPointsInput : `+${karmaPointsInput || '0'}`}
                    {tagIds.length > 0 ? ` · ${tagIds.length} 标签` : ''}
                  </span>
                ) : null}
                <span aria-hidden="true">{moreOpen ? '⌃' : '⌄'}</span>
              </span>
            </button>
            {moreOpen && (
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="habit-karma"
                    className="mb-1.5 block text-sm text-secondary"
                  >
                    单次打卡 Karma 奖励
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setKarmaPointsInput((current) =>
                          toggleKarmaSign(current),
                        )
                        setError('')
                      }}
                      aria-label="切换 Karma 正负"
                      className="h-10 shrink-0 rounded-xl border border-soft bg-subtle px-3 text-sm font-medium text-primary hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong active:scale-95"
                    >
                      +/-
                    </button>
                    <input
                      id="habit-karma"
                      type="text"
                      autoComplete="off"
                      spellCheck={false}
                      value={karmaPointsInput}
                      onChange={(event) => {
                        setKarmaPointsInput(
                          normalizeKarmaInputText(event.target.value),
                        )
                        setError('')
                      }}
                      placeholder="输入整数，可为负数"
                      className="h-10 min-w-0 flex-1 rounded-xl border border-soft bg-card px-3 text-sm text-primary focus:border-accent focus:outline-none"
                    />
                  </div>
                </div>
                <div className="space-y-2 rounded-xl border border-soft bg-subtle/40 p-3">
                  <label className="flex items-center gap-2 text-sm text-primary">
                    <input
                      type="checkbox"
                      checked={streakEnabled}
                      onChange={(event) => {
                        setStreakEnabled(event.target.checked)
                        setError('')
                      }}
                    />
                    开启连胜加成
                  </label>
                  {streakEnabled ? (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block text-xs text-secondary">
                          每周期加成
                          <input
                            id="habit-streak-bonus"
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            value={streakBonusInput}
                            onChange={(event) => {
                              setStreakBonusInput(
                                normalizeKarmaInputText(event.target.value),
                              )
                              setError('')
                            }}
                            className="mt-1 h-9 w-full min-w-0 rounded-lg border border-soft bg-card px-2.5 text-sm text-primary focus:border-accent focus:outline-none"
                          />
                        </label>
                        <label className="block text-xs text-secondary">
                          封顶阶数
                          <input
                            id="habit-streak-cap"
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            value={streakCapInput}
                            onChange={(event) => {
                              setStreakCapInput(
                                normalizeKarmaInputText(event.target.value),
                              )
                              setError('')
                            }}
                            className="mt-1 h-9 w-full min-w-0 rounded-lg border border-soft bg-card px-2.5 text-sm text-primary focus:border-accent focus:outline-none"
                          />
                        </label>
                      </div>
                      {(() => {
                        const preview = parseHabitStreakInputs(
                          true,
                          streakBonusInput,
                          streakCapInput,
                        )
                        if (!preview.ok || !preview.streakBonusPerPeriod || !preview.streakBonusCap) {
                          return null
                        }
                        const maxBonus =
                          preview.streakBonusPerPeriod * preview.streakBonusCap
                        return (
                          <p className="text-xs text-secondary">
                            连续达标后下周期起每次额外 +{preview.streakBonusPerPeriod}，封顶 +{maxBonus}
                          </p>
                        )
                      })()}
                    </>
                  ) : null}
                </div>
                {checkInMode === 'timed' && (
                  <div className="space-y-2.5 rounded-xl border border-soft bg-subtle/40 p-3">
                    <label className="flex items-center gap-2 text-sm text-primary">
                      <input
                        type="checkbox"
                        checked={allowTimedMultiple}
                        onChange={(event) =>
                          setAllowTimedMultiple(event.target.checked)
                        }
                      />
                      单日多次
                    </label>
                    <div>
                      <label
                        htmlFor="habit-reward-timing"
                        className="mb-1.5 block text-xs text-secondary"
                      >
                        Karma 奖励时间
                      </label>
                      <select
                        id="habit-reward-timing"
                        value={rewardTiming}
                        onChange={(event) =>
                          setRewardTiming(event.target.value as 'start' | 'end')
                        }
                        className="h-10 w-full rounded-xl border border-soft bg-card px-3 text-sm text-primary focus:border-accent focus:outline-none"
                      >
                        <option value="start">开始时</option>
                        <option value="end">结束时</option>
                      </select>
                    </div>
                  </div>
                )}
                <div className="space-y-1.5 rounded-xl border border-soft bg-subtle/40 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="habit-day-start-hour"
                      className="text-xs font-medium text-primary"
                    >
                      自定义天周期起始时间
                    </label>
                    <select
                      id="habit-day-start-hour"
                      value={dayStartHour}
                      onChange={(event) => setDayStartHour(Number(event.target.value))}
                      className="h-8 rounded-lg border border-soft bg-card px-2 text-xs text-primary tabular-nums focus:border-accent focus:outline-none"
                    >
                      {DAY_START_HOUR_OPTIONS.map((hour) => (
                        <option key={hour} value={hour}>
                          {String(hour).padStart(2, '0')}:00
                          {hour === 0 ? '（默认）' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <p className="text-[11px] text-secondary">
                    {dayStartHour === 0
                      ? '按自然日 00:00 至次日 00:00 计算。'
                      : `当日 ${String(dayStartHour).padStart(2, '0')}:00 至次日 ${String(dayStartHour).padStart(2, '0')}:00 算作同一天。`}
                  </p>
                </div>

                <TagMultiSelect
                  label="关联标签"
                  scene="habit"
                  tags={tags}
                  selectedTagIds={tagIds}
                  onChange={setTagIds}
                  onCreate={(tagName, points) => addOrReuseTag(tagName, points)}
                />
              </div>
            )}
          </div>
          <div className="shrink-0 border-t border-soft/70 bg-card px-5 pb-[max(0.875rem,var(--kl-safe-bottom))] pt-3">
            {activeError ? (
              <p role="alert" className="mb-2 text-xs font-medium text-negative">
                {activeError}
              </p>
            ) : null}
            <button
              type="submit"
              className="h-11 w-full rounded-xl bg-accent-strong px-4 text-sm font-medium text-white hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong focus-visible:ring-offset-1"
            >
              {isEditing ? '保存' : '创建'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
