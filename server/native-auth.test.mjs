import test from 'node:test'
import assert from 'node:assert/strict'
import { createAppServer } from './index.mjs'

test('APP-1C-002 & APP-1C-004: Bearer token auth works for native-app header while Web login never exposes sessionToken', async () => {
  let latestCode = ''
  const app = await createAppServer({
    dbPath: ':memory:',
    logVerificationCode: (_email, code) => {
      latestCode = code
    },
  })
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done))
  const base = `http://127.0.0.1:${app.server.address().port}`

  try {
    // 1. Health endpoint works without auth
    const health = await fetch(`${base}/api/health`)
    assert.equal(health.status, 200)
    const healthBody = await health.json()
    assert.equal(healthBody.code, 0)
    assert.equal(healthBody.data.status, 'ok')

    // 2. Register via normal Web request -> must NOT expose sessionToken
    await fetch(`${base}/api/register/code`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'native@example.com' }),
    })
    const webReg = await fetch(`${base}/api/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'native@example.com',
        password: 'StrongPassword123!',
        code: latestCode,
      }),
    })
    assert.equal(webReg.status, 201)
    const webRegJson = await webReg.json()
    assert.equal(webRegJson.data.sessionToken, undefined)

    // 3. Login with X-Karma-Client: native-app returns sessionToken
    const nativeLogin = await fetch(`${base}/api/login`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-karma-client': 'native-app',
      },
      body: JSON.stringify({
        email: 'native@example.com',
        password: 'StrongPassword123!',
      }),
    })
    assert.equal(nativeLogin.status, 200)
    const nativeLoginJson = await nativeLogin.json()
    const token = nativeLoginJson.data.sessionToken
    assert.equal(typeof token, 'string')
    assert.ok(token.length >= 32)

    // 4. Bearer token authenticates /api/session, /api/data, and /api/logout without cookies
    const sessionRes = await fetch(`${base}/api/session`, {
      headers: { authorization: `Bearer ${token}` },
    })
    assert.equal(sessionRes.status, 200)
    const sessionJson = await sessionRes.json()
    assert.equal(sessionJson.data.username, 'native@example.com')

    const dataRes = await fetch(`${base}/api/data`, {
      headers: { authorization: `Bearer ${token}` },
    })
    assert.equal(dataRes.status, 200)

    const logoutRes = await fetch(`${base}/api/logout`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
    })
    assert.equal(logoutRes.status, 200)

    // Revoked Bearer token is immediately rejected
    const afterLogout = await fetch(`${base}/api/session`, {
      headers: { authorization: `Bearer ${token}` },
    })
    assert.equal(afterLogout.status, 401)
  } finally {
    await app.close()
  }
})

test('APP-1C-004: CORS allows Capacitor allowlisted origins and rejects unknown origins without wildcard', async () => {
  const app = await createAppServer({ dbPath: ':memory:' })
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done))
  const base = `http://127.0.0.1:${app.server.address().port}`

  try {
    const allowed = await fetch(`${base}/api/health`, {
      method: 'OPTIONS',
      headers: { origin: 'https://localhost' },
    })
    assert.equal(allowed.status, 204)
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://localhost')
    assert.match(String(allowed.headers.get('access-control-allow-headers')), /Authorization/i)

    const blocked = await fetch(`${base}/api/health`, {
      headers: { origin: 'https://evil.example.com' },
    })
    assert.equal(blocked.status, 200)
    assert.equal(blocked.headers.get('access-control-allow-origin'), null)
  } finally {
    await app.close()
  }
})
