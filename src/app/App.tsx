import { Suspense, lazy } from 'react'
import { RouterProvider } from 'react-router-dom'
import { WebSessionProvider } from './AuthSessionContext'
import { router } from './router'
import { isNativeApp } from '../lib/native/platform'

const LazyNativeApp = lazy(() => import('./NativeApp'))

export function App() {
  if (isNativeApp()) {
    return (
      <Suspense
        fallback={
          <div className="grid min-h-screen place-items-center bg-page text-secondary">
            正在加载…
          </div>
        }
      >
        <LazyNativeApp />
      </Suspense>
    )
  }

  return (
    <WebSessionProvider>
      <RouterProvider router={router} />
    </WebSessionProvider>
  )
}
