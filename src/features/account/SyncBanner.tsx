import { useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { downloadBlobFile, formatFullBackupToJson } from '../../lib/exportData'
import {
  currentDraft,
  fetchLatestConflictState,
  getAccountSyncSnapshot,
  getSyncConflictState,
  loadServerAccount,
  retryAccountSync,
  subscribeAccountSync,
  type SyncConflictState,
} from '../../lib/accountSync'
import { usePrototypeStore } from '../../stores/usePrototypeStore'
import { ConflictDiffModal } from './ConflictDiffModal'
import { overlayIsolatedLocal } from '../../lib/isolatedConflicts'

export function SyncBanner() {
  const sync = useSyncExternalStore(
    subscribeAccountSync,
    getAccountSyncSnapshot,
  )
  const [error, setError] = useState('')
  const [diffOpen, setDiffOpen] = useState(false)
  const [diffState, setDiffState] = useState<SyncConflictState | null>(null)
  const [loadingDiff, setLoadingDiff] = useState(false)

  if (!sync.hasIsolatedConflicts && (
    sync.status === 'idle' ||
    sync.status === 'saved' ||
    sync.status === 'offline'
  )) {
    return (
      <ConflictDiffModal
        isOpen={diffOpen}
        conflict={diffState}
        onClose={() => setDiffOpen(false)}
        onResolved={() => setError('')}
      />
    )
  }

  const exportDraft = () => {
    const conflict = sync.hasIsolatedConflicts ? getSyncConflictState()?.isolated : null
    const current = currentDraft()
    const draft = current && conflict ? overlayIsolatedLocal(current, conflict) : current
    if (!draft) return
    downloadBlobFile(
      formatFullBackupToJson(draft),
      `karma-loop-unsynced-${Date.now()}.json`,
      'application/json;charset=utf-8',
    )
  }

  const openDiffSelector = async () => {
    setError('')
    const cached = getSyncConflictState()
    if (cached) {
      setDiffState(cached)
      setDiffOpen(true)
      return
    }
    setLoadingDiff(true)
    try {
      const fresh = await fetchLatestConflictState()
      setDiffState(fresh)
      setDiffOpen(true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '读取服务端差异失败')
    } finally {
      setLoadingDiff(false)
    }
  }

  const reload = async () => {
    if (
      !window.confirm(
        '载入服务端版本会舍弃当前未同步的草稿。请先导出草稿。继续吗？',
      )
    )
      return
    try {
      const data = await loadServerAccount()
      usePrototypeStore.getState().hydrateAccount(data)
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '读取失败')
    }
  }

  return (
    <>
      <div
        role="status"
        className="fixed inset-x-4 top-3 z-[70] mx-auto max-w-xl rounded-xl border border-soft bg-card px-4 py-3 text-sm text-primary shadow-xl"
      >
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex-1">{error || (sync.hasIsolatedConflicts && sync.status === 'saved'
            ? '有待处理的同步差异'
            : sync.message)}</span>
          {sync.status === 'auth_expired' ? (
            <Link
              to="/settings?section=account"
              className="font-semibold text-accent"
            >
              前往重新登录
            </Link>
          ) : null}
          {sync.status === 'error' ? (
            <button
              type="button"
              onClick={retryAccountSync}
              className="font-semibold text-accent"
            >
              重试
            </button>
          ) : null}
          {sync.status === 'conflict' || sync.hasIsolatedConflicts ? (
            <button
              type="button"
              disabled={loadingDiff}
              onClick={() => void openDiffSelector()}
              className="rounded-lg bg-accent-strong px-3 py-1 text-xs font-semibold text-white hover:bg-accent disabled:opacity-50"
            >
              {loadingDiff ? '对比中…' : '查看差异并选择'}
            </button>
          ) : null}
          {sync.status === 'error' || sync.status === 'conflict' || sync.hasIsolatedConflicts ? (
            <>
              <button
                type="button"
                onClick={exportDraft}
                className="font-semibold text-accent"
              >
                导出草稿
              </button>
              {!sync.hasIsolatedConflicts ? <button
                type="button"
                onClick={() => void reload()}
                className="font-semibold text-accent"
              >
                载入服务端
              </button> : null}
            </>
          ) : null}
        </div>
      </div>

      <ConflictDiffModal
        isOpen={diffOpen}
        conflict={diffState}
        onClose={() => setDiffOpen(false)}
        onResolved={() => setError('')}
      />
    </>
  )
}
