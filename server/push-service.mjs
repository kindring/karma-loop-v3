import { ApiError, ErrorCode } from './api.mjs'

export function createPushService(
  db,
  {
    publicKey = process.env.KARMA_VAPID_PUBLIC_KEY,
    privateKey = process.env.KARMA_VAPID_PRIVATE_KEY,
    subject = process.env.KARMA_VAPID_SUBJECT,
    send,
  } = {},
) {
  const available = Boolean(publicKey && (send || (privateKey && subject)))
  const subscribe = db.prepare(
    'INSERT INTO push_subscriptions (endpoint, user_id, subscription, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, subscription = excluded.subscription',
  )
  const remove = db.prepare(
    'DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?',
  )
  const stale = db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?')
  const claim = db.prepare(
    'INSERT OR IGNORE INTO push_deliveries (user_id, timer_id, deadline, endpoint) VALUES (?, ?, ?, ?)',
  )
  const pending = db.prepare(
    'SELECT s.endpoint, s.user_id, s.subscription, d.payload FROM push_subscriptions s JOIN account_data d ON d.user_id = s.user_id',
  )
  const current = db.prepare(
    'SELECT payload FROM account_data WHERE user_id = ?',
  )
  let active = false

  function add(userId, value) {
    if (!available)
      throw new ApiError(503, ErrorCode.INTERNAL_ERROR, '推送尚未配置')
    if (
      !value ||
      typeof value.endpoint !== 'string' ||
      !/^https:\/\//.test(value.endpoint) ||
      typeof value.keys?.p256dh !== 'string' ||
      typeof value.keys?.auth !== 'string'
    )
      throw new ApiError(400, ErrorCode.INVALID_REQUEST, '推送订阅无效')
    subscribe.run(
      value.endpoint,
      userId,
      JSON.stringify(value),
      new Date().toISOString(),
    )
    return {}
  }

  function status(userId, endpoint) {
    return {
      available,
      enabled: Boolean(
        endpoint &&
        db
          .prepare(
            'SELECT 1 FROM push_subscriptions WHERE user_id = ? AND endpoint = ?',
          )
          .get(userId, endpoint),
      ),
      publicKey: available ? publicKey : null,
    }
  }

  async function scan(now = new Date()) {
    if (!available || active) return
    active = true
    try {
      let sender = send
      if (!sender) {
        const webPush = (await import('web-push')).default
        webPush.setVapidDetails(subject, publicKey, privateKey)
        sender = (subscription, payload) =>
          webPush.sendNotification(subscription, JSON.stringify(payload))
      }
      for (const row of pending.all()) {
        const timers = JSON.parse(row.payload).timedActivities ?? []
        for (const timer of timers) {
          const deadline = Date.parse(timer.autoEndAt)
          if (
            timer.endedAt ||
            timer.pausedAt ||
            !Number.isFinite(deadline) ||
            deadline > now.getTime()
          )
            continue
          // Recheck the saved snapshot immediately before claiming the delivery.
          const latest =
            JSON.parse(current.get(row.user_id)?.payload ?? '{}')
              .timedActivities ?? []
          if (
            !latest.some(
              (item) =>
                item.id === timer.id &&
                !item.endedAt &&
                !item.pausedAt &&
                item.autoEndAt === timer.autoEndAt,
            )
          )
            continue
          if (
            !claim.run(row.user_id, timer.id, timer.autoEndAt, row.endpoint)
              .changes
          )
            continue
          try {
            await sender(JSON.parse(row.subscription), {
              title: timer.title,
              timerId: timer.id,
              body: '自动结束时间已到',
            })
          } catch (error) {
            if (error?.statusCode === 404 || error?.statusCode === 410)
              stale.run(row.endpoint)
          }
        }
      }
    } finally {
      active = false
    }
  }

  return {
    available,
    publicKey: available ? publicKey : null,
    add,
    remove: (userId, endpoint) => {
      remove.run(endpoint, userId)
      return {}
    },
    status,
    scan,
  }
}
