import { useCallback, useEffect, useState } from 'react'
import {
  fetchAppReleases,
  formatApkBytes,
  type AppReleaseEntry,
} from '../../../lib/appReleases'
import {
  CURRENT_APP_VERSION,
  CURRENT_APP_VERSION_CODE,
  resolveApkDownloadUrl,
} from '../../../lib/changelog'
import { isNativeApp } from '../../../lib/native/platform'

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

export function SettingsAppReleaseCard() {
  const native = isNativeApp()
  const [releases, setReleases] = useState<AppReleaseEntry[]>([])
  const [showHistory, setShowHistory] = useState(false)
  const [checking, setChecking] = useState(false)
  const [checkHint, setCheckHint] = useState<string | null>(null)

  const loadReleases = useCallback(async (manual = false) => {
    if (manual) {
      setChecking(true)
      setCheckHint(null)
    }
    try {
      const list = await fetchAppReleases()
      setReleases(list)
      if (manual) {
        const latestItem =
          list.find((item) => item.channel === 'stable' && item.isLatest) ??
          list.find((item) => item.isLatest) ??
          list[0] ??
          null
        if (!latestItem) {
          setCheckHint('服务端暂未发布安装包')
        } else if (native && latestItem.versionCode > CURRENT_APP_VERSION_CODE) {
          setCheckHint(`发现新版本 v${latestItem.versionName}（build ${latestItem.versionCode}）`)
        } else if (native) {
          setCheckHint('当前已是最新版本')
        }
      }
    } catch {
      if (manual) {
        setCheckHint('检查更新失败，请确认网络连接')
      }
    } finally {
      if (manual) setChecking(false)
    }
  }, [native])

  useEffect(() => {
    void loadReleases(false)
  }, [loadReleases])

  const latest =
    releases.find((item) => item.channel === 'stable' && item.isLatest) ??
    releases.find((item) => item.isLatest) ??
    releases[0] ??
    null

  if (!native && !latest) return null

  const hasUpdate =
    native && latest !== null && latest.versionCode > CURRENT_APP_VERSION_CODE
  const others = latest ? releases.filter((item) => item.id !== latest.id) : []

  return (
    <section className="sd-card-bright space-y-3.5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-soft pb-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-primary">
              {native ? '应用更新' : 'Android 客户端'}
            </h2>
            {native ? (
              <span className="rounded-md bg-subtle px-2 py-0.5 text-[11px] font-medium text-secondary">
                当前 v{CURRENT_APP_VERSION}（build {CURRENT_APP_VERSION_CODE}）
              </span>
            ) : null}
          </div>
          <p className="text-xs text-secondary">
            {native
              ? '检查服务端最新安装包与更新通告'
              : '下载最新版 APK 安装包，支持离线记账与云端同步'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {native ? (
            <button
              type="button"
              disabled={checking}
              onClick={() => void loadReleases(true)}
              className="inline-flex min-h-9 items-center justify-center rounded-xl border border-soft bg-subtle/60 px-3 text-xs font-medium text-primary hover:bg-subtle disabled:opacity-50"
            >
              {checking ? '检查中…' : '检查更新'}
            </button>
          ) : null}
          {latest ? (
            <a
              href={resolveApkDownloadUrl(latest.downloadUrl)}
              download={native ? undefined : latest.fileName}
              target={native ? '_blank' : undefined}
              rel={native ? 'noopener noreferrer' : undefined}
              className="inline-flex min-h-9 items-center justify-center rounded-xl bg-accent-strong px-4 text-xs font-semibold text-white transition-colors hover:bg-accent"
            >
              {hasUpdate
                ? `更新至 v${latest.versionName}`
                : `下载 APK（v${latest.versionName}）`}
            </a>
          ) : null}
        </div>
      </div>

      {checkHint ? (
        <p className="text-xs font-medium text-accent-strong">{checkHint}</p>
      ) : null}

      {latest ? (
        <div className="space-y-2 rounded-xl border border-soft/80 bg-subtle/40 p-3.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-strong">
              {hasUpdate
                ? '可更新'
                : latest.channel === 'beta'
                  ? '测试版'
                  : '正式版'}
            </span>
            <span className="font-semibold text-primary">
              v{latest.versionName}（build {latest.versionCode}）
            </span>
            <span className="text-secondary tabular-nums">
              {formatApkBytes(latest.sizeBytes)} · {formatDateTime(latest.publishedAt)}
            </span>
          </div>
          {latest.releaseNotes ? (
            <p className="whitespace-pre-line leading-relaxed text-primary">
              {latest.releaseNotes}
            </p>
          ) : null}
          <p className="truncate font-mono text-[11px] text-muted">
            SHA-256: {latest.sha256}
          </p>
        </div>
      ) : (
        <p className="text-xs text-muted">
          当前已是内置最新版本 v{CURRENT_APP_VERSION}（build {CURRENT_APP_VERSION_CODE}）。
        </p>
      )}

      {others.length > 0 ? (
        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={() => setShowHistory((prev) => !prev)}
            className="text-xs font-medium text-secondary hover:text-primary"
          >
            {showHistory ? '收起历史安装包' : `查看历史安装包（${others.length}）`}
          </button>
          {showHistory ? (
            <div className="divide-y divide-soft/70 rounded-xl border border-soft bg-page/50">
              {others.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-primary">
                      v{item.versionName}（build {item.versionCode}）
                    </span>
                    <span className="ml-2 text-secondary tabular-nums">
                      {formatApkBytes(item.sizeBytes)} · {formatDateTime(item.publishedAt)}
                    </span>
                  </div>
                  <a
                    href={resolveApkDownloadUrl(item.downloadUrl)}
                    download={native ? undefined : item.fileName}
                    target={native ? '_blank' : undefined}
                    rel={native ? 'noopener noreferrer' : undefined}
                    className="font-medium text-accent-strong hover:underline"
                  >
                    下载
                  </a>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
