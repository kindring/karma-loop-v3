import { useContext, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AccountContext } from '../../app/AccountContext'
import { TagManagementModal } from '../../components/TagManagementModal'
import { CategoryManagementModal } from '../../components/CategoryManagementModal'
import { APP_THEMES } from '../../lib/appTheme'
import { buildExportRecords } from '../../lib/exportData'
import type { PersistentData } from '../../lib/storage'
import { useArtPackStore } from '../../stores/useArtPackStore'
import {
  selectKarmaTotal,
  usePrototypeStore,
} from '../../stores/usePrototypeStore'
import { SettingsThemeCard } from './components/SettingsThemeCard'
import { SettingsArtPackCard } from './components/SettingsArtPackCard'
import { SettingsTimerPushCard } from './components/SettingsTimerPushCard'
import { SettingsAboutCard } from './components/SettingsAboutCard'
import { SettingsFeedbackCard } from './components/SettingsFeedbackCard'
import { SettingsAppReleaseCard } from './components/SettingsAppReleaseCard'
import { SettingsBackupCard } from './components/SettingsBackupCard'
import { SettingsServerBackupCard } from './components/SettingsServerBackupCard'
import { SettingsStatsCard } from './components/SettingsStatsCard'
import { SettingsTagCard } from './components/SettingsTagCard'
import { SettingsCategoryCard } from './components/SettingsCategoryCard'
import { SettingsDeviceBindingCard } from './components/SettingsDeviceBindingCard'
import { AccountSettingsCard } from '../account/AccountSettingsCard'

type SettingsSectionId =
  | 'account'
  | 'devices'
  | 'theme'
  | 'art-pack'
  | 'timer-push'
  | 'life-tags'
  | 'life-categories'
  | 'stats'
  | 'data'
  | 'feedback'
  | 'about'

const VALID_SECTIONS = new Set<SettingsSectionId>([
  'account',
  'devices',
  'theme',
  'art-pack',
  'timer-push',
  'life-tags',
  'life-categories',
  'stats',
  'data',
  'feedback',
  'about',
])

const SECTION_TITLES: Record<SettingsSectionId, string> = {
  account: '账号管理',
  devices: '局域网设备',
  theme: '主题颜色',
  'art-pack': '图标画风',
  'timer-push': '计时提醒',
  'life-tags': '标签管理',
  'life-categories': '消费分类',
  stats: '数据概览',
  data: '数据与安全',
  feedback: '意见反馈',
  about: '关于应用',
}

const ART_PACK_LABELS: Record<string, string> = {
  'c2-minimal-doodle': '绒边蜡笔手账',
  'c2-soft-pencil': '彩铅绘本精绘',
}

interface SettingsMenuItem {
  id: SettingsSectionId
  label: string
  meta?: string
  accentDot?: string
  directModal?: 'tags' | 'categories'
}

interface SettingsMenuGroup {
  title: string
  items: SettingsMenuItem[]
}

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const account = useContext(AccountContext)

  const habitPlans = usePrototypeStore((state) => state.habitPlans)
  const independentHabits = usePrototypeStore(
    (state) => state.independentHabits,
  )
  const activePlanId = usePrototypeStore((state) => state.activePlanId)
  const themeId = usePrototypeStore((state) => state.themeId)
  const checkIns = usePrototypeStore((state) => state.checkIns)
  const transactions = usePrototypeStore((state) => state.transactions)
  const eventRecords = usePrototypeStore((state) => state.eventRecords)
  const karmaEntries = usePrototypeStore((state) => state.karmaEntries)
  const tags = usePrototypeStore((state) => state.tags)
  const customSubcategories = usePrototypeStore(
    (state) => state.customSubcategories,
  )
  const customCategories = usePrototypeStore((state) => state.customCategories)
  const shortcutRules = usePrototypeStore((state) => state.shortcutRules)
  const wishes = usePrototypeStore((state) => state.wishes)
  const floristryUnlocks = usePrototypeStore((state) => state.floristryUnlocks)
  const bouquet = usePrototypeStore((state) => state.bouquet)
  const weeklyReflections = usePrototypeStore((state) => state.weeklyReflections)
  const totalKarma = usePrototypeStore(selectKarmaTotal)
  const activePackId = useArtPackStore((state) => state.activePackId)

  const [isTagModalOpen, setIsTagModalOpen] = useState(false)
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false)

  const rawSection = searchParams.get('section')
  const mobileActiveSection: SettingsSectionId | null =
    rawSection && VALID_SECTIONS.has(rawSection as SettingsSectionId)
      ? (rawSection as SettingsSectionId)
      : null
  const desktopActiveSection: SettingsSectionId =
    mobileActiveSection ?? 'account'

  const openSection = (section: SettingsSectionId) => {
    setSearchParams({ section })
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }

  const backToIndex = () => {
    setSearchParams({})
  }

  const allHabits = useMemo(
    () => [...independentHabits, ...habitPlans.flatMap((p) => p.habits)],
    [habitPlans, independentHabits],
  )

  const persistentData: PersistentData = useMemo(
    () => ({
      themeId,
      habitPlans,
      independentHabits,
      activePlanId,
      checkIns,
      transactions,
      eventRecords,
      karmaEntries,
      tags,
      customSubcategories,
      customCategories,
      shortcutRules,
      wishes,
      floristryUnlocks,
      bouquet,
      weeklyReflections,
    }),
    [
      themeId,
      habitPlans,
      independentHabits,
      activePlanId,
      checkIns,
      transactions,
      eventRecords,
      karmaEntries,
      tags,
      customSubcategories,
      customCategories,
      shortcutRules,
      wishes,
      floristryUnlocks,
      bouquet,
      weeklyReflections,
    ],
  )

  const exportRecords = useMemo(
    () =>
      buildExportRecords(
        transactions,
        eventRecords,
        checkIns,
        allHabits,
        karmaEntries,
      ),
    [transactions, eventRecords, checkIns, allHabits, karmaEntries],
  )

  const totalRecordCount =
    transactions.length + eventRecords.length + checkIns.length
  const activeTheme =
    APP_THEMES.find((item) => item.id === (themeId ?? 'classic-green')) ??
    APP_THEMES[0]!
  const customCategoryCount =
    customCategories.length +
    Object.values(customSubcategories).reduce((sum, list) => sum + list.length, 0)

  const groups: SettingsMenuGroup[] = [
    {
      title: '账号管理',
      items: [
        {
          id: 'account',
          label: '账号与同步',
          meta:
            account?.user.mode === 'local'
              ? '本机离线'
              : account?.user.username ?? '本地使用',
        },
        {
          id: 'devices',
          label: '局域网设备绑定',
          meta: '86 盒子 / Karma Hub',
        },
      ],
    },
    {
      title: '个性化',
      items: [
        {
          id: 'theme',
          label: '主题颜色',
          meta: activeTheme.name,
          accentDot: activeTheme.colors[2],
        },
        {
          id: 'art-pack',
          label: '图标画风',
          meta: ART_PACK_LABELS[activePackId] ?? '默认画风',
        },
        {
          id: 'timer-push',
          label: '计时提醒',
          meta: account?.user.mode === 'local' ? '待接入' : '推送通知',
        },
      ],
    },
    {
      title: '生活管理',
      items: [
        {
          id: 'life-tags',
          label: '我的标签',
          meta: `${tags.filter((t) => !t.archivedAt).length} 个`,
          directModal: 'tags',
        },
        {
          id: 'life-categories',
          label: '消费分类',
          meta: customCategoryCount > 0 ? `${customCategoryCount} 个自定义` : '默认分类',
          directModal: 'categories',
        },
        {
          id: 'stats',
          label: '数据概览',
          meta: `${allHabits.length} 习惯 · ${totalRecordCount} 记录`,
        },
      ],
    },
    {
      title: '数据与安全',
      items: [
        {
          id: 'data',
          label: '备份与数据导出',
          meta: account?.user.canManageBackups ? '云端版本 / JSON / CSV' : 'JSON / CSV',
        },
      ],
    },
    {
      title: '关于应用',
      items: [
        {
          id: 'feedback',
          label: '意见反馈',
          meta: '通过邮箱提交建议或问题',
        },
        {
          id: 'about',
          label: '关于习惯循环',
          meta: '备案信息、客户端下载与版本',
        },
      ],
    },
  ]

  const renderSectionDetail = (section: SettingsSectionId) => {
    switch (section) {
      case 'account':
        return <AccountSettingsCard />
      case 'devices':
        return <SettingsDeviceBindingCard />
      case 'theme':
        return <SettingsThemeCard />
      case 'art-pack':
        return <SettingsArtPackCard />
      case 'timer-push':
        return <SettingsTimerPushCard />
      case 'life-tags':
        return (
          <SettingsTagCard
            tags={tags}
            onManageTags={() => setIsTagModalOpen(true)}
          />
        )
      case 'life-categories':
        return (
          <SettingsCategoryCard
            customCategories={customCategories}
            customSubcategories={customSubcategories}
            onManage={() => setIsCategoryModalOpen(true)}
          />
        )
      case 'stats':
        return (
          <SettingsStatsCard
            plansCount={habitPlans.length}
            habitsCount={allHabits.length}
            recordsCount={totalRecordCount}
            tagsCount={tags.length}
            totalKarma={totalKarma}
            onManageTags={() => setIsTagModalOpen(true)}
          />
        )
      case 'data':
        return (
          <div className="space-y-4">
            <SettingsServerBackupCard />
            <SettingsBackupCard
              persistentData={persistentData}
              exportRecords={exportRecords}
              tags={tags}
            />
          </div>
        )
      case 'feedback':
        return <SettingsFeedbackCard />
      case 'about':
        return (
          <div className="space-y-4">
            <SettingsAppReleaseCard />
            <SettingsAboutCard />
          </div>
        )
    }
  }

  const renderGroupList = (forDesktop: boolean) => (
    <nav aria-label="设置分组" className="space-y-4">
      {groups.map((group) => (
        <section key={group.title} className="space-y-1.5">
          <h2 className="px-1 text-[11px] font-semibold tracking-wider text-muted">
            {group.title}
          </h2>
          <div className="sd-card-bright divide-y divide-soft/75 overflow-hidden">
            {group.items.map((item) => {
              const isSelected = forDesktop && desktopActiveSection === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isSelected ? 'page' : undefined}
                  onClick={() => {
                    if (!forDesktop && item.directModal === 'tags') {
                      setIsTagModalOpen(true)
                      return
                    }
                    if (!forDesktop && item.directModal === 'categories') {
                      setIsCategoryModalOpen(true)
                      return
                    }
                    openSection(item.id)
                  }}
                  className={`flex min-h-[50px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-accent-strong ${
                    isSelected
                      ? 'bg-accent-soft/75 text-accent-strong'
                      : 'text-primary hover:bg-subtle/65'
                  }`}
                >
                  <span className="min-w-0 text-sm font-medium">
                    {item.label}
                  </span>
                  <span className="flex min-w-0 shrink-0 items-center gap-1.5 text-xs text-secondary">
                    {item.accentDot ? (
                      <span
                        aria-hidden="true"
                        className="size-2.5 shrink-0 rounded-full border border-black/10"
                        style={{ backgroundColor: item.accentDot }}
                      />
                    ) : null}
                    {item.meta ? (
                      <span className="max-w-[10.5rem] truncate tabular-nums">
                        {item.meta}
                      </span>
                    ) : null}
                    <span aria-hidden="true" className="text-sm text-muted">
                      ›
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </nav>
  )

  return (
    <div className="space-y-4 lg:space-y-5">
      {/* Mobile / Tablet (< 1024px): Grouped Index -> Dedicated Secondary Subpage */}
      <div className="lg:hidden">
        {mobileActiveSection ? (
          <div className="space-y-4">
            <header className="flex items-center justify-between gap-2 border-b border-soft/75 pb-3">
              <button
                type="button"
                onClick={backToIndex}
                className="inline-flex h-9 items-center gap-1 rounded-full px-2 -ml-2 text-sm font-medium text-accent-strong transition-colors hover:bg-subtle"
              >
                <span aria-hidden="true">←</span>
                <span>设置</span>
              </button>
              <h1 className="sd-editorial-heading text-lg font-semibold text-primary">
                {SECTION_TITLES[mobileActiveSection]}
              </h1>
              <span className="w-12" aria-hidden="true" />
            </header>
            <div>{renderSectionDetail(mobileActiveSection)}</div>
          </div>
        ) : (
          <div className="space-y-4">
            <header>
              <h1 className="sd-editorial-heading text-[26px] font-semibold tracking-tight text-primary">
                设置
              </h1>
              <p className="mt-0.5 text-xs text-secondary">
                账号、外观、生活分类与数据备份
              </p>
            </header>
            {renderGroupList(false)}
          </div>
        )}
      </div>

      {/* Desktop (>= 1024px): Master-Detail Two-Column Settings Layout */}
      <div className="hidden space-y-5 lg:block">
        <header>
          <h1 className="sd-editorial-heading text-[32px] font-semibold tracking-tight text-primary">
            设置
          </h1>
          <p className="mt-1 text-sm text-secondary">
            账号管理、个性化外观、生活管理与数据备份
          </p>
        </header>
        <div className="grid items-start gap-6 lg:grid-cols-[270px_minmax(0,1fr)]">
          {renderGroupList(true)}
          <div className="min-w-0">
            {renderSectionDetail(desktopActiveSection)}
          </div>
        </div>
      </div>

      {/* 标签与消费分类全局管理弹窗 */}
      <TagManagementModal
        isOpen={isTagModalOpen}
        onClose={() => setIsTagModalOpen(false)}
      />
      <CategoryManagementModal
        isOpen={isCategoryModalOpen}
        onClose={() => setIsCategoryModalOpen(false)}
      />
    </div>
  )
}
