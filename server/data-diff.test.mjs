import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createAppServer } from './index.mjs'
import { emptyData, normalizeData } from './db.mjs'
import {
  applyDataPatch,
  computeDataDigests,
  computeDataPatch,
} from './data-diff.mjs'

async function createAuthedTestApp() {
  const root = mkdtempSync(join(tmpdir(), 'karma-diff-test-'))
  const codes = new Map()
  const app = await createAppServer({
    dbPath: join(root, 'data', 'karma-loop.sqlite'),
    backupDir: join(root, 'backups'),
    backupIntervalMs: 0,
    logVerificationCode: (email, code) => codes.set(email, code),
  })
  const base = await app.listen({ host: '127.0.0.1', port: 0 })

  const email = 'sync-tester@example.com'
  const password = 'SyncPassword123!'
  await fetch(`${base}/api/register/code`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email }),
  })
  const regRes = await fetch(`${base}/api/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, code: codes.get(email) }),
  })
  assert.equal(regRes.status, 201)
  const { data: user } = await regRes.json()
  const cookie = regRes.headers.get('set-cookie').split(';')[0]
  return { root, app, base, cookie, accountId: user.id }
}

test('AC-SYNC-01..04: bootstrap paging, page reconstruction, diff GET/PATCH, digest fallback, and shop guard', async () => {
  const { root, app, base, cookie, accountId } = await createAuthedTestApp()
  try {
    // Seed 65 transactions + 65 checkIns (+2 each = 130 karma) + 1 wish
    const seed = normalizeData(emptyData())
    assert.equal(seed.transactionBaseKarma, 0)
    for (let i = 0; i < 65; i++) {
      seed.transactions.push({
        id: `tx-${String(i).padStart(3, '0')}`,
        amount: i + 1,
        category: '餐饮',
        occurredAt: `2026-12-08T00:${String(i % 60).padStart(2, '0')}:00.000Z`,
        tags: [],
      })
      seed.checkIns.push({
        id: `ci-${String(i).padStart(3, '0')}`,
        habitId: 'h-1',
        date: '2026-12-08',
        karmaPoints: 2,
      })
    }
    seed.wishes.push({
      id: 'wish-1',
      name: '一杯咖啡',
      cost: 10,
      createdAt: '2026-12-08T00:00:00.000Z',
    })

    const putRes = await fetch(`${base}/api/data`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ revision: 0, payload: seed }),
    })
    assert.equal(putRes.status, 200)
    const rev1 = (await putRes.json()).data.revision
    assert.equal(rev1, 1)

    // AC-SYNC-01: bootstrap?limit=20 returns 20 items per paged collection, exact karmaBalance=130
    const bootRes = await fetch(`${base}/api/data/bootstrap?limit=20`, {
      headers: { cookie },
    })
    assert.equal(bootRes.status, 200)
    const boot = (await bootRes.json()).data
    assert.equal(boot.revision, 1)
    assert.equal(boot.payload.transactions.length, 20)
    assert.equal(boot.payload.checkIns.length, 20)
    assert.equal(boot.summary.karmaBalance, 130)
    assert.equal(boot.paging.hasMore, true)
    assert.equal(boot.paging.collections.transactions.total, 65)

    // Reconstruct remaining pages via /api/data/page?collection=all
    const collectedTx = [...boot.payload.transactions]
    let offset = boot.paging.limit
    while (true) {
      const pRes = await fetch(
        `${base}/api/data/page?collection=all&offset=${offset}&limit=25`,
        { headers: { cookie } },
      )
      assert.equal(pRes.status, 200)
      const pData = (await pRes.json()).data
      assert.equal(pData.revision, boot.revision)
      assert.equal(pData.syncEpoch, boot.syncEpoch)
      assert.ok(accountId)
      assert.equal(pData.accountId, accountId)
      collectedTx.push(...pData.collections.transactions.items)
      if (!pData.hasMore) break
      offset = pData.nextOffset
    }
    assert.equal(collectedTx.length, 65)
    assert.equal(new Set(collectedTx.map((t) => t.id)).size, 65)

    // AC-SYNC-02: up-to-date diff check returns tiny payload
    const seedDigest = computeDataDigests(seed).overall
    assert.equal(seedDigest, boot.digests.overall)
    // ETag on /api/data must include digest prefix to prevent stale 304 after DB restore at same revision
    const fullGet = await fetch(`${base}/api/data`, { headers: { cookie } })
    assert.ok(fullGet.headers.get('etag')?.includes(seedDigest.slice(0, 12)))
    const upToDateRes = await fetch(
      `${base}/api/data/diff?sinceRevision=1&digest=${seedDigest}`,
      { headers: { cookie } },
    )
    assert.equal(upToDateRes.status, 200)
    assert.equal((await upToDateRes.json()).data.status, 'up-to-date')

    // AC-SYNC-03: tampered client digest triggers full-sync-required
    const mismatchRes = await fetch(
      `${base}/api/data/diff?sinceRevision=1&digest=${'0'.repeat(32)}`,
      { headers: { cookie } },
    )
    const mismatchData = (await mismatchRes.json()).data
    assert.equal(mismatchData.status, 'full-sync-required')
    assert.equal(mismatchData.reason, 'digest-mismatch')

    // AC-SYNC-02: PATCH /api/data/diff submits 1 upsert + 1 delete cleanly
    const updated = {
      ...seed,
      transactions: [
        {
          id: 'tx-new-999',
          amount: 42,
          category: '交通',
          occurredAt: '2026-12-08T08:00:00.000Z',
          tags: [],
        },
        ...seed.transactions.filter((t) => t.id !== 'tx-000'),
      ],
    }
    const clientPatch = computeDataPatch(seed, updated)
    assert.equal(clientPatch.collections.transactions.upserts.length, 1)
    assert.deepEqual(clientPatch.collections.transactions.deletes, ['tx-000'])

    const patchRes = await fetch(`${base}/api/data/diff`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({
        baseRevision: 1,
        patch: clientPatch,
        clientDigest: computeDataDigests(updated).overall,
      }),
    })
    assert.equal(patchRes.status, 200)
    const patchBody = (await patchRes.json()).data
    assert.equal(patchBody.revision, 2)

    // Another device at revision 1 fetches GET /api/data/diff and reconstructs exact digest
    const deltaRes = await fetch(
      `${base}/api/data/diff?sinceRevision=1&digest=${seedDigest}`,
      { headers: { cookie } },
    )
    assert.equal(deltaRes.status, 200)
    const delta = (await deltaRes.json()).data
    assert.equal(delta.status, 'diff')
    assert.equal(delta.revision, 2)
    const reconstructed = applyDataPatch(seed, delta.patch)
    assert.equal(computeDataDigests(reconstructed).overall, delta.digests.overall)
    assert.equal(reconstructed.transactions.some((t) => t.id === 'tx-new-999'), true)
    assert.equal(reconstructed.transactions.some((t) => t.id === 'tx-000'), false)

    // AC-SYNC-04: PATCH /api/data/diff cannot forge shop redemptions
    const forgePatch = {
      collections: {
        wishes: {
          upserts: [
            {
              id: 'wish-1',
              name: '一杯咖啡',
              cost: 10,
              createdAt: '2026-12-08T00:00:00.000Z',
              redeemedAt: '2026-12-08T08:10:00.000Z',
            },
          ],
          deletes: [],
        },
      },
      fields: {},
    }
    const forgeRes = await fetch(`${base}/api/data/diff`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ baseRevision: 2, patch: forgePatch }),
    })
    assert.equal(forgeRes.status, 409)
  } finally {
    await app.close()
    rmSync(root, { recursive: true, force: true })
  }
})

test('GET /api/data/page filters by from/to date range and supports multi-page slicing', async () => {
  const { sliceCollectionPage } = await import('./data-diff.mjs')
  const data = {
    checkIns: [
      { id: 'c-nov', occurredAt: '2026-11-28T08:00:00.000Z', karmaPoints: 5 },
      { id: 'c-w1', occurredAt: '2026-12-02T08:00:00.000Z', karmaPoints: 5 },
      { id: 'c-w2', occurredAt: '2026-12-04T08:00:00.000Z', karmaPoints: 5 },
    ],
    transactions: Array.from({ length: 7 }, (_, i) => ({
      id: `tx-w-${i}`,
      occurredAt: `2026-12-0${(i % 5) + 1}T10:00:00.000Z`,
      amount: 10 + i,
    })).concat([
      { id: 'tx-old', occurredAt: '2026-11-15T10:00:00.000Z', amount: 99 },
    ]),
    eventRecords: [],
    karmaEntries: [],
    timedActivities: [],
  }

  const page1 = sliceCollectionPage(data, {
    collection: 'all',
    offset: 0,
    limit: 3,
    from: '2026-12-01T00:00:00.000Z',
    to: '2026-12-07T23:59:59.999Z',
  })
  assert.equal(page1.collections.transactions.total, 7)
  assert.equal(page1.collections.transactions.items.length, 3)
  assert.equal(page1.collections.checkIns.total, 2)
  assert.equal(page1.hasMore, true)
  assert.equal(page1.nextOffset, 3)

  const page2 = sliceCollectionPage(data, {
    collection: 'all',
    offset: 3,
    limit: 3,
    from: '2026-12-01T00:00:00.000Z',
    to: '2026-12-07T23:59:59.999Z',
  })
  assert.equal(page2.collections.transactions.items.length, 3)
  assert.equal(page2.hasMore, true)

  const page3 = sliceCollectionPage(data, {
    collection: 'all',
    offset: 6,
    limit: 3,
    from: '2026-12-01T00:00:00.000Z',
    to: '2026-12-07T23:59:59.999Z',
  })
  assert.equal(page3.collections.transactions.items.length, 1)
  assert.equal(page3.hasMore, false)
})
