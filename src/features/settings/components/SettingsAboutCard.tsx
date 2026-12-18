import { useState } from 'react'
import { Link } from 'react-router-dom'
import { isNativeApp } from '../../../lib/native/platform'
import { APP_LEGAL_INFO } from '../../../lib/legalInfo'
import {
  APP_CHANGELOG,
  CURRENT_APP_VERSION,
  CURRENT_APP_VERSION_CODE,
} from '../../../lib/changelog'

export function SettingsAboutCard() {
  const [showAllLogs, setShowAllLogs] = useState(false)
  const {
    appName,
    appEnName,
    domain,
    androidPackageName,
    icpWebNumber,
    icpAppNumber,
    miitUrl,
    miitLabel,
  } = APP_LEGAL_INFO

  return (
    <section className="sd-card-bright space-y-4 p-5">
      <div className="flex items-center gap-3 border-b border-soft pb-3.5">
        <img
          src="/icon-192.png"
          alt={appName}
          className="size-11 shrink-0 rounded-2xl border border-soft/80 shadow-xs"
        />
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-primary">
              关于 {appName}（{appEnName}）
            </h2>
            <span className="rounded-md bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-strong">
              v{CURRENT_APP_VERSION}（build {CURRENT_APP_VERSION_CODE}）
            </span>
          </div>
          <p className="text-xs text-secondary">
            温和建立生活秩序，连接习惯养成、极简记账与长期愿景
          </p>
        </div>
      </div>

      {/* 版本更新日志 */}
      <div className="space-y-2.5 rounded-xl border border-soft/75 bg-subtle/40 p-4 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-primary">版本更新日志</span>
          {APP_CHANGELOG.length > 1 ? (
            <button
              type="button"
              onClick={() => setShowAllLogs((prev) => !prev)}
              className="font-medium text-accent hover:underline"
            >
              {showAllLogs
                ? '仅看最新版'
                : `查看全部版本（${APP_CHANGELOG.length}）`}
            </button>
          ) : null}
        </div>
        <div className="space-y-3">
          {(showAllLogs ? APP_CHANGELOG : APP_CHANGELOG.slice(0, 1)).map((entry) => (
            <div
              key={`${entry.versionName}-${entry.versionCode}`}
              className="space-y-1.5 rounded-lg bg-card/70 p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-primary">
                    v{entry.versionName}（build {entry.versionCode}）
                  </span>
                  <span className="text-[11px] text-secondary">{entry.summary}</span>
                </div>
                <span className="text-[11px] text-muted tabular-nums">
                  {entry.date}
                </span>
              </div>
              <ul className="list-disc space-y-1 pl-4 leading-relaxed text-secondary">
                {entry.items.map((line, idx) => (
                  <li key={idx}>{line}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* 备案与合规信息 */}
      <div className="rounded-xl border border-soft/75 bg-subtle/40 p-4 space-y-2.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-primary">备案与合规信息</span>
          <a
            href={miitUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-accent hover:underline"
          >
            工信部备案查询 ↗
          </a>
        </div>
        <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-2 rounded-lg bg-card/70 px-3 py-2">
            <dt className="text-muted">应用名称</dt>
            <dd className="font-medium text-primary">{appName}</dd>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-lg bg-card/70 px-3 py-2">
            <dt className="text-muted">服务域名</dt>
            <dd className="font-medium text-primary">{domain}</dd>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-lg bg-card/70 px-3 py-2">
            <dt className="text-muted">Android 包名</dt>
            <dd className="font-mono text-[11px] font-medium text-primary">
              {androidPackageName}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-lg bg-card/70 px-3 py-2">
            <dt className="text-muted">网站 ICP 备案号</dt>
            <dd className="font-medium text-primary">
              <a
                href={miitUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent-strong underline decoration-soft underline-offset-2 hover:text-accent"
              >
                {icpWebNumber || '待填入正式备案号'}
              </a>
            </dd>
          </div>
          {icpAppNumber ? (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-card/70 px-3 py-2 sm:col-span-2">
              <dt className="text-muted">APP 备案号</dt>
              <dd className="font-medium text-primary">
                <a
                  href={miitUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent-strong underline decoration-soft underline-offset-2 hover:text-accent"
                >
                  {icpAppNumber}
                </a>
              </dd>
            </div>
          ) : null}
        </dl>
        <p className="text-[11px] text-muted">
          点击备案号可前往{' '}
          <a
            href={miitUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-soft underline-offset-2 hover:text-accent-strong"
          >
            {miitLabel}
          </a>{' '}
          核验。
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
        <div className="space-y-1 rounded-xl border border-soft/60 bg-subtle/30 p-3">
          <div className="font-semibold text-primary">账号数据</div>
          <div className="leading-relaxed text-muted">
            记录保存在服务端并按账号隔离，当前设备保留离线与差量同步缓存。
          </div>
        </div>

        <div className="space-y-1 rounded-xl border border-soft/60 bg-subtle/30 p-3">
          <div className="font-semibold text-primary">双向导出支持</div>
          <div className="leading-relaxed text-muted">
            支持一键导出包含 UTF-8 BOM 的 Excel CSV 报表与全量 JSON 备份。
          </div>
        </div>

        <div className="space-y-1 rounded-xl border border-soft/60 bg-subtle/30 p-3">
          <div className="font-semibold text-primary">多端协同</div>
          <div className="leading-relaxed text-muted">
            支持浏览器与 Android 客户端协同使用，数据自动差量同步与冲突对账。
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-soft/60 pt-2 text-[11px] text-muted">
        <span>
          {appName} · {appEnName} v3
        </span>
        <div className="flex items-center gap-3">
          {!isNativeApp() ? (
            <Link
              to="/?view=home"
              className="font-medium text-accent-strong underline decoration-soft underline-offset-2 hover:text-accent"
            >
              查看产品官网
            </Link>
          ) : null}
          <span>状态：服务端同步</span>
        </div>
      </div>
    </section>
  )
}
