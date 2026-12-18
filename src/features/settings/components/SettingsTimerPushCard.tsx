import { useContext, useEffect, useState } from 'react'
import { AccountContext } from '../../../app/AccountContext'
import { isNativeApp } from '../../../lib/native/platform'
import {
  disableTimerPush,
  enableTimerPush,
  timerPushStatus,
} from '../../../lib/timerPush'

export function SettingsTimerPushCard() {
  const account = useContext(AccountContext)
  const isLocalNative = isNativeApp() || account?.user.mode === 'local'
  const [status, setStatus] = useState<{
    available: boolean
    enabled: boolean
    reason: string
  } | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (isLocalNative) {
      setStatus({
        available: false,
        enabled: false,
        reason: '当前为本机离线模式，App 原生本地计时提醒将在后续阶段提供',
      })
      return
    }
    void timerPushStatus()
      .then(setStatus)
      .catch(() => setMessage('通知状态读取失败'))
  }, [isLocalNative])

  const toggle = async () => {
    if (!status) return
    setBusy(true)
    setMessage('')
    try {
      if (status.enabled) await disableTimerPush()
      else await enableTimerPush()
      setStatus(await timerPushStatus())
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : '通知设置失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="sd-card-bright p-5">
      <h2 className="text-sm font-bold text-primary">计时通知</h2>
      <p className="mt-2 text-sm text-secondary">
        自动结束时间到了，关闭应用后也可收到提醒。
      </p>
      {status?.reason && (
        <p className="mt-2 text-sm text-secondary">{status.reason}</p>
      )}
      {message && (
        <p role="alert" className="mt-2 text-sm text-negative">
          {message}
        </p>
      )}
      {status?.available && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void toggle()}
          className="mt-3 rounded-lg bg-accent-strong px-3 py-2 text-sm text-white disabled:opacity-60"
        >
          {status.enabled ? '关闭计时通知' : '开启计时通知'}
        </button>
      )}
    </section>
  )
}
