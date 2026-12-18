/// <reference types="vite/client" />
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { applyAppTheme } from './lib/appTheme'
import { isNativeApp } from './lib/native/platform'
import './styles/global.css'

applyAppTheme('classic-green')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.env.PROD && !isNativeApp() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker
      .register('/push-sw.js', { scope: '/' })
      .catch(() => {
        /* Ignore SW registration errors on restricted browser contexts. */
      })
  })
}
