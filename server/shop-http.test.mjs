import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createAppServer } from './index.mjs'
import { addSession, createUser, emptyData, getData, updateData } from './db.mjs'

test('authenticated redemption and fulfillment HTTP endpoints preserve spending and account isolation', async () => {
  const app = await createAppServer({ dbPath: ':memory:' })
  try {
    for (const id of ['a', 'b'])
      createUser(app.db, { id, username: id, passwordHash: 'test' })
    const data = emptyData()
    data.karmaEntries = [{ id: 'earned', points: 10, source: { type: 'manual', label: '测试' }, detail: '', occurredAt: '2026-11-27T00:00:00.000Z' }]
    data.wishes = [
      { id: 'wish-1', name: '一本书', cost: 10, note: '米白色\n硬壳', createdAt: '2026-11-27T00:00:00.000Z' },
      { id: 'wish-2', name: '一束花', cost: 5, createdAt: '2026-11-27T00:00:00.000Z' },
    ]
    assert.equal(updateData(app.db, 'a', 0, data), 1)
    const token = 'shop-route-test-token'
    addSession(app.db, createHash('sha256').update(token).digest('hex'), 'a', Date.now() + 60_000)
    await app.listen({ port: 0, host: '127.0.0.1' })
    const base = `http://127.0.0.1:${app.server.address().port}`
    const redeem = async (body, authorized = true) => {
      const response = await fetch(`${base}/api/shop/redeem`, {
        method: 'POST',
        headers: {
          Origin: base,
          'Content-Type': 'application/json',
          ...(authorized ? { Cookie: `kl_session=${token}` } : {}),
        },
        body: JSON.stringify(body),
      })
      return { status: response.status, body: await response.json() }
    }

    assert.equal((await redeem({ revision: 1, id: 'wish-1' }, false)).status, 401)
    const result = await redeem({ revision: 1, id: 'wish-1' })
    assert.equal(result.status, 200)
    assert.equal(result.body.code, 0)
    assert.equal(result.body.data.revision, 2)
    assert.ok(result.body.data.payload.wishes[0].redeemedAt)
    assert.equal(result.body.data.payload.wishes[0].note, '米白色\n硬壳')
    assert.equal(result.body.data.payload.karmaEntries[0].points, -10)
    assert.equal(result.body.data.payload.karmaEntries[0].source.recordId, 'wish:wish-1')
    const fulfill = async (body, authorized = true) => {
      const response = await fetch(`${base}/api/shop/fulfill`, {
        method: 'POST',
        headers: {
          Origin: base,
          'Content-Type': 'application/json',
          ...(authorized ? { Cookie: `kl_session=${token}` } : {}),
        },
        body: JSON.stringify(body),
      })
      return { status: response.status, body: await response.json() }
    }
    assert.equal((await fulfill({ revision: 2, id: 'wish-1' }, false)).status, 401)
    const fulfilled = await fulfill({ revision: 2, id: 'wish-1' })
    assert.equal(fulfilled.status, 200)
    assert.equal(fulfilled.body.data.revision, 3)
    assert.ok(fulfilled.body.data.payload.wishes[0].fulfilledAt)
    assert.deepEqual(fulfilled.body.data.payload.karmaEntries, result.body.data.payload.karmaEntries)
    assert.equal((await fulfill({ revision: 3, id: 'wish-1' })).status, 409)
    assert.equal((await redeem({ revision: 2, id: 'wish-1' })).status, 409)
    assert.equal((await redeem({ revision: 2, id: 'wish-2' })).status, 409)
    assert.equal((await redeem({ revision: 1, id: 'wish-2' })).body.code, 40901)
    const changedHistory = { ...fulfilled.body.data.payload, wishes: fulfilled.body.data.payload.wishes.map((wish) => wish.id === 'wish-1' ? { ...wish, note: '被改写' } : wish) }
    const overwrite = await fetch(`${base}/api/data`, {
      method: 'PUT',
      headers: { Origin: base, 'Content-Type': 'application/json', Cookie: `kl_session=${token}` },
      body: JSON.stringify({ revision: 3, payload: changedHistory }),
    })
    assert.equal(overwrite.status, 409)
    assert.equal(getData(app.db, 'a').revision, 3)
    assert.equal(getData(app.db, 'a').data.wishes[0].note, '米白色\n硬壳')
    assert.equal(getData(app.db, 'a').data.karmaEntries.filter((entry) => entry.source.type === 'shop').length, 1)
    assert.deepEqual(getData(app.db, 'b').data.wishes, [])
  } finally {
    await app.close()
  }
})
