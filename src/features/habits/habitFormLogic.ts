import type { Habit, HabitPeriod } from '../../types/domain'

export type CheckInMode = 'normal' | 'count' | 'timed'

const defaultCounts: Record<HabitPeriod, number> = {
  day: 1,
  week: 3,
  month: 12,
}

export function defaultTargetCount(period: HabitPeriod): number {
  return defaultCounts[period]
}

export function countAfterPeriodChange(
  count: number,
  period: HabitPeriod,
  isEditing: boolean,
  countWasEdited: boolean,
): number {
  return isEditing || countWasEdited ? count : defaultTargetCount(period)
}

export function modeOf(
  habit: Pick<Habit, 'timed' | 'allowMultipleCheckInsPerDay'>,
): CheckInMode {
  if (habit.timed) return 'timed'
  return habit.allowMultipleCheckInsPerDay ? 'count' : 'normal'
}

export function modeFields(mode: CheckInMode, allowTimedMultiple: boolean) {
  return {
    timed: mode === 'timed',
    allowMultipleCheckInsPerDay:
      mode === 'timed' ? allowTimedMultiple : mode === 'count',
  }
}

export function targetValidationError(
  count: number,
  type: Habit['target']['type'],
  period: HabitPeriod,
  selectedPlanId: string,
  originalPlanId: string,
  initialHabit?: Pick<Habit, 'target' | 'schedule'> | null,
  now = new Date(),
): string {
  const unchangedEdit =
    initialHabit &&
    type === initialHabit.target.type &&
    count === initialHabit.target.count &&
    selectedPlanId === originalPlanId &&
    (selectedPlanId || period === initialHabit.schedule.period)
  if (unchangedEdit) return ''
  if (!Number.isInteger(count) || count < 1 || count > 365)
    return '请输入 1 至 365 的目标数值'

  const availableDays =
    period === 'day'
      ? 1
      : period === 'week'
        ? 7
        : new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
  if (type === 'completion-days' && count > availableDays)
    return `${period === 'day' ? '每天' : period === 'week' ? '每周' : '每月'}最多可完成 ${availableDays} 天`
  return ''
}

export function normalizeKarmaInputText(raw: string): string {
  return raw
    .replace(/[\u2212\uFF0D]/g, '-')
    .replace(/\uFF0B/g, '+')
    .replace(/[\uFF10-\uFF19]/g, (digit) =>
      String.fromCharCode(digit.charCodeAt(0) - 0xfee0),
    )
}

export function toggleKarmaSign(raw: string): string {
  const trimmed = normalizeKarmaInputText(raw).trim()
  if (!trimmed || trimmed === '0' || trimmed === '+') return '-'
  if (trimmed === '-') return ''
  if (trimmed.startsWith('-')) return trimmed.slice(1)
  if (trimmed.startsWith('+')) return `-${trimmed.slice(1)}`
  return `-${trimmed}`
}

export function parseHabitKarmaInput(
  raw: string,
): { ok: true; value: number } | { ok: false; error: string } {
  const normalized = normalizeKarmaInputText(raw).trim()
  if (!normalized) {
    return { ok: false, error: '请输入单次打卡 Karma 整数' }
  }
  if (!/^[+-]?\d+$/.test(normalized)) {
    return { ok: false, error: '单次打卡 Karma 必须为整数' }
  }
  const parsed = Number(normalized)
  if (!Number.isSafeInteger(parsed)) {
    return { ok: false, error: '单次打卡 Karma 超出安全整数范围' }
  }
  return { ok: true, value: parsed === 0 ? 0 : parsed }
}

export function parseHabitStreakInputs(
  enabled: boolean,
  bonusRaw: string,
  capRaw: string,
):
  | {
      ok: true
      streakBonusPerPeriod: number | undefined
      streakBonusCap: number | undefined
    }
  | { ok: false; error: string } {
  if (!enabled) {
    return {
      ok: true,
      streakBonusPerPeriod: undefined,
      streakBonusCap: undefined,
    }
  }
  const normalizedBonus = normalizeKarmaInputText(bonusRaw).trim()
  if (!/^\d+$/.test(normalizedBonus)) {
    return { ok: false, error: '每周期连胜加成必须为正整数' }
  }
  const bonus = Number(normalizedBonus)
  if (!Number.isSafeInteger(bonus) || bonus < 1) {
    return { ok: false, error: '每周期连胜加成必须为正整数' }
  }

  const normalizedCap = normalizeKarmaInputText(capRaw).trim()
  if (!/^\d+$/.test(normalizedCap)) {
    return { ok: false, error: '封顶阶数必须为正整数' }
  }
  const cap = Number(normalizedCap)
  if (!Number.isSafeInteger(cap) || cap < 1) {
    return { ok: false, error: '封顶阶数必须为正整数' }
  }

  return { ok: true, streakBonusPerPeriod: bonus, streakBonusCap: cap }
}
