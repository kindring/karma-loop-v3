import { useState } from 'react'
import type {
  CategoryAllocation,
  CategoryAllocationDefault,
} from '../types/domain'
import {
  allocateCents,
  displayedPercentages,
  fromDefault,
  normalizeSplitDraft,
  parseSplitDraftValue,
  rebalanceSplitValues,
  topCategories,
} from '../lib/expensePeriod'
import type { CategoryPath } from '../lib/transactionSubcategories'

interface Props {
  amount: number
  paths: CategoryPath[]
  value: CategoryAllocation | null
  appliedDefault: boolean
  edited: boolean
  defaultRule?: CategoryAllocationDefault
  onChange: (value: CategoryAllocation | null) => void
  onCancel: () => void
  onStopDefault: () => void
}

interface LocalEditState {
  scope: string
  drafts: Record<string, string>
  editedHistory: string[]
}

export function ExpenseSplitFields({
  amount,
  paths,
  value,
  appliedDefault,
  edited,
  defaultRule,
  onChange,
  onCancel,
  onStopDefault,
}: Props) {
  const categories = topCategories(paths)
  const scope = `${value?.mode ?? 'none'}|${categories.join('|')}`
  const [localState, setLocalState] = useState<LocalEditState>({
    scope,
    drafts: {},
    editedHistory: [],
  })

  if (categories.length < 2) return null

  const activeDrafts = localState.scope === scope ? localState.drafts : {}
  const activeHistory =
    localState.scope === scope ? localState.editedHistory : []

  const split = value ? allocateCents(amount, categories, value) : null
  const percentages =
    value?.mode === 'ratio'
      ? appliedDefault && !edited
        ? displayedPercentages(categories, value.values ?? {})
        : (value.values ?? {})
      : null

  const initial = (mode: CategoryAllocation['mode']): CategoryAllocation => {
    if (mode === 'equal') return { mode }
    const cents = Math.round(amount * 100)
    const base = mode === 'ratio' ? 100 : cents
    const unit = Math.floor(base / categories.length)
    const values = Object.fromEntries(
      categories.map((category, index) => [
        category,
        unit + (index < base % categories.length ? 1 : 0),
      ]),
    )
    return { mode, values }
  }

  const clearLocal = (nextScope = scope) =>
    setLocalState({ scope: nextScope, drafts: {}, editedHistory: [] })

  const handleInputChange = (category: string, raw: string) => {
    if (!value || value.mode === 'equal') return
    const normalized = normalizeSplitDraft(raw, value.mode)
    if (normalized === null) return

    const numericValue = parseSplitDraftValue(normalized, value.mode)
    const baseValues =
      value.mode === 'ratio' ? (percentages ?? {}) : (value.values ?? {})
    const total = value.mode === 'ratio' ? 100 : Math.round(amount * 100)
    const { values: nextValues, targetCategory } = rebalanceSplitValues(
      categories,
      baseValues,
      category,
      numericValue,
      total,
      activeHistory,
    )

    const nextDrafts = { ...activeDrafts, [category]: normalized }
    if (targetCategory) delete nextDrafts[targetCategory]
    const nextHistory = [
      ...activeHistory.filter((item) => item !== category),
      category,
    ]

    setLocalState({
      scope,
      drafts: nextDrafts,
      editedHistory: nextHistory,
    })
    onChange({
      ...value,
      values: nextValues,
    })
  }

  const handleInputBlur = (category: string) => {
    if (!(category in activeDrafts)) return
    const nextDrafts = { ...activeDrafts }
    delete nextDrafts[category]
    setLocalState({
      scope,
      drafts: nextDrafts,
      editedHistory: activeHistory,
    })
  }

  const formattedDisplay = (category: string) => {
    if (value?.mode === 'manual') {
      return ((value.values?.[category] ?? 0) / 100).toFixed(2)
    }
    return String(percentages?.[category] ?? 0)
  }

  return (
    <div className="rounded-xl border border-soft bg-subtle p-3 text-sm text-primary">
      {appliedDefault ? (
        <p className="mb-2 font-semibold text-accent">
          已套用默认拆分，可修改或取消
        </p>
      ) : null}
      {!value ? (
        <button
          type="button"
          onClick={() => {
            clearLocal(`equal|${categories.join('|')}`)
            onChange(initial('equal'))
          }}
          className="font-semibold text-accent"
        >
          拆分金额
        </button>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">金额拆分</span>
            <select
              value={value.mode}
              onChange={(event) => {
                const nextMode = event.target.value as CategoryAllocation['mode']
                clearLocal(`${nextMode}|${categories.join('|')}`)
                onChange(initial(nextMode))
              }}
              className="rounded-lg border border-soft bg-card p-1.5"
            >
              <option value="equal">均分</option>
              <option value="ratio">比例</option>
              <option value="manual">手输</option>
            </select>
          </div>
          {categories.map((category) => (
            <div
              key={category}
              className="flex items-center justify-between gap-3"
            >
              <span className="min-w-0 truncate">{category}</span>
              {value.mode === 'equal' ? (
                <span>¥{((split?.[category] ?? 0) / 100).toFixed(2)}</span>
              ) : (
                <label className="flex shrink-0 items-center gap-1">
                  <input
                    type="text"
                    inputMode={value.mode === 'ratio' ? 'numeric' : 'decimal'}
                    autoComplete="off"
                    aria-label={`${category}${value.mode === 'ratio' ? '比例' : '金额'}`}
                    value={
                      category in activeDrafts
                        ? activeDrafts[category]!
                        : formattedDisplay(category)
                    }
                    onChange={(event) =>
                      handleInputChange(category, event.target.value)
                    }
                    onBlur={() => handleInputBlur(category)}
                    className="w-24 rounded-lg border border-soft bg-card px-2 py-1.5 text-right tabular-nums focus:border-accent focus:outline-none"
                  />
                  <span>{value.mode === 'ratio' ? '%' : '¥'}</span>
                </label>
              )}
            </div>
          ))}
          {value.mode === 'ratio' &&
          edited &&
          Object.values(value.values ?? {}).reduce(
            (sum, weight) => sum + weight,
            0,
          ) !== 100 ? (
            <p className="text-negative">比例合计需为 100%</p>
          ) : null}
          {!split ||
          (value.mode === 'ratio' &&
            edited &&
            Object.values(value.values ?? {}).reduce(
              (sum, weight) => sum + weight,
              0,
            ) !== 100) ? (
            <p className="text-negative">拆分金额需合计为当前总额</p>
          ) : null}
          {split ? (
            <p className="text-xs text-secondary">
              {categories
                .map(
                  (category) =>
                    `${category} ¥${((split[category] ?? 0) / 100).toFixed(2)}`,
                )
                .join(' · ')}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-xs font-semibold text-accent">
            {value.mode !== 'equal' ? (
              <button
                type="button"
                onClick={() => {
                  clearLocal()
                  onChange(initial(value.mode))
                }}
              >
                恢复均分
              </button>
            ) : null}
            {defaultRule && edited ? (
              <button
                type="button"
                onClick={() => {
                  const restored = fromDefault(defaultRule)
                  clearLocal(`${restored.mode}|${categories.join('|')}`)
                  onChange(restored)
                }}
              >
                恢复默认
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                clearLocal(`none|${categories.join('|')}`)
                onCancel()
              }}
            >
              取消本次拆分
            </button>
            {defaultRule ? (
              <button type="button" onClick={onStopDefault}>
                停用此默认
              </button>
            ) : null}
          </div>
        </div>
      )}
    </div>
  )
}
