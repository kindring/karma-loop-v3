import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyPersistentData, type PersistentData } from '../storage'
import {
  AtomicFileAccountRepository,
  ENVELOPE_VERSION,
  IncompatibleSnapshotError,
  namespaceDirSlugFor,
  namespaceKeyFor,
  type AtomicFileDriver,
} from './accountRepository'
import { applyLocalShopAction } from './localShop'

function createMemoryDriver(options?: { failRename?: boolean }): AtomicFileDriver & {
  files: Map<string, string>
} {
  const files = new Map<string, string>()
  return {
    files,
    async readText(path) {
      return files.has(path) ? (files.get(path) ?? null) : null
    },
    async writeText(path, content) {
      files.set(path, content)
    },
    async rename(fromPath, toPath) {
      if (options?.failRename) throw new Error('Simulated rename unsupported')
      const content = files.get(fromPath)
      if (content === undefined) throw new Error('ENOENT')
      files.set(toPath, content)
      files.delete(fromPath)
    },
    async deleteFile(path) {
      files.delete(path)
    },
  }
}

function dataWithEvent(title: string): PersistentData {
  return {
    ...emptyPersistentData(),
    eventRecords: [
      {
        id: `evt-${title}`,
        title,
        occurredAt: '2026-12-07T08:00:00.000Z',
        tagIds: [],
      },
    ],
  }
}

test('APP-1B-003: atomic save increments localVersion, maintains backup, and reloads cleanly', async () => {
  const driver = createMemoryDriver()
  const repo = new AtomicFileAccountRepository(driver)
  const ns = { serverOrigin: null, accountId: 'default' }

  const firstLoad = await repo.load(ns)
  assert.equal(firstLoad.status, 'missing')

  const v1 = await repo.save(ns, { data: dataWithEvent('散步'), pendingSync: true })
  assert.equal(v1.localVersion, 1)
  assert.equal(v1.pendingSync, true)
  assert.equal(v1.namespaceKey, 'local::default')

  const v2 = await repo.save(ns, {
    data: dataWithEvent('阅读'),
    syncedRevision: 3,
    pendingSync: false,
    syncBase: dataWithEvent('散步'),
  })
  assert.equal(v2.localVersion, 2)
  assert.equal(v2.syncedRevision, 3)
  assert.equal(v2.pendingSync, false)
  assert.equal(v2.syncBase?.eventRecords[0]?.title, '散步')

  // Fresh repository instance (simulates app restart / APK update)
  const repoAfterRestart = new AtomicFileAccountRepository(driver)
  const reloaded = await repoAfterRestart.load(ns)
  assert.equal(reloaded.status, 'ok')
  if (reloaded.status === 'ok') {
    assert.equal(reloaded.recoveredFromBackup, false)
    assert.equal(reloaded.envelope.localVersion, 2)
    assert.equal(reloaded.envelope.data.eventRecords[0]?.title, '阅读')
    assert.equal(reloaded.envelope.syncBase?.eventRecords[0]?.title, '散步')
  }
})

test('A3.2 native repository persists unresolved evidence separately from its safe snapshot', async () => {
  const driver = createMemoryDriver()
  const repo = new AtomicFileAccountRepository(driver)
  const ns = { serverOrigin: 'https://example.test', accountId: 'account' }
  const safe = dataWithEvent('远端')
  const record = safe.eventRecords[0]!
  const isolatedConflicts = {
    accountId: ns.accountId, epoch: 3, revision: 8, detectedAt: record.occurredAt,
    records: [{
      kind: 'event' as const, id: record.id,
      ancestor: { record: { ...record, title: '原稿' }, karma: [] },
      local: { record: { ...record, title: '本机' }, karma: [] },
      firstRemote: { record, karma: [] },
    }],
  }
  await repo.save(ns, { data: safe, syncedRevision: 8, syncEpoch: 3, isolatedConflicts })
  const fresh = new AtomicFileAccountRepository(driver)
  const restored = await fresh.load(ns)
  assert.equal(restored.status, 'ok')
  if (restored.status !== 'ok') return
  assert.equal(restored.envelope.syncEpoch, 3)
  assert.deepEqual(restored.envelope.isolatedConflicts, isolatedConflicts)
  assert.deepEqual(restored.envelope.data.eventRecords, [record])
  await fresh.save(ns, { data: safe, isolatedConflicts: null })
  const cleared = await new AtomicFileAccountRepository(driver).load(ns)
  assert.equal(cleared.status, 'ok')
  if (cleared.status === 'ok') assert.equal(cleared.envelope.isolatedConflicts ?? null, null)
})

test('APP-1B-003: corrupted primary snapshot recovers automatically from .bak and self-heals', async () => {
  const driver = createMemoryDriver()
  const repo = new AtomicFileAccountRepository(driver)
  const ns = { serverOrigin: null, accountId: 'default' }

  await repo.save(ns, { data: dataWithEvent('第一条') })
  await repo.save(ns, { data: dataWithEvent('第二条') })

  const primaryPath = `karma-loop/accounts/${namespaceDirSlugFor(ns)}/snapshot.json`
  // Simulate truncated crash write on primary file
  driver.files.set(primaryPath, '{"envelopeVersion":1,"broken":')

  const repo2 = new AtomicFileAccountRepository(driver)
  const recovered = await repo2.load(ns)
  assert.equal(recovered.status, 'ok')
  if (recovered.status === 'ok') {
    assert.equal(recovered.recoveredFromBackup, true)
    assert.equal(recovered.envelope.localVersion, 1)
    assert.equal(recovered.envelope.data.eventRecords[0]?.title, '第一条')
  }

  // Subsequent load reads the self-healed primary without needing backup again
  const repo3 = new AtomicFileAccountRepository(driver)
  const afterHeal = await repo3.load(ns)
  assert.equal(afterHeal.status, 'ok')
  if (afterHeal.status === 'ok') {
    assert.equal(afterHeal.recoveredFromBackup, false)
    assert.equal(afterHeal.envelope.localVersion, 1)
  }
})

test('APP-1B-004: newer unsupported schema or envelope version is preserved without overwrite', async () => {
  const driver = createMemoryDriver()
  const ns = { serverOrigin: null, accountId: 'default' }
  const primaryPath = `karma-loop/accounts/${namespaceDirSlugFor(ns)}/snapshot.json`
  const futureSnapshot = JSON.stringify({
    envelopeVersion: ENVELOPE_VERSION + 1,
    namespaceKey: namespaceKeyFor(ns),
    serverOrigin: null,
    accountId: 'default',
    dataSchemaVersion: 99,
    localVersion: 10,
    syncedRevision: 0,
    pendingSync: false,
    updatedAt: '2027-01-01T00:00:00.000Z',
    data: emptyPersistentData(),
    syncBase: null,
  })
  driver.files.set(primaryPath, futureSnapshot)

  const repo = new AtomicFileAccountRepository(driver)
  const loaded = await repo.load(ns)
  assert.equal(loaded.status, 'incompatible')

  await assert.rejects(
    () => repo.save(ns, { data: dataWithEvent('不得覆盖') }),
    IncompatibleSnapshotError,
  )
  assert.equal(driver.files.get(primaryPath), futureSnapshot)
})

test('APP-1B-003: serverOrigin and accountId namespaces are strictly isolated', async () => {
  const driver = createMemoryDriver({ failRename: true })
  const repo = new AtomicFileAccountRepository(driver)
  const localNs = { serverOrigin: null, accountId: 'u1' }
  const serverANs = { serverOrigin: 'https://a.example.com/', accountId: 'u1' }
  const serverBNs = { serverOrigin: 'https://b.example.com', accountId: 'u1' }

  assert.notEqual(namespaceDirSlugFor(localNs), namespaceDirSlugFor(serverANs))
  assert.notEqual(namespaceDirSlugFor(serverANs), namespaceDirSlugFor(serverBNs))

  await repo.save(localNs, { data: dataWithEvent('本机数据') })
  await repo.save(serverANs, { data: dataWithEvent('服务器A数据') })
  await repo.save(serverBNs, { data: dataWithEvent('服务器B数据') })

  const a = await repo.load(serverANs)
  const b = await repo.load(serverBNs)
  const l = await repo.load(localNs)
  assert.equal(a.status === 'ok' && a.envelope.data.eventRecords[0]?.title, '服务器A数据')
  assert.equal(b.status === 'ok' && b.envelope.data.eventRecords[0]?.title, '服务器B数据')
  assert.equal(l.status === 'ok' && l.envelope.data.eventRecords[0]?.title, '本机数据')
})

test('APP-1B-003: concurrent rapid saves execute serially with monotonic localVersion', async () => {
  const driver = createMemoryDriver()
  const repo = new AtomicFileAccountRepository(driver)
  const ns = { serverOrigin: null, accountId: 'default' }

  const results = await Promise.all([
    repo.save(ns, { data: dataWithEvent('1') }),
    repo.save(ns, { data: dataWithEvent('2') }),
    repo.save(ns, { data: dataWithEvent('3') }),
    repo.save(ns, { data: dataWithEvent('4') }),
  ])

  assert.deepEqual(
    results.map((item) => item.localVersion),
    [1, 2, 3, 4],
  )
  const loaded = await repo.load(ns)
  assert.equal(loaded.status === 'ok' && loaded.envelope.data.eventRecords[0]?.title, '4')
})

test('APP-1B-001: applyLocalShopAction enforces balance, idempotency, redeem, fulfill, and asset unlock', () => {
  const base: PersistentData = {
    ...emptyPersistentData(),
    checkIns: [
      {
        id: 'ci-1',
        habitId: 'h-1',
        karmaPoints: 35,
        occurredAt: '2026-12-07T08:00:00.000Z',
        tagIds: [],
      },
    ],
    wishes: [
      {
        id: 'w-1',
        name: '一杯手冲',
        cost: 20,
        createdAt: '2026-12-07T07:00:00.000Z',
      },
      {
        id: 'w-2',
        name: '大餐',
        cost: 50,
        createdAt: '2026-12-07T07:00:00.000Z',
      },
    ],
  }

  // Insufficient balance rejected
  assert.throws(() => applyLocalShopAction(base, 'wish', 'w-2'), /Karma 不足/)

  // Redeem wish deducts Karma and records shop ledger entry
  const afterRedeem = applyLocalShopAction(base, 'wish', 'w-1', '2026-12-07T09:00:00.000Z')
  assert.equal(afterRedeem.wishes?.[0]?.redeemedAt, '2026-12-07T09:00:00.000Z')
  assert.equal(afterRedeem.karmaEntries[0]?.points, -20)
  assert.equal(afterRedeem.karmaEntries[0]?.source.recordId, 'wish:w-1')

  // Duplicate redeem rejected
  assert.throws(() => applyLocalShopAction(afterRedeem, 'wish', 'w-1'), /已兑换/)

  // Fulfill redeemed wish succeeds once
  const afterFulfill = applyLocalShopAction(afterRedeem, 'fulfill', 'w-1', '2026-12-07T10:00:00.000Z')
  assert.equal(afterFulfill.wishes?.[0]?.fulfilledAt, '2026-12-07T10:00:00.000Z')
  assert.throws(() => applyLocalShopAction(afterFulfill, 'fulfill', 'w-1'), /已兑现/)

  // Unlock paid floristry asset (remaining balance 15 >= 10 for flower-rose)
  const afterUnlock = applyLocalShopAction(afterFulfill, 'asset', 'flower-rose', '2026-12-07T11:00:00.000Z')
  assert.equal(afterUnlock.floristryUnlocks?.[0]?.assetId, 'flower-rose')
  assert.equal(afterUnlock.karmaEntries[0]?.points, -10)
  assert.throws(() => applyLocalShopAction(afterUnlock, 'asset', 'flower-rose'), /已解锁|已兑换/)
})
