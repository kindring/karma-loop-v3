import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { openDatabase, emptyData } from './db.mjs'
import { createPushService } from './push-service.mjs'
import { createAppServer } from './index.mjs'

test('push scans saved deadlines once per subscription and follows saved changes', async () => {
  const db = openDatabase(':memory:')
  const sent = []
  const push = createPushService(db, {
    publicKey: 'test',
    send: async (subscription, payload) =>
      sent.push([subscription.endpoint, payload.timerId]),
  })
  db.prepare(
    'INSERT INTO users (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)',
  ).run('u', 'u@example.com', 'hash', '2026-01-01')
  const save = db.prepare(
    'INSERT INTO account_data (user_id, payload, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET payload = excluded.payload',
  )
  const timer = {
    id: 't',
    title: '运动',
    startedAt: '2026-01-01T10:00:00.000Z',
    autoEndAt: '2026-01-01T10:30:00.000Z',
  }
  const payload = (value) =>
    JSON.stringify({ ...emptyData(), timedActivities: [value] })
  save.run('u', payload(timer), '2026-01-01')
  for (const endpoint of ['https://push.example/a', 'https://push.example/b'])
    push.add('u', { endpoint, keys: { p256dh: 'a', auth: 'b' } })
  assert.equal(push.status('u', 'https://push.example/a').enabled, true)
  assert.equal(push.status('other', 'https://push.example/a').enabled, false)
  await push.scan(new Date('2026-01-01T10:29:00.000Z'))
  assert.equal(sent.length, 0)
  await push.scan(new Date('2026-01-01T10:31:00.000Z'))
  const restarted = createPushService(db, {
    publicKey: 'test',
    send: async (subscription, payload) =>
      sent.push([subscription.endpoint, payload.timerId]),
  })
  await restarted.scan(new Date('2026-01-01T10:32:00.000Z'))
  assert.deepEqual(sent, [
    ['https://push.example/a', 't'],
    ['https://push.example/b', 't'],
  ])
  save.run(
    'u',
    payload({ ...timer, autoEndAt: '2026-01-01T11:00:00.000Z' }),
    '2026-01-01',
  )
  await push.scan(new Date('2026-01-01T10:33:00.000Z'))
  assert.equal(sent.length, 2)
  await push.scan(new Date('2026-01-01T11:01:00.000Z'))
  assert.equal(sent.length, 4)
  push.remove('u', 'https://push.example/a')
  assert.equal(push.status('u', 'https://push.example/a').enabled, false)
  save.run('u', payload({ ...timer, endedAt: timer.autoEndAt }), '2026-01-01')
  await push.scan(new Date('2026-01-01T11:02:00.000Z'))
  assert.equal(sent.length, 4)
  db.close()
})

test('push routes require login and keep subscriptions scoped to the account', async () => {
  const app = await createAppServer({
    dbPath: ':memory:',
    pushOptions: { publicKey: 'test', send: async () => {} },
  })
  for (const id of ['a', 'b']) {
    app.db
      .prepare(
        'INSERT INTO users (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)',
      )
      .run(id, `${id}@example.com`, 'hash', '2026-01-01')
    const token = `token-${id}`
    app.db
      .prepare(
        'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)',
      )
      .run(
        createHash('sha256').update(token).digest('hex'),
        id,
        Date.now() + 60_000,
      )
  }
  await app.listen({ port: 0, host: '127.0.0.1' })
  const base = `http://127.0.0.1:${app.server.address().port}`
  const call = async (path, method, body, user) => {
    const response = await fetch(base + path, {
      method,
      headers: {
        ...(user ? { Cookie: `kl_session=token-${user}` } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    return { status: response.status, body: await response.json() }
  }
  try {
    const endpoint = 'https://push.example/private'
    const value = { endpoint, keys: { p256dh: 'a', auth: 'b' } }
    assert.equal((await call('/api/push/key', 'GET')).status, 401)
    assert.equal(
      (await call('/api/push/subscription', 'POST', value)).status,
      401,
    )
    assert.equal(
      (await call('/api/push/subscription', 'POST', value, 'b')).status,
      200,
    )
    assert.equal(
      (await call('/api/push/status', 'POST', { endpoint }, 'a')).body.data
        .enabled,
      false,
    )
    assert.equal(
      (await call('/api/push/subscription', 'DELETE', { endpoint }, 'a'))
        .status,
      200,
    )
    assert.equal(
      (await call('/api/push/status', 'POST', { endpoint }, 'b')).body.data
        .enabled,
      true,
    )
  } finally {
    await app.close()
  }
})
