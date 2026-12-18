import {
  getCategoryOptions,
  getSubcategoryOptions,
} from '../../../lib/transactionSubcategories'
import type { CustomSubcategories } from '../../../lib/transactionSubcategories'

interface Props {
  customCategories: string[]
  customSubcategories: CustomSubcategories
  onManage: () => void
}

export function SettingsCategoryCard({
  customCategories,
  customSubcategories,
  onManage,
}: Props) {
  const categories = getCategoryOptions(customCategories)
  const subcategoryCount = categories.reduce(
    (count, category) =>
      count + getSubcategoryOptions(category, customSubcategories).length,
    0,
  )

  return (
    <section className="sd-card-bright space-y-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-primary">消费分类</h2>
          <p className="mt-0.5 text-xs text-secondary">
            {categories.length} 个大类 · {subcategoryCount} 个子类
          </p>
        </div>
        <button
          type="button"
          onClick={onManage}
          className="rounded-xl border border-soft bg-subtle px-3.5 py-2 text-xs font-medium text-primary hover:border-accent"
        >
          管理分类
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {categories.map((category) => (
          <span
            key={category}
            className="rounded-full bg-subtle px-2.5 py-1 text-xs text-secondary"
          >
            {category}
          </span>
        ))}
      </div>
    </section>
  )
}
