import { randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { computeDataDigests, computeDataPatch } from './data-diff.mjs'

export function generateAccountFingerprint() {
  return `acc_${randomBytes(8).toString('hex')}`
}

const MAX_REVISION_DIFF_HISTORY = 200

export const DATA_SCHEMA_VERSION = 1
const THEME_IDS = new Set([
  'classic-green',
  'mist-blue',
  'apricot-tea',
  'celadon-vine',
  'sunset-pine',
])

export function emptyData() {
  return {
    schemaVersion: DATA_SCHEMA_VERSION,
    habitPlans: [],
    independentHabits: [],
    activePlanId: '',
    weeklyReflections: {},
    checkIns: [],
    timedActivities: [],
    transactions: [],
    eventRecords: [],
    karmaEntries: [],
    tags: [],
    customSubcategories: {},
    customCategories: [],
    shortcutRules: {},
    categoryAllocationDefaults: {},
    wishes: [],
    visions: [],
    floristryUnlocks: [],
    bouquet: {
      flowerIds: ['flower-daisy', 'flower-daisy', 'flower-daisy'],
      ribbonId: 'ribbon-cotton',
      paperId: 'paper-kraft',
      wrapId: 'wrap-simple',
    },
  }
}

export function normalizeData(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const version = Object.hasOwn(value, 'schemaVersion')
    ? value.schemaVersion
    : 0
  if (version !== 0 && version !== DATA_SCHEMA_VERSION) return null
  for (const key of [
    'habitPlans',
    'checkIns',
    'transactions',
    'eventRecords',
    'karmaEntries',
    'tags',
  ]) {
    if (!Array.isArray(value[key])) return null
  }
  if (
    value.timedActivities !== undefined &&
    !Array.isArray(value.timedActivities)
  )
    return null
  if (
    value.independentHabits !== undefined &&
    !Array.isArray(value.independentHabits)
  )
    return null
  if (value.wishes !== undefined && !Array.isArray(value.wishes)) return null
  if (value.visions !== undefined && !Array.isArray(value.visions)) return null
  if (
    value.floristryUnlocks !== undefined &&
    !Array.isArray(value.floristryUnlocks)
  )
    return null
  if (value.weeklyReflections !== undefined &&
    (!value.weeklyReflections || typeof value.weeklyReflections !== 'object' ||
      Array.isArray(value.weeklyReflections) ||
      Object.values(value.weeklyReflections).some((entry) => typeof entry !== 'string')))
    return null
  return {
    schemaVersion: DATA_SCHEMA_VERSION,
    ...(THEME_IDS.has(value.themeId) ? { themeId: value.themeId } : {}),
    habitPlans: value.habitPlans.map((plan) => ({
      ...plan,
      schedule: plan.schedule ?? { period: 'week', interval: 1 },
    })),
    independentHabits: value.independentHabits ?? [],
    activePlanId: value.activePlanId ?? value.habitPlans[0]?.id ?? '',
    checkIns: value.checkIns,
    timedActivities: value.timedActivities ?? [],
    transactions: value.transactions,
    eventRecords: value.eventRecords,
    karmaEntries: value.karmaEntries,
    tags: value.tags,
    customSubcategories: value.customSubcategories ?? {},
    customCategories: value.customCategories ?? [],
    ...(Array.isArray(value.expenseCategories)
      ? { expenseCategories: value.expenseCategories }
      : {}),
    ...(Array.isArray(value.tagGroups)
      ? { tagGroups: value.tagGroups }
      : {}),
    shortcutRules: value.shortcutRules ?? {},
    categoryAllocationDefaults: value.categoryAllocationDefaults ?? {},
    wishes: value.wishes ?? [],
    visions: value.visions ?? [],
    floristryUnlocks: value.floristryUnlocks ?? [],
    weeklyReflections: value.weeklyReflections ?? {},
    transactionBaseKarma:
      typeof value.transactionBaseKarma === 'number' &&
      Number.isInteger(value.transactionBaseKarma) &&
      value.transactionBaseKarma >= 0 &&
      value.transactionBaseKarma <= 100
        ? value.transactionBaseKarma
        : 0,
    bouquet: value.bouquet ?? {
      flowerIds: ['flower-daisy', 'flower-daisy', 'flower-daisy'],
      ribbonId: 'ribbon-cotton',
      paperId: 'paper-kraft',
      wrapId: 'wrap-simple',
    },
  }
}

export function openDatabase(filePath) {
  const path = filePath === ':memory:' ? filePath : resolve(filePath)
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path, { timeout: 5000 })
  db.exec('PRAGMA foreign_keys = ON')
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      parent_user_id TEXT REFERENCES users(id),
      enabled INTEGER NOT NULL DEFAULT 1,
      account_fingerprint TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS account_data (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      revision INTEGER NOT NULL DEFAULT 0,
      sync_epoch INTEGER NOT NULL DEFAULT 1,
      payload TEXT NOT NULL CHECK (json_valid(payload)),
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS registration_codes (
      email TEXT PRIMARY KEY,
      purpose TEXT NOT NULL,
      requester_id TEXT,
      code_hash TEXT NOT NULL,
      requested_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS mail_attempts (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      purpose TEXT NOT NULL,
      requester_id TEXT,
      client_ip TEXT NOT NULL,
      requested_at INTEGER NOT NULL,
      status TEXT NOT NULL,
      message_id TEXT,
      error_category TEXT,
      error_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS mail_attempts_email_time ON mail_attempts(email, requested_at);
    CREATE INDEX IF NOT EXISTS mail_attempts_ip_time ON mail_attempts(client_ip, requested_at);
    CREATE INDEX IF NOT EXISTS mail_attempts_requester_time ON mail_attempts(requester_id, requested_at);
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      endpoint TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subscription TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS push_deliveries (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      timer_id TEXT NOT NULL,
      deadline TEXT NOT NULL,
      endpoint TEXT NOT NULL,
      PRIMARY KEY (user_id, timer_id, deadline, endpoint)
    );
    CREATE TABLE IF NOT EXISTS account_data_revisions (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      revision INTEGER NOT NULL,
      diff_json TEXT NOT NULL,
      digest TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, revision)
    );
    CREATE TABLE IF NOT EXISTS device_pair_codes (
      code_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      device_name TEXT NOT NULL,
      scopes_json TEXT NOT NULL,
      timezone TEXT NOT NULL DEFAULT 'Asia/Shanghai',
      expires_at INTEGER NOT NULL,
      consumed_at INTEGER,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS device_pair_codes_user_exp ON device_pair_codes(user_id, expires_at);
    CREATE TABLE IF NOT EXISTS device_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      scopes_json TEXT NOT NULL,
      timezone TEXT NOT NULL DEFAULT 'Asia/Shanghai',
      hardware_id TEXT,
      firmware_version TEXT,
      last_used_at TEXT,
      expires_at INTEGER,
      revoked_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS device_tokens_user_id ON device_tokens(user_id);
    CREATE TABLE IF NOT EXISTS device_mutations (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      device_id TEXT NOT NULL REFERENCES device_tokens(id) ON DELETE CASCADE,
      client_mutation_id TEXT NOT NULL,
      mutation_type TEXT NOT NULL,
      request_hash TEXT NOT NULL,
      result_json TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, client_mutation_id)
    );
    CREATE INDEX IF NOT EXISTS device_mutations_expires ON device_mutations(expires_at);
    CREATE TABLE IF NOT EXISTS action_executions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      actor_type TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      source TEXT NOT NULL,
      action_id TEXT NOT NULL,
      action_version INTEGER NOT NULL,
      idempotency_key TEXT NOT NULL,
      request_hash TEXT NOT NULL,
      status TEXT NOT NULL,
      revision INTEGER NOT NULL,
      result_json TEXT NOT NULL,
      undoable INTEGER NOT NULL DEFAULT 0,
      undo_payload_json TEXT,
      undone_at TEXT,
      undone_by_execution_id TEXT,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      UNIQUE (user_id, idempotency_key)
    );
    CREATE INDEX IF NOT EXISTS action_executions_user_created
      ON action_executions(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS action_executions_expires
      ON action_executions(expires_at);
    CREATE TABLE IF NOT EXISTS timer_tombstones (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      timer_id TEXT NOT NULL,
      deleted_at TEXT NOT NULL,
      deleted_revision INTEGER NOT NULL,
      reason TEXT NOT NULL DEFAULT 'delete',
      expires_at INTEGER,
      PRIMARY KEY (user_id, timer_id)
    );
    CREATE INDEX IF NOT EXISTS timer_tombstones_expires
      ON timer_tombstones(expires_at)
      WHERE expires_at IS NOT NULL;
  `)
  // Legacy DB migration: add & backfill users.account_fingerprint once per account
  const userCols = db.prepare('PRAGMA table_info(users)').all()
  if (!userCols.some((col) => col.name === 'account_fingerprint')) {
    db.exec('ALTER TABLE users ADD COLUMN account_fingerprint TEXT')
  }
  const missingFpRows = db
    .prepare(
      "SELECT id FROM users WHERE account_fingerprint IS NULL OR account_fingerprint = ''",
    )
    .all()
  if (missingFpRows.length > 0) {
    const updateFp = db.prepare(
      'UPDATE users SET account_fingerprint = ? WHERE id = ?',
    )
    for (const row of missingFpRows) {
      updateFp.run(generateAccountFingerprint(), row.id)
    }
  }
  db.exec(
    'CREATE UNIQUE INDEX IF NOT EXISTS users_account_fingerprint ON users(account_fingerprint)',
  )
  // Legacy DB migration: add account_data.sync_epoch (incremented on admin backup restore)
  const accountDataCols = db.prepare('PRAGMA table_info(account_data)').all()
  if (!accountDataCols.some((col) => col.name === 'sync_epoch')) {
    db.exec(
      'ALTER TABLE account_data ADD COLUMN sync_epoch INTEGER NOT NULL DEFAULT 1',
    )
  }
  return db
}

export function createUser(
  db,
  {
    id,
    username,
    passwordHash,
    parentUserId = null,
    requireEmpty = false,
    verification,
  },
) {
  const now = new Date().toISOString()
  db.exec('BEGIN')
  try {
    if (
      requireEmpty &&
      db.prepare('SELECT COUNT(*) AS count FROM users').get().count
    ) {
      throw new Error('主账号已创建')
    }
    if (verification) {
      const code = db
        .prepare(
          'SELECT code_hash FROM registration_codes WHERE email = ? AND purpose = ? AND requester_id IS ? AND expires_at > ? AND attempts <= 5',
        )
        .get(username, verification.purpose, parentUserId, Date.now())
      if (code?.code_hash !== verification.hash) {
        throw Object.assign(new Error('验证码已失效，请重新获取'), {
          status: 400,
        })
      }
    }
    db.prepare(
      'INSERT INTO users (id, username, password_hash, parent_user_id, account_fingerprint, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(id, username, passwordHash, parentUserId, generateAccountFingerprint(), now)
    db.prepare(
      'INSERT INTO account_data (user_id, payload, updated_at) VALUES (?, ?, ?)',
    ).run(id, JSON.stringify(emptyData()), now)
    if (verification) {
      db.prepare('DELETE FROM registration_codes WHERE email = ?').run(username)
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function getData(db, userId) {
  const row = db
    .prepare(
      'SELECT revision, sync_epoch, payload FROM account_data WHERE user_id = ?',
    )
    .get(userId)
  return row
    ? {
        revision: row.revision,
        syncEpoch: Number(row.sync_epoch ?? 1),
        data: JSON.parse(row.payload),
      }
    : null
}

export function updateData(db, userId, expectedRevision, data) {
  const previousRow = db
    .prepare(
      'SELECT revision, payload FROM account_data WHERE user_id = ? AND revision = ?',
    )
    .get(userId, expectedRevision)
  if (!previousRow) return null

  const now = new Date().toISOString()
  const result = db
    .prepare(
      `UPDATE account_data SET payload = ?, revision = revision + 1, updated_at = ?
     WHERE user_id = ? AND revision = ? RETURNING revision`,
    )
    .get(JSON.stringify(data), now, userId, expectedRevision)
  const nextRevision = result?.revision ?? null
  if (nextRevision !== null) {
    try {
      const prevData = normalizeData(JSON.parse(previousRow.payload)) ?? emptyData()
      const nextData = normalizeData(data) ?? data
      const diff = computeDataPatch(prevData, nextData)
      const digests = computeDataDigests(nextData)
      db.prepare(
        `INSERT OR REPLACE INTO account_data_revisions (user_id, revision, diff_json, digest, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      ).run(userId, nextRevision, JSON.stringify(diff), digests.overall, now)
      if (nextRevision > MAX_REVISION_DIFF_HISTORY) {
        db.prepare(
          'DELETE FROM account_data_revisions WHERE user_id = ? AND revision <= ?',
        ).run(userId, nextRevision - MAX_REVISION_DIFF_HISTORY)
      }
    } catch {
      // Diff log is advisory; full snapshot in account_data remains authoritative
    }
  }
  return nextRevision
}

export function getRevisionDiffs(db, userId, sinceRevision, targetRevision) {
  if (
    !Number.isSafeInteger(sinceRevision) ||
    !Number.isSafeInteger(targetRevision) ||
    sinceRevision < 0 ||
    targetRevision <= sinceRevision
  ) {
    return null
  }
  const rows = db
    .prepare(
      `SELECT revision, diff_json, digest FROM account_data_revisions
       WHERE user_id = ? AND revision > ? AND revision <= ?
       ORDER BY revision ASC`,
    )
    .all(userId, sinceRevision, targetRevision)
  const expectedCount = targetRevision - sinceRevision
  if (rows.length !== expectedCount) return null
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].revision !== sinceRevision + i + 1) return null
  }
  return rows.map((row) => ({
    revision: row.revision,
    diff: JSON.parse(row.diff_json),
    digest: row.digest,
  }))
}

const paidShopAssets = new Map([
  ['flower-rose', ['粉玫瑰', 10]],
  ['flower-tulip', ['黄郁金香', 12]],
  ['ribbon-linen', ['亚麻丝带', 5]],
  ['ribbon-satin', ['缎面丝带', 8]],
  ['paper-white', ['雾白纸', 5]],
  ['paper-pink', ['浅粉珠光纸', 8]],
  ['wrap-spiral', ['螺旋包', 6]],
  ['wrap-layered', ['层叠包', 9]],
])

export function shopFactsUnchanged(before, after) {
  const entries = (data) => data.karmaEntries.filter((item) => item.source?.type === 'shop')
    .map((item) => [item.source.recordId, item]).sort(([left], [right]) => String(left).localeCompare(String(right)))
  if (JSON.stringify(entries(before)) !== JSON.stringify(entries(after))) return false
  const unlocks = (data) => [...data.floristryUnlocks].sort((left, right) => left.assetId.localeCompare(right.assetId))
  if (JSON.stringify(unlocks(before)) !== JSON.stringify(unlocks(after))) return false
  const current = new Map(after.wishes.map((wish) => [wish.id, wish]))
  if (after.wishes.some((wish) => wish.redeemedAt && !before.wishes.some((old) => old.id === wish.id && old.redeemedAt))) return false
  if (after.wishes.some((wish) => wish.fulfilledAt && !before.wishes.some((old) => old.id === wish.id && old.fulfilledAt === wish.fulfilledAt))) return false
  return before.wishes.every((wish) => !wish.redeemedAt || JSON.stringify(current.get(wish.id)) === JSON.stringify(wish))
}

export function applyShopAction(db, userId, expectedRevision, type, id) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const snapshot = getData(db, userId)
    if (!snapshot || snapshot.revision !== expectedRevision) {
      db.exec('COMMIT')
      return { error: 'revision', revision: snapshot?.revision }
    }
    const data = normalizeData(snapshot.data)
    const wish = type === 'wish' ? data.wishes.find((item) => item.id === id) : null
    const asset = type === 'asset' ? paidShopAssets.get(id) : null
    const cost = type === 'wish' ? wish?.cost : asset?.[1]
    const recordId = `${type}:${id}`
    if (!Number.isSafeInteger(cost) || cost <= 0 ||
      (type === 'wish' && (!wish || wish.redeemedAt)) ||
      (type === 'asset' && (!asset || data.floristryUnlocks.some((item) => item.assetId === id))) ||
      data.karmaEntries.some((item) => item.source?.type === 'shop' && item.source.recordId === recordId)) {
      db.exec('COMMIT')
      return { error: 'invalid' }
    }
    const balance = data.checkIns.reduce((sum, item) => sum + item.karmaPoints, 0) +
      data.karmaEntries.reduce((sum, item) => sum + item.points, 0)
    if (!Number.isFinite(balance) || balance < cost) {
      db.exec('COMMIT')
      return { error: 'balance' }
    }
    const now = new Date().toISOString()
    const name = type === 'wish' ? wish.name : asset[0]
    if (type === 'wish') data.wishes = data.wishes.map((item) => item.id === id ? { ...item, redeemedAt: now } : item)
    else data.floristryUnlocks = [{ assetId: id, cost, unlockedAt: now }, ...data.floristryUnlocks]
    data.karmaEntries = [{
      id: `shop-${type}-${id}`, points: -cost,
      source: { type: 'shop', recordId, label: name },
      detail: type === 'wish' ? `兑换愿望：${name}` : `解锁插花素材：${name}`,
      occurredAt: now,
    }, ...data.karmaEntries]
    const revision = updateData(db, userId, expectedRevision, data)
    db.exec('COMMIT')
    return { revision, payload: data }
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function fulfillWish(db, userId, expectedRevision, id) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const snapshot = getData(db, userId)
    if (!snapshot || snapshot.revision !== expectedRevision) {
      db.exec('COMMIT')
      return { error: 'revision', revision: snapshot?.revision }
    }
    const data = normalizeData(snapshot.data)
    const wish = data.wishes.find((item) => item.id === id)
    if (!wish?.redeemedAt || wish.fulfilledAt) {
      db.exec('COMMIT')
      return { error: 'invalid' }
    }
    const now = new Date().toISOString()
    data.wishes = data.wishes.map((item) => item.id === id ? { ...item, fulfilledAt: now } : item)
    const revision = updateData(db, userId, expectedRevision, data)
    db.exec('COMMIT')
    return { revision, payload: data }
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function countUsers(db) {
  return db.prepare('SELECT COUNT(*) AS count FROM users').get().count
}

export function userExists(db, username) {
  return Boolean(
    db.prepare('SELECT id FROM users WHERE username = ?').get(username),
  )
}

export function loginUser(db, username) {
  return db
    .prepare('SELECT * FROM users WHERE username = ? AND enabled = 1')
    .get(username)
}

export function sessionUser(db, hash, now) {
  return (
    db
      .prepare(
        `SELECT users.id, users.username, users.parent_user_id, users.enabled
    FROM sessions JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ? AND users.enabled = 1`,
      )
      .get(hash, now) ?? null
  )
}

export function addSession(db, hash, userId, expiresAt) {
  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)',
  ).run(hash, userId, expiresAt)
}

export function deleteSession(db, hash) {
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hash)
}

export function deleteUserSessions(db, userId) {
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId)
}

export function registrationCode(db, email) {
  return db
    .prepare(
      'SELECT requested_at, code_hash FROM registration_codes WHERE email = ?',
    )
    .get(email)
}

export function reserveMailAttempt(
  db,
  { id, email, purpose, requesterId, clientIp, now },
) {
  db.exec('BEGIN IMMEDIATE')
  try {
    cleanMailAttempts(db, now)
    const active = "status IN ('pending', 'accepted', 'unknown')"
    const recent = db
      .prepare(
        `SELECT requested_at, status FROM mail_attempts WHERE email = ? AND ${active} ORDER BY requested_at DESC LIMIT 1`,
      )
      .get(email)
    const legacy = registrationCode(db, email)
    let nextAllowedAt =
      Math.max(recent?.requested_at ?? 0, legacy?.requested_at ?? 0) + 60_000
    const count = (column, value, since) =>
      db
        .prepare(
          `SELECT COUNT(*) AS count FROM mail_attempts WHERE ${column} = ? AND requested_at > ?`,
        )
        .get(value, since).count
    const quotaUntil = (column, value, since, maximum, window) => {
      if (count(column, value, since) < maximum) return 0
      const oldest = db
        .prepare(
          `SELECT requested_at FROM mail_attempts WHERE ${column} = ? AND requested_at > ? ORDER BY requested_at DESC LIMIT 1 OFFSET ?`,
        )
        .get(value, since, maximum - 1)
      return oldest.requested_at + window
    }
    nextAllowedAt = Math.max(
      nextAllowedAt,
      quotaUntil('email', email, now - 3_600_000, 5, 3_600_000),
      quotaUntil('email', email, now - 86_400_000, 10, 86_400_000),
      quotaUntil('client_ip', clientIp, now - 3_600_000, 30, 3_600_000),
      quotaUntil('client_ip', clientIp, now - 86_400_000, 100, 86_400_000),
      requesterId
        ? quotaUntil(
            'requester_id',
            requesterId,
            now - 3_600_000,
            10,
            3_600_000,
          )
        : 0,
    )
    const limited = nextAllowedAt > now
    if (limited) {
      db.exec('COMMIT')
      return {
        allowed: false,
        nextAllowedAt: Math.max(nextAllowedAt, now + 60_000),
      }
    }
    db.prepare(
      'INSERT INTO mail_attempts (id,email,purpose,requester_id,client_ip,requested_at,status) VALUES (?,?,?,?,?,?,?)',
    ).run(id, email, purpose, requesterId, clientIp, now, 'pending')
    db.exec('COMMIT')
    return { allowed: true, nextAllowedAt: now + 60_000 }
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function finishMailAttempt(
  db,
  {
    id,
    email,
    purpose,
    requesterId,
    codeHash,
    now,
    expiresAt,
    status,
    messageId = null,
    errorCategory = null,
  },
) {
  db.exec('BEGIN IMMEDIATE')
  try {
    if (status === 'accepted')
      saveRegistrationCode(db, {
        email,
        purpose,
        requesterId,
        codeHash,
        now,
        expiresAt,
      })
    db.prepare(
      'UPDATE mail_attempts SET status = ?, message_id = ?, error_category = ?, error_at = ? WHERE id = ?',
    ).run(
      status,
      messageId,
      errorCategory,
      status === 'accepted' ? null : Date.now(),
      id,
    )
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function cleanMailAttempts(db, now) {
  db.prepare('DELETE FROM mail_attempts WHERE requested_at < ?').run(
    now - 30 * 86_400_000,
  )
}

export function saveRegistrationCode(
  db,
  { email, purpose, requesterId, codeHash, now, expiresAt },
) {
  db.prepare(
    `INSERT INTO registration_codes
    (email, purpose, requester_id, code_hash, requested_at, expires_at, attempts)
    VALUES (?, ?, ?, ?, ?, ?, 0)
    ON CONFLICT(email) DO UPDATE SET purpose=excluded.purpose,
      requester_id=excluded.requester_id, code_hash=excluded.code_hash,
      requested_at=excluded.requested_at, expires_at=excluded.expires_at, attempts=0`,
  ).run(email, purpose, requesterId, codeHash, now, expiresAt)
}

export function claimRegistrationCode(db, email, purpose, requesterId, now) {
  return db
    .prepare(
      `UPDATE registration_codes SET attempts = attempts + 1
    WHERE email = ? AND purpose = ? AND requester_id IS ?
      AND expires_at > ? AND attempts < 5
    RETURNING code_hash`,
    )
    .get(email, purpose, requesterId, now)
}

export function childAccount(db, id, ownerId) {
  return db
    .prepare('SELECT id FROM users WHERE id = ? AND parent_user_id = ?')
    .get(id, ownerId)
}

export function listChildAccounts(db, ownerId) {
  return db
    .prepare(
      'SELECT id, username, enabled FROM users WHERE parent_user_id = ? ORDER BY created_at',
    )
    .all(ownerId)
}

export function setChildEnabled(db, id, enabled) {
  db.prepare('UPDATE users SET enabled = ? WHERE id = ?').run(
    enabled ? 1 : 0,
    id,
  )
}

export function setChildPassword(db, id, passwordHash) {
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
    passwordHash,
    id,
  )
}

export function resetUserPassword(db, { userId, email, passwordHash, verification }) {
  db.exec('BEGIN')
  try {
    if (verification) {
      const code = db
        .prepare(
          'SELECT code_hash FROM registration_codes WHERE email = ? AND purpose = ? AND requester_id IS NULL AND expires_at > ? AND attempts <= 5',
        )
        .get(email, verification.purpose, Date.now())
      if (code?.code_hash !== verification.hash) {
        throw Object.assign(new Error('验证码已失效，请重新获取'), {
          status: 400,
        })
      }
    }
    const result = db
      .prepare('UPDATE users SET password_hash = ? WHERE id = ? AND enabled = 1')
      .run(passwordHash, userId)
    if (!result.changes) {
      throw Object.assign(new Error('账号不存在或已禁用'), {
        status: 404,
      })
    }
    if (verification) {
      db.prepare('DELETE FROM registration_codes WHERE email = ?').run(email)
    }
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId)
    db.prepare(
      'UPDATE device_tokens SET revoked_at = COALESCE(revoked_at, ?) WHERE user_id = ?',
    ).run(new Date().toISOString(), userId)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function primaryOwnerId(db) {
  return (
    db
      .prepare(
        'SELECT id FROM users WHERE parent_user_id IS NULL ORDER BY created_at ASC, rowid ASC LIMIT 1',
      )
      .get()?.id ?? null
  )
}

export function getOrCreateAccountFingerprint(db, userId) {
  const row = db
    .prepare('SELECT account_fingerprint FROM users WHERE id = ?')
    .get(userId)
  if (!row) return null
  if (row.account_fingerprint) return row.account_fingerprint
  const fp = generateAccountFingerprint()
  db.prepare(
    "UPDATE users SET account_fingerprint = ? WHERE id = ? AND (account_fingerprint IS NULL OR account_fingerprint = '')",
  ).run(fp, userId)
  return (
    db
      .prepare('SELECT account_fingerprint FROM users WHERE id = ?')
      .get(userId)?.account_fingerprint ?? fp
  )
}

export function withImmediateTransaction(db, fn) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (error) {
    try {
      db.exec('ROLLBACK')
    } catch {
      // ignore rollback error when already rolled back
    }
    throw error
  }
}

export function createDevicePairCode(
  db,
  { codeHash, userId, deviceName, scopes, timezone, expiresAt, nowMs },
) {
  const nowIso = new Date(nowMs).toISOString()
  return withImmediateTransaction(db, () => {
    db.prepare(
      'DELETE FROM device_pair_codes WHERE expires_at <= ? OR consumed_at IS NOT NULL',
    ).run(nowMs)
    const active = db
      .prepare(
        'SELECT code_hash FROM device_pair_codes WHERE user_id = ? AND expires_at > ? AND consumed_at IS NULL ORDER BY created_at ASC',
      )
      .all(userId, nowMs)
    if (active.length >= 3) {
      const toDrop = active.slice(0, active.length - 2)
      for (const row of toDrop) {
        db.prepare('DELETE FROM device_pair_codes WHERE code_hash = ?').run(
          row.code_hash,
        )
      }
    }
    db.prepare(
      `INSERT INTO device_pair_codes
        (code_hash, user_id, device_name, scopes_json, timezone, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      codeHash,
      userId,
      deviceName,
      JSON.stringify(scopes),
      timezone,
      expiresAt,
      nowIso,
    )
    return { expiresAt, createdAt: nowIso }
  })
}

export function claimDevicePairCode(
  db,
  {
    codeHash,
    deviceId,
    tokenHash,
    deviceNameOverride = null,
    hardwareId = null,
    firmwareVersion = null,
    nowMs,
    tokenExpiresAt,
  },
) {
  const nowIso = new Date(nowMs).toISOString()
  return withImmediateTransaction(db, () => {
    const consumed = db
      .prepare(
        `UPDATE device_pair_codes
         SET consumed_at = ?
         WHERE code_hash = ? AND consumed_at IS NULL AND expires_at > ?
         RETURNING user_id, device_name, scopes_json, timezone`,
      )
      .get(nowMs, codeHash, nowMs)
    if (!consumed) return null
    const finalName = deviceNameOverride || consumed.device_name
    db.prepare(
      `INSERT INTO device_tokens
        (id, user_id, name, token_hash, scopes_json, timezone, hardware_id, firmware_version, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      deviceId,
      consumed.user_id,
      finalName,
      tokenHash,
      consumed.scopes_json,
      consumed.timezone,
      hardwareId,
      firmwareVersion,
      tokenExpiresAt,
      nowIso,
    )
    return {
      deviceId,
      userId: consumed.user_id,
      deviceName: finalName,
      scopes: JSON.parse(consumed.scopes_json),
      timezone: consumed.timezone,
      pairedAt: nowIso,
      expiresAt: new Date(tokenExpiresAt).toISOString(),
    }
  })
}

export function findActiveDeviceByTokenHash(db, tokenHash, nowMs) {
  const row = db
    .prepare(
      `SELECT d.id, d.user_id, d.name, d.scopes_json, d.timezone, d.hardware_id, d.firmware_version, d.last_used_at, d.expires_at, d.created_at
       FROM device_tokens d
       JOIN users u ON u.id = d.user_id
       WHERE d.token_hash = ?
         AND d.revoked_at IS NULL
         AND (d.expires_at IS NULL OR d.expires_at > ?)
         AND u.enabled = 1`,
    )
    .get(tokenHash, nowMs)
  if (!row) return null
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    scopes: JSON.parse(row.scopes_json),
    timezone: row.timezone || 'Asia/Shanghai',
    hardwareId: row.hardware_id ?? null,
    firmwareVersion: row.firmware_version ?? null,
    lastUsedAt: row.last_used_at ?? null,
    expiresAt: row.expires_at ? new Date(row.expires_at).toISOString() : null,
    createdAt: row.created_at,
  }
}

export function touchDeviceLastUsed(db, deviceId, nowIso) {
  db.prepare('UPDATE device_tokens SET last_used_at = ? WHERE id = ?').run(
    nowIso,
    deviceId,
  )
}

export function listUserDevices(db, userId) {
  return db
    .prepare(
      `SELECT id, name, scopes_json, timezone, hardware_id, firmware_version, last_used_at, expires_at, revoked_at, created_at
       FROM device_tokens
       WHERE user_id = ?
       ORDER BY created_at DESC`,
    )
    .all(userId)
    .map((row) => ({
      deviceId: row.id,
      deviceName: row.name,
      scopes: JSON.parse(row.scopes_json),
      timezone: row.timezone || 'Asia/Shanghai',
      hardwareId: row.hardware_id ?? null,
      firmwareVersion: row.firmware_version ?? null,
      lastUsedAt: row.last_used_at ?? null,
      expiresAt: row.expires_at ? new Date(row.expires_at).toISOString() : null,
      revokedAt: row.revoked_at ?? null,
      createdAt: row.created_at,
    }))
}

export function revokeUserDevice(db, userId, deviceId, nowIso) {
  const row = db
    .prepare(
      `UPDATE device_tokens
       SET revoked_at = COALESCE(revoked_at, ?)
       WHERE id = ? AND user_id = ?
       RETURNING id, revoked_at`,
    )
    .get(nowIso, deviceId, userId)
  return row ? { deviceId: row.id, revokedAt: row.revoked_at } : null
}

export function purgeExpiredDeviceMutations(db, nowMs) {
  db.prepare('DELETE FROM device_mutations WHERE expires_at <= ?').run(nowMs)
}

export function getDeviceMutation(db, userId, clientMutationId, nowMs) {
  const row = db
    .prepare(
      `SELECT mutation_type, request_hash, result_json, created_at, expires_at
       FROM device_mutations
       WHERE user_id = ? AND client_mutation_id = ? AND expires_at > ?`,
    )
    .get(userId, clientMutationId, nowMs)
  if (!row) return null
  return {
    mutationType: row.mutation_type,
    requestHash: row.request_hash,
    result: JSON.parse(row.result_json),
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  }
}

export function saveDeviceMutation(
  db,
  {
    userId,
    deviceId,
    clientMutationId,
    mutationType,
    requestHash,
    result,
    nowMs,
    expiresAt,
  },
) {
  db.prepare(
    `INSERT INTO device_mutations
      (user_id, device_id, client_mutation_id, mutation_type, request_hash, result_json, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    userId,
    deviceId,
    clientMutationId,
    mutationType,
    requestHash,
    JSON.stringify(result),
    nowMs,
    expiresAt,
  )
}

export function purgeExpiredActionExecutions(db, nowMs) {
  db.prepare('DELETE FROM action_executions WHERE expires_at <= ?').run(nowMs)
}

function hydrateActionExecutionRow(row) {
  if (!row) return null
  return {
    id: row.id,
    userId: row.user_id,
    actorType: row.actor_type,
    actorId: row.actor_id,
    source: row.source,
    actionId: row.action_id,
    actionVersion: row.action_version,
    idempotencyKey: row.idempotency_key,
    requestHash: row.request_hash,
    status: row.status,
    revision: row.revision,
    response: JSON.parse(row.result_json),
    undoable: Boolean(row.undoable),
    undoPayload: row.undo_payload_json ? JSON.parse(row.undo_payload_json) : null,
    undoneAt: row.undone_at ?? null,
    undoneByExecutionId: row.undone_by_execution_id ?? null,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  }
}

export function getActionExecutionById(db, userId, executionId, nowMs) {
  const row = db
    .prepare(
      `SELECT * FROM action_executions
       WHERE id = ? AND user_id = ? AND expires_at > ?`,
    )
    .get(executionId, userId, nowMs)
  return hydrateActionExecutionRow(row)
}

export function getActionExecutionByIdempotencyKey(
  db,
  userId,
  idempotencyKey,
  nowMs,
) {
  const row = db
    .prepare(
      `SELECT * FROM action_executions
       WHERE user_id = ? AND idempotency_key = ? AND expires_at > ?`,
    )
    .get(userId, idempotencyKey, nowMs)
  return hydrateActionExecutionRow(row)
}

export function saveActionExecution(
  db,
  {
    id,
    userId,
    actorType,
    actorId,
    source,
    actionId,
    actionVersion,
    idempotencyKey,
    requestHash,
    status = 'applied',
    revision,
    response,
    undoable = false,
    undoPayload = null,
    nowMs,
    expiresAt,
  },
) {
  db.prepare(
    `INSERT INTO action_executions
      (id, user_id, actor_type, actor_id, source, action_id, action_version,
       idempotency_key, request_hash, status, revision, result_json,
       undoable, undo_payload_json, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    userId,
    actorType,
    actorId,
    source,
    actionId,
    actionVersion,
    idempotencyKey,
    requestHash,
    status,
    revision,
    JSON.stringify(response),
    undoable ? 1 : 0,
    undoPayload ? JSON.stringify(undoPayload) : null,
    nowMs,
    expiresAt,
  )
}

export function markActionExecutionUndone(
  db,
  userId,
  executionId,
  undoneAt,
  undoneByExecutionId,
) {
  const result = db
    .prepare(
      `UPDATE action_executions
       SET status = 'undone', undone_at = ?, undone_by_execution_id = ?
       WHERE id = ? AND user_id = ? AND undone_at IS NULL`,
    )
    .run(undoneAt, undoneByExecutionId, executionId, userId)
  return result.changes > 0
}

export const DEFAULT_TIMER_TOMBSTONE_RETENTION_DAYS = 90
const MS_PER_DAY = 24 * 60 * 60 * 1000

/**
 * Resolve tombstone retention window in ms.
 * - Default: 90 days (configurable via KARMA_TIMER_TOMBSTONE_RETENTION_DAYS).
 * - Value 0: retain indefinitely (returns null -> expires_at IS NULL).
 */
export function resolveTimerTombstoneRetentionMs(
  rawDays = process.env.KARMA_TIMER_TOMBSTONE_RETENTION_DAYS,
) {
  if (rawDays === undefined || rawDays === null || rawDays === '') {
    return DEFAULT_TIMER_TOMBSTONE_RETENTION_DAYS * MS_PER_DAY
  }
  const parsed = Number(rawDays)
  if (!Number.isFinite(parsed) || parsed < 0) {
    return DEFAULT_TIMER_TOMBSTONE_RETENTION_DAYS * MS_PER_DAY
  }
  if (parsed === 0) return null
  return Math.floor(parsed * MS_PER_DAY)
}

export function purgeExpiredTimerTombstones(db, nowMs = Date.now()) {
  const res = db
    .prepare(
      'DELETE FROM timer_tombstones WHERE expires_at IS NOT NULL AND expires_at <= ?',
    )
    .run(nowMs)
  return res.changes
}

export function listActiveTimerTombstoneIds(db, userId, nowMs = Date.now()) {
  const rows = db
    .prepare(
      `SELECT timer_id FROM timer_tombstones
       WHERE user_id = ? AND (expires_at IS NULL OR expires_at > ?)`,
    )
    .all(userId, nowMs)
  return new Set(rows.map((row) => row.timer_id))
}

export function hasActiveTimerTombstone(db, userId, timerId, nowMs = Date.now()) {
  if (typeof timerId !== 'string' || !timerId) return false
  const row = db
    .prepare(
      `SELECT 1 AS hit FROM timer_tombstones
       WHERE user_id = ? AND timer_id = ? AND (expires_at IS NULL OR expires_at > ?)`,
    )
    .get(userId, timerId, nowMs)
  return Boolean(row?.hit)
}

export function recordTimerTombstones(
  db,
  userId,
  timerIds,
  {
    deletedAt = new Date().toISOString(),
    deletedRevision = 0,
    reason = 'delete',
    nowMs = Date.now(),
    retentionMs = resolveTimerTombstoneRetentionMs(),
  } = {},
) {
  const list = Array.isArray(timerIds)
    ? [...new Set(timerIds.filter((id) => typeof id === 'string' && id.length > 0))]
    : []
  if (list.length === 0) return 0
  purgeExpiredTimerTombstones(db, nowMs)
  const expiresAt = retentionMs === null ? null : nowMs + retentionMs
  const stmt = db.prepare(
    `INSERT INTO timer_tombstones (user_id, timer_id, deleted_at, deleted_revision, reason, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, timer_id) DO UPDATE SET
       deleted_at = excluded.deleted_at,
       deleted_revision = excluded.deleted_revision,
       reason = excluded.reason,
       expires_at = excluded.expires_at`,
  )
  for (const timerId of list) {
    stmt.run(userId, timerId, deletedAt, deletedRevision, reason, expiresAt)
  }
  return list.length
}

export function clearAllTimerTombstones(db) {
  db.prepare('DELETE FROM timer_tombstones').run()
}
