import { SearchIcon } from '../../../components/icons'
import type { Tag } from '../../../types/domain'

export type RecordTypeFilter = 'all' | 'expense' | 'event' | 'checkin'

interface RecordsFilterBarProps {
  typeFilter: RecordTypeFilter
  onTypeFilterChange: (type: RecordTypeFilter) => void
  selectedTagId: string
  onTagFilterChange: (tagId: string) => void
  searchQuery: string
  onSearchQueryChange: (query: string) => void
  tags: Tag[]
  totalFilteredCount: number
  mobileOpen?: boolean
}

const typeOptions: { value: RecordTypeFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'expense', label: '支出' },
  { value: 'event', label: '事件' },
  { value: 'checkin', label: '打卡' },
]

export function RecordsFilterBar({
  typeFilter,
  onTypeFilterChange,
  selectedTagId,
  onTagFilterChange,
  searchQuery,
  onSearchQueryChange,
  tags,
  totalFilteredCount,
  mobileOpen = false,
}: RecordsFilterBarProps) {
  const isFiltered =
    typeFilter !== 'all' || selectedTagId !== '' || searchQuery.trim() !== ''

  const handleClearFilters = () => {
    onTypeFilterChange('all')
    onTagFilterChange('')
    onSearchQueryChange('')
  }

  return (
    <div
      className={`${
        mobileOpen || isFiltered ? 'flex' : 'hidden'
      } flex-col gap-2.5 rounded-2xl border border-soft/85 bg-card p-3 shadow-xs lg:flex lg:flex-row lg:items-center lg:justify-between lg:rounded-none lg:border-x-0 lg:border-t-0 lg:border-b lg:border-soft/70 lg:bg-transparent lg:p-0 lg:pb-2 lg:shadow-none`}
    >
      {/* 类型 Tab */}
      <div className="flex flex-wrap items-center gap-1.5 shrink-0 lg:gap-1">
        {typeOptions.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => onTypeFilterChange(option.value)}
            className={`h-8 cursor-pointer rounded-full px-3 text-xs font-medium transition-all lg:h-auto lg:rounded-lg lg:py-1.5 lg:font-semibold ${
              typeFilter === option.value
                ? 'bg-accent-soft font-semibold text-accent-strong lg:bg-card lg:text-primary lg:shadow-xs'
                : 'bg-subtle text-secondary hover:text-primary lg:bg-transparent'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {/* 搜索与标签筛选 */}
      <div className="flex flex-1 flex-wrap items-center gap-2 lg:flex-nowrap lg:justify-end">
        <div className="relative min-w-0 flex-1 sm:max-w-xs">
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-muted">
            <SearchIcon className="size-3.5" />
          </div>
          <input
            type="text"
            aria-label="搜索记录"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="搜索分类、标题或备注…"
            className="h-9 w-full rounded-xl border border-soft bg-page py-1.5 pr-3 pl-8 text-xs text-primary placeholder:text-muted transition-colors focus:border-accent focus:bg-card focus:outline-none lg:h-auto lg:bg-subtle"
          />
        </div>

        <div className="relative shrink-0">
          <select
            aria-label="按标签筛选"
            value={selectedTagId}
            onChange={(e) => onTagFilterChange(e.target.value)}
            className="h-9 cursor-pointer rounded-xl border border-soft bg-page py-1.5 pr-7 pl-2.5 text-xs font-medium text-secondary transition-colors hover:text-primary focus:border-accent focus:bg-card focus:outline-none lg:h-auto lg:bg-subtle lg:pr-8 lg:pl-3"
          >
            <option value="">全部标签</option>
            {tags.map((tag) => (
              <option key={tag.id} value={tag.id}>
                {tag.name} ({tag.karmaPoints > 0 ? `+${tag.karmaPoints}` : tag.karmaPoints})
              </option>
            ))}
          </select>
        </div>

        {isFiltered ? (
          <button
            type="button"
            onClick={handleClearFilters}
            className="shrink-0 cursor-pointer rounded-xl px-2 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent-soft hover:text-accent-strong"
          >
            重置
          </button>
        ) : null}

        <span className="hidden shrink-0 pl-1 text-xs text-muted lg:inline">
          共 {totalFilteredCount} 条
        </span>
      </div>
    </div>
  )
}
