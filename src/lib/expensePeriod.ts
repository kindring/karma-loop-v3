import type {
  CategoryAllocation,
  CategoryAllocationDefault,
  Transaction,
} from '../types/domain'
import { getLocalDateKey } from './date'
import { getTransactionCategoryPaths } from './transactionSubcategories'
import type { CategoryPath } from './transactionSubcategories'

export type PeriodMode = 'week' | 'month' | 'quarter' | 'custom'
export interface DateRange {
  start: string
  end: string
}

const asDate = (key: string) => {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1)
}
const dateKey = (date: Date) => getLocalDateKey(date)
const addDays = (key: string, days: number) => {
  const date = asDate(key)
  date.setDate(date.getDate() + days)
  return dateKey(date)
}
const calendarDays = (range: DateRange) => {
  const [sy, sm, sd] = range.start.split('-').map(Number)
  const [ey, em, ed] = range.end.split('-').map(Number)
  return (
    Math.round(
      (Date.UTC(ey ?? 0, (em ?? 1) - 1, ed ?? 1) -
        Date.UTC(sy ?? 0, (sm ?? 1) - 1, sd ?? 1)) /
        86_400_000,
    ) + 1
  )
}

export function periodRange(
  mode: PeriodMode,
  anchor: Date,
  custom: DateRange,
): DateRange {
  if (mode === 'custom') return custom
  const start = new Date(
    anchor.getFullYear(),
    anchor.getMonth(),
    anchor.getDate(),
  )
  if (mode === 'week') {
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
    return { start: dateKey(start), end: addDays(dateKey(start), 6) }
  }
  if (mode === 'month') {
    start.setDate(1)
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 0)
    return { start: dateKey(start), end: dateKey(end) }
  }
  start.setMonth(Math.floor(start.getMonth() / 3) * 3, 1)
  const end = new Date(start.getFullYear(), start.getMonth() + 3, 0)
  return { start: dateKey(start), end: dateKey(end) }
}

export function shiftPeriod(
  anchor: Date,
  mode: Exclude<PeriodMode, 'custom'>,
  offset: number,
) {
  const next = new Date(anchor)
  if (mode === 'week') next.setDate(next.getDate() + offset * 7)
  else
    next.setMonth(next.getMonth() + offset * (mode === 'quarter' ? 3 : 1), 15)
  return next
}

export const validRange = (range: DateRange) =>
  /^\d{4}-\d{2}-\d{2}$/.test(range.start) &&
  /^\d{4}-\d{2}-\d{2}$/.test(range.end) &&
  dateKey(asDate(range.start)) === range.start &&
  dateKey(asDate(range.end)) === range.end &&
  range.start <= range.end

export function withinRange(occurredAt: string, range: DateRange) {
  const day = getLocalDateKey(occurredAt)
  return day >= range.start && day <= range.end
}

export function topCategories(
  paths: Transaction['categoryPaths'],
  primary = '',
) {
  const names = paths?.length
    ? paths.map((path) => path.category)
    : primary && primary !== '未分类'
      ? [primary]
      : []
  return [...new Set(names.map((name) => (name === '生活' ? '日用' : name)))]
}

export function allocationKey(categories: string[]) {
  return JSON.stringify([...new Set(categories)].sort())
}

export function defaultSplitFor(
  paths: CategoryPath[],
  defaults: Record<string, CategoryAllocationDefault>,
) {
  const categories = topCategories(paths)
  return categories.length > 1 ? defaults[allocationKey(categories)] : undefined
}

export function allocationDefault(
  config: CategoryAllocation,
): CategoryAllocationDefault {
  return config.mode === 'equal'
    ? { mode: 'equal' }
    : { mode: 'ratio', weights: { ...config.values } }
}

function apportioned(cents: number, weights: number[], categories: string[]) {
  const sum = weights.reduce((total, weight) => total + weight, 0)
  if (
    !sum ||
    weights.some((weight) => !Number.isSafeInteger(weight) || weight < 0)
  )
    return null
  const portions = weights.map((weight) => Math.floor((cents * weight) / sum))
  let left = cents - portions.reduce((total, value) => total + value, 0)
  for (let i = 0; left > 0; i = (i + 1) % portions.length) {
    portions[i] = (portions[i] ?? 0) + 1
    left -= 1
  }
  return Object.fromEntries(
    categories.map((category, index) => [category, portions[index]]),
  ) as Record<string, number>
}

export function allocateCents(
  amount: number,
  categories: string[],
  config?: CategoryAllocation | null,
) {
  const cents = Math.round(amount * 100)
  if (!Number.isSafeInteger(cents) || cents < 0) return null
  if (!categories.length) return { 未分类: cents }
  if (!config || categories.length === 1)
    return { [categories[0] ?? '未分类']: cents }
  if (config.mode === 'equal')
    return apportioned(
      cents,
      categories.map(() => 1),
      categories,
    )
  const values = config.values ?? {}
  if (
    Object.keys(values).length !== categories.length ||
    categories.some((category) => !(category in values))
  )
    return null
  if (config.mode === 'manual') {
    if (
      categories.some(
        (category) =>
          !Number.isSafeInteger(values[category]) ||
          (values[category] ?? 0) < 0,
      )
    )
      return null
    return categories.reduce(
      (sum, category) => sum + (values[category] ?? 0),
      0,
    ) === cents
      ? { ...values }
      : null
  }
  return apportioned(
    cents,
    categories.map((category) => values[category] ?? 0),
    categories,
  )
}

export function fromDefault(
  rule: CategoryAllocationDefault,
): CategoryAllocation {
  return rule.mode === 'equal'
    ? { mode: 'equal' }
    : { mode: 'ratio', values: { ...rule.weights } }
}

export function displayedPercentages(
  categories: string[],
  weights: Record<string, number>,
) {
  return apportioned(
    100,
    categories.map((category) => weights[category] ?? 0),
    categories,
  )
}

export function normalizeSplitDraft(
  raw: string,
  mode: 'manual' | 'ratio',
): string | null {
  const normalized = raw
    .trim()
    .replace(/[\uFF10-\uFF19]/g, (digit) =>
      String.fromCharCode(digit.charCodeAt(0) - 0xfee0),
    )
    .replace(/[。．]/g, '.')
  if (mode === 'ratio') {
    return /^\d*$/.test(normalized) ? normalized : null
  }
  return /^\d*(?:\.\d{0,2})?$/.test(normalized) ? normalized : null
}

export function parseSplitDraftValue(
  draft: string,
  mode: 'manual' | 'ratio',
): number {
  if (!draft || draft === '.') return 0
  const numeric = Number(draft)
  if (!Number.isFinite(numeric) || numeric < 0) return 0
  return mode === 'manual' ? Math.round(numeric * 100) : Math.round(numeric)
}

export function rebalanceSplitValues(
  categories: string[],
  currentValues: Record<string, number>,
  editedCategory: string,
  newValue: number,
  total: number,
  editedHistory: string[] = [],
): { values: Record<string, number>; targetCategory: string | null } {
  const safeTotal = Number.isFinite(total) && total > 0 ? Math.round(total) : 0
  const safeNew =
    Number.isFinite(newValue) && newValue >= 0 ? Math.round(newValue) : 0
  const values = Object.fromEntries(
    categories.map((category) => [category, currentValues[category] ?? 0]),
  ) as Record<string, number>
  values[editedCategory] = safeNew

  const others = categories.filter((category) => category !== editedCategory)
  if (others.length === 0) return { values, targetCategory: null }

  let targetCategory = others[others.length - 1]!
  if (others.length > 1) {
    const untouched = others.filter((category) => !editedHistory.includes(category))
    if (untouched.length > 0) {
      targetCategory = untouched[untouched.length - 1]!
    } else {
      targetCategory = others.reduce((oldest, candidate) => {
        const oldestIndex = editedHistory.indexOf(oldest)
        const candidateIndex = editedHistory.indexOf(candidate)
        return candidateIndex < oldestIndex ? candidate : oldest
      }, others[0]!)
    }
  }

  const fixedSum =
    safeNew +
    others
      .filter((category) => category !== targetCategory)
      .reduce((sum, category) => sum + (values[category] ?? 0), 0)
  values[targetCategory] = Math.max(0, safeTotal - fixedSum)

  return { values, targetCategory }
}

export interface CategoryAmount {
  category: string
  cents: number
  count: number
  averageCents: number
  minCents: number
  maxCents: number
}
export interface TrendPoint {
  key: string
  cents: number
  count: number
}
export function summarizeTrendSelection(
  points: TrendPoint[],
  start: number,
  end: number,
) {
  return points.slice(Math.min(start, end), Math.max(start, end) + 1).reduce(
    (total, point) => ({
      count: total.count + point.count,
      cents: total.cents + point.cents,
    }),
    { count: 0, cents: 0 },
  )
}
export function trendSelectionRange(
  points: TrendPoint[],
  startIndex: number,
  endIndex: number,
  range: DateRange,
  mode: PeriodMode,
): DateRange | null {
  const first = points[Math.min(startIndex, endIndex)]
  const last = points[Math.max(startIndex, endIndex)]
  if (!first || !last) return null
  const days = calendarDays(range)
  const grain =
    mode === 'quarter' || (mode === 'custom' && days > 31 && days <= 120)
      ? 'week'
      : mode === 'custom' && days > 120
        ? 'month'
        : 'day'
  const bucketEnd = (key: string) => {
    if (grain === 'day') return key
    if (grain === 'week') return addDays(key, 6)
    return dateKey(new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)), 0))
  }
  const start = grain === 'month' ? `${first.key}-01` : first.key
  const end = bucketEnd(last.key)
  return {
    start: start < range.start ? range.start : start,
    end: end > range.end ? range.end : end,
  }
}
export interface ExpensePeriodSummary {
  count: number
  cents: number
  categories: CategoryAmount[]
  trend: TrendPoint[]
}

function bucketKey(day: string, grain: 'day' | 'week' | 'month') {
  if (grain === 'day') return day
  if (grain === 'month') return day.slice(0, 7)
  const date = asDate(day)
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7))
  return dateKey(date)
}

export function summarizeExpenses(
  transactions: Transaction[],
  range: DateRange,
  mode: PeriodMode,
): ExpensePeriodSummary {
  const result: ExpensePeriodSummary = {
    count: 0,
    cents: 0,
    categories: [],
    trend: [],
  }
  if (!validRange(range)) return result
  const days = calendarDays(range)
  const grain =
    mode === 'quarter' || (mode === 'custom' && days > 31 && days <= 120)
      ? 'week'
      : mode === 'custom' && days > 120
        ? 'month'
        : 'day'
  const trend = new Map<string, TrendPoint>()
  for (let day = range.start; day <= range.end;) {
    const key = bucketKey(day, grain)
    trend.set(key, { key, cents: 0, count: 0 })
    if (grain === 'day') day = addDays(day, 1)
    else if (grain === 'week') day = addDays(key, 7)
    else {
      const next = asDate(day)
      next.setMonth(next.getMonth() + 1, 1)
      day = dateKey(next)
    }
  }
  const categories = new Map<string, number[]>()
  for (const transaction of transactions) {
    if (
      transaction.type !== 'expense' ||
      !withinRange(transaction.occurredAt, range)
    )
      continue
    const cents = Math.round(transaction.amount * 100)
    result.count += 1
    result.cents += cents
    const key = bucketKey(getLocalDateKey(transaction.occurredAt), grain)
    const point = trend.get(key) ?? { key, cents: 0, count: 0 }
    trend.set(key, { key, cents: point.cents + cents, count: point.count + 1 })
    const names = topCategories(
      getTransactionCategoryPaths(transaction),
      transaction.category,
    )
    const split = allocateCents(
      transaction.amount,
      names,
      transaction.categoryAllocation,
    )
    // Saved records are validated on write. Legacy records fall back to their primary category.
    const amounts = split ?? allocateCents(transaction.amount, names)!
    for (const [category, part] of Object.entries(amounts)) {
      if (part <= 0) continue
      const list = categories.get(category) ?? []
      list.push(part)
      categories.set(category, list)
    }
  }
  result.trend = [...trend.values()]
  result.categories = [...categories]
    .map(([category, amounts]) => {
      const cents = amounts.reduce((sum, value) => sum + value, 0)
      return {
        category,
        cents,
        count: amounts.length,
        averageCents: Math.round(cents / amounts.length),
        minCents: Math.min(...amounts),
        maxCents: Math.max(...amounts),
      }
    })
    .sort((a, b) => b.cents - a.cents)
  return result
}
