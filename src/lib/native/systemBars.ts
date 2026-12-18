import { SystemBars, SystemBarsStyle } from '@capacitor/core'
import type { AppThemeId } from '../appTheme'
import { isNativeApp } from './platform'

const THEME_PAGE_COLORS: Record<AppThemeId, string> = {
  'classic-green': '#f4f5f0',
  'mist-blue': '#d6e6f2',
  'apricot-tea': '#f2dcc7',
  'celadon-vine': '#d3e7e0',
  'sunset-pine': '#ffcfae',
}

export function getThemePageColor(themeId?: AppThemeId): string {
  return (themeId && THEME_PAGE_COLORS[themeId]) || THEME_PAGE_COLORS['classic-green']
}

export function syncNativeSystemBars(themeId?: AppThemeId): void {
  if (typeof document !== 'undefined') {
    const color = getThemePageColor(themeId)
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) {
      meta.setAttribute('content', color)
    }
  }

  if (!isNativeApp()) return

  // All 5 Karma Loop themes use light pastel page backgrounds, so system bar
  // icons/text stay dark (SystemBarsStyle.Light) in edge-to-edge mode.
  void SystemBars.setStyle({ style: SystemBarsStyle.Light }).catch(() => {
    /* Non-fatal if platform WebView does not support SystemBars style changes. */
  })
}
