import { useEffect, useMemo, useState } from 'react'
import {
  buildConflictDiffEntries,
  buildResolvedDataFromChoices,
  type ConflictDiffEntry,
  type ConflictSideChoice,
} from '../../lib/conflictDiff'
import {
  resolveConflictWithCustom,
  resolveConflictWithLocal,
  resolveConflictWithServer,
  resolveIsolatedConflict,
  type SyncConflictState,
} from '../../lib/accountSync'
import { downloadBlobFile, formatFullBackupToJson } from '../../lib/exportData'
import type { KarmaEntry } from '../../types/domain'

function isolatedGroupKey(entry: ConflictDiffEntry): string {
  if (entry.collection === 'karmaEntries') {
    const linked = (entry.localValue ?? entry.serverValue) as KarmaEntry
    if (linked?.source) return `${linked.source.type}:${linked.source.recordId}`
  }
  if (entry.collection === 'eventRecords') return `event:${entry.itemId}`
  if (entry.collection === 'transactions') return `transaction:${entry.itemId}`
  return entry.key
}

interface Props {
  isOpen: boolean
  conflict: SyncConflictState | null
  onClose: () => void
  onResolved: () => void
}

export function ConflictDiffModal({
  isOpen,
  conflict,
  onClose,
  onResolved,
}: Props) {
  const entries = useMemo(
    () =>
      conflict
        ? buildConflictDiffEntries(conflict.localData, conflict.serverData)
        : [],
    [conflict],
  )
  const ancestorSummaries = useMemo(() => {
    if (!conflict?.isolated || !conflict.baseData) return new Map<string, string>()
    return new Map([
      ...buildConflictDiffEntries(conflict.baseData, conflict.serverData),
      ...buildConflictDiffEntries(conflict.baseData, conflict.localData),
    ].map((entry) => [entry.key, entry.localSummary]))
  }, [conflict])
  const [strategy, setStrategy] = useState<'server' | 'local' | 'custom'>('custom')
  const [choices, setChoices] = useState<Record<string, ConflictSideChoice>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!conflict) return
    const defaults: Record<string, ConflictSideChoice> = {}
    for (const entry of entries) {
      // Default custom selection: keep local additions, keep server on conflicts
      defaults[entry.key] = !conflict.isolated && entry.kind === 'local_only' ? 'local' : 'server'
    }
    setChoices(defaults)
    setStrategy('custom')
    setError('')
  }, [conflict, entries])

  if (!isOpen || !conflict) return null

  const applyBulkStrategy = (mode: 'server' | 'local' | 'custom') => {
    setStrategy(mode)
    if (mode === 'server' || mode === 'local') {
      const next: Record<string, ConflictSideChoice> = {}
      for (const entry of entries) next[entry.key] = mode
      setChoices(next)
    }
  }

  const toggleItemChoice = (key: string, choice: ConflictSideChoice) => {
    setStrategy('custom')
    const selected = entries.find((entry) => entry.key === key)
    const linked = conflict.isolated && selected
      ? entries.filter((entry) => isolatedGroupKey(entry) === isolatedGroupKey(selected))
      : []
    setChoices((prev) => ({ ...prev, [key]: choice, ...Object.fromEntries(linked.map((entry) => [entry.key, choice])) }))
  }

  const handleApply = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (conflict.isolated) {
        const merged = buildResolvedDataFromChoices(conflict.localData, conflict.serverData, entries, choices)
        await resolveIsolatedConflict(conflict, merged)
      } else if (strategy === 'server') {
        await resolveConflictWithServer()
      } else if (strategy === 'local') {
        await resolveConflictWithLocal()
      } else {
        const merged = buildResolvedDataFromChoices(
          conflict.localData,
          conflict.serverData,
          entries,
          choices,
        )
        await resolveConflictWithCustom(merged)
      }
      onResolved()
      onClose()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '覆盖保存失败，请重试')
    } finally {
      setBusy(false)
    }
  }

  const handleExportLocal = () => {
    downloadBlobFile(
      formatFullBackupToJson(conflict.localData),
      `karma-loop-local-conflict-${Date.now()}.json`,
      'application/json;charset=utf-8',
    )
  }

  const localSelectedCount = entries.filter(
    (e) => (choices[e.key] ?? 'server') === 'local',
  ).length

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="数据冲突 Diff 选择器"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-soft bg-card text-primary shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-soft px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-primary">
              数据版本冲突 · Diff 选择器
            </h2>
            <p className="mt-0.5 text-xs text-secondary">
              本地版本 v{conflict.localRevision} 与服务端版本 v{conflict.serverRevision} 存在 {entries.length} 项差异，请选择保留方案
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-sm text-secondary hover:bg-subtle hover:text-primary"
          >
            ×
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-soft/75 bg-subtle/40 px-5 py-3 text-xs">
          <button
            type="button"
            onClick={() => applyBulkStrategy('server')}
            className={`rounded-xl border px-3 py-1.5 font-semibold transition-colors ${
              strategy === 'server'
                ? 'border-accent-strong bg-accent-strong text-white'
                : 'border-soft bg-card text-primary hover:bg-subtle'
            }`}
          >
            保留服务端版本
          </button>
          <button
            type="button"
            onClick={() => applyBulkStrategy('local')}
            className={`rounded-xl border px-3 py-1.5 font-semibold transition-colors ${
              strategy === 'local'
                ? 'border-accent-strong bg-accent-strong text-white'
                : 'border-soft bg-card text-primary hover:bg-subtle'
            }`}
          >
            保留本地版本（覆盖服务端）
          </button>
          <button
            type="button"
            onClick={() => applyBulkStrategy('custom')}
            className={`rounded-xl border px-3 py-1.5 font-semibold transition-colors ${
              strategy === 'custom'
                ? 'border-accent-strong bg-accent-strong text-white'
                : 'border-soft bg-card text-primary hover:bg-subtle'
            }`}
          >
            自定义逐项合并（选本地 {localSelectedCount} / 选服务端 {entries.length - localSelectedCount}）
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-5 py-4">
          {entries.length === 0 ? (
            <p className="py-6 text-center text-xs text-secondary">
              两端内容完全一致，直接点击下方确认即可恢复同步。
            </p>
          ) : (
            entries.map((entry) => {
              const selected = choices[entry.key] ?? 'server'
              const badge =
                entry.kind === 'local_only'
                  ? { text: '仅本地', cls: 'bg-accent-soft text-accent-strong' }
                  : entry.kind === 'server_only'
                    ? { text: '仅服务端', cls: 'bg-subtle text-secondary' }
                    : { text: '双方修改', cls: 'bg-amber-100 text-amber-800' }
              return (
                <div
                  key={entry.key}
                  className="rounded-xl border border-soft bg-page/55 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-card px-1.5 py-0.5 font-semibold text-primary">
                        {entry.section}
                      </span>
                      <span className={`rounded-md px-1.5 py-0.5 font-semibold ${badge.cls}`}>
                        {badge.text}
                      </span>
                    </div>
                    <div className="inline-flex overflow-hidden rounded-lg border border-soft bg-card">
                      <button
                        type="button"
                        onClick={() => toggleItemChoice(entry.key, 'local')}
                        className={`px-2.5 py-1 text-[11px] font-semibold ${
                          selected === 'local'
                            ? 'bg-accent-strong text-white'
                            : 'text-secondary hover:text-primary'
                        }`}
                      >
                        用本地
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleItemChoice(entry.key, 'server')}
                        className={`px-2.5 py-1 text-[11px] font-semibold ${
                          selected === 'server'
                            ? 'bg-accent-strong text-white'
                            : 'text-secondary hover:text-primary'
                        }`}
                      >
                        用服务端
                      </button>
                    </div>
                  </div>
                  {conflict.isolated ? (
                    <p className="mt-2 break-all text-secondary">
                      基础版本 · {ancestorSummaries.get(entry.key) ?? '（无）'}
                    </p>
                  ) : null}
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div
                      className={`rounded-lg border p-2 ${
                        selected === 'local'
                          ? 'border-accent/50 bg-accent-soft/40'
                          : 'border-soft/70 bg-card/60 opacity-75'
                      }`}
                    >
                      <p className="text-[10px] font-semibold text-secondary">
                        本地端（v{conflict.localRevision}）
                      </p>
                      <p className="mt-0.5 break-all text-primary">
                        {entry.localSummary}
                      </p>
                    </div>
                    <div
                      className={`rounded-lg border p-2 ${
                        selected === 'server'
                          ? 'border-accent/50 bg-accent-soft/40'
                          : 'border-soft/70 bg-card/60 opacity-75'
                      }`}
                    >
                      <p className="text-[10px] font-semibold text-secondary">
                        服务端（v{conflict.serverRevision}）
                      </p>
                      <p className="mt-0.5 break-all text-primary">
                        {entry.serverSummary}
                      </p>
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {error ? (
          <p role="alert" className="border-t border-soft px-5 py-2 text-xs text-negative">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-soft px-5 py-3.5">
          <button
            type="button"
            disabled={busy}
            onClick={handleExportLocal}
            className="rounded-xl border border-soft bg-page px-3 py-2 text-xs font-medium text-secondary hover:text-primary"
          >
            导出本地备份
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="rounded-xl border border-soft bg-card px-3.5 py-2 text-xs font-medium text-secondary hover:text-primary"
            >
              取消
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleApply()}
              className="rounded-xl bg-accent-strong px-4 py-2 text-xs font-semibold text-white hover:bg-accent disabled:opacity-50"
            >
              {busy
                ? '正在覆盖保存…'
                : strategy === 'server'
                  ? '采用服务端版本'
                  : strategy === 'local'
                    ? '用本地版本覆盖服务端'
                    : '应用自定义合并并覆盖保存'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
