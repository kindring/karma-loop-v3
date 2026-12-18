import type { Transaction } from '../types/domain'

export const transactionCategories = [
  '餐饮',
  '日用',
  '交通',
  '购物',
  '其他',
] as const

export type CategoryPath = { category: string; subcategory?: string }

const presetSubcategories: Record<string, string[]> = {
  餐饮: ['早餐', '午餐', '晚餐', '水果', '咖啡'],
}

export type CustomSubcategories = Record<string, string[]>

export function getCategoryOptions(
  customCategories: string[],
  expenseCategories?: string[],
): string[] {
  if (Array.isArray(expenseCategories) && expenseCategories.length > 0) {
    return expenseCategories
  }
  return [...transactionCategories, ...customCategories]
}

export function normalizeCategoryName(name: string): string {
  return name === '生活' ? '日用' : name
}

export function getSubcategoryOptions(
  category: string,
  customSubcategories: CustomSubcategories,
): string[] {
  return [
    ...(presetSubcategories[category] ?? []),
    ...(category === '日用' ? (customSubcategories['生活'] ?? []) : []),
    ...(customSubcategories[category] ?? []),
  ]
}

export function findSubcategory(
  category: string,
  name: string,
  customSubcategories: CustomSubcategories,
): string | undefined {
  const normalized = name.trim().toLocaleLowerCase()
  return getSubcategoryOptions(category, customSubcategories).find(
    (option) => option.toLocaleLowerCase() === normalized,
  )
}

export function formatTransactionCategory(
  transaction: Pick<Transaction, 'category' | 'subcategory' | 'categoryPaths'>,
): string {
  const paths = getTransactionCategoryPaths(transaction)
  if (paths.length === 0) return '未分类'
  return paths
    .map((path) =>
      path.subcategory
        ? `${path.category}／${path.subcategory}`
        : path.category,
    )
    .join('、')
}

export function getTransactionCategoryPaths(
  transaction: Pick<Transaction, 'category' | 'subcategory' | 'categoryPaths'>,
): CategoryPath[] {
  const paths =
    transaction.categoryPaths ??
    (transaction.category === '未分类'
      ? []
      : [
          {
            category: transaction.category,
            subcategory: transaction.subcategory,
          },
        ])
  return paths.map((path) => ({
    category: normalizeCategoryName(path.category),
    subcategory: path.subcategory,
  }))
}

export function isCategoryPathReferenced(
  category: string,
  subcategory: string | undefined,
  transactions: Transaction[],
  shortcutRules: Record<string, { categoryPaths: CategoryPath[] }>,
): boolean {
  const matches = (path: CategoryPath) =>
    normalizeCategoryName(path.category) === category &&
    (!subcategory || path.subcategory === subcategory)
  return (
    transactions.some((transaction) =>
      getTransactionCategoryPaths(transaction).some(matches),
    ) ||
    Object.values(shortcutRules).some((rule) =>
      rule.categoryPaths.some(matches),
    )
  )
}

export function normalizeCategoryPaths(
  paths: CategoryPath[],
  customSubcategories: CustomSubcategories,
  customCategories: string[] = [],
  expenseCategories?: string[],
): CategoryPath[] | null {
  const seen = new Set<string>()
  const result: CategoryPath[] = []
  for (const path of paths) {
    const category = normalizeCategoryName(path.category)
    if (!getCategoryOptions(customCategories, expenseCategories).includes(category))
      return null
    if (
      path.subcategory &&
      !getSubcategoryOptions(category, customSubcategories).includes(
        path.subcategory,
      )
    )
      return null
    const key = `${category}\u0000${path.subcategory ?? ''}`
    if (seen.has(key)) continue
    seen.add(key)
    result.push({ category, subcategory: path.subcategory || undefined })
  }
  return result
}
