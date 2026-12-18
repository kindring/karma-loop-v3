import { useState } from 'react'
import {
  getCategoryOptions,
  getSubcategoryOptions,
} from '../lib/transactionSubcategories'
import type {
  CategoryPath,
  CustomSubcategories,
} from '../lib/transactionSubcategories'
import { usePrototypeStore } from '../stores/usePrototypeStore'

interface Props {
  paths: CategoryPath[]
  onChange: (paths: CategoryPath[]) => void
  customSubcategories: CustomSubcategories
  customCategories: string[]
  onCreate: (category: string, name: string) => string
  onCreateCategory: (name: string) => string
}

export function TransactionSubcategorySelect({
  paths,
  onChange,
  customSubcategories,
  customCategories,
  onCreate,
  onCreateCategory,
}: Props) {
  const expenseCategories = usePrototypeStore((state) => state.expenseCategories)
  const [active, setActive] = useState(paths[0]?.category ?? '')
  const [createMode, setCreateMode] = useState<'root' | 'child' | null>(null)
  const [rootDraft, setRootDraft] = useState('')
  const [childDraft, setChildDraft] = useState('')
  const branch = paths.filter((path) => path.category === active)

  const chooseRoot = (category: string) => {
    setActive(category)
    setCreateMode(null)
    if (category && !paths.some((path) => path.category === category))
      onChange([...paths, { category }])
  }
  const createRoot = () => {
    if (!rootDraft.trim()) return
    const created = onCreateCategory(rootDraft)
    if (created) chooseRoot(created)
    setRootDraft('')
  }
  const toggleChild = (subcategory: string) => {
    const selected = branch.some((path) => path.subcategory === subcategory)
    const other = paths.filter(
      (path) =>
        path.category !== active ||
        (path.subcategory && path.subcategory !== subcategory),
    )
    onChange(
      selected
        ? other.some((path) => path.category === active)
          ? other
          : [...other, { category: active }]
        : [...other, { category: active, subcategory }],
    )
  }
  const createChild = () => {
    if (!active || !childDraft.trim()) return
    const created = onCreate(active, childDraft)
    if (created && !branch.some((path) => path.subcategory === created))
      toggleChild(created)
    setChildDraft('')
  }

  return (
    <div>
      <label
        htmlFor="expense-category"
        className="block text-xs font-semibold text-secondary"
      >
        分类
      </label>
      <select
        id="expense-category"
        value={active}
        onChange={(event) => {
          if (event.target.value === '__create__') setCreateMode('root')
          else chooseRoot(event.target.value)
        }}
        className="mt-1.5 w-full rounded-xl border border-soft bg-subtle px-3.5 py-2.5 text-sm text-primary focus:border-accent focus:outline-none"
      >
        <option value="">选择分类</option>
        {getCategoryOptions(customCategories, expenseCategories).map(
          (category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ),
        )}
        <option value="__create__">新建大类…</option>
      </select>
      {active ? (
        <div className="mt-2 flex flex-wrap gap-2" aria-label={`${active}子类`}>
          {getSubcategoryOptions(active, customSubcategories).map((child) => {
            const selected = branch.some((path) => path.subcategory === child)
            return (
              <button
                key={child}
                type="button"
                aria-pressed={selected}
                onClick={() => toggleChild(child)}
                className={`rounded-full px-3 py-1.5 text-sm ${selected ? 'bg-accent-soft font-semibold text-primary' : 'bg-subtle text-secondary hover:text-primary'}`}
              >
                {child}
              </button>
            )
          })}
        </div>
      ) : null}
      {paths.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1.5" aria-label="已选消费分类">
          {paths.map((path) => (
            <button
              key={`${path.category}\u0000${path.subcategory ?? ''}`}
              type="button"
              aria-label={`移除${path.category}${path.subcategory ? `／${path.subcategory}` : ''}`}
              onClick={() =>
                onChange(
                  paths.filter(
                    (item) =>
                      item.category !== path.category ||
                      item.subcategory !== path.subcategory,
                  ),
                )
              }
              className="rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-primary"
            >
              {path.category}
              {path.subcategory ? `／${path.subcategory}` : ''} ×
            </button>
          ))}
        </div>
      ) : null}
      {active && createMode !== 'root' ? (
        <button
          type="button"
          aria-expanded={createMode === 'child'}
          onClick={() => setCreateMode(createMode === 'child' ? null : 'child')}
          className="mt-2 text-xs font-semibold text-accent"
        >
          新建子类
        </button>
      ) : null}
      {createMode === 'root' ? (
        <div className="mt-2 flex gap-2">
          <input
            aria-label="新大类"
            placeholder="新大类"
            value={rootDraft}
            onChange={(event) => setRootDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                createRoot()
              }
            }}
            className="min-w-0 flex-1 rounded-xl border border-soft bg-subtle px-3 py-2 text-sm"
          />
          <button
            type="button"
            disabled={!rootDraft.trim()}
            onClick={createRoot}
            className="rounded-xl bg-subtle px-3 text-sm disabled:opacity-50"
          >
            新建
          </button>
        </div>
      ) : null}
      {createMode === 'child' && active ? (
        <div className="mt-2 flex gap-2">
          <input
            aria-label="新子类"
            placeholder="新子类"
            value={childDraft}
            onChange={(event) => setChildDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                createChild()
              }
            }}
            className="min-w-0 flex-1 rounded-xl border border-soft bg-subtle px-3 py-2 text-sm"
          />
          <button
            type="button"
            disabled={!childDraft.trim()}
            onClick={createChild}
            className="rounded-xl bg-subtle px-3 text-sm disabled:opacity-50"
          >
            新建
          </button>
        </div>
      ) : null}
    </div>
  )
}
