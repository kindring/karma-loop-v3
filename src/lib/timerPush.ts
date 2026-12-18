import { apiRequest } from './api'

function supported() {
  return (
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

function decodeKey(key: string) {
  const padded = key.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(padded.padEnd(Math.ceil(padded.length / 4) * 4, '='))
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

async function subscription() {
  const registration =
    await navigator.serviceWorker.getRegistration('/push-sw.js')
  return registration?.pushManager.getSubscription() ?? null
}

export async function timerPushStatus() {
  if (!supported())
    return {
      available: false,
      enabled: false,
      reason: '此浏览器不支持后台通知',
    }
  const key = await apiRequest<{
    available: boolean
    publicKey: string | null
  }>('/api/push/key')
  if (!key.available)
    return { available: false, enabled: false, reason: '服务端尚未配置推送' }
  const current = await subscription()
  if (Notification.permission === 'denied') {
    if (current) {
      try {
        await disableTimerPush()
      } catch {
        /* The local subscription is removed even if the server is unreachable. */
      }
    }
    return {
      available: false,
      enabled: false,
      reason: '系统已拒绝通知权限，请在浏览器设置中开启',
    }
  }
  if (!current || Notification.permission !== 'granted')
    return { available: true, enabled: false, reason: '' }
  const status = await apiRequest<{ enabled: boolean }>('/api/push/status', {
    method: 'POST',
    body: JSON.stringify({ endpoint: current.endpoint }),
  })
  return { available: true, enabled: status.enabled, reason: '' }
}

export async function enableTimerPush() {
  if (!supported()) throw new Error('此浏览器不支持后台通知')
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('通知权限未开启')
  const key = await apiRequest<{
    available: boolean
    publicKey: string | null
  }>('/api/push/key')
  if (!key.available || !key.publicKey) throw new Error('服务端尚未配置推送')
  await navigator.serviceWorker.register('/push-sw.js', {
    scope: '/',
  })
  const registration = await navigator.serviceWorker.ready
  const current = await registration.pushManager.getSubscription()
  const next =
    current ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: decodeKey(key.publicKey),
    }))
  await apiRequest('/api/push/subscription', {
    method: 'POST',
    body: JSON.stringify(next.toJSON()),
  })
}

export async function disableTimerPush() {
  if (!supported()) return
  const current = await subscription()
  if (!current) return
  try {
    await apiRequest('/api/push/subscription', {
      method: 'DELETE',
      body: JSON.stringify({ endpoint: current.endpoint }),
    })
  } finally {
    await current.unsubscribe()
  }
}
