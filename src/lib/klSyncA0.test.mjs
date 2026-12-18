import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { createDataService } from '../../server/data-service.mjs'
import {
  createUser,
  emptyData,
  getRevisionDiffs,
  normalizeData,
  openDatabase,
} from '../../server/db.mjs'
import * as serverDiff from '../../server/data-diff.mjs'

// Run with node --experimental-transform-types --test src/lib/klSyncA0.test.mjs.
// Resolve the app's extensionless imports while loading its real modules.
const resolver = registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context)
    } catch (error) {
      if (error.code !== 'ERR_MODULE_NOT_FOUND' || !specifier.startsWith('.') ||
          !context.parentURL?.endsWith('.ts') || !context.parentURL.includes('/src/')) {
        throw error
      }
      return nextResolve(`${specifier}.ts`, context)
    }
  },
})
const [sync, storage, clientDiff, { mergeAccountData }, { buildConflictDiffEntries }] =
  await Promise.all([
    import('./accountSync.ts'),
    import('./storage.ts'),
    import('./dataDiff.ts'),
    import('./mergeAccountData.ts'),
    import('./conflictDiff.ts'),
  ])
resolver.deregister()

const accountId = 'kl-sync-a0'
const instant = '2026-12-18T08:00:00.000Z'
const event = (id, fields = {}) => ({ id, title: id, occurredAt: instant, tagIds: [], ...fields })
const cacheKey = `karma_loop_account_${accountId}`

function traceFor(t) {
  const events = []
  t.after(() => t.diagnostic(JSON.stringify(events)))
  return (event, data = {}) => events.push({ seq: events.length + 1, event, ...data })
}

function accountService(t, onDataCommitted) {
  const db = openDatabase(':memory:')
  t.after(() => db.close())
  createUser(db, { id: accountId, username: 'sync-a0', passwordHash: 'test-only' })
  return { db, service: createDataService(db, { onDataCommitted }) }
}

function client(t, trace) {
  const records = new Map()
  const originalWindow = globalThis.window
  globalThis.window = {
    localStorage: {
      getItem: (key) => records.get(key) ?? null,
      setItem: (key, value) => {
        records.set(key, value)
        if (key === cacheKey) {
          const { pending, revision, data, base } = JSON.parse(value)
          trace('cache.write', {
            revision, pending, draftIds: data.eventRecords.map(({ id }) => id),
            ...(base && { baseIds: base.eventRecords.map(({ id }) => id) }),
          })
        }
      },
      removeItem: (key) => records.delete(key),
    },
  }
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let lastRevision = null
  const unsubscribe = sync.subscribeAccountSync(() => {
    const { revision, pendingTargetRevision } = sync.getRealtimeSyncDebugState()
    if (lastRevision !== null && revision !== lastRevision) {
      trace('client.revision.changed', { from: lastRevision, to: revision })
    }
    lastRevision = revision
    trace('client.status', { status: sync.getAccountSyncSnapshot().status, revision, pendingTargetRevision })
  })
  t.after(() => {
    unsubscribe()
    sync.stopAccount()
    sync.setAccountDataHydrator(null)
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
  })
  return records
}

function ok(data) {
  return Response.json({ code: 0, data })
}

function useServiceTransport(t, service, trace, holdResponse = async () => {}) {
  const requests = []
  t.mock.method(globalThis, 'fetch', async (input, init = {}) => {
    const url = new URL(String(input), 'http://sync.test')
    const method = init.method ?? 'GET'
    const body = init.body ? JSON.parse(init.body) : null
    const request = { id: requests.length + 1, method, path: url.pathname, body, query: url.searchParams }
    requests.push(request)
    if (method === 'PATCH') {
      const upserts = body.patch.collections.eventRecords?.upserts ?? []
      trace('request.frozen-at-dispatch', {
        id: request.id, baseRevision: body.baseRevision,
        eventIds: upserts.map(({ id }) => id),
        eventNotesPresent: upserts.map(({ note }) => note !== undefined),
      })
    }
    trace('request.sent', { id: request.id, method, path: url.pathname, baseRevision: body?.baseRevision })
    let response
    try {
      let result
      if (method === 'PATCH' && url.pathname === '/api/data/diff') {
        result = service.applyDiff(accountId, body)
      } else if (method === 'GET' && url.pathname === '/api/data') {
        result = service.read(accountId)
      } else if (method === 'GET' && url.pathname === '/api/data/diff') {
        result = service.readDiff(accountId, Object.fromEntries(url.searchParams))
      } else if (method === 'GET' && url.pathname === '/api/data/page') {
        result = service.readPage(accountId, Object.fromEntries(url.searchParams))
      } else {
        assert.fail(`Unexpected request: ${method} ${url.pathname}`)
      }
      response = ok(result)
      request.revision = result.revision
    } catch (error) {
      if (!Number.isInteger(error.status)) throw error
      request.error = { code: error.code, ...error.data }
      response = Response.json(
        { code: error.code, msg: error.message, data: error.data },
        { status: error.status },
      )
    }
    await holdResponse(request)
    trace('response.delivered', {
      id: request.id, status: response.status, revision: request.revision ?? request.error?.revision,
      ...(request.error && { code: request.error.code, hasServerDigest: Boolean(request.error.serverDigest) }),
    })
    return response
  })
  return requests
}

test('A0-01 client migration preserves settings and distinguishes missing arrays from empty arrays', (t) => {
  const trace = traceFor(t)
  const settings = {
    expenseCategories: ['Food'],
    tagGroups: [{ id: 'places', name: '地点', order: 0 }],
    transactionBaseKarma: 3,
  }
  const server = normalizeData({ ...emptyData(), ...settings })
  const client = storage.migratePersistentData(server)
  const keys = Object.keys(settings)
  assert.deepEqual(Object.fromEntries(keys.map((key) => [key, server[key]])), settings)
  const missing = keys.filter((key) => !Object.hasOwn(client, key))
  trace('migration.compared', { missing })
  assert.deepEqual(missing, [])
  assert.deepEqual(Object.fromEntries(keys.map((key) => [key, client[key]])), settings)
  const defaults = storage.migratePersistentData(emptyData())
  assert.equal(Object.hasOwn(defaults, 'tagGroups'), false)
  assert.equal(Object.hasOwn(defaults, 'expenseCategories'), false)
  assert.equal(defaults.transactionBaseKarma, 0)
  const explicit = storage.migratePersistentData({
    ...emptyData(), tagGroups: [], expenseCategories: [], transactionBaseKarma: 0,
  })
  assert.deepEqual(explicit.tagGroups, [])
  assert.deepEqual(explicit.expenseCategories, [])
  assert.equal(explicit.transactionBaseKarma, 0)
  assert.equal(storage.migratePersistentData({ ...emptyData(), transactionBaseKarma: 101 }).transactionBaseKarma, 0)
})

test('A0-02 merge agrees with patch and diff when only object keys are reordered', (t) => {
  const trace = traceFor(t)
  const base = storage.emptyPersistentData()
  const item = event('e')
  const local = { ...base, eventRecords: [item] }
  const remote = { ...base, eventRecords: [{ tagIds: [], occurredAt: instant, title: 'e', id: 'e' }] }
  assert.notEqual(JSON.stringify(local), JSON.stringify(remote))
  const conflict = mergeAccountData(base, local, remote) === null
  const emptyPatch = clientDiff.isEmptyDataPatch(clientDiff.computeDataPatch(local, remote))
  const visibleDifferences = buildConflictDiffEntries(local, remote).length
  trace('comparison.agrees', { conflict, emptyPatch, visibleDifferences })
  assert.deepEqual({ conflict, emptyPatch, visibleDifferences }, {
    conflict: false, emptyPatch: true, visibleDifferences: 0,
  })
  assert.deepEqual(clientDiff.computeDataDigests(local), clientDiff.computeDataDigests(remote))
  const left = { ...base, eventRecords: [event('e', { tagIds: ['a', 'b'] })] }
  const right = { ...base, eventRecords: [event('e', { tagIds: ['b', 'a'] })] }
  assert.equal(mergeAccountData(base, left, right), null)
  assert.equal(
    mergeAccountData(base, local, { ...base, eventRecords: [event('e', { note: 'different' })] }),
    null,
  )
})

test('A0-03 equivalent PUT and empty PATCH leave the stored row, history and notifications unchanged', (t) => {
  const trace = traceFor(t)
  const notifications = []
  const { service, db } = accountService(t, (_id, { revision }) => {
    notifications.push(revision)
    trace('commit.notification', { revision })
  })
  const base = service.read(accountId)
  db.prepare('UPDATE account_data SET updated_at = ? WHERE user_id = ?').run(instant, accountId)
  const readStoredRow = () => db.prepare(
    'SELECT revision, payload, updated_at FROM account_data WHERE user_id = ?',
  ).get(accountId)
  const storedRow = readStoredRow()
  trace('put.same-content', { revision: base.revision })
  const put = service.write(accountId, { revision: base.revision, payload: emptyData() })
  trace('patch.empty', { baseRevision: put.revision })
  const patch = serverDiff.computeDataPatch(base.payload, base.payload)
  const updated = service.applyDiff(accountId, {
    baseRevision: put.revision, patch, clientDigest: base.digests.overall,
  })
  assert.deepEqual([base.revision, put.revision, updated.revision], [0, 0, 0])
  assert.deepEqual(updated.digests, base.digests)
  assert.deepEqual(readStoredRow(), storedRow)
  assert.deepEqual(notifications, [])
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM account_data_revisions WHERE user_id = ?')
    .get(accountId).count, 0)
})

test('H06 an equivalent snapshot still checks stale PUT/PATCH versions and the PATCH digest', (t) => {
  const notices = []
  const { service } = accountService(t, (_id, { revision }) => notices.push(revision))
  service.write(accountId, { revision: 0, payload: { ...emptyData(), eventRecords: [event('e')] } })
  const { payload, revision, digests } = service.read(accountId)
  const patch = serverDiff.computeDataPatch(payload, payload)
  const staleRevision = { status: 409, code: 40901, data: { revision } }
  assert.throws(() => service.write(accountId, { revision: revision - 1, payload }), staleRevision)
  assert.throws(() => service.applyDiff(accountId, {
    baseRevision: revision - 1, patch, clientDigest: digests.overall,
  }), staleRevision)
  assert.throws(() => service.applyDiff(accountId, {
    baseRevision: revision, patch, clientDigest: 'wrong-digest',
  }), { status: 409, code: 40901, data: { revision, serverDigest: digests.overall } })
  assert.equal(service.read(accountId).revision, revision)
  assert.deepEqual(notices, [revision])
})

test('H06 actual writes still commit, while redundant upserts and reordered object keys do not', (t) => {
  const notices = []
  const { service, db } = accountService(t, (_id, { revision }) => notices.push(revision))
  const original = event('e', { tagIds: ['a', 'b'] })
  const habitPlans = [{ id: 'a', name: 'A', habits: [] }, { id: 'b', name: 'B', habits: [] }]
  const put = service.write(accountId, {
    revision: 0, payload: { ...emptyData(), eventRecords: [original], habitPlans },
  })
  const reordered = { tagIds: original.tagIds, occurredAt: instant, title: 'e', id: 'e' }
  const { payload, digests } = service.read(accountId)
  assert.equal(service.write(accountId, {
    revision: put.revision, payload: { ...payload, eventRecords: [reordered] },
  }).revision, put.revision)
  assert.equal(service.applyDiff(accountId, {
    baseRevision: put.revision,
    patch: { collections: { eventRecords: { upserts: [reordered], deletes: [] } }, fields: {} },
    clientDigest: digests.overall,
  }).revision, put.revision)

  const edited = { ...payload, eventRecords: [event('e', { tagIds: ['b', 'a'] })] }
  const patch = serverDiff.computeDataPatch(payload, edited)
  const changed = service.applyDiff(accountId, {
    baseRevision: put.revision, patch, clientDigest: serverDiff.computeDataDigests(edited).overall,
  })
  assert.deepEqual([put.revision, changed.revision], [1, 2])
  assert.deepEqual(service.read(accountId).payload.eventRecords, edited.eventRecords)
  assert.deepEqual(notices, [1, 2])
  const history = getRevisionDiffs(db, accountId, 0, 2)
  assert.deepEqual(history.map(({ revision }) => revision), [1, 2])
  assert.deepEqual(history[1].diff, patch)
  assert.equal(history[1].digest, changed.digests.overall)

  const reorderedPlans = [...edited.habitPlans].reverse()
  const reorder = service.write(accountId, {
    revision: changed.revision, payload: { ...edited, habitPlans: reorderedPlans },
  })
  assert.equal(reorder.revision, 3)
  assert.deepEqual(service.read(accountId).payload.habitPlans, reorderedPlans)
  assert.deepEqual(notices, [1, 2, 3])
})

test('H06 ordinary PUT and PATCH still run the shop and terminal timer guards', (t) => {
  const notices = []
  const { service } = accountService(t, (_id, { revision }) => notices.push(revision))
  const timer = {
    id: 'timer', title: 'Focus', startedAt: '2026-12-18T07:00:00.000Z',
    endedAt: instant, endReason: 'manual', tagIds: [],
  }
  const wish = { id: 'wish', name: 'Coffee', cost: 5, createdAt: instant }
  service.write(accountId, {
    revision: 0, payload: { ...emptyData(), timedActivities: [timer], wishes: [wish] },
  })
  const { payload, revision } = service.read(accountId)
  const { endedAt, endReason, ...runningTimer } = timer
  const attempt = {
    put: (next) => service.write(accountId, { revision, payload: next }),
    patch: (next) => service.applyDiff(accountId, {
      baseRevision: revision, patch: serverDiff.computeDataPatch(payload, next),
    }),
  }
  for (const write of Object.values(attempt)) {
    assert.throws(() => write({ ...payload, wishes: [{ ...wish, redeemedAt: instant }] }),
      { status: 409, code: 40900 })
    assert.throws(() => write({ ...payload, timedActivities: [runningTimer] }),
      { status: 409, data: { reason: 'timer_already_ended', timerId: timer.id, revision, currentTimer: timer } })
  }
  assert.equal(service.read(accountId).revision, revision)
  assert.deepEqual(service.read(accountId).payload, payload)
  assert.deepEqual(notices, [revision])
})

test('H06 an equivalent initialization import still commits at revision zero', (t) => {
  const notices = []
  const { service, db } = accountService(t, (_id, { revision }) => notices.push(revision))
  const imported = service.write(accountId, { payload: emptyData() }, true)
  assert.equal(imported.revision, 1)
  assert.deepEqual(notices, [1])
  assert.deepEqual(getRevisionDiffs(db, accountId, 0, 1)[0].diff, { collections: {}, fields: {} })
})

test('A0-04 offline Web restart keeps the draft separate from its confirmed base', { timeout: 3000 }, async (t) => {
  const trace = traceFor(t)
  const records = client(t, trace)
  const { service } = accountService(t)
  const { payload: base, revision } = service.read(accountId)
  const data = { ...base, eventRecords: [event('offline')] }
  records.set(cacheKey, JSON.stringify({ revision, pending: true, base, data }))
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    throw new TypeError('offline')
  })
  const cached = sync.readCachedAccountForBoot(accountId)
  assert.equal(cached.pending, true)
  assert.deepEqual(cached.base.eventRecords, [])
  trace('web.boot.cache-first', { revision: cached.revision, pending: cached.pending })
  const displayed = sync.startAccount(accountId, cached.revision, cached.data, { webCache: cached })
  assert.deepEqual(displayed.eventRecords, data.eventRecords)
  assert.equal(fetch.mock.callCount(), 0)
  assert.equal(sync.hasAccountDraft(accountId), true)
  await sync.reconcileCloudAccount(true)
  assert.equal(sync.getAccountSyncSnapshot().status, 'offline')
  assert.equal(sync.hasAccountDraft(accountId), true)
  assert.deepEqual(sync.readCachedAccountForBoot(accountId).base.eventRecords, [])

  fetch.mock.restore()
  const requests = useServiceTransport(t, service, trace)
  await sync.reconcileCloudAccount(true)
  await new Promise(setImmediate)
  assert.deepEqual(requests.map(({ method }) => method), ['GET', 'PATCH'])
  assert.deepEqual(service.read(accountId).payload.eventRecords, data.eventRecords)
  assert.equal(sync.hasAccountDraft(accountId), false)
  assert.equal(sync.getAccountSyncSnapshot().status, 'saved')
})

test('H02 a legacy Web draft without a confirmed base stays local across boot, retry and edits', async (t) => {
  const trace = traceFor(t)
  const records = client(t, trace)
  const data = { ...storage.emptyPersistentData(), eventRecords: [event('offline')] }
  records.set(cacheKey, JSON.stringify({ revision: 3, pending: true, data }))
  const fetch = t.mock.method(globalThis, 'fetch', async () => assert.fail('unexpected sync'))
  const cached = sync.readCachedAccountForBoot(accountId)
  assert.deepEqual(sync.startAccount(accountId, cached.revision, cached.data, { webCache: cached }), cached.data)
  await sync.reconcileCloudAccount(true)
  sync.retryAccountSync()
  sync.saveAccountData({ ...data, eventRecords: [...data.eventRecords, event('later')] })
  t.mock.timers.tick(1200)
  await new Promise(setImmediate)
  assert.equal(fetch.mock.callCount(), 0)
  const retained = sync.readCachedAccountForBoot(accountId)
  assert.equal(retained.pending, true)
  assert.equal(retained.base, undefined)
  assert.deepEqual(retained.data.eventRecords.map(({ id }) => id), ['offline', 'later'])
  assert.equal(sync.getAccountSyncSnapshot().status, 'error')
})

test('A0-05 one client saves against a server snapshot with expense categories', { timeout: 3000 }, async (t) => {
  const trace = traceFor(t)
  client(t, trace)
  const notify = (_id, { revision }) => trace('commit.notification', { revision })
  const { service } = accountService(t, notify)
  service.write(accountId, { revision: 0, payload: { ...emptyData(), expenseCategories: ['Food'] } })
  const server = service.read(accountId)
  const data = storage.migratePersistentData(server.payload)
  const requests = useServiceTransport(t, service, trace)
  sync.startAccount(accountId, server.revision, data)
  trace('draft.changed', { draftSeq: 1 })
  sync.saveAccountData({ ...data, eventRecords: [event('one-edit')] })
  t.mock.timers.tick(250)
  await new Promise(setImmediate)
  assert.deepEqual(requests.map(({ method, revision }) => [method, revision]), [['PATCH', 2]])
  const saved = service.read(accountId)
  assert.equal(saved.revision, 2)
  assert.deepEqual(saved.payload.expenseCategories, ['Food'])
  assert.equal(sync.getAccountSyncSnapshot().status, 'saved')
})

test('A0-06 trace: notification before reply and in-flight edit preserve serial writes', { timeout: 3000 }, async (t) => {
  const trace = traceFor(t)
  client(t, trace)
  const { service } = accountService(t, (_id, { revision }) => trace('commit.notification', { revision }))
  service.write(accountId, { revision: 0, payload: { ...emptyData(), transactionBaseKarma: 1 } })
  const base = service.read(accountId)
  const firstReply = Promise.withResolvers()
  const requests = useServiceTransport(t, service, trace, ({ id }) => id === 1 ? firstReply.promise : undefined)
  sync.startAccount(accountId, base.revision, base.payload)
  const first = { ...base.payload, eventRecords: [event('e')] }
  trace('draft.changed', { draftSeq: 1 })
  sync.saveAccountData(first)
  t.mock.timers.tick(250)
  assert.equal(requests.length, 1)
  trace('draft.changed', { draftSeq: 2 })
  sync.saveAccountData({ ...first, eventRecords: [event('e', { note: 'second edit' })] })
  trace('remote.hint', { revision: 2 })
  sync.notifyRemoteSyncHint(2, 1)
  assert.equal(sync.getRealtimeSyncDebugState().revision, 1)
  assert.equal(requests.length, 1)
  firstReply.resolve()
  await new Promise(setImmediate)
  assert.deepEqual(requests.map(({ method, body, revision }) => [method, body.baseRevision, revision]),
    [['PATCH', 1, 2], ['PATCH', 2, 3]])
  assert.equal(requests[0].body.patch.collections.eventRecords.upserts[0].note, undefined)
  assert.equal(requests[1].body.patch.collections.eventRecords.upserts[0].note, 'second edit')
  assert.equal(service.read(accountId).payload.eventRecords[0].note, 'second edit')
  assert.equal(sync.getRealtimeSyncDebugState().revision, 3)
  assert.equal(sync.getAccountSyncSnapshot().status, 'saved')
})

test('A0-07 a delayed page cannot add deleted history to a newer cache revision', { timeout: 3000 }, async (t) => {
  const trace = traceFor(t)
  client(t, trace)
  const { service } = accountService(t)
  service.write(accountId, {
    revision: 0,
    payload: { ...emptyData(), eventRecords: [event('loaded'), event('old')] },
  })
  const { payload, revision, syncEpoch } = service.readBootstrap(accountId, { limit: 1 })
  sync.startAccount(accountId, revision, payload, { syncEpoch, pagingComplete: false, pagingNextOffset: 1 })
  const pageReply = Promise.withResolvers()
  const requests = useServiceTransport(t, service, trace, ({ path }) =>
    path === '/api/data/page' ? pageReply.promise : undefined)
  const pageJob = sync.loadNextAccountPage()
  assert.equal(requests[0].revision, 1)
  service.write(accountId, { revision, payload })
  trace('remote.commit', { revision: 2, deletedId: 'old' })
  await sync.reconcileCloudAccount()
  assert.equal(sync.getRealtimeSyncDebugState().revision, 2)
  assert.deepEqual(sync.currentDraft().eventRecords.map(({ id }) => id), ['loaded'])
  pageReply.resolve()
  assert.equal(await pageJob, false)
  assert.equal(sync.getRealtimeSyncDebugState().revision, 2)
  assert.deepEqual(sync.currentDraft().eventRecords.map(({ id }) => id), ['loaded'])
  assert.equal(sync.getAccountPagingSnapshot().loading, false)
  assert.equal(await sync.loadNextAccountPage(), true)
  assert.equal(requests.at(-1).query.get('offset'), '0')
  assert.deepEqual(sync.currentDraft().eventRecords.map(({ id }) => id), ['loaded'])
})

test('H05 an old account response cannot update the new account or clear its page loading state', async (t) => {
  const trace = traceFor(t)
  client(t, trace)
  const { service, db } = accountService(t)
  const otherId = 'kl-sync-other'
  createUser(db, { id: otherId, username: 'sync-other', passwordHash: 'test-only' })
  for (const [id, prefix] of [[accountId, 'first'], [otherId, 'second']]) {
    service.write(id, {
      revision: 0,
      payload: { ...emptyData(), eventRecords: [event(`${prefix}-head`), event(`${prefix}-tail`)] },
    })
  }
  const firstReply = Promise.withResolvers()
  const secondReply = Promise.withResolvers()
  let authenticatedId = accountId
  useServiceTransport(t, {
    ...service,
    readPage: (_id, query) => service.readPage(authenticatedId, query),
  }, trace, ({ id }) => id === 1 ? firstReply.promise : secondReply.promise)
  const begin = (id) => {
    const { payload, revision, syncEpoch } = service.readBootstrap(id, { limit: 1 })
    sync.startAccount(id, revision, payload, { syncEpoch, pagingComplete: false, pagingNextOffset: 1 })
    return sync.loadNextAccountPage(1)
  }
  const firstPage = begin(accountId)
  authenticatedId = otherId
  const secondPage = begin(otherId)
  firstReply.resolve()
  assert.equal(await firstPage, false)
  assert.equal(sync.getAccountPagingSnapshot().loading, true)
  assert.deepEqual(sync.currentDraft().eventRecords.map(({ id }) => id), ['second-head'])
  secondReply.resolve()
  assert.equal(await secondPage, true)
  assert.equal(sync.getAccountPagingSnapshot().loading, false)
  assert.deepEqual(sync.currentDraft().eventRecords.map(({ id }) => id), ['second-head', 'second-tail'])
})

test('H05 a same-revision page with a different account, epoch or offset does not apply', async (t) => {
  const trace = traceFor(t)
  client(t, trace)
  const { service } = accountService(t)
  service.write(accountId, {
    revision: 0,
    payload: { ...emptyData(), eventRecords: [event('head'), event('tail')] },
  })
  const { payload, revision, syncEpoch } = service.readBootstrap(accountId, { limit: 1 })
  sync.startAccount(accountId, revision, payload, { syncEpoch, pagingComplete: false, pagingNextOffset: 1 })
  let readCount = 0
  useServiceTransport(t, {
    ...service,
    readPage(id, query) {
      const page = service.readPage(id, query)
      readCount += 1
      if (readCount === 1) return { ...page, accountId: 'other' }
      if (readCount === 2) return { ...page, syncEpoch: syncEpoch + 1 }
      if (readCount === 3) return { ...page, offset: 0 }
      return { ...page, accountId: undefined, syncEpoch: undefined }
    },
  }, trace)
  for (let attempt = 0; attempt < 3; attempt += 1) {
    assert.equal(await sync.loadNextAccountPage(1), false)
    assert.equal(sync.getAccountPagingSnapshot().nextOffset, 1)
    assert.equal(sync.getAccountPagingSnapshot().loading, false)
    assert.deepEqual(sync.currentDraft().eventRecords.map(({ id }) => id), ['head'])
  }
  assert.equal(await sync.loadNextAccountPage(1), true)
  assert.deepEqual(sync.currentDraft().eventRecords.map(({ id }) => id), ['head', 'tail'])
})

test('H05 a range with mixed revisions is discarded, while a valid range leaves the full cursor open', async (t) => {
  const trace = traceFor(t)
  client(t, trace)
  const { service } = accountService(t)
  const records = Array.from({ length: 25 }, (_, index) => event(`record-${index}`))
  service.write(accountId, { revision: 0, payload: { ...emptyData(), eventRecords: records } })
  const { payload, revision, syncEpoch } = service.readBootstrap(accountId, { limit: 1 })
  sync.startAccount(accountId, revision, payload, {
    syncEpoch, pagingComplete: false, pagingNextOffset: 1, pagingTotalRecords: records.length,
  })
  let mixRevisions = true
  useServiceTransport(t, {
    ...service,
    readPage(id, query) {
      const page = service.readPage(id, query)
      return mixRevisions && page.offset > 0 ? { ...page, revision: page.revision + 1 } : page
    },
  }, trace)
  const range = { start: '2026-12-17', end: '2026-12-19' }
  assert.equal(await sync.loadAccountRange(range, { pageSize: 20 }), false)
  assert.equal(sync.getAccountPagingSnapshot().rangeLoading, false)
  assert.deepEqual(sync.currentDraft().eventRecords.map(({ id }) => id), ['record-0'])
  mixRevisions = false
  assert.equal(await sync.loadAccountRange(range, { pageSize: 20 }), true)
  assert.equal(sync.currentDraft().eventRecords.length, records.length)
  assert.equal(sync.getAccountPagingSnapshot().nextOffset, 1)
  assert.equal(sync.getAccountPagingSnapshot().hasMore, true)
  await sync.loadRemainingAccountPages(accountId, 1, 10)
  assert.equal(sync.getAccountPagingSnapshot().hasMore, false)
  assert.equal(sync.getAccountPagingSnapshot().nextOffset, null)
  assert.equal(sync.readCachedAccountForBoot(accountId).pagingComplete, true)
  assert.deepEqual(new Set(sync.currentDraft().eventRecords.map(({ id }) => id)),
    new Set(records.map(({ id }) => id)))
})

test('H05 a same-revision coverage change invalidates an in-flight page and preserves draft deletions', async (t) => {
  const trace = traceFor(t)
  client(t, trace)
  const { service } = accountService(t)
  service.write(accountId, {
    revision: 0,
    payload: { ...emptyData(), eventRecords: [event('head'), event('tail')] },
  })
  const { payload, revision, syncEpoch } = service.readBootstrap(accountId, { limit: 1 })
  sync.startAccount(accountId, revision, payload, { syncEpoch, pagingComplete: false, pagingNextOffset: 1 })
  const pageReply = Promise.withResolvers()
  useServiceTransport(t, service, trace, ({ id }) => id === 1 ? pageReply.promise : undefined)
  const nextPage = sync.loadNextAccountPage(1)
  sync.saveAccountData({ ...payload, eventRecords: [] })
  assert.equal(await sync.loadAccountRange({ start: '2026-12-17', end: '2026-12-19' }), true)
  const afterRange = sync.readCachedAccountForBoot(accountId)
  assert.deepEqual(afterRange.base.eventRecords.map(({ id }) => id), ['head', 'tail'])
  assert.deepEqual(afterRange.data.eventRecords.map(({ id }) => id), ['tail'])
  assert.equal(afterRange.pending, true)
  pageReply.resolve()
  assert.equal(await nextPage, false)
  assert.equal(sync.getAccountPagingSnapshot().nextOffset, 1)
  assert.equal(sync.getAccountPagingSnapshot().loading, false)
})

test('A0-08 normalization is idempotent; canonical digest, equivalence and patch round trip agree', (t) => {
  const trace = traceFor(t)
  const raw = {
    ...emptyData(),
    habitPlans: [{ id: 'p', name: '计划', habits: [] }],
    expenseCategories: ['Food'],
    tagGroups: [{ id: 'places', name: '地点', order: 0 }],
    transactionBaseKarma: 3,
  }
  const base = normalizeData(raw)
  assert.deepEqual(normalizeData(base), base)
  assert.deepEqual(base.habitPlans[0].schedule, { period: 'week', interval: 1 })
  assert.equal(normalizeData(emptyData()).transactionBaseKarma, 0)
  const migrated = storage.migratePersistentData(raw)
  assert.deepEqual(storage.migratePersistentData(migrated), migrated)
  assert.deepEqual(clientDiff.computeDataDigests(migrated), serverDiff.computeDataDigests(base))
  const edited = normalizeData({ ...base, eventRecords: [event('e', { note: 'added' })] })
  const clientPatch = clientDiff.computeDataPatch(base, edited)
  const serverPatch = serverDiff.computeDataPatch(base, edited)
  assert.deepEqual(clientPatch, serverPatch)
  assert.equal(clientDiff.isEmptyDataPatch(clientPatch), false)
  for (const diff of [clientDiff, serverDiff]) {
    const applied = normalizeData(diff.applyDataPatch(base, clientPatch))
    assert.deepEqual(applied, edited)
    assert.equal(diff.isEmptyDataPatch(diff.computeDataPatch(applied, edited)), true)
    assert.deepEqual(diff.computeDataDigests(applied), diff.computeDataDigests(edited))
    assert.deepEqual(normalizeData(diff.applyDataPatch(applied, clientPatch)), applied)
  }
  assert.deepEqual(clientDiff.computeDataDigests(edited), serverDiff.computeDataDigests(edited))
  trace('roundtrip.checked', { canonicalDigestAgreement: true, migrationDigestAgreement: true })
})

test('A0-09 a business rejection retains the draft without a revision retry', { timeout: 3000 }, async (t) => {
  const trace = traceFor(t)
  client(t, trace)
  const { service } = accountService(t)
  const wish = { id: 'wish', name: 'Coffee', cost: 5, createdAt: instant }
  service.write(accountId, { revision: 0, payload: { ...emptyData(), wishes: [wish] } })
  const { payload, revision } = service.read(accountId)
  const requests = useServiceTransport(t, service, trace)
  sync.startAccount(accountId, revision, payload)
  // A snapshot cannot redeem a wish. Exercise the real guard, not a fabricated 409.
  sync.saveAccountData({ ...payload, wishes: [{ ...wish, redeemedAt: instant }] })
  t.mock.timers.tick(250)
  await new Promise(setImmediate)
  const writes = requests.filter(({ method }) => method === 'PATCH')
  assert.equal(writes.length, 1)
  assert.ok(writes.every(({ error }) => error?.code === 40900 && !error.serverDigest))
  assert.equal(requests.filter(({ method }) => method === 'GET').length, 0)
  assert.equal(service.read(accountId).revision, revision)
  assert.deepEqual(service.read(accountId).payload.wishes, [wish])
  assert.equal(sync.getAccountSyncSnapshot().status, 'error')
  assert.match(sync.getAccountSyncSnapshot().message, /商城兑换/)
  assert.equal(sync.hasAccountDraft(accountId), true)
})

test('A0-10 a single-window save preserves all three migrated settings', { timeout: 3000 }, async (t) => {
  const trace = traceFor(t)
  client(t, trace)
  const { service } = accountService(t)
  const settings = {
    expenseCategories: ['Food'],
    tagGroups: [{ id: 'places', name: '地点', order: 0 }],
    transactionBaseKarma: 3,
  }
  service.write(accountId, { revision: 0, payload: { ...emptyData(), ...settings } })
  const { payload, revision, digests } = service.read(accountId)
  const data = storage.migratePersistentData(payload)
  assert.deepEqual(clientDiff.computeDataDigests(data), digests)
  const requests = useServiceTransport(t, service, trace)
  sync.startAccount(accountId, revision, data)
  sync.saveAccountData({ ...data, eventRecords: [event('one-edit')] })
  t.mock.timers.tick(250)
  await new Promise(setImmediate)
  assert.deepEqual(requests.map(({ method, revision }) => [method, revision]), [['PATCH', 2]])
  assert.equal(sync.getAccountSyncSnapshot().status, 'saved')
  const after = service.read(accountId).payload
  for (const [key, value] of Object.entries(settings)) assert.deepEqual(after[key], value)
})

test('H04 a mismatched wire digest triggers one check and retains the draft', { timeout: 3000 }, async (t) => {
  const trace = traceFor(t)
  client(t, trace)
  const { service } = accountService(t)
  const { payload, revision } = service.read(accountId)
  const requests = useServiceTransport(t, {
    ...service,
    applyDiff: (id, body) => service.applyDiff(id, { ...body, clientDigest: 'wrong-digest' }),
  }, trace)
  sync.startAccount(accountId, revision, payload)
  sync.saveAccountData({ ...payload, eventRecords: [event('local')] })
  t.mock.timers.tick(250)
  await new Promise(setImmediate)
  assert.deepEqual(requests.map(({ method }) => method), ['PATCH', 'GET'])
  assert.equal(requests[0].error.code, 40901)
  assert.ok(requests[0].error.serverDigest)
  assert.equal(service.read(accountId).revision, revision)
  assert.equal(sync.getAccountSyncSnapshot().status, 'error')
  assert.match(sync.getAccountSyncSnapshot().message, /摘要/)
  assert.equal(sync.getSyncConflictState(), null)
  assert.equal(sync.hasAccountDraft(accountId), true)
})

test('H04 revision races retry compatible changes, then report exhaustion without a content conflict', { timeout: 3000 }, async (t) => {
  const trace = traceFor(t)
  client(t, trace)
  const { service } = accountService(t)
  service.write(accountId, { revision: 0, payload: { ...emptyData(), transactionBaseKarma: 1 } })
  const { payload, revision } = service.read(accountId)
  function commitIndependentEdit() {
    const current = service.read(accountId)
    service.write(accountId, {
      revision: current.revision,
      payload: {
        ...current.payload,
        eventRecords: [...current.payload.eventRecords, event(`remote-${current.revision}`)],
      },
    })
  }
  commitIndependentEdit()
  let reads = 0
  const requests = useServiceTransport(t, service, trace, ({ method }) => {
    if (method === 'GET' && ++reads < 4) commitIndependentEdit()
  })
  sync.startAccount(accountId, revision, payload)
  sync.saveAccountData({ ...payload, eventRecords: [event('local')] })
  t.mock.timers.tick(250)
  await new Promise(setImmediate)
  const writes = requests.filter(({ method }) => method === 'PATCH')
  assert.deepEqual(writes.map(({ body }) => body.baseRevision), [1, 2, 3, 4])
  assert.ok(writes.every(({ error }) => error?.code === 40901 && !error.serverDigest))
  assert.equal(sync.getAccountSyncSnapshot().status, 'error')
  assert.match(sync.getAccountSyncSnapshot().message, /持续更新/)
  assert.equal(sync.getSyncConflictState(), null)
  assert.ok(sync.currentDraft().eventRecords.some(({ id }) => id === 'local'))
  sync.retryAccountSync()
  await new Promise(setImmediate)
  assert.equal(sync.getAccountSyncSnapshot().status, 'saved')
  assert.ok(service.read(accountId).payload.eventRecords.some(({ id }) => id === 'local'))
})

test('A3.2 a revision rejection followed by incompatible edits retains a real content conflict', { timeout: 3000 }, async (t) => {
  const trace = traceFor(t)
  client(t, trace)
  const { service } = accountService(t)
  service.write(accountId, { revision: 0, payload: { ...emptyData(), eventRecords: [event('e')] } })
  const { payload, revision } = service.read(accountId)
  service.write(accountId, { revision, payload: { ...payload, eventRecords: [event('e', { title: 'remote' })] } })
  const requests = useServiceTransport(t, service, trace)
  sync.startAccount(accountId, revision, payload)
  sync.saveAccountData({ ...payload, eventRecords: [event('e', { title: 'local' })] })
  t.mock.timers.tick(250)
  await new Promise(setImmediate)
  assert.deepEqual(requests.map(({ method }) => method), ['PATCH', 'GET'])
  assert.equal(sync.getAccountSyncSnapshot().hasIsolatedConflicts, true)
  const conflict = sync.getSyncConflictState()
  assert.deepEqual([
    conflict.baseData.eventRecords[0].title,
    conflict.localData.eventRecords[0].title,
    conflict.serverData.eventRecords[0].title,
  ], ['e', 'local', 'remote'])
})

function startEventConflict(t, serviceOverride) {
  const trace = traceFor(t)
  client(t, trace)
  const { service, db } = accountService(t)
  const record = event('blocked')
  service.write(accountId, { revision: 0, payload: { ...emptyData(), eventRecords: [record] } })
  const { payload, revision } = service.read(accountId)
  service.write(accountId, {
    revision, payload: { ...payload, eventRecords: [{ ...record, note: 'cloud' }] },
  })
  const requests = useServiceTransport(t, serviceOverride?.(service, db) ?? service, trace)
  sync.startAccount(accountId, revision, payload)
  sync.saveAccountData({ ...payload, eventRecords: [{ ...record, note: 'local' }] })
  t.mock.timers.tick(250)
  return { service, db, requests }
}

test('A3.2 restart retains a conflict, unrelated writes sync, and resolution touches only its group', async (t) => {
  const { service, requests } = startEventConflict(t)
  await new Promise(setImmediate)
  const original = sync.getSyncConflictState()
  assert.ok(original?.isolated)
  sync.stopAccount()
  const cached = sync.readCachedAccountForBoot(accountId)
  assert.ok(cached.isolatedConflicts)
  const safe = sync.startAccount(accountId, cached.revision, cached.data, {
    webCache: cached, syncEpoch: cached.syncEpoch,
  })
  assert.deepEqual(sync.getSyncConflictState().isolated, original.isolated)
  assert.equal(safe.eventRecords[0].note, 'cloud')
  sync.saveAccountData({ ...safe, eventRecords: [...safe.eventRecords, event('independent')] })
  t.mock.timers.tick(250)
  await new Promise(setImmediate)
  assert.deepEqual(requests.at(-1).body.patch.collections.eventRecords.upserts, [event('independent')])
  assert.equal(service.read(accountId).payload.eventRecords.find(({ id }) => id === 'blocked').note, 'cloud')
  const view = sync.getSyncConflictState()
  assert.equal(view.localData.eventRecords.find(({ id }) => id === 'blocked').note, 'local')
  await sync.resolveIsolatedConflict(view, view.localData)
  assert.equal(sync.getSyncConflictState(), null)
  assert.equal(requests.at(-1).body.baseEpoch, 1)
  const events = service.read(accountId).payload.eventRecords
  assert.equal(events.find(({ id }) => id === 'blocked').note, 'local')
  assert.ok(events.some(({ id }) => id === 'independent'))
})

test('A3.2 old server retains scoped draft without receiving a resolution write', async (t) => {
  const { requests } = startEventConflict(t, (service) => ({
    ...service,
    read(id) {
      const { supportsConflictEpoch: _capability, ...snapshot } = service.read(id)
      return snapshot
    },
  }))
  await new Promise(setImmediate)
  const observed = sync.getSyncConflictState()
  const count = requests.length
  await assert.rejects(sync.resolveIsolatedConflict(observed, observed.localData), /服务端需升级/)
  assert.deepEqual(requests.slice(count).map(({ method }) => method), ['GET'])
  assert.ok(sync.readCachedAccountForBoot(accountId).isolatedConflicts)
})

test('A3.2 resolving a note keeps a later remote title', async (t) => {
  const { service } = startEventConflict(t)
  await new Promise(setImmediate)
  const { revision, payload } = service.read(accountId)
  service.write(accountId, {
    revision, payload: { ...payload, eventRecords: [{ ...payload.eventRecords[0], title: 'New cloud title' }] },
  })
  await sync.reconcileCloudAccount()
  const observed = sync.getSyncConflictState()
  assert.equal(observed.localData.eventRecords[0].title, 'New cloud title')
  assert.equal(observed.localData.eventRecords[0].note, 'local')
  await sync.resolveIsolatedConflict(observed, observed.localData)
  assert.deepEqual(service.read(accountId).payload.eventRecords, [
    event('blocked', { title: 'New cloud title', note: 'local' }),
  ])
  assert.equal(sync.getSyncConflictState(), null)
})

test('A3.2 a remote edit to the same note value settles the conflict without another write', async (t) => {
  const { service, requests } = startEventConflict(t)
  await new Promise(setImmediate)
  const { revision, payload } = service.read(accountId)
  service.write(accountId, {
    revision, payload: { ...payload, eventRecords: [{ ...payload.eventRecords[0], note: 'local' }] },
  })
  const count = requests.length
  await sync.reconcileCloudAccount()
  assert.equal(sync.getSyncConflictState(), null)
  assert.deepEqual(requests.slice(count).map(({ method }) => method), ['GET'])
  assert.equal(sync.readCachedAccountForBoot(accountId).isolatedConflicts, null)
})

for (const race of ['revision', 'epoch']) {
  test(`A3.2 ${race} change between capability read and PATCH preserves the draft`, async (t) => {
    let raced = false
    const { service, requests } = startEventConflict(t, (actual, db) => ({
      ...actual,
      applyDiff(id, body) {
        if (body.baseEpoch !== undefined && !raced) {
          raced = true
          if (race === 'epoch') {
            db.prepare('UPDATE account_data SET sync_epoch = 2 WHERE user_id = ?').run(id)
          } else {
            const { revision, payload } = actual.read(id)
            actual.write(id, {
              revision, payload: { ...payload, eventRecords: [...payload.eventRecords, event('concurrent')] },
            })
          }
        }
        return actual.applyDiff(id, body)
      },
    }))
    await new Promise(setImmediate)
    const observed = sync.getSyncConflictState()
    await assert.rejects(sync.resolveIsolatedConflict(observed, observed.localData), /版本已变化/)
    await new Promise(setImmediate)
    assert.ok(raced)
    assert.ok(requests.some(({ body, error }) => body?.baseEpoch === 1 && error?.code === 40901))
    assert.equal(service.read(accountId).payload.eventRecords.find(({ id }) => id === 'blocked').note, 'cloud')
    assert.equal(sync.getSyncConflictState().localData.eventRecords.find(({ id }) => id === 'blocked').note, 'local')
    assert.ok(sync.readCachedAccountForBoot(accountId).isolatedConflicts)
  })
}

test('A3.1 different event fields merge after a stale snapshot write without another conflict', { timeout: 3000 }, async (t) => {
  const trace = traceFor(t)
  client(t, trace)
  const { service } = accountService(t)
  const record = event('e', { note: 'before' })
  service.write(accountId, { revision: 0, payload: { ...emptyData(), eventRecords: [record] } })
  const { payload, revision } = service.read(accountId)
  service.write(accountId, { revision, payload: { ...payload, eventRecords: [event('e', { note: 'remote' })] } })
  const requests = useServiceTransport(t, service, trace)
  sync.startAccount(accountId, revision, payload)
  sync.saveAccountData({ ...payload, eventRecords: [{ ...record, title: 'local' }] })
  t.mock.timers.tick(250)
  await new Promise(setImmediate)
  assert.deepEqual(requests.map(({ method }) => method), ['PATCH', 'GET', 'PATCH'])
  assert.deepEqual(service.read(accountId).payload.eventRecords, [event('e', { title: 'local', note: 'remote' })])
  assert.equal(sync.getAccountSyncSnapshot().status, 'saved')
  assert.equal(sync.getSyncConflictState(), null)
})
