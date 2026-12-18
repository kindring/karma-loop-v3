import { useEffect, useState } from 'react'
import {
  dismissAppReleaseId,
  fetchLatestAppRelease,
  formatApkBytes,
  getDismissedAppReleaseId,
  type AppReleaseEntry,
} from '../../lib/appReleases'
import { isNativeApp } from '../../lib/native/platform'

export function AppUpdateNotice() {
  const native = isNativeApp()
  const [release, setRelease] = useState<AppReleaseEntry | null>(null)

  useEffect(() => {
    if (native) return
    let active = true
    void fetchLatestAppRelease('stable')
      .then((latest) => {
        if (!active || !latest) return
        if (getDismissedAppReleaseId() === latest.id) return
        setRelease(latest)
      })
      .catch(() => {
        // Static/local preview without backend API stays silent
      })
    return () => {
      active = false
    }
  }, [native])

  if (native || !release) return null

  const handleDismiss = () => {
    dismissAppReleaseId(release.id)
    setRelease(null)
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-accent/25 bg-accent-soft/75 px-4 py-2.5 text-xs text-primary shadow-sm"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center rounded-md bg-accent-strong px-1.5 py-0.5 text-[10px] font-semibold text-white">
            新版 App
          </span>
          <span className="font-semibold text-primary">
            Android 客户端 v{release.versionName} 已发布
          </span>
          <span className="text-secondary tabular-nums">
            · {formatApkBytes(release.sizeBytes)}
          </span>
        </div>
        {release.releaseNotes ? (
          <p className="mt-0.5 truncate text-[11px] text-secondary">
            {release.releaseNotes}
          </p>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <a
          href={release.downloadUrl}
          download={release.fileName}
          onClick={handleDismiss}
          className="inline-flex min-h-7 items-center justify-center rounded-lg bg-accent-strong px-3 text-xs font-semibold text-white transition-colors hover:bg-accent"
        >
          立即下载
        </a>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="关闭新版 App 提示"
          className="inline-flex size-7 items-center justify-center rounded-lg text-secondary transition-colors hover:bg-card/80 hover:text-primary"
        >
          ×
        </button>
      </div>
    </div>
  )
}
