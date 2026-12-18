import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { AccountContext } from '../../../app/AccountContext'
import { apiRequest } from '../../../lib/api'

interface DeviceBinding {
  deviceId: string
  deviceName: string
  scopes: string[]
  timezone: string
  hardwareId: string | null
  firmwareVersion: string | null
  lastUsedAt: string | null
  expiresAt: string | null
  revokedAt: string | null
  createdAt: string
}

interface PairCodeState {
  pairCode: string
  expiresAt: string
  expiresAtMs: number
  deviceName: string
  scopes: string[]
  baselineDeviceIds: string[]
}

const SCOPE_LABELS: Record<string, string> = {
  'device:read': '查看今日习惯',
  'device:checkin': '打卡与计数',
  'device:timer': '计时同步',
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '尚未使用'
  const date = new Date(iso)
  if (!Number.isFinite(date.getTime())) return iso
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export function SettingsDeviceBindingCard() {
  const account = useContext(AccountContext)
  const isLoggedInCloud = Boolean(account && account.user.mode !== 'local')

  const [devices, setDevices] = useState<DeviceBinding[]>([])
  const [loading, setLoading] = useState(false)
  const [deviceName, setDeviceName] = useState('客厅 86 盒子')
  const [readOnly, setReadOnly] = useState(false)
  const [issuing, setIssuing] = useState(false)
  const [revokingId, setRevokingId] = useState<string | null>(null)
  const [pairState, setPairState] = useState<PairCodeState | null>(null)
  const [remainingSec, setRemainingSec] = useState(0)
  const [copied, setCopied] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const mountedRef = useRef(true)
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const loadBindings = useCallback(async () => {
    if (!isLoggedInCloud) return []
    const res = await apiRequest<{ devices: DeviceBinding[] }>('/api/device/bindings')
    if (mountedRef.current) {
      setDevices(res.devices)
    }
    return res.devices
  }, [isLoggedInCloud])

  useEffect(() => {
    if (!isLoggedInCloud) return
    setLoading(true)
    void loadBindings()
      .catch((cause) => {
        if (mountedRef.current) {
          setError(cause instanceof Error ? cause.message : '设备列表读取失败')
        }
      })
      .finally(() => {
        if (mountedRef.current) setLoading(false)
      })
  }, [isLoggedInCloud, loadBindings])

  // Countdown + auto-discovery polling while waiting for a LAN device to claim the pair code
  useEffect(() => {
    if (!pairState) {
      setRemainingSec(0)
      return
    }
    const updateTick = () => {
      const left = Math.ceil((pairState.expiresAtMs - Date.now()) / 1000)
      if (left <= 0) {
        setRemainingSec(0)
        setPairState(null)
        setNotice('配对码已过期，如需绑定请重新生成。')
      } else {
        setRemainingSec(left)
      }
    }
    updateTick()
    const timer = window.setInterval(updateTick, 1000)
    const poller = window.setInterval(() => {
      void loadBindings()
        .then((latest) => {
          const baseline = new Set(pairState.baselineDeviceIds)
          const newlyConnected = latest.find(
            (item) => !item.revokedAt && !baseline.has(item.deviceId),
          )
          if (newlyConnected && mountedRef.current) {
            setPairState(null)
            setNotice(`已发现并绑定局域网设备：${newlyConnected.deviceName}`)
          }
        })
        .catch(() => {
          // ignore transient poll failures
        })
    }, 3000)
    return () => {
      window.clearInterval(timer)
      window.clearInterval(poller)
    }
  }, [pairState, loadBindings])

  const activeDevices = useMemo(
    () => devices.filter((d) => !d.revokedAt),
    [devices],
  )
  const revokedDevices = useMemo(
    () => devices.filter((d) => Boolean(d.revokedAt)),
    [devices],
  )

  const handleStartDiscovery = async () => {
    const cleanName = deviceName.trim() || '客厅 86 盒子'
    const scopes = readOnly
      ? ['device:read']
      : ['device:read', 'device:checkin', 'device:timer']
    setIssuing(true)
    setError('')
    setNotice('')
    setCopied(false)
    try {
      const latest = await loadBindings().catch(() => devices)
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Shanghai'
      const issued = await apiRequest<{
        pairCode: string
        expiresAt: string
        expiresInSeconds: number
        deviceName: string
        scopes: string[]
      }>('/api/device/pair/code', {
        method: 'POST',
        body: JSON.stringify({
          deviceName: cleanName.slice(0, 40),
          scopes,
          timezone: tz,
        }),
      })
      setPairState({
        pairCode: issued.pairCode,
        expiresAt: issued.expiresAt,
        expiresAtMs: Date.parse(issued.expiresAt) || Date.now() + issued.expiresInSeconds * 1000,
        deviceName: issued.deviceName,
        scopes: issued.scopes,
        baselineDeviceIds: latest.map((d) => d.deviceId),
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '生成配对码失败')
    } finally {
      setIssuing(false)
    }
  }

  const handleCopyCode = async () => {
    if (!pairState) return
    try {
      await navigator.clipboard.writeText(pairState.pairCode)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('复制失败，请手动输入 6 位配对码')
    }
  }

  const handleRevoke = async (device: DeviceBinding) => {
    setRevokingId(device.deviceId)
    setError('')
    setNotice('')
    try {
      await apiRequest(`/api/device/bindings/${encodeURIComponent(device.deviceId)}`, {
        method: 'DELETE',
      })
      await loadBindings()
      setNotice(`已吊销设备「${device.deviceName}」的访问凭证`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '吊销设备失败')
    } finally {
      setRevokingId(null)
    }
  }

  if (!isLoggedInCloud) {
    return (
      <section className="sd-card-bright p-5">
        <h2 className="text-sm font-bold text-primary">局域网设备绑定</h2>
        <p className="mt-2 text-sm text-secondary">
          请先登录服务端账号后再绑定 86 盒子、Karma Hub 等局域网设备。
        </p>
      </section>
    )
  }

  return (
    <div className="space-y-4">
      <section className="sd-card-bright p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-primary">发现并绑定局域网设备</h2>
            <p className="mt-1 text-xs text-secondary">
              仅允许局域网内设备发起配对连接（如 86 盒子、Karma Hub）。生成 6 位配对码后，在设备端输入即可自动完成发现与绑定。
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-surface-muted px-2.5 py-1 text-[11px] font-medium text-secondary">
            仅局域网
          </span>
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="device-binding-name"
              className="block text-xs font-medium text-secondary"
            >
              设备名称
            </label>
            <input
              id="device-binding-name"
              type="text"
              maxLength={40}
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
              placeholder="例如：客厅 86 盒子"
              className="mt-1 w-full rounded-lg border border-outline/40 bg-surface px-3 py-2 text-sm text-primary outline-none focus:border-accent-strong"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-secondary">
            <input
              type="checkbox"
              checked={readOnly}
              onChange={(e) => setReadOnly(e.target.checked)}
              className="h-4 w-4 rounded border-outline/40"
            />
            <span>仅授予只读权限（仅展示今日习惯，禁止打卡或撤销）</span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={issuing}
              onClick={() => void handleStartDiscovery()}
              className="rounded-lg bg-accent-strong px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              {issuing
                ? '生成中…'
                : pairState
                  ? '重新生成配对码'
                  : '开始发现 / 生成配对码'}
            </button>
            {pairState && (
              <button
                type="button"
                onClick={() => setPairState(null)}
                className="rounded-lg border border-outline/40 px-3 py-2 text-sm text-secondary"
              >
                取消等待
              </button>
            )}
          </div>
        </div>

        {pairState && (
          <div className="mt-4 rounded-xl border border-accent-strong/30 bg-surface-muted/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-primary">
                <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-accent-strong" />
                <span>正在等待局域网设备连接…</span>
              </div>
              <span className="font-mono text-xs text-secondary">
                剩余 {formatCountdown(remainingSec)}
              </span>
            </div>

            <div className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-surface px-4 py-3">
              <span className="font-mono text-2xl font-bold tracking-[0.28em] text-primary">
                {pairState.pairCode}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="rounded-lg border border-outline/40 px-3 py-1.5 text-xs font-medium text-primary"
              >
                {copied ? '已复制' : '复制'}
              </button>
            </div>

            <p className="mt-2 text-xs text-secondary">
              请在局域网内的「{pairState.deviceName}」上输入此 6 位配对码，连接成功后下方列表将自动更新。
            </p>
          </div>
        )}

        {notice && (
          <p className="mt-3 rounded-lg bg-positive/10 px-3 py-2 text-xs font-medium text-positive">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-3 text-xs text-negative">
            {error}
          </p>
        )}
      </section>

      <section className="sd-card-bright p-5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-primary">
            已绑定设备（{activeDevices.length}）
          </h3>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadBindings()}
            className="text-xs font-medium text-accent-strong disabled:opacity-50"
          >
            刷新
          </button>
        </div>

        {loading && devices.length === 0 ? (
          <p className="mt-3 text-xs text-secondary">加载中…</p>
        ) : activeDevices.length === 0 ? (
          <p className="mt-3 text-xs text-secondary">
            暂无已连接的局域网设备。
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-outline/20">
            {activeDevices.map((device) => (
              <li
                key={device.deviceId}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold text-primary">
                      {device.deviceName}
                    </span>
                    <span className="rounded-full bg-positive/15 px-2 py-0.5 text-[10px] font-medium text-positive">
                      已绑定
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-secondary">
                    权限：{device.scopes.map((s) => SCOPE_LABELS[s] ?? s).join(' · ')}
                  </p>
                  <p className="mt-0.5 text-[11px] text-secondary">
                    最近活跃：{formatDateTime(device.lastUsedAt)} · 绑定于 {formatDateTime(device.createdAt)}
                    {device.hardwareId ? ` · ${device.hardwareId}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={revokingId === device.deviceId}
                  onClick={() => void handleRevoke(device)}
                  className="shrink-0 rounded-lg border border-negative/40 px-3 py-1.5 text-xs font-medium text-negative disabled:opacity-50"
                >
                  {revokingId === device.deviceId ? '吊销中…' : '吊销'}
                </button>
              </li>
            ))}
          </ul>
        )}

        {revokedDevices.length > 0 && (
          <details className="mt-4 text-xs text-secondary">
            <summary className="cursor-pointer select-none">
              已吊销记录（{revokedDevices.length}）
            </summary>
            <ul className="mt-2 space-y-1.5 pl-1">
              {revokedDevices.map((device) => (
                <li key={device.deviceId} className="flex items-center justify-between gap-2">
                  <span className="truncate">{device.deviceName}</span>
                  <span>吊销于 {formatDateTime(device.revokedAt)}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
    </div>
  )
}
