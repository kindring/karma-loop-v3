export const THEME_STORAGE_KEY = 'karma_loop_theme_v1'

export const APP_THEMES = [
  { id: 'classic-green', name: '经典绿', colors: ['#f4f5f0', '#e4ece4', '#5e7d68', '#3f5f4a'] },
  { id: 'mist-blue', name: '雾蓝浮棠', colors: ['#D6E6F2', '#88AEC9', '#4A6F91', '#F2C4C7'] },
  { id: 'apricot-tea', name: '杏雾岩茶', colors: ['#F2DCC7', '#D9B08C', '#8A6F5B', '#4B4036'] },
  { id: 'celadon-vine', name: '月藤青瓷', colors: ['#D3E7E0', '#88B7B0', '#4F7974', '#2D3F3C'] },
  { id: 'sunset-pine', name: '霞梨松烟', colors: ['#FFCFAE', '#E27D6B', '#6D7F91', '#2E3742'] },
] as const

export type AppThemeId = (typeof APP_THEMES)[number]['id']

export function isAppThemeId(value: unknown): value is AppThemeId {
  return APP_THEMES.some((theme) => theme.id === value)
}

export function resolveAppTheme(value: string | null): AppThemeId {
  return isAppThemeId(value) ? value : 'classic-green'
}

export function readLegacyTheme(): AppThemeId | null {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY)
    return isAppThemeId(value) && value !== 'classic-green' ? value : null
  } catch {
    return null
  }
}

const THEME_PAGE_HEX: Record<AppThemeId, string> = {
  'classic-green': '#f4f5f0',
  'mist-blue': '#d6e6f2',
  'apricot-tea': '#f2dcc7',
  'celadon-vine': '#d3e7e0',
  'sunset-pine': '#ffcfae',
}

export function applyAppTheme(themeId: AppThemeId): void {
  document.documentElement.dataset.theme = themeId
  if (typeof document.querySelector === 'function') {
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', THEME_PAGE_HEX[themeId])
  }
}

export function clearLegacyTheme(): void {
  try {
    localStorage.removeItem(THEME_STORAGE_KEY)
  } catch {
    // Account theme still applies if old browser storage is unavailable.
  }
}

export function migrateLegacyTheme(accountThemeId: AppThemeId | undefined): {
  themeId: AppThemeId | undefined
  migrated: boolean
} {
  const legacyThemeId = accountThemeId ? null : readLegacyTheme()
  clearLegacyTheme()
  return legacyThemeId
    ? { themeId: legacyThemeId, migrated: true }
    : { themeId: accountThemeId, migrated: false }
}
