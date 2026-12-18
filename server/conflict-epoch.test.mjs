import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createDataService } from './data-service.mjs'
import { createUser, openDatabase } from './db.mjs'

test('conflict PATCH checks the advertised epoch and revision before writing', (t) => {
  const db = openDatabase(':memory:')
  t.after(() => db.close())
  const userId = 'conflict-epoch'
  createUser(db, { id: userId, username: 'epoch', passwordHash: 'test-only' })
  const commits = []
  const service = createDataService(db, {
    onDataCommitted: (_userId, { revision }) => commits.push(revision),
  })
  const snapshot = service.read(userId)
  assert.equal(snapshot.supportsConflictEpoch, true)
  const patch = { collections: {}, fields: { transactionBaseKarma: 2 } }
  const requested = { baseRevision: snapshot.revision, baseEpoch: snapshot.syncEpoch, patch }
  for (const invalid of [null, '1', 0, -1, 1.5]) {
    assert.throws(
      () => service.applyDiff(userId, { ...requested, baseEpoch: invalid }),
      { status: 400, code: 40000 },
    )
  }

  const nextEpoch = snapshot.syncEpoch + 1
  db.prepare('UPDATE account_data SET sync_epoch = ? WHERE user_id = ?').run(nextEpoch, userId)
  assert.throws(
    () => service.applyDiff(userId, requested),
    {
      status: 409,
      code: 40901,
      data: { reason: 'epoch-changed', revision: snapshot.revision, syncEpoch: nextEpoch },
    },
  )
  assert.throws(
    () => service.applyDiff(userId, { ...requested, baseEpoch: nextEpoch, baseRevision: 1 }),
    { status: 409, code: 40901, data: { revision: snapshot.revision } },
  )
  assert.equal(service.read(userId).revision, snapshot.revision)
  assert.deepEqual(service.read(userId).payload, snapshot.payload)
  assert.deepEqual(commits, [])

  const accepted = service.applyDiff(userId, { ...requested, baseEpoch: nextEpoch })
  assert.equal(accepted.revision, 1)
  assert.equal(service.read(userId).payload.transactionBaseKarma, 2)
  const legacyNoOp = service.applyDiff(userId, { baseRevision: 1, patch })
  assert.equal(legacyNoOp.revision, 1)
  assert.deepEqual(commits, [1])
})
