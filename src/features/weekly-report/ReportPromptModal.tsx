import { useEffect, useMemo, useState } from 'react'
import { CheckIcon, CloseIcon, FileTextIcon, SparklesIcon } from '../../components/icons'
import {
  composeFullReportPrompt,
  getPromptPreset,
  isPresetCustomized,
  loadReportPromptPreference,
  REPORT_PROMPT_PRESETS,
  resetPresetPromptText,
  resolvePromptText,
  saveReportPromptPreference,
  updatePresetPromptText,
  type ReportPromptPresetId,
} from '../../lib/reportPrompt'

interface ReportPromptModalProps {
  mode: 'week' | 'month'
  periodTitle: string
  reportMarkdown: string
  onClose: () => void
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall through to legacy textarea copy
    }
  }
  if (typeof document === 'undefined') return false
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.left = '-9999px'
    document.body.appendChild(textarea)
    textarea.select()
    const copied = document.execCommand('copy')
    document.body.removeChild(textarea)
    return copied
  } catch {
    return false
  }
}

export function ReportPromptModal({
  mode,
  periodTitle,
  reportMarkdown,
  onClose,
}: ReportPromptModalProps) {
  const [preference, setPreference] = useState(() => loadReportPromptPreference())
  const [previewOpen, setPreviewOpen] = useState(false)
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle')

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const activePreset = getPromptPreset(preference.presetId)
  const promptText = resolvePromptText(preference)
  const customized = isPresetCustomized(preference)
  const fullPrompt = useMemo(
    () => composeFullReportPrompt(promptText, reportMarkdown),
    [promptText, reportMarkdown],
  )

  const selectPreset = (presetId: ReportPromptPresetId) => {
    const next = { ...preference, presetId }
    setPreference(next)
    saveReportPromptPreference(next)
    setCopyStatus('idle')
  }

  const changePromptText = (value: string) => {
    const next = updatePresetPromptText(preference, value)
    setPreference(next)
    saveReportPromptPreference(next)
    setCopyStatus('idle')
  }

  const resetPrompt = () => {
    const next = resetPresetPromptText(preference)
    setPreference(next)
    saveReportPromptPreference(next)
    setCopyStatus('idle')
  }

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(fullPrompt)
    if (ok) {
      setCopyStatus('copied')
    } else {
      setCopyStatus('failed')
      setPreviewOpen(true)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-prompt-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-soft bg-card text-primary shadow-2xl">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-soft px-5 py-3.5">
          <div className="min-w-0">
            <h2
              id="report-prompt-modal-title"
              className="flex items-center gap-1.5 text-base font-semibold text-primary"
            >
              <SparklesIcon className="size-4 shrink-0 text-accent" />
              <span className="truncate">整理并复制{mode === 'week' ? '周报' : '月报'}提示词</span>
            </h2>
            <p className="mt-0.5 truncate text-xs text-secondary">{periodTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="shrink-0 rounded-lg p-1.5 text-secondary hover:bg-subtle hover:text-primary"
          >
            <CloseIcon className="size-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-secondary">选择复盘场景</span>
              {customized ? (
                <button
                  type="button"
                  onClick={resetPrompt}
                  className="text-xs font-medium text-accent hover:underline"
                >
                  恢复默认
                </button>
              ) : null}
            </div>
            <div
              role="group"
              aria-label="提示词预设"
              className="flex flex-wrap gap-1.5"
            >
              {REPORT_PROMPT_PRESETS.map((preset) => {
                const selected = preset.id === preference.presetId
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => selectPreset(preset.id)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                      selected
                        ? 'bg-accent-soft text-accent-strong'
                        : 'bg-subtle text-secondary hover:text-primary'
                    }`}
                  >
                    {preset.name}
                  </button>
                )
              })}
            </div>
            <p className="text-xs text-secondary">{activePreset.description}</p>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-secondary">
              特定提示词（可自由编辑，本地自动记住）
            </span>
            <textarea
              rows={5}
              value={promptText}
              onChange={(event) => changePromptText(event.target.value)}
              placeholder="输入你希望 AI 遵循的复盘提示词……"
              className="w-full min-w-0 resize-y rounded-xl border border-soft bg-subtle/50 px-3 py-2.5 text-sm leading-relaxed text-primary focus:border-accent focus:outline-none"
            />
          </label>

          <div className="rounded-xl border border-soft bg-subtle/35 p-3">
            <button
              type="button"
              aria-expanded={previewOpen}
              onClick={() => setPreviewOpen((open) => !open)}
              className="flex w-full items-center justify-between gap-2 text-left text-xs font-medium text-primary"
            >
              <span className="flex items-center gap-1.5">
                <FileTextIcon className="size-3.5 text-accent" />
                完整提示词预览（共 {fullPrompt.length} 字）
              </span>
              <span className="text-secondary">{previewOpen ? '收起' : '展开'}</span>
            </button>
            {previewOpen ? (
              <textarea
                readOnly
                aria-label="完整提示词内容"
                rows={9}
                value={fullPrompt}
                onFocus={(event) => event.currentTarget.select()}
                className="mt-2.5 w-full min-w-0 resize-y rounded-lg border border-soft bg-card px-3 py-2 font-mono text-xs leading-relaxed text-secondary focus:border-accent focus:outline-none"
              />
            ) : null}
          </div>

          {copyStatus === 'copied' ? (
            <p
              role="status"
              className="flex items-center gap-1.5 rounded-xl bg-accent-soft/70 px-3 py-2 text-xs font-medium text-accent-strong"
            >
              <CheckIcon className="size-3.5 shrink-0" />
              已复制完整提示词，可直接粘贴给 AI 复盘。
            </p>
          ) : copyStatus === 'failed' ? (
            <p
              role="alert"
              className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-negative dark:bg-rose-950/40"
            >
              自动复制失败，请在上方预览框中全选手动复制。
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-soft bg-card px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-3.5 py-2 text-xs font-medium text-secondary hover:bg-subtle hover:text-primary"
          >
            关闭
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent-strong px-4 py-2 text-xs font-semibold text-white hover:bg-accent"
          >
            <SparklesIcon className="size-3.5" />
            复制完整提示词
          </button>
        </div>
      </div>
    </div>
  )
}
