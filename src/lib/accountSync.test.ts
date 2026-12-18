import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  currentDraft,
  getAccountSyncSnapshot,
  reconcileCloudAccount,
  runShopAction,
  saveAccountData,
  setAccountDataHydrator,
  startAccount,
  startCloudAccountFromRepository,
  stopAccount,
  subscribeAccountSync,
} from './accountSync'
import {
  AtomicFileAccountRepository,
  type AtomicFileDriver,
} from './persistence/accountRepository'
import { emptyPersistentData, type PersistentData } from './storage'
import type { EventRecord } from '../types/domain'

const event = (id: string, title = id): EventRecord => ({
  id,
  title,
  occurredAt: '2026-11-06T00:00:00.000Z',
  tagIds: [],
})

function waitFor(status: string) {
  return new Promise<void>((resolve, reject) => {
    if (getAccountSyncSnapshot().status === status) return resolve()
    const timeout = setTimeout(() => {
      unsubscribe()
      reject(new Error(`未达到 ${status}`))
    }, 2000)
    const unsubscribe = subscribeAccountSync(() => {
      if (getAccountSyncSnapshot().status === status) {
        clearTimeout(timeout)
        unsubscribe()
        resolve()
      }
    })
  })
}

test('shop action waits for the pending account save and applies only server-confirmed data', async () => {
  const env = setup()
  let revision = 0
  let server = emptyPersistentData()
  const order: string[] = []
  const view: { data: PersistentData | null } = { data: null }
  setAccountDataHydrator((data) => { view.data = data })
  globalThis.fetch = async (input, init) => {
    if (init?.method === 'PUT') {
      order.push('save')
      const body = JSON.parse(String(init.body)) as { payload: PersistentData }
      server = body.payload
      revision += 1
      return Response.json({ code: 0, msg: 'ok', data: { revision } })
    }
    if (String(input) === '/api/shop/redeem') {
      order.push('redeem')
      const body = JSON.parse(String(init?.body)) as { revision: number; id: string; type?: string }
      assert.equal(body.revision, 1)
      assert.equal(body.id, 'wish-1')
      assert.equal(body.type, undefined)
      assert.equal(server.wishes?.[0]?.name, '一本书')
      server = {
        ...server,
        wishes: [{ ...server.wishes![0], redeemedAt: '2026-11-27' }],
        karmaEntries: [{ id: 'spent', points: -10, source: { type: 'shop', recordId: 'wish:wish-1', label: '一本书' }, detail: '', occurredAt: '2026-11-27' }, ...server.karmaEntries],
      }
      revision += 1
      return Response.json({ code: 0, msg: 'ok', data: { revision, payload: server } })
    }
    throw new Error('unexpected request')
  }
  try {
    startAccount('account-shop', 0, server)
    saveAccountData({ ...server, wishes: [{ id: 'wish-1', name: '一本书', cost: 10, createdAt: '2026-11-27' }] })
    const redeemed = await runShopAction('wish', 'wish-1')
    assert.deepEqual(order, ['save', 'redeem'])
    assert.equal(redeemed.karmaEntries[0]?.points, -10)
    assert.equal(view.data?.wishes?.[0]?.redeemedAt, '2026-11-27')
    assert.equal(getAccountSyncSnapshot().status, 'saved')
  } finally { env.restore() }
})

test('missing redemption endpoint keeps account data and explains server update', async () => {
  const env = setup()
  const base = { ...emptyPersistentData(), wishes: [{ id: 'wish-1', name: '一本书', cost: 10, createdAt: '2026-11-27' }] }
  const paths: string[] = []
  globalThis.fetch = async (input) => {
    paths.push(String(input))
    return Response.json({ code: 40400, msg: '接口不存在', data: null }, { status: 404 })
  }
  try {
    startAccount('account-old-server', 0, base)
    await assert.rejects(runShopAction('wish', 'wish-1'), /当前服务端缺少兑换接口，请更新并重启服务端/)
    assert.deepEqual(paths, ['/api/shop/redeem'])
    assert.deepEqual(currentDraft()?.wishes, base.wishes)
    assert.equal(getAccountSyncSnapshot().status, 'saved')
  } finally {
    env.restore()
  }
})

function setup() {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const originalFetch = globalThis.fetch
  const values = new Map<string, string>()
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
        removeItem: (key: string) => values.delete(key),
      },
    },
  })
  return {
    values,
    restore() {
      stopAccount()
      globalThis.fetch = originalFetch
      if (originalWindow)
        Object.defineProperty(globalThis, 'window', originalWindow)
      else Reflect.deleteProperty(globalThis, 'window')
    },
  }
}

test('conflict merges independent records, updates Store, and saves both', async () => {
  const env = setup()
  let revision = 0
  let server = emptyPersistentData()
  const view: { displayed: PersistentData | null } = { displayed: null }
  const sent: number[] = []
  setAccountDataHydrator((data) => {
    view.displayed = data
  })
  globalThis.fetch = async (_input, init) => {
    if (init?.method === 'PUT') {
      const body = JSON.parse(String(init.body)) as {
        revision: number
        payload: PersistentData
      }
      sent.push(body.revision)
      if (body.revision !== revision)
        return Response.json(
          { code: 40901, msg: '冲突', data: { revision } },
          { status: 409 },
        )
      server = body.payload
      revision += 1
      return Response.json({ code: 0, msg: 'ok', data: { revision } })
    }
    return Response.json({
      code: 0,
      msg: 'ok',
      data: { revision, payload: server },
    })
  }
  try {
    const base = server
    startAccount('account-a', 0, base)
    server = { ...base, eventRecords: [event('remote')] }
    revision = 1
    saveAccountData({ ...base, themeId: 'sunset-pine', eventRecords: [event('local')] })
    await waitFor('saved')
    assert.deepEqual(sent, [0, 1])
    assert.deepEqual(
      server.eventRecords.map((item) => item.id),
      ['local', 'remote'],
    )
    assert.deepEqual(
      view.displayed?.eventRecords.map((item) => item.id),
      ['local', 'remote'],
    )
    assert.equal(server.themeId, 'sunset-pine')
    assert.equal(view.displayed?.themeId, 'sunset-pine')
    assert.equal(
      JSON.parse(env.values.get('karma_loop_account_account-a')!).pending,
      false,
    )
  } finally {
    env.restore()
  }
})

test('concurrent theme choices retain local preference and sync without conflict', async () => {
  const env = setup()
  const base = emptyPersistentData()
  let server: PersistentData = { ...base, themeId: 'mist-blue' as const }
  let rev = 1
  globalThis.fetch = async (_input, init) => {
    if (init?.method === 'PUT') {
      const body = JSON.parse(String(init.body)) as {
        revision: number
        payload: PersistentData
      }
      if (body.revision !== rev) {
        return Response.json(
          { code: 40901, msg: '冲突', data: { revision: rev } },
          { status: 409 },
        )
      }
      server = body.payload
      rev += 1
      return Response.json({ code: 0, msg: 'ok', data: { revision: rev } })
    }
    return Response.json({ code: 0, msg: 'ok', data: { revision: rev, payload: server } })
  }
  try {
    startAccount('account-theme', 0, base)
    saveAccountData({ ...base, themeId: 'sunset-pine' })
    await waitFor('saved')
    assert.equal(currentDraft()?.themeId, 'sunset-pine')
    assert.equal(server.themeId, 'sunset-pine')
  } finally {
    env.restore()
  }
})

test('conflicting edits retain the account draft and never overwrite the server', async () => {
  const env = setup()
  const base = { ...emptyPersistentData(), eventRecords: [event('same')] }
  const remote = { ...base, eventRecords: [event('same', 'remote')] }
  globalThis.fetch = async (_input, init) =>
    init?.method === 'PUT'
      ? Response.json(
          { code: 40901, msg: '冲突', data: { revision: 1 } },
          { status: 409 },
        )
      : Response.json({
          code: 0,
          msg: 'ok',
          data: { revision: 1, payload: remote },
        })
  try {
    startAccount('account-a', 0, base)
    saveAccountData({ ...base, eventRecords: [event('same', 'local')] })
    await waitFor('conflict')
    assert.equal(currentDraft()?.eventRecords[0]?.title, 'local')
    assert.equal(remote.eventRecords[0]?.title, 'remote')
    assert.equal(
      JSON.parse(env.values.get('karma_loop_account_account-a')!).pending,
      true,
    )
  } finally {
    env.restore()
  }
})

test('cached draft merges after a later login with another server revision', async () => {
  const env = setup()
  const base = emptyPersistentData()
  let revision = 1
  let server: PersistentData = { ...base, themeId: 'mist-blue', eventRecords: [event('remote')] }
  globalThis.fetch = async (_input, init) => {
    if (init?.method === 'PUT') {
      const body = JSON.parse(String(init.body)) as {
        revision: number
        payload: PersistentData
      }
      assert.equal(body.revision, revision)
      server = body.payload
      revision += 1
      return Response.json({ code: 0, msg: 'ok', data: { revision } })
    }
    return Response.json({
      code: 0,
      msg: 'ok',
      data: { revision, payload: server },
    })
  }
  try {
    env.values.set(
      'karma_loop_account_account-a',
      JSON.stringify({
        revision: 0,
        pending: true,
        base: { ...base, schemaVersion: 1 },
        data: { ...base, eventRecords: [event('local')], schemaVersion: 1 },
      }),
    )
    const initial = startAccount('account-a', revision, server)
    assert.deepEqual(
      initial.eventRecords.map((item) => item.id),
      ['local', 'remote'],
    )
    assert.equal(initial.themeId, 'mist-blue')
    await waitFor('saved')
    assert.deepEqual(
      server.eventRecords.map((item) => item.id),
      ['local', 'remote'],
    )
    assert.equal(server.themeId, 'mist-blue')
  } finally {
    env.restore()
  }
})

test('a pending draft remains scoped to its account', () => {
  const env = setup()
  try {
    const empty = emptyPersistentData()
    env.values.set(
      'karma_loop_account_account-a',
      JSON.stringify({
        revision: 0,
        pending: true,
        base: { ...empty, schemaVersion: 1 },
        data: { ...empty, themeId: 'sunset-pine', eventRecords: [event('a')], schemaVersion: 1 },
      }),
    )
    assert.deepEqual(startAccount('account-b', 0, empty).eventRecords, [])
    assert.equal(currentDraft()?.themeId, undefined)
    assert.deepEqual(currentDraft()?.eventRecords, [])
    assert.equal(
      JSON.parse(env.values.get('karma_loop_account_account-a')!).pending,
      true,
    )
  } finally {
    env.restore()
  }
})

test('an edit made during an in-flight save is sent afterward', async () => {
  const env = setup()
  const base = emptyPersistentData()
  let releaseFirst!: () => void
  const firstHeld = new Promise<void>((resolve) => {
    releaseFirst = resolve
  })
  let firstStarted!: () => void
  const firstRequest = new Promise<void>((resolve) => {
    firstStarted = resolve
  })
  const sent: string[][] = []
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { payload: PersistentData }
    sent.push(body.payload.eventRecords.map((item) => item.id))
    if (sent.length === 1) {
      firstStarted()
      await firstHeld
    }
    return Response.json({
      code: 0,
      msg: 'ok',
      data: { revision: sent.length },
    })
  }
  try {
    startAccount('account-a', 0, base)
    saveAccountData({ ...base, eventRecords: [event('first')] })
    await firstRequest
    saveAccountData({
      ...base,
      eventRecords: [event('first'), event('second')],
    })
    releaseFirst()
    await waitFor('saved')
    assert.deepEqual(sent, [['first'], ['first', 'second']])
  } finally {
    env.restore()
  }
})

test('a new timer operation retries a previously failed account save', async () => {
  const env = setup()
  const base = emptyPersistentData()
  const timer = {
    id: 'timer-a', title: '运动', startedAt: '2026-11-11T10:00:00.000Z',
    autoEndAt: '2026-11-11T10:30:00.000Z', tagIds: [],
  }
  const sent: string[][] = []
  let fail = true
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { payload: PersistentData }
    sent.push((body.payload.timedActivities ?? []).map((item) => item.id))
    if (fail) return Response.json({ code: 500, msg: 'offline' }, { status: 500 })
    return Response.json({ code: 0, msg: 'ok', data: { revision: 1 } })
  }
  try {
    startAccount('timer-account', 0, base)
    saveAccountData({ ...base, timedActivities: [timer] })
    await waitFor('error')
    assert.equal(currentDraft()?.timedActivities?.[0]?.startedAt, timer.startedAt)
    assert.equal(JSON.parse(env.values.get('karma_loop_account_timer-account')!).pending, true)

    fail = false
    const extended = { ...timer, autoEndAt: '2026-11-11T10:40:00.000Z' }
    saveAccountData({ ...base, timedActivities: [extended] })
    await waitFor('saved')
    assert.deepEqual(sent, [['timer-a'], ['timer-a']])
    assert.equal(currentDraft()?.timedActivities?.[0]?.autoEndAt, extended.autoEndAt)
    assert.equal(JSON.parse(env.values.get('karma_loop_account_timer-account')!).pending, false)
  } finally {
    env.restore()
  }
})

test('APP-1C: 409 retry short-circuits idempotently when server already committed identical snapshot', async () => {
  const env = setup()
  const base = emptyPersistentData()
  const updated = { ...base, eventRecords: [event('already-committed')] }
  let putCalls = 0
  globalThis.fetch = async (_input, init) => {
    if (init?.method === 'PUT') {
      putCalls += 1
      return Response.json(
        { code: 40901, msg: '冲突', data: { revision: 1 } },
        { status: 409 },
      )
    }
    return Response.json({
      code: 0,
      msg: 'ok',
      data: { revision: 1, payload: updated },
    })
  }
  try {
    startAccount('account-idempotent', 0, base)
    saveAccountData(updated)
    await waitFor('saved')
    assert.equal(putCalls, 1)
  } finally {
    env.restore()
  }
})

test('APP-1C: network error sets offline and 401 sets auth_expired while preserving repository draft', async () => {
  const env = setup()
  const files = new Map<string, string>()
  const driver: AtomicFileDriver = {
    async readText(path) { return files.get(path) ?? null },
    async writeText(path, content) { files.set(path, content) },
    async rename(from, to) { files.set(to, files.get(from) ?? ''); files.delete(from) },
    async deleteFile(path) { files.delete(path) },
  }
  const repo = new AtomicFileAccountRepository(driver)
  const ns = { serverOrigin: 'https://karma.example.com', accountId: 'u-cloud' }
  const initial = await repo.save(ns, { data: emptyPersistentData(), syncedRevision: 1, pendingSync: false })

  let mode: 'offline' | '401' | 'ok' = 'offline'
  globalThis.fetch = async (_input, init) => {
    if (mode === 'offline') throw new TypeError('Failed to fetch')
    if (mode === '401') {
      return Response.json({ code: 40100, msg: '请先登录', data: null }, { status: 401 })
    }
    if (init?.method === 'PUT') {
      return Response.json({ code: 0, msg: 'ok', data: { revision: 2 } })
    }
    return Response.json({ code: 0, msg: 'ok', data: { revision: 2, payload: emptyPersistentData() } })
  }

  try {
    startCloudAccountFromRepository('u-cloud', initial, repo, ns)
    saveAccountData({ ...emptyPersistentData(), eventRecords: [event('offline-note')] })
    await waitFor('offline')
    assert.equal(currentDraft()?.eventRecords[0]?.title, 'offline-note')

    mode = '401'
    await reconcileCloudAccount()
    assert.equal(getAccountSyncSnapshot().status, 'auth_expired')
    assert.equal(currentDraft()?.eventRecords[0]?.title, 'offline-note')

    mode = 'ok'
    await reconcileCloudAccount()
    await waitFor('saved')
  } finally {
    env.restore()
  }
})
