import { useCallback, useEffect, useState } from 'react'
import { useAccount } from '../../../app/AccountContext'
import { loadServerAccount } from '../../../lib/accountSync'
import { apiRequest, ApiRequestError } from '../../../lib/api'
import { usePrototypeStore } from '../../../stores/usePrototypeStore'

interface BackupVersionEntry {
  id: string
  createdAt: string
  kind: 'full' | 'incremental'
  trigger: 'auto' | 'manual' | 'pre-restore' | 'cli' | 'api-token'
  baseId: string
  parentId: string | null
  note: string
  sizeBytes: number
  summary: {
    userCount: number
    changedAccountCount: number
    totalRecords: number
  }
}

interface BackupStatusPayload {
  backupDir: string
  intervalMs: number
  maxChainLength: number
  versionCount: number
  totalSizeBytes: number
  hasPendingChanges: boolean
  versions: BackupVersionEntry[]
}

interface CreateBackupResponse {
  skipped: boolean
  reason?: string
  version?: BackupVersionEntry
  latest?: BackupVersionEntry
}

interface RestoreBackupResponse {
  restoredVersionId: string
  safetyBackup: BackupVersionEntry | null
  summary: {
    userCount: number
    totalRecords: number
  }
}

interface PruneBackupResponse {
  deletedIds: string[]
  remainingCount: number
}

const triggerLabels: Record<BackupVersionEntry['trigger'], string> = {
  auto: '定时自动',
  manual: '手动',
  'pre-restore': '恢复前自动',
  cli: '命令行',
  'api-token': '自动备份接口',
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  } catch {
    return iso
  }
}

function formatInterval(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '已关闭'
  const minutes = Math.round(ms / 60_000)
  if (minutes < 60) return `每 ${minutes} 分钟`
  const hours = minutes / 60
  return Number.isInteger(hours) ? `每 ${hours} 小时` : `每 ${hours.toFixed(1)} 小时`
}

export function SettingsServerBackupCard() {
  const { user } = useAccount()
  const [status, setStatus] = useState<BackupStatusPayload | null>(null)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [keepCount, setKeepCount] = useState('20')
  const [confirmAction, setConfirmAction] = useState<{
    type: 'restore' | 'delete'
    id: string
  } | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await apiRequest<BackupStatusPayload>('/api/backups')
      setStatus(data)
    } catch (cause) {
      if (cause instanceof ApiRequestError && cause.status === 401) {
        window.location.reload()
        return
      }
      setError(cause instanceof Error ? cause.message : '读取服务端备份状态失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (user.canManageBackups) {
      void refresh()
    }
  }, [user.canManageBackups, refresh])

  if (!user.canManageBackups) return null

  const handleCreate = async (mode: 'auto' | 'full') => {
    if (busy) return
    setBusy(true)
    setError('')
    setFeedback(null)
    try {
      const result = await apiRequest<CreateBackupResponse>('/api/backups', {
        method: 'POST',
        body: JSON.stringify({
          mode,
          note: note.trim(),
          force: mode === 'full',
        }),
      })
      if (result.skipped) {
        setFeedback('当前数据与最新版本一致，未生成重复备份')
      } else if (result.version) {
        setNote('')
        setFeedback(
          `已创建${result.version.kind === 'full' ? '全量基线' : '增量'}版本：${result.version.id}`,
        )
      }
      await refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '创建备份失败')
    } finally {
      setBusy(false)
    }
  }

  const handleRestore = async (id: string) => {
    if (busy) return
    setBusy(true)
    setError('')
    setFeedback(null)
    try {
      const result = await apiRequest<RestoreBackupResponse>(
        `/api/backups/${encodeURIComponent(id)}/restore`,
        { method: 'POST', body: JSON.stringify({}) },
      )
      setConfirmAction(null)
      try {
        const restored = await loadServerAccount()
        usePrototypeStore.getState().hydrateAccount(restored)
      } catch (cause) {
        if (cause instanceof ApiRequestError && cause.status === 401) {
          window.location.reload()
          return
        }
      }
      const safetyHint = result.safetyBackup
        ? `（恢复前已自动备份：${result.safetyBackup.id}）`
        : ''
      setFeedback(`已恢复到版本 ${result.restoredVersionId}${safetyHint}`)
      await refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '恢复版本失败')
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (busy) return
    setBusy(true)
    setError('')
    setFeedback(null)
    try {
      await apiRequest(`/api/backups/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
      setConfirmAction(null)
      setFeedback(`已删除版本 ${id}`)
      await refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '删除版本失败')
    } finally {
      setBusy(false)
    }
  }

  const handlePrune = async () => {
    if (busy) return
    const parsed = Number(keepCount)
    if (!Number.isSafeInteger(parsed) || parsed < 1) {
      setError('保留版本数须为大于 0 的整数')
      return
    }
    setBusy(true)
    setError('')
    setFeedback(null)
    try {
      const result = await apiRequest<PruneBackupResponse>('/api/backups/prune', {
        method: 'POST',
        body: JSON.stringify({ keepCount: parsed }),
      })
      setFeedback(
        result.deletedIds.length > 0
          ? `已清理 ${result.deletedIds.length} 个旧版本，保留最近 ${result.remainingCount} 个版本`
          : `当前仅 ${result.remainingCount} 个版本，无需清理`,
      )
      await refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '清理旧版本失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="sd-card-bright space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-soft pb-3">
        <div>
          <h2 className="text-sm font-bold text-primary">
            服务端增量备份与版本管理
          </h2>
          <p className="text-xs text-secondary">
            独立存储于 data 目录之外，有变更时自动增量归档，恢复前自动保护当前状态
          </p>
        </div>
        <button
          type="button"
          disabled={loading || busy}
          onClick={() => void refresh()}
          className="rounded-lg border border-soft bg-page px-2.5 py-1 text-xs font-medium text-secondary hover:bg-subtle hover:text-primary disabled:opacity-50"
        >
          {loading ? '刷新中…' : '刷新'}
        </button>
      </div>

      {status ? (
        <div className="grid grid-cols-2 gap-2 rounded-xl border border-soft/80 bg-subtle/40 p-3 text-xs sm:grid-cols-4">
          <div>
            <span className="text-secondary">已存版本</span>
            <p className="mt-0.5 font-semibold text-primary tabular-nums">
              {status.versionCount} 个
            </p>
          </div>
          <div>
            <span className="text-secondary">占用空间</span>
            <p className="mt-0.5 font-semibold text-primary tabular-nums">
              {formatBytes(status.totalSizeBytes)}
            </p>
          </div>
          <div>
            <span className="text-secondary">自动增量</span>
            <p className="mt-0.5 font-semibold text-primary">
              {formatInterval(status.intervalMs)}
            </p>
          </div>
          <div>
            <span className="text-secondary">当前状态</span>
            <p
              className={`mt-0.5 font-semibold ${status.hasPendingChanges ? 'text-accent-strong' : 'text-secondary'}`}
            >
              {status.hasPendingChanges ? '有新变更待备份' : '已是最新'}
            </p>
          </div>
          <p className="col-span-2 truncate text-[11px] text-muted sm:col-span-4">
            目录：{status.backupDir}
          </p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          aria-label="备份备注"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={120}
          placeholder="版本备注（如：升级前备份）"
          className="min-w-44 flex-1 rounded-xl border border-soft bg-page px-3 py-2 text-sm text-primary outline-none focus:border-accent"
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleCreate('auto')}
          className="min-h-10 rounded-xl bg-accent-strong px-3.5 text-xs font-semibold text-white hover:bg-accent disabled:opacity-50"
        >
          增量备份
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleCreate('full')}
          className="min-h-10 rounded-xl border border-soft bg-card px-3.5 text-xs font-semibold text-primary hover:bg-subtle disabled:opacity-50"
        >
          全量基线
        </button>
      </div>

      {status && status.versionCount > 1 ? (
        <div className="flex flex-wrap items-center justify-end gap-2 text-xs text-secondary">
          <label htmlFor="backup-keep-count">仅保留最近</label>
          <input
            id="backup-keep-count"
            type="number"
            min="1"
            step="1"
            value={keepCount}
            onChange={(event) => setKeepCount(event.target.value)}
            className="w-16 rounded-lg border border-soft bg-page px-2 py-1 text-center text-xs text-primary outline-none focus:border-accent"
          />
          <span>个版本</span>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handlePrune()}
            className="rounded-lg border border-soft bg-card px-2.5 py-1 text-xs font-medium text-secondary hover:bg-subtle hover:text-primary disabled:opacity-50"
          >
            清理旧版
          </button>
        </div>
      ) : null}

      {feedback ? (
        <p
          role="status"
          className="rounded-xl bg-accent-soft px-3 py-2 text-xs font-medium text-accent-strong"
        >
          {feedback}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-negative">
          {error}
        </p>
      ) : null}

      <div className="space-y-2">
        {status?.versions.length ? (
          status.versions.map((version) => {
            const confirmingRestore =
              confirmAction?.type === 'restore' && confirmAction.id === version.id
            const confirmingDelete =
              confirmAction?.type === 'delete' && confirmAction.id === version.id
            return (
              <div
                key={version.id}
                className="rounded-xl border border-soft bg-page/60 px-3.5 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                          version.kind === 'full'
                            ? 'bg-accent-soft text-accent-strong'
                            : 'bg-subtle text-secondary'
                        }`}
                      >
                        {version.kind === 'full' ? '全量' : '增量'}
                      </span>
                      <span className="font-mono font-semibold text-primary">
                        {version.id}
                      </span>
                      <span className="text-muted">
                        {triggerLabels[version.trigger] ?? version.trigger}
                      </span>
                    </div>
                    <p className="text-secondary tabular-nums">
                      {formatDateTime(version.createdAt)} ·{' '}
                      {formatBytes(version.sizeBytes)} · 账号{' '}
                      {version.summary.userCount}（变更{' '}
                      {version.summary.changedAccountCount}）· 记录{' '}
                      {version.summary.totalRecords}
                    </p>
                    {version.note ? (
                      <p className="break-words text-primary">{version.note}</p>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {confirmingRestore ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRestore(version.id)}
                          className="rounded-lg bg-accent-strong px-2.5 py-1 font-semibold text-white disabled:opacity-50"
                        >
                          确认恢复
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmAction(null)}
                          className="rounded-lg px-2 py-1 text-secondary hover:bg-subtle"
                        >
                          取消
                        </button>
                      </>
                    ) : confirmingDelete ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDelete(version.id)}
                          className="rounded-lg bg-negative px-2.5 py-1 font-semibold text-white disabled:opacity-50"
                        >
                          确认删除
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmAction(null)}
                          className="rounded-lg px-2 py-1 text-secondary hover:bg-subtle"
                        >
                          取消
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setConfirmAction({ type: 'restore', id: version.id })
                          }
                          className="rounded-lg border border-soft bg-card px-2.5 py-1 font-medium text-accent-strong hover:bg-accent-soft disabled:opacity-50"
                        >
                          恢复
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setConfirmAction({ type: 'delete', id: version.id })
                          }
                          className="rounded-lg px-2 py-1 font-medium text-secondary hover:bg-subtle hover:text-negative disabled:opacity-50"
                        >
                          删除
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )
          })
        ) : (
          <p className="py-3 text-center text-xs text-secondary">
            {loading ? '正在加载版本列表…' : '暂无服务端备份版本，点击上方“增量备份”即可创建首个全量基线'}
          </p>
        )}
      </div>
    </section>
  )
}
