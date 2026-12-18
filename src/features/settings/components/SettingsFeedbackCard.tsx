import { useEffect, useState } from 'react'
import { useAccount } from '../../../app/AccountContext'
import {
  DEFAULT_FEEDBACK_EMAIL,
  fetchAppPublicConfig,
  updateFeedbackEmail,
} from '../../../lib/appConfig'
import { CURRENT_APP_VERSION } from '../../../lib/changelog'
import { isNativeApp } from '../../../lib/native/platform'

export function SettingsFeedbackCard() {
  const { user } = useAccount()
  const isLocalMode = user.mode === 'local'
  const canEdit = Boolean(user.isOwner && !isLocalMode)

  const [feedbackEmail, setFeedbackEmail] = useState(DEFAULT_FEEDBACK_EMAIL)
  const [draftEmail, setDraftEmail] = useState(DEFAULT_FEEDBACK_EMAIL)
  const [copied, setCopied] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveMessage, setSaveMessage] = useState('')
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    if (isLocalMode) return
    let cancelled = false
    void fetchAppPublicConfig()
      .then((cfg) => {
        if (!cancelled) {
          setFeedbackEmail(cfg.feedbackEmail)
          setDraftEmail(cfg.feedbackEmail)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [isLocalMode])

  const platformLabel = isNativeApp() ? 'Android 客户端' : 'Web / PWA'
  const subject = encodeURIComponent(
    `Karma Loop（习惯循环）使用反馈 · v${CURRENT_APP_VERSION}`,
  )
  const body = encodeURIComponent(
    `【版本】v${CURRENT_APP_VERSION}（${platformLabel}）\n【反馈内容】\n请在此描述你遇到的问题或建议：\n`,
  )
  const mailtoHref = `mailto:${feedbackEmail}?subject=${subject}&body=${body}`

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(feedbackEmail)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      /* Clipboard unavailable in restricted contexts. */
    }
  }

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault()
    setSaving(true)
    setSaveError('')
    setSaveMessage('')
    try {
      const updated = await updateFeedbackEmail(draftEmail)
      setFeedbackEmail(updated.feedbackEmail)
      setDraftEmail(updated.feedbackEmail)
      setSaveMessage('反馈邮箱已更新')
      window.setTimeout(() => setSaveMessage(''), 3000)
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="sd-card-bright space-y-4 p-5">
      <div className="space-y-1 border-b border-soft pb-3">
        <h2 className="text-sm font-bold text-primary">意见反馈</h2>
        <p className="text-xs leading-relaxed text-secondary">
          使用中遇到问题、发现异常或有改进想法，欢迎通过邮件告诉我们。
        </p>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-soft/75 bg-subtle/40 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <div className="text-xs text-muted">反馈接收邮箱</div>
          <div className="font-mono text-sm font-semibold text-primary">
            {feedbackEmail}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={mailtoHref}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent-strong px-4 text-xs font-semibold text-white transition-opacity hover:opacity-95"
          >
            打开邮箱反馈
          </a>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-soft bg-card px-3.5 text-xs font-semibold text-primary transition-colors hover:bg-subtle"
          >
            {copied ? '已复制邮箱' : '复制邮箱'}
          </button>
        </div>
      </div>

      <p className="text-[11px] leading-relaxed text-muted">
        点击「打开邮箱反馈」会尝试调用系统默认邮件应用并预填版本信息；若设备未配置默认邮箱，可点击「复制邮箱」手动发送。
      </p>

      {canEdit ? (
        <form
          onSubmit={handleSave}
          className="space-y-2.5 border-t border-soft/75 pt-4"
        >
          <label className="block text-xs font-semibold text-primary">
            管理员配置反馈邮箱
            <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
              <input
                type="email"
                value={draftEmail}
                onChange={(event) => {
                  setDraftEmail(event.target.value)
                  setSaveError('')
                }}
                placeholder={DEFAULT_FEEDBACK_EMAIL}
                maxLength={254}
                required
                className="flex-1 rounded-xl border border-soft bg-subtle px-3 py-2 text-xs text-primary outline-none focus:border-accent"
              />
              <button
                type="submit"
                disabled={saving}
                className="min-h-10 shrink-0 rounded-xl bg-accent-strong px-4 text-xs font-semibold text-white disabled:opacity-50"
              >
                {saving ? '保存中…' : '保存邮箱'}
              </button>
            </div>
          </label>
          {saveMessage ? (
            <p className="text-xs font-medium text-positive">{saveMessage}</p>
          ) : null}
          {saveError ? (
            <p role="alert" className="text-xs text-negative">
              {saveError}
            </p>
          ) : null}
        </form>
      ) : null}
    </section>
  )
}
