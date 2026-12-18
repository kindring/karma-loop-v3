import { useEffect, useRef } from 'react'
import { App } from '@capacitor/app'
import { isAndroidApp } from './platform'

export type BackButtonHandler = () => boolean

const backHandlers: BackButtonHandler[] = []

export function registerBackHandler(handler: BackButtonHandler): () => void {
  backHandlers.push(handler)
  return () => {
    const index = backHandlers.lastIndexOf(handler)
    if (index !== -1) backHandlers.splice(index, 1)
  }
}

export function dispatchRegisteredBackHandler(): boolean {
  for (let i = backHandlers.length - 1; i >= 0; i -= 1) {
    const handler = backHandlers[i]
    if (handler && handler()) return true
  }
  return false
}

export function useBackHandler(active: boolean, onBack: () => void): void {
  const onBackRef = useRef(onBack)
  useEffect(() => {
    onBackRef.current = onBack
  }, [onBack])

  useEffect(() => {
    if (!active) return
    return registerBackHandler(() => {
      onBackRef.current()
      return true
    })
  }, [active])
}

export interface AndroidBackControllerOptions {
  getPathname: () => string
  getSearch: () => string
  navigateTo: (path: string) => void
  navigateBack: () => void
  onExitHint: (message: string) => void
}

const DOUBLE_BACK_EXIT_MS = 2000

export function setupAndroidBackButton(
  options: AndroidBackControllerOptions,
): () => void {
  if (!isAndroidApp()) return () => {}

  let lastExitPressAt = 0
  let disposed = false
  let removeHandle: (() => Promise<void>) | null = null

  void App.addListener('backButton', ({ canGoBack }) => {
    if (disposed) return

    // 1. Close topmost registered modal / bottom sheet / in-page subview
    if (dispatchRegisteredBackHandler()) {
      lastExitPressAt = 0
      return
    }

    const pathname = options.getPathname()
    const search = options.getSearch()

    // 2. Exit secondary route or query-based subpage (?section=..., ?plan=..., /records/weekly)
    const params = new URLSearchParams(search)
    if (pathname === '/records/weekly') {
      lastExitPressAt = 0
      if (canGoBack) options.navigateBack()
      else options.navigateTo('/records')
      return
    }
    if (pathname === '/settings' && params.has('section')) {
      lastExitPressAt = 0
      options.navigateTo('/settings')
      return
    }
    if (pathname === '/habits' && (params.has('plan') || params.has('tab'))) {
      lastExitPressAt = 0
      options.navigateTo('/habits')
      return
    }

    // 3. Return from non-home main tab to /today
    if (pathname !== '/today') {
      lastExitPressAt = 0
      options.navigateTo('/today')
      return
    }

    // 4. Double-press back on /today to exit cleanly
    const now = Date.now()
    if (now - lastExitPressAt <= DOUBLE_BACK_EXIT_MS) {
      void App.exitApp()
      return
    }
    lastExitPressAt = now
    options.onExitHint('再按一次退出 Karma Loop')
  }).then((handle) => {
    if (disposed) {
      void handle.remove()
    } else {
      removeHandle = () => handle.remove()
    }
  })

  return () => {
    disposed = true
    if (removeHandle) {
      void removeHandle()
    }
  }
}
