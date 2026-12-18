import type { Transaction } from '../types/domain'
import type { CategoryPath } from './transactionSubcategories'

export type ExpenseShortcutId =
  'breakfast' | 'lunch' | 'dinner' | 'coffee' | 'daily' | 'other'

export interface ExpenseShortcutRule {
  categoryPaths: CategoryPath[]
  tagIds: string[]
  note: string
}

export const expenseShortcuts: Array<{ id: ExpenseShortcutId; label: string }> =
  [
    { id: 'breakfast', label: '早餐' },
    { id: 'lunch', label: '午餐' },
    { id: 'dinner', label: '晚餐' },
    { id: 'coffee', label: '咖啡' },
    { id: 'daily', label: '日用' },
    { id: 'other', label: '其他' },
  ]

export function defaultShortcutRule(
  id: ExpenseShortcutId,
  coffeeTagId?: string,
): ExpenseShortcutRule {
  if (id === 'daily')
    return { categoryPaths: [{ category: '日用' }], tagIds: [], note: '' }
  if (id === 'other')
    return { categoryPaths: [{ category: '其他' }], tagIds: [], note: '' }
  if (id === 'coffee')
    return {
      categoryPaths: [{ category: '餐饮' }],
      tagIds: coffeeTagId ? [coffeeTagId] : [],
      note: '',
    }
  const label = expenseShortcuts.find((item) => item.id === id)?.label ?? ''
  return { categoryPaths: [{ category: '餐饮' }], tagIds: [], note: label }
}

export function sortedExpenseShortcuts(transactions: Transaction[]) {
  const counts = new Map<string, number>()
  for (const transaction of transactions) {
    if (transaction.quickOptionId) {
      counts.set(
        transaction.quickOptionId,
        (counts.get(transaction.quickOptionId) ?? 0) + 1,
      )
    }
  }
  return [...expenseShortcuts].sort(
    (a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0),
  )
}
