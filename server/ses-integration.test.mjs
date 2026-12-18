import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { openDatabase } from './db.mjs'
import { createAuthService } from './auth-service.mjs'
import { MockMailProvider } from './mail-provider.mjs'

const secret = 'test-only-secret-at-least-thirty-two-characters'

test('incremental mail migration preserves legacy account and code rows', () => {
  const directory = mkdtempSync(join(tmpdir(), 'karma-ses-migrate-'))
  const path = join(directory, 'db.sqlite')
  const legacy = new DatabaseSync(path)
  try {
    legacy.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, parent_user_id TEXT, enabled INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
      CREATE TABLE registration_codes (email TEXT PRIMARY KEY, purpose TEXT NOT NULL, requester_id TEXT, code_hash TEXT NOT NULL, requested_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0);`)
    legacy.prepare('INSERT INTO users (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)').run('existing', 'existing@example.com', 'legacy-hash', '2026-01-01')
    legacy.prepare('INSERT INTO registration_codes (email, purpose, code_hash, requested_at, expires_at) VALUES (?, ?, ?, ?, ?)').run('new@example.com', 'register', 'legacy-code-hash', 1, 2)
  } finally {
    legacy.close()
  }
  const migrated = openDatabase(path)
  try {
    assert.equal(migrated.prepare('SELECT username FROM users WHERE id = ?').get('existing').username, 'existing@example.com')
    assert.equal(migrated.prepare('SELECT code_hash FROM registration_codes WHERE email = ?').get('new@example.com').code_hash, 'legacy-code-hash')
    assert.equal(migrated.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'mail_attempts'").get().name, 'mail_attempts')
  } finally {
    migrated.close()
    rmSync(directory, { recursive: true, force: true })
  }
})
function service(db, send) {
  return createAuthService(db, {
    secureCookie: false,
    codeSecret: secret,
    mailProvider: new MockMailProvider(send),
  })
}

test('accepted send, failure, unknown result and restart preserve correct active code', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'karma-ses-'))
  const path = join(directory, 'db.sqlite')
  let db = openDatabase(path)
  let code
  try {
    let auth = service(db, async (_, value) => {
      code = value
      return { messageId: 'accepted-1' }
    })
    const first = await auth.requestCode(
      'a@example.com',
      'register',
      null,
      '127.0.0.1',
    )
    assert.ok(first.nextAllowedAt > Date.now())
    const old = code
    assert.match(old, /^\d{6}$/)
    db.prepare('UPDATE mail_attempts SET requested_at = 0').run()
    db.prepare('UPDATE registration_codes SET requested_at = 0').run()
    auth = service(db, async () => {
      throw Object.assign(new Error('rejected'), { category: 'template' })
    })
    await assert.rejects(
      auth.requestCode('a@example.com', 'register', null, '127.0.0.1'),
      { code: 50300 },
    )
    assert.ok(await auth.verifyCode('a@example.com', 'register', null, old))
    db.prepare('UPDATE mail_attempts SET requested_at = 0').run()
    db.prepare('UPDATE registration_codes SET requested_at = 0').run()
    auth = service(db, async () => {
      throw Object.assign(new Error('timeout'), {
        unknown: true,
        category: 'timeout',
      })
    })
    await assert.rejects(
      auth.requestCode('a@example.com', 'register', null, '127.0.0.1'),
      { code: 50300 },
    )
    await assert.rejects(
      auth.requestCode('a@example.com', 'register', null, '127.0.0.1'),
      { code: 42900 },
    )
    db.close()
    db = openDatabase(path)
    auth = service(db, async () => ({ messageId: 'unused' }))
    assert.ok(await auth.verifyCode('a@example.com', 'register', null, old))
    await assert.rejects(
      auth.verifyCode('b@example.com', 'register', null, old),
      { code: 40001 },
    )
    await assert.rejects(auth.verifyCode('a@example.com', 'child', null, old), {
      code: 40001,
    })
  } finally {
    db.close()
    rmSync(directory, { recursive: true, force: true })
  }
})

test('concurrent reservation and persistent email and IP limits', async () => {
  const db = openDatabase(':memory:')
  let resolveSend
  let sends = 0
  const auth = service(db, async () => {
    sends++
    return await new Promise((resolve) => {
      resolveSend = resolve
    })
  })
  try {
    const first = auth.requestCode(
      'first@example.com',
      'register',
      null,
      '127.0.0.1',
    )
    await assert.rejects(
      auth.requestCode('first@example.com', 'register', null, '127.0.0.1'),
      { code: 42900 },
    )
    resolveSend({ messageId: 'one' })
    await first
    assert.equal(sends, 1)
    db.prepare('UPDATE mail_attempts SET requested_at = 0').run()
    db.prepare('UPDATE registration_codes SET requested_at = 0').run()
    const fast = service(db, async () => ({ messageId: 'ok' }))
    for (let i = 0; i < 5; i++) {
      await fast.requestCode('hour0@example.com', 'register', null, '127.0.0.1')
      db.prepare(
        'UPDATE mail_attempts SET requested_at = ? WHERE email = ?',
      ).run(Date.now() - (i + 1) * 61_000, 'hour0@example.com')
      db.prepare(
        'UPDATE registration_codes SET requested_at = 0 WHERE email = ?',
      ).run('hour0@example.com')
    }
    await assert.rejects(
      fast.requestCode('hour0@example.com', 'register', null, '127.0.0.1'),
      { code: 42900 },
    )
    for (let i = 0; i < 25; i++)
      await fast.requestCode(
        `ip${i}@example.com`,
        'register',
        null,
        '127.0.0.1',
      )
    await assert.rejects(
      fast.requestCode('ip-limit@example.com', 'register', null, '127.0.0.1'),
      { code: 42900 },
    )
  } finally {
    db.close()
  }
})
