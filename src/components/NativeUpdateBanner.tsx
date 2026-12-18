import { useEffect, useState } from 'react'
import {
  dismissAppReleaseId,
  fetchLatestAppRelease,
  formatApkBytes,
  getDismissedAppReleaseId,
  type AppReleaseEntry,
} from '../lib/appReleases'
import {
  CURRENT_APP_VERSION_CODE,
  resolveApkDownloadUrl,
} from '../lib/changelog'
import { isNativeApp } from '../lib/native/platform'

export function NativeUpdateBanner({ enabled }: { enabled: boolean }) {
  const [update, setUpdate] = useState<AppReleaseEntry | null>(null)

  useEffect(() => {
    if (!enabled || !isNativeApp()) return
    let active = true
    const check = () => {
      void fetchLatestAppRelease()
        .then((latest) => {
          if (!active || !latest) return
          if (latest.versionCode <= CURRENT_APP_VERSION_CODE) {
            setUpdate(null)
            return
          }
          if (getDismissedAppReleaseId() === latest.id) {
            setUpdate(null)
            return
          }
          setUpdate(latest)
        })
        .catch(() => {
          // Stay silent when offline or server has no APK releases
        })
    }
    check()
    const onOnline = () => check()
    window.addEventListener('online', onOnline)
    return () => {
      active = false
      window.removeEventListener('online', onOnline)
    }
  }, [enabled])

  if (!update) return null

  const downloadHref = resolveApkDownloadUrl(update.downloadUrl)

  return (
    <div
      role="status"
      className="mx-auto max-w-3xl px-3 pt-2 sm:px-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5 rounded-2xl border border-accent/30 bg-accent-soft/80 px-3.5 py-2.5 text-xs shadow-xs backdrop-blur-xs">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5 font-semibold text-primary">
            <span className="rounded-md bg-accent-strong px-1.5 py-0.5 text-[10px] text-white">
              新版本可用
            </span>
            <span>
              v{update.versionName}（build {update.versionCode}）
            </span>
            <span className="font-normal text-secondary tabular-nums">
              {formatApkBytes(update.sizeBytes)}
            </span>
          </div>
          {update.releaseNotes ? (
            <p className="line-clamp-2 whitespace-pre-line leading-relaxed text-secondary">
              {update.releaseNotes}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <a
            href={downloadHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-8 items-center justify-center rounded-xl bg-accent-strong px-3 text-xs font-semibold text-white transition-colors hover:bg-accent"
          >
            下载更新
          </a>
          <button
            type="button"
            onClick={() => {
              dismissAppReleaseId(update.id)
              setUpdate(null)
            }}
            className="inline-flex min-h-8 items-center justify-center rounded-xl border border-soft bg-card/80 px-2.5 text-xs text-secondary hover:text-primary"
          >
            稍后
          </button>
        </div>
      </div>
    </div>
  )
}
