import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, unlink, rmdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { backup, DatabaseSync } from 'node:sqlite'
import { createAppServer } from './index.mjs'
import { createUser, emptyData, normalizeData } from './db.mjs'

test('account data preserves timers and accepts older payloads without them', () => {
  const timer = {
    id: 'timer-1',
    title: '运动',
    startedAt: '2026-11-11T10:00:00.000Z',
    autoEndAt: '2026-11-11T10:30:00.000Z',
    tagIds: [],
  }
  assert.deepEqual(
    normalizeData({ ...emptyData(), timedActivities: [timer] })
      ?.timedActivities,
    [timer],
  )
  const oldData = emptyData()
  delete oldData.timedActivities
  delete oldData.independentHabits
  oldData.habitPlans = [{ id: 'old-plan', name: '旧计划', habits: [] }]
  assert.deepEqual(normalizeData(oldData)?.timedActivities, [])
  assert.deepEqual(normalizeData(oldData)?.independentHabits, [])
  assert.deepEqual(normalizeData(oldData)?.habitPlans[0].schedule, {
    period: 'week',
    interval: 1,
  })
  const independent = { id: 'independent-1', name: '喝水' }
  assert.deepEqual(
    normalizeData({ ...emptyData(), independentHabits: [independent] })
      ?.independentHabits,
    [independent],
  )
  assert.equal(
    normalizeData({ ...emptyData(), timedActivities: 'invalid' }),
    null,
  )
})

test('account data preserves shop state and gives old accounts a basic bouquet', () => {
  const original = emptyData()
  const wish = {
    id: 'wish-1',
    name: '一本书',
    cost: 10,
    createdAt: '2026-11-20T00:00:00.000Z',
  }
  const saved = normalizeData({
    ...original,
    wishes: [wish],
    floristryUnlocks: [
      { assetId: 'flower-rose', cost: 10, unlockedAt: wish.createdAt },
    ],
    bouquet: {
      ...original.bouquet,
      flowerIds: ['flower-rose', 'flower-daisy', 'flower-daisy'],
    },
  })
  assert.deepEqual(saved?.wishes, [wish])
  assert.equal(saved?.floristryUnlocks[0].assetId, 'flower-rose')
  assert.equal(saved?.bouquet.flowerIds[0], 'flower-rose')
  const old = { ...original }
  delete old.wishes
  delete old.floristryUnlocks
  delete old.bouquet
  assert.deepEqual(normalizeData(old)?.wishes, [])
  assert.deepEqual(normalizeData(old)?.bouquet, original.bouquet)
})

test('account data preserves only known theme IDs', () => {
  assert.equal(
    normalizeData({ ...emptyData(), themeId: 'sunset-pine' })?.themeId,
    'sunset-pine',
  )
  assert.equal(
    normalizeData({ ...emptyData(), themeId: 'unknown' })?.themeId,
    undefined,
  )
  assert.equal(normalizeData(emptyData())?.themeId, undefined)
})

test('visitors register independent owner accounts with email codes', async () => {
  const codes = new Map()
  const app = await createAppServer({
    dbPath: ':memory:',
    logVerificationCode: (email, code) => codes.set(email, code),
  })
  await app.listen({ port: 0, host: '127.0.0.1' })
  const base = `http://127.0.0.1:${app.server.address().port}`
  const request = async (path, method = 'GET', body, cookie) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: {
        Origin: base,
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    return {
      status: response.status,
      body: await response.json(),
      cookie: response.headers.get('set-cookie')?.split(';')[0],
    }
  }
  try {
    for (const email of ['first@example.com', 'second@example.com']) {
      const sent = await request('/api/register/code', 'POST', { email })
      assert.equal(sent.body.code, 0)
      assert.ok(sent.body.data.nextAllowedAt > Date.now())
      assert.equal(sent.status, 200)
      const wrong = await request('/api/register', 'POST', {
        email,
        password: 'strong-password-1',
        code: codes.get(email) === '000000' ? '111111' : '000000',
      })
      assert.equal(wrong.status, 400)
    }

    const register = (email) =>
      request('/api/register', 'POST', {
        email,
        password: 'strong-password-1',
        code: codes.get(email),
      })
    const first = await register('first@example.com')
    const second = await register('second@example.com')
    assert.equal(first.status, 201)
    assert.equal(second.status, 201)
    assert.equal(first.body.data.isOwner, true)
    assert.notEqual(first.body.data.id, second.body.data.id)
    assert.equal((await register('first@example.com')).status, 409)
    assert.equal(
      (
        await request('/api/register/code', 'POST', {
          email: 'first@example.com',
        })
      ).status,
      409,
    )
    assert.equal(
      app.db.prepare('SELECT COUNT(*) AS count FROM registration_codes').get()
        .count,
      0,
    )
    for (const account of [first, second]) {
      const data = await request('/api/data', 'GET', undefined, account.cookie)
      assert.equal(data.body.data.revision, 0)
      assert.deepEqual(data.body.data.payload.transactions, [])
      assert.deepEqual(
        (await request('/api/subaccounts', 'GET', undefined, account.cookie))
          .body.data,
        [],
      )
    }
    const code = await request(
      '/api/subaccounts/code',
      'POST',
      { email: 'child@example.com' },
      first.cookie,
    )
    assert.equal(code.status, 200)
    const child = await request(
      '/api/subaccounts',
      'POST',
      {
        email: 'child@example.com',
        password: 'strong-password-2',
        code: codes.get('child@example.com'),
      },
      first.cookie,
    )
    assert.equal(child.status, 201)
    assert.equal(
      (await request('/api/subaccounts', 'GET', undefined, second.cookie)).body
        .data.length,
      0,
    )
    assert.equal(
      (
        await request(
          `/api/subaccounts/${child.body.data.id}`,
          'PATCH',
          { enabled: false },
          second.cookie,
        )
      ).status,
      404,
    )
    assert.equal((await request('/api/setup')).body.data.needsSetup, false)
    assert.equal(
      (
        await request('/api/login', 'POST', {
          email: 'second@example.com',
          password: 'strong-password-1',
        })
      ).status,
      200,
    )
  } finally {
    await app.close()
  }
})

test('local API log records outcomes and exceptions without request secrets', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'karma-log-'))
  const logFile = join(directory, 'logs', 'server.log')
  const codes = new Map()
  let cookie = ''
  const app = await createAppServer({
    dbPath: join(directory, 'app.sqlite'),
    logFile,
    logVerificationCode: (email, code) => codes.set(email, code),
  })
  try {
    await app.listen({ port: 0, host: '127.0.0.1' })
    const base = `http://127.0.0.1:${app.server.address().port}`
    const post = async (path, body) =>
      fetch(`${base}${path}`, {
        method: 'POST',
        headers: { Origin: base, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
    await post('/api/setup/code', { email: 'owner@example.com' })
    const setup = await post('/api/setup', {
      email: 'owner@example.com',
      password: 'private-password-123',
      code: codes.get('owner@example.com'),
    })
    cookie = setup.headers.get('set-cookie').split(';')[0]
    const login = await post('/api/login', {
      email: 'owner@example.com',
      password: 'wrong-password-123',
    })
    assert.equal(login.status, 401)
    const data = await fetch(`${base}/api/data?hidden=private-query`, {
      headers: { Cookie: cookie },
    })
    assert.equal(data.status, 200)
    app.db.exec('DROP TABLE account_data')
    const failed = await fetch(`${base}/api/data`, {
      headers: { Cookie: cookie },
    })
    assert.deepEqual(await failed.json(), {
      code: 50000,
      msg: '服务器错误',
      data: null,
    })
  } finally {
    await app.close()
  }
  try {
    const log = await readFile(logFile, 'utf8')
    const lines = log.trim().split('\n').map(JSON.parse)
    const requests = lines.filter((line) => line.event === 'api_request')
    assert.ok(
      requests.some(
        (line) =>
          line.path === '/api/login' &&
          line.status === 401 &&
          line.code === 40101,
      ),
    )
    assert.ok(
      requests.some(
        (line) =>
          line.path === '/api/data' && line.status === 200 && line.code === 0,
      ),
    )
    const exception = lines.find((line) => line.event === 'api_error')
    assert.match(exception.err.stack, /account_data/)
    assert.ok(
      requests.some(
        (line) => line.requestId === exception.requestId && line.code === 50000,
      ),
    )
    for (const secret of [
      'private-password-123',
      'wrong-password-123',
      'private-query',
      cookie,
      codes.get('owner@example.com'),
    ])
      assert.ok(!log.includes(secret))
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('accounts have independent data and owner management cannot read child records', async () => {
  const codes = new Map()
  const app = await createAppServer({
    dbPath: ':memory:',
    logVerificationCode: (email, code) => codes.set(email, code),
  })
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done))
  const base = `http://127.0.0.1:${app.server.address().port}`
  const request = async (path, method = 'GET', body, cookie) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: {
        Origin: base,
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    return {
      status: response.status,
      body: await response.json(),
      cookie: response.headers.get('set-cookie')?.split(';')[0],
    }
  }
  try {
    assert.deepEqual((await request('/api/setup')).body, {
      code: 0,
      msg: 'ok',
      data: { needsSetup: true },
    })
    assert.deepEqual((await request('/api/data')).body, {
      code: 40100,
      msg: '请先登录',
      data: null,
    })
    const sent = await request('/api/setup/code', 'POST', {
      email: 'owner@example.com',
    })
    assert.equal(sent.status, 200)
    assert.equal(sent.body.code, 0)
    assert.ok(sent.body.data.nextAllowedAt > Date.now())
    assert.notEqual(
      app.db
        .prepare('SELECT code_hash FROM registration_codes WHERE email = ?')
        .get('owner@example.com').code_hash,
      codes.get('owner@example.com'),
    )
    const wrongSetupCode =
      codes.get('owner@example.com') === '000000' ? '111111' : '000000'
    assert.equal(
      (
        await request('/api/setup', 'POST', {
          email: 'owner@example.com',
          password: 'strong-password-1',
          code: wrongSetupCode,
        })
      ).status,
      400,
    )
    const owner = await request('/api/setup', 'POST', {
      email: 'owner@example.com',
      password: 'strong-password-1',
      code: codes.get('owner@example.com'),
    })
    assert.equal(owner.status, 201)
    assert.equal(
      app.db
        .prepare(
          'SELECT COUNT(*) AS count FROM registration_codes WHERE email = ?',
        )
        .get('owner@example.com').count,
      0,
    )
    assert.equal(
      (
        await request('/api/setup', 'POST', {
          email: 'owner@example.com',
          password: 'strong-password-1',
          code: codes.get('owner@example.com'),
        })
      ).status,
      409,
    )
    assert.equal(
      (
        await request('/api/subaccounts/code', 'POST', {
          email: 'child@example.com',
        })
      ).status,
      401,
    )
    assert.equal(
      (
        await request(
          '/api/subaccounts/code',
          'POST',
          { email: 'child@example.com' },
          owner.cookie,
        )
      ).status,
      200,
    )
    assert.equal(
      (
        await request(
          '/api/subaccounts/code',
          'POST',
          { email: 'child@example.com' },
          owner.cookie,
        )
      ).status,
      429,
    )
    const child = await request(
      '/api/subaccounts',
      'POST',
      {
        email: 'child@example.com',
        password: 'strong-password-2',
        code: codes.get('child@example.com'),
      },
      owner.cookie,
    )
    assert.equal(child.status, 201)
    assert.equal(
      app.db
        .prepare(
          'SELECT COUNT(*) AS count FROM registration_codes WHERE email = ?',
        )
        .get('child@example.com').count,
      0,
    )
    assert.equal(
      (
        await request(
          '/api/subaccounts',
          'POST',
          {
            email: 'child@example.com',
            password: 'strong-password-2',
            code: codes.get('child@example.com'),
          },
          owner.cookie,
        )
      ).status,
      409,
    )
    const listed = await request(
      '/api/subaccounts',
      'GET',
      undefined,
      owner.cookie,
    )
    assert.equal(listed.body.data.length, 1)
    assert.equal(Array.isArray(listed.body.data), true)
    assert.equal('page' in listed.body, false)
    const childLogin = await request('/api/login', 'POST', {
      email: 'child@example.com',
      password: 'strong-password-2',
    })
    assert.equal(childLogin.status, 200)
    const forbidden = await request(
      '/api/subaccounts',
      'GET',
      undefined,
      childLogin.cookie,
    )
    assert.equal(forbidden.status, 403)
    assert.equal(forbidden.body.code, 40300)
    assert.equal(
      (await request('/api/data', 'GET', undefined, childLogin.cookie)).body
        .data.revision,
      0,
    )

    const data = (
      await request('/api/data', 'GET', undefined, childLogin.cookie)
    ).body.data.payload
    data.eventRecords.push({
      id: 'event-1',
      title: '子账号事件',
      occurredAt: new Date().toISOString(),
      tagIds: [],
    })
    data.categoryAllocationDefaults = {
      '["日用","餐饮"]': { mode: 'ratio', weights: { 日用: 25, 餐饮: 75 } },
    }
    const saved = await request(
      '/api/data',
      'PUT',
      { revision: 0, payload: data },
      childLogin.cookie,
    )
    assert.equal(saved.body.data.revision, 1)
    assert.deepEqual(
      (await request('/api/data', 'GET', undefined, childLogin.cookie)).body
        .data.payload.categoryAllocationDefaults,
      data.categoryAllocationDefaults,
    )
    const crossSite = await fetch(`${base}/api/data`, {
      method: 'PUT',
      headers: {
        Origin: 'https://other.example',
        Cookie: childLogin.cookie,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ revision: 1, payload: data }),
    })
    assert.equal(crossSite.status, 403)
    const conflictResponse = await request(
      '/api/data',
      'PUT',
      { revision: 0, payload: data },
      childLogin.cookie,
    )
    assert.equal(conflictResponse.status, 409)
    assert.deepEqual(conflictResponse.body, {
      code: 40901,
      msg: '数据已在另一设备更新',
      data: { revision: 1 },
    })
    assert.equal(
      (await request('/api/data', 'GET', undefined, owner.cookie)).body.data
        .payload.eventRecords.length,
      0,
    )
    assert.deepEqual(
      (await request('/api/missing', 'GET', undefined, owner.cookie)).body,
      {
        code: 40400,
        msg: '接口不存在',
        data: null,
      },
    )

    const disabled = await request(
      `/api/subaccounts/${child.body.data.id}`,
      'PATCH',
      { enabled: false },
      owner.cookie,
    )
    assert.equal(disabled.status, 200)
    assert.equal(
      (await request('/api/data', 'GET', undefined, childLogin.cookie)).status,
      401,
    )
    assert.equal(
      (
        await request('/api/login', 'POST', {
          email: 'child@example.com',
          password: 'strong-password-2',
        })
      ).status,
      401,
    )
  } finally {
    await app.close()
  }
})

test('legacy import is one-time, password reset revokes sessions, and SQLite backup is portable', async () => {
  const codes = new Map()
  const app = await createAppServer({
    dbPath: ':memory:',
    logVerificationCode: (email, code) => codes.set(email, code),
  })
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done))
  const base = `http://127.0.0.1:${app.server.address().port}`
  const request = async (path, method = 'GET', body, cookie) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: {
        Origin: base,
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    return {
      status: response.status,
      body: await response.json(),
      cookie: response.headers.get('set-cookie')?.split(';')[0],
    }
  }
  let directory = ''
  try {
    await request('/api/setup/code', 'POST', { email: 'owner@example.com' })
    const owner = await request('/api/setup', 'POST', {
      email: 'owner@example.com',
      password: 'strong-password-1',
      code: codes.get('owner@example.com'),
    })
    const legacyHash = app.db
      .prepare('SELECT password_hash FROM users WHERE id = ?')
      .get(owner.body.data.id).password_hash
    createUser(app.db, {
      id: 'legacy-user',
      username: 'olduser',
      passwordHash: legacyHash,
    })
    const legacyLogin = await request('/api/login', 'POST', {
      username: 'olduser',
      password: 'strong-password-1',
    })
    assert.equal(legacyLogin.status, 200)
    assert.equal(legacyLogin.body.data.id, 'legacy-user')
    await request(
      '/api/subaccounts/code',
      'POST',
      { email: 'child@example.com' },
      owner.cookie,
    )
    const created = await request(
      '/api/subaccounts',
      'POST',
      {
        email: 'child@example.com',
        password: 'strong-password-2',
        code: codes.get('child@example.com'),
      },
      owner.cookie,
    )
    const childId = created.body.data.id
    const child = await request('/api/login', 'POST', {
      email: 'child@example.com',
      password: 'strong-password-2',
    })
    const legacy = {
      habitPlans: [],
      checkIns: [],
      transactions: [],
      eventRecords: [
        {
          id: 'old-event',
          title: '旧事件',
          occurredAt: '2026-11-04T00:00:00.000Z',
          tagIds: ['tag-1'],
        },
      ],
      karmaEntries: [
        {
          id: 'old-karma',
          points: 2,
          source: { type: 'event', recordId: 'old-event', label: '旧事件' },
          detail: '旧事件',
          occurredAt: '2026-11-04T00:00:00.000Z',
        },
      ],
      tags: [{ id: 'tag-1', name: '标签', color: '#123456', karmaPoints: 2 }],
    }
    assert.equal(
      (
        await request(
          '/api/data/import',
          'POST',
          { payload: legacy },
          child.cookie,
        )
      ).body.data.revision,
      1,
    )
    assert.equal(
      (
        await request(
          '/api/data/import',
          'POST',
          { payload: legacy },
          child.cookie,
        )
      ).status,
      409,
    )
    const saved = (await request('/api/data', 'GET', undefined, child.cookie))
      .body.data.payload
    assert.equal(saved.schemaVersion, 1)
    assert.equal(saved.eventRecords[0].id, 'old-event')
    assert.equal(saved.karmaEntries[0].source.recordId, 'old-event')

    await request(
      `/api/subaccounts/${childId}`,
      'PATCH',
      { password: 'changed-password-3' },
      owner.cookie,
    )
    assert.equal(
      (await request('/api/session', 'GET', undefined, child.cookie)).status,
      401,
    )
    assert.equal(
      (
        await request('/api/login', 'POST', {
          email: 'child@example.com',
          password: 'strong-password-2',
        })
      ).status,
      401,
    )
    assert.equal(
      (
        await request('/api/login', 'POST', {
          email: 'child@example.com',
          password: 'changed-password-3',
        })
      ).status,
      200,
    )

    directory = await mkdtemp(join(tmpdir(), 'karma-backup-'))
    const backupPath = join(directory, 'backup.sqlite')
    await backup(app.db, backupPath)
    const restored = new DatabaseSync(backupPath, { readOnly: true })
    try {
      assert.equal(
        restored.prepare('SELECT COUNT(*) AS count FROM users').get().count,
        3,
      )
      assert.equal(
        restored
          .prepare('SELECT revision FROM account_data WHERE user_id = ?')
          .get(childId).revision,
        1,
      )
    } finally {
      restored.close()
    }
    assert.ok((await readFile(backupPath)).length > 0)
    await unlink(backupPath)
  } finally {
    await app.close()
    if (directory) await rmdir(directory)
  }
})

test('expired and exhausted registration codes cannot create accounts', async () => {
  const codes = new Map()
  const app = await createAppServer({
    dbPath: ':memory:',
    logVerificationCode: (email, code) => codes.set(email, code),
  })
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done))
  const base = `http://127.0.0.1:${app.server.address().port}`
  const request = async (path, body) => {
    const response = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    return response.status
  }
  try {
    const email = 'owner@example.com'
    assert.equal(await request('/api/setup/code', { email }), 200)
    const correct = codes.get(email)
    const wrong = correct === '000000' ? '111111' : '000000'
    for (let i = 0; i < 5; i++) {
      assert.equal(
        await request('/api/setup', {
          email,
          password: 'strong-password-1',
          code: wrong,
        }),
        400,
      )
    }
    assert.equal(
      await request('/api/setup', {
        email,
        password: 'strong-password-1',
        code: correct,
      }),
      400,
    )
    app.db
      .prepare('UPDATE registration_codes SET requested_at = 0 WHERE email = ?')
      .run(email)
    app.db
      .prepare('UPDATE mail_attempts SET requested_at = 0 WHERE email = ?')
      .run(email)
    assert.equal(await request('/api/setup/code', { email }), 200)
    assert.equal(
      await request('/api/setup', {
        email,
        password: 'strong-password-1',
        code: correct,
      }),
      400,
    )
    app.db
      .prepare('UPDATE registration_codes SET expires_at = 0 WHERE email = ?')
      .run(email)
    assert.equal(
      await request('/api/setup', {
        email,
        password: 'strong-password-1',
        code: codes.get(email),
      }),
      400,
    )
    assert.equal(
      app.db.prepare('SELECT COUNT(*) AS count FROM users').get().count,
      0,
    )
  } finally {
    await app.close()
  }
})

test('unconfigured mail leaves the app available without generating a code', async () => {
  const app = await createAppServer({ dbPath: ':memory:' })
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done))
  const base = `http://127.0.0.1:${app.server.address().port}`
  try {
    const response = await fetch(`${base}/api/register/code`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'unconfigured@example.com' }),
    })
    assert.equal(response.status, 503)
    assert.equal((await response.json()).code, 50300)
    assert.equal(app.db.prepare('SELECT COUNT(*) AS count FROM registration_codes').get().count, 0)
    assert.equal(app.db.prepare('SELECT COUNT(*) AS count FROM mail_attempts').get().count, 0)
  } finally {
    await app.close()
  }
})

test('development server serves the app and account API from one process', async () => {
  const app = await createAppServer({ dbPath: ':memory:', dev: true })
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done))
  const base = `http://127.0.0.1:${app.server.address().port}`
  try {
    const page = await fetch(base)
    assert.equal(page.status, 200)
    assert.match(await page.text(), /<div id="root"><\/div>/)
    const setup = await fetch(`${base}/api/setup`)
    assert.deepEqual(await setup.json(), {
      code: 0,
      msg: 'ok',
      data: { needsSetup: true },
    })
  } finally {
    await app.close()
  }
})

test('production serves the SPA while unknown API and invalid JSON stay in the API envelope', async () => {
  const app = await createAppServer({ dbPath: ':memory:' })
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done))
  const base = `http://127.0.0.1:${app.server.address().port}`
  try {
    const page = await fetch(`${base}/records`)
    assert.equal(page.status, 200)
    const html = await page.text()
    assert.match(html, /<div id="root"><\/div>/)
    assert.match(html, /href="\/manifest.webmanifest"/)
    const manifestResponse = await fetch(`${base}/manifest.webmanifest`)
    assert.equal(manifestResponse.status, 200)
    assert.match(
      manifestResponse.headers.get('content-type') ?? '',
      /application\/(manifest\+json|json)/,
    )
    const manifest = await manifestResponse.json()
    assert.equal(manifest.display, 'standalone')
    assert.equal(manifest.start_url, '/')
    for (const size of [192, 512]) {
      const icon = await fetch(`${base}/icon-${size}.png`)
      assert.equal(icon.status, 200)
      assert.equal(icon.headers.get('content-type'), 'image/png')
    }
    const missing = await fetch(`${base}/api/missing`)
    assert.equal(missing.status, 404)
    assert.deepEqual(await missing.json(), {
      code: 40400,
      msg: '接口不存在',
      data: null,
    })
    const invalid = await fetch(`${base}/api/login`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: '{',
    })
    assert.equal(invalid.status, 400)
    assert.deepEqual(await invalid.json(), {
      code: 40000,
      msg: '请求格式无效',
      data: null,
    })
    const wrongType = await fetch(`${base}/api/login`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'text/plain' },
      body: '{}',
    })
    assert.equal(wrongType.status, 400)
    assert.equal((await wrongType.json()).code, 40000)
  } finally {
    await app.close()
  }
})

test('forgot password verifies email code, updates password, and revokes old sessions', async () => {
  const codes = new Map()
  const app = await createAppServer({
    dbPath: ':memory:',
    logVerificationCode: (email, code) => codes.set(email, code),
  })
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done))
  const base = `http://127.0.0.1:${app.server.address().port}`
  const request = async (path, method = 'GET', body, cookie) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: {
        Origin: base,
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    return {
      status: response.status,
      body: await response.json(),
      cookie: response.headers.get('set-cookie')?.split(';')[0],
    }
  }
  try {
    // 1. Register user
    assert.equal(
      (await request('/api/register/code', 'POST', { email: 'reset@example.com' }))
        .status,
      200,
    )
    const reg = await request('/api/register', 'POST', {
      email: 'reset@example.com',
      password: 'old-password-1234',
      code: codes.get('reset@example.com'),
    })
    assert.equal(reg.status, 201)
    const oldCookie = reg.cookie
    assert.equal((await request('/api/session', 'GET', null, oldCookie)).status, 200)

    // 2. Non-existent email returns 404
    const missing = await request('/api/password-reset/code', 'POST', {
      email: 'nobody@example.com',
    })
    assert.equal(missing.status, 404)

    // Clear mail_attempts cooldown so we can immediately request reset code in test
    app.db.prepare('DELETE FROM mail_attempts').run()

    // 3. Request reset code for existing account
    const resetCodeRes = await request('/api/password-reset/code', 'POST', {
      email: 'reset@example.com',
    })
    assert.equal(resetCodeRes.status, 200)
    assert.ok(resetCodeRes.body.data.nextAllowedAt > Date.now())
    const resetCode = codes.get('reset@example.com')
    assert.match(resetCode, /^\d{6}$/)

    // 4. Wrong code rejected
    const wrongCode = resetCode === '000000' ? '111111' : '000000'
    assert.equal(
      (
        await request('/api/password-reset', 'POST', {
          email: 'reset@example.com',
          password: 'new-password-5678',
          code: wrongCode,
        })
      ).status,
      400,
    )

    // 5. Valid code resets password and revokes old session
    const resetOk = await request('/api/password-reset', 'POST', {
      email: 'reset@example.com',
      password: 'new-password-5678',
      code: resetCode,
    })
    assert.equal(resetOk.status, 200)
    assert.equal(resetOk.body.data.reset, true)

    // Old session revoked
    assert.equal((await request('/api/session', 'GET', null, oldCookie)).status, 401)

    // Code cannot be reused
    assert.equal(
      (
        await request('/api/password-reset', 'POST', {
          email: 'reset@example.com',
          password: 'another-password-9',
          code: resetCode,
        })
      ).status,
      400,
    )

    // Old password rejected, new password accepted
    assert.equal(
      (
        await request('/api/login', 'POST', {
          email: 'reset@example.com',
          password: 'old-password-1234',
        })
      ).status,
      401,
    )
    const loginNew = await request('/api/login', 'POST', {
      email: 'reset@example.com',
      password: 'new-password-5678',
    })
    assert.equal(loginNew.status, 200)
    assert.equal(loginNew.body.data.username, 'reset@example.com')
  } finally {
    await app.close()
  }
})
