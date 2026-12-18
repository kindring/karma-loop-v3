import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { createAppServer, installGracefulShutdown } from './index.mjs'

test('DEPLOY-2-004: /api/health reports imageVersion and returns 503 when database is closed', async () => {
  const app = await createAppServer({
    dbPath: ':memory:',
    imageVersion: 'v1.0.0-test',
  })
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done))
  const base = `http://127.0.0.1:${app.server.address().port}`

  try {
    const healthy = await fetch(`${base}/api/health`)
    assert.equal(healthy.status, 200)
    const body = await healthy.json()
    assert.equal(body.code, 0)
    assert.equal(body.data.status, 'ok')
    assert.equal(body.data.imageVersion, 'v1.0.0-test')
    assert.equal(typeof body.data.version, 'string')

    app.db.close()
    const unhealthy = await fetch(`${base}/api/health`)
    assert.equal(unhealthy.status, 503)
    const errBody = await unhealthy.json()
    assert.equal(errBody.data.status, 'error')
    assert.equal(errBody.data.imageVersion, 'v1.0.0-test')
  } finally {
    try {
      await app.close()
    } catch {
      // db was intentionally closed above
    }
  }
})

test('DEPLOY-2-004: installGracefulShutdown closes app once on repeated SIGTERM and exits 0', async () => {
  const signals = new EventEmitter()
  let closeCount = 0
  const exitCodes = []
  const logs = []

  installGracefulShutdown(
    {
      close: async () => {
        closeCount += 1
        await new Promise((r) => setTimeout(r, 10))
      },
    },
    {
      signalTarget: signals,
      exit: (code) => exitCodes.push(code),
      logger: {
        info: (msg) => logs.push(msg),
        error: (msg) => logs.push(msg),
      },
    },
  )

  signals.emit('SIGTERM')
  signals.emit('SIGTERM')
  signals.emit('SIGINT')

  await new Promise((r) => setTimeout(r, 30))
  assert.equal(closeCount, 1)
  assert.deepEqual(exitCodes, [0])
  assert.ok(logs.some((line) => line.includes('server_shutdown_complete')))
})

test('DEPLOY-2-004: installGracefulShutdown exits 1 when app.close rejects', async () => {
  const signals = new EventEmitter()
  const exitCodes = []

  installGracefulShutdown(
    {
      close: async () => {
        throw new Error('close failed')
      },
    },
    {
      signalTarget: signals,
      exit: (code) => exitCodes.push(code),
      logger: { info: () => {}, error: () => {} },
    },
  )

  signals.emit('SIGINT')
  await new Promise((r) => setTimeout(r, 20))
  assert.deepEqual(exitCodes, [1])
})
