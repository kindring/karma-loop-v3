import { useEffect, useState } from 'react'
import { CloseIcon } from './icons'
import {
  getCategoryOptions,
  getSubcategoryOptions,
  isCategoryPathReferenced,
  normalizeCategoryName,
} from '../lib/transactionSubcategories'
import { usePrototypeStore } from '../stores/usePrototypeStore'

interface Props {
  isOpen: boolean
  onClose: () => void
}

type Editor =
  | { kind: 'create-root' }
  | { kind: 'create-child'; category: string }
  | { kind: 'rename-root'; category: string }
  | { kind: 'rename-child'; category: string; subcategory: string }

export function CategoryManagementModal({ isOpen, onClose }: Props) {
  const customCategories = usePrototypeStore((state) => state.customCategories)
  const expenseCategories = usePrototypeStore((state) => state.expenseCategories)
  const customSubcategories = usePrototypeStore(
    (state) => state.customSubcategories,
  )
  const transactions = usePrototypeStore((state) => state.transactions)
  const shortcutRules = usePrototypeStore((state) => state.shortcutRules)
  const addCategory = usePrototypeStore((state) => state.addOrReuseCategory)
  const addSubcategory = usePrototypeStore(
    (state) => state.addOrReuseSubcategory,
  )
  const renameCategory = usePrototypeStore((state) => state.renameCategory)
  const renameSubcategory = usePrototypeStore(
    (state) => state.renameSubcategory,
  )
  const deleteCategory = usePrototypeStore((state) => state.deleteCategory)
  const deleteSubcategory = usePrototypeStore(
    (state) => state.deleteSubcategory,
  )
  const reorderCategories = usePrototypeStore((state) => state.reorderCategories)
  const [editor, setEditor] = useState<Editor | null>(null)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')

  const close = () => {
    setEditor(null)
    setDraft('')
    setError('')
    onClose()
  }

  useEffect(() => {
    if (!isOpen) return
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setEditor(null)
        setDraft('')
        setError('')
        onClose()
      }
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const openEditor = (next: Editor, value = '') => {
    setEditor(next)
    setDraft(value)
    setError('')
  }
  const save = (event: React.FormEvent) => {
    event.preventDefault()
    if (!editor) return
    const name = draft.trim()
    if (!name) {
      setError('输入名称')
      return
    }
    let succeeded = false
    if (editor.kind === 'create-root') {
      if (
        getCategoryOptions(customCategories, expenseCategories).some(
          (item) =>
            item.toLocaleLowerCase() ===
            normalizeCategoryName(name).toLocaleLowerCase(),
        )
      ) {
        setError('大类已存在')
        return
      }
      succeeded = Boolean(addCategory(name))
    } else if (editor.kind === 'create-child') {
      if (
        getSubcategoryOptions(editor.category, customSubcategories).some(
          (item) => item.toLocaleLowerCase() === name.toLocaleLowerCase(),
        )
      ) {
        setError('子类已存在')
        return
      }
      succeeded = Boolean(addSubcategory(editor.category, name))
    } else if (editor.kind === 'rename-root') {
      succeeded = renameCategory(editor.category, name)
    } else {
      succeeded = renameSubcategory(editor.category, editor.subcategory, name)
    }
    if (succeeded) {
      setEditor(null)
      setDraft('')
      setError('')
    } else setError('名称无效或已存在')
  }

  const editorLabel =
    editor?.kind === 'create-root'
      ? '新建大类'
      : editor?.kind === 'create-child'
        ? `在「${editor.category}」下新建子类`
        : editor?.kind === 'rename-root'
          ? `重命名「${editor.category}」`
          : editor
            ? `重命名「${editor.category}／${editor.subcategory}」`
            : ''

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="category-management-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-soft bg-card p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-soft pb-3">
          <h2
            id="category-management-title"
            className="text-lg font-semibold text-primary"
          >
            分类管理
          </h2>
          <button
            type="button"
            onClick={close}
            aria-label="关闭"
            className="rounded-lg p-1 text-secondary hover:bg-subtle"
          >
            <CloseIcon className="size-5" />
          </button>
        </div>
        <div className="mt-4 overflow-y-auto">
          <div className="sticky top-0 z-10 bg-card pb-3">
            <button
              type="button"
              onClick={() => openEditor({ kind: 'create-root' })}
              className="rounded-xl bg-accent-strong px-3.5 py-2 text-sm font-semibold text-white"
            >
              新建大类
            </button>
            {editor ? (
              <form
                onSubmit={save}
                className="mt-3 rounded-xl border border-soft bg-subtle p-3"
              >
                <label
                  htmlFor="category-name"
                  className="block text-xs font-semibold text-secondary"
                >
                  {editorLabel}
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    id="category-name"
                    autoFocus
                    value={draft}
                    onChange={(event) => {
                      setDraft(event.target.value)
                      setError('')
                    }}
                    className="min-w-0 flex-1 rounded-lg border border-soft bg-card px-3 py-2 text-sm text-primary focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim()}
                    className="rounded-lg bg-accent-strong px-3 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    保存
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditor(null)}
                    className="rounded-lg px-2 text-sm text-secondary"
                  >
                    取消
                  </button>
                </div>
                {error ? (
                  <p role="alert" className="mt-1 text-xs text-negative">
                    {error}
                  </p>
                ) : null}
              </form>
            ) : null}
            {!editor && error ? (
              <p role="alert" className="mt-2 text-xs text-negative">
                {error}
              </p>
            ) : null}
          </div>
          <div className="space-y-3 pb-2">
            {getCategoryOptions(customCategories, expenseCategories).map(
              (category, idx, allCategories) => {
                const rootUsed = isCategoryPathReferenced(
                  category,
                  undefined,
                  transactions,
                  shortcutRules,
                )
                const isOnlyRoot = allCategories.length <= 1
                return (
                  <section
                    key={category}
                    className="rounded-xl border border-soft p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-primary">
                          {category}
                        </h3>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => {
                            const prev = allCategories[idx - 1]
                            if (prev) reorderCategories(category, prev)
                          }}
                          title="上移"
                          className="text-secondary hover:text-primary disabled:opacity-30"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={idx === allCategories.length - 1}
                          onClick={() => {
                            const next = allCategories[idx + 1]
                            if (next) reorderCategories(category, next)
                          }}
                          title="下移"
                          className="text-secondary hover:text-primary disabled:opacity-30"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openEditor({ kind: 'create-child', category })
                          }
                          className="text-accent"
                        >
                          新建子类
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openEditor(
                              { kind: 'rename-root', category },
                              category,
                            )
                          }
                          className="text-secondary hover:text-primary"
                        >
                          重命名
                        </button>
                        <button
                          type="button"
                          disabled={rootUsed || isOnlyRoot}
                          title={
                            isOnlyRoot
                              ? '至少保留一个一级分类'
                              : rootUsed
                                ? '先调整关联的消费或快捷项'
                                : undefined
                          }
                          onClick={() => {
                            if (!deleteCategory(category))
                              setError('先调整关联的消费或快捷项')
                          }}
                          className="text-negative disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          删除
                        </button>
                      </div>
                    </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {getSubcategoryOptions(category, customSubcategories).map(
                      (subcategory) => {
                        const customChild =
                          customSubcategories[category]?.includes(
                            subcategory,
                          ) ||
                          (category === '日用' &&
                            customSubcategories['生活']?.includes(subcategory))
                        const childUsed = isCategoryPathReferenced(
                          category,
                          subcategory,
                          transactions,
                          shortcutRules,
                        )
                        return (
                          <div
                            key={subcategory}
                            className="flex items-center gap-2 rounded-lg bg-subtle px-2.5 py-1.5 text-xs text-primary"
                          >
                            <span>{subcategory}</span>
                            {customChild ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openEditor(
                                      {
                                        kind: 'rename-child',
                                        category,
                                        subcategory,
                                      },
                                      subcategory,
                                    )
                                  }
                                  className="text-accent"
                                  aria-label={`重命名${category}／${subcategory}`}
                                >
                                  编辑
                                </button>
                                <button
                                  type="button"
                                  disabled={childUsed}
                                  title={
                                    childUsed
                                      ? '先调整关联的消费或快捷项'
                                      : undefined
                                  }
                                  onClick={() => {
                                    if (
                                      !deleteSubcategory(category, subcategory)
                                    )
                                      setError('先调整关联的消费或快捷项')
                                  }}
                                  className="text-negative disabled:cursor-not-allowed disabled:opacity-40"
                                  aria-label={`删除${category}／${subcategory}`}
                                >
                                  删除
                                </button>
                                {childUsed ? (
                                  <span className="text-secondary">使用中</span>
                                ) : null}
                              </>
                            ) : null}
                          </div>
                        )
                      },
                    )}
                    {getSubcategoryOptions(category, customSubcategories)
                      .length === 0 ? (
                      <span className="text-xs text-secondary">暂无子类</span>
                    ) : null}
                  </div>
                  {rootUsed ? (
                    <p className="mt-2 text-xs text-secondary">
                      使用中，先调整关联后可删除
                    </p>
                  ) : null}
                </section>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
