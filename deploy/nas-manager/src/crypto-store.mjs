import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'

export function writeFileAtomic(targetPath, data, { mode } = {}) {
  mkdirSync(dirname(targetPath), { recursive: true })
  const tmpPath = `${targetPath}.tmp.${process.pid}.${randomBytes(4).toString('hex')}`
  writeFileSync(tmpPath, data)
  if (mode !== undefined) {
    try {
      chmodSync(tmpPath, mode)
    } catch {
      // ignore chmod errors on filesystems without POSIX perms (e.g. Windows)
    }
  }
  renameSync(tmpPath, targetPath)
}

export function writeJsonAtomic(targetPath, value, options = {}) {
  writeFileAtomic(targetPath, `${JSON.stringify(value, null, 2)}\n`, options)
}

export function readJsonSafe(targetPath, fallback = null) {
  if (!existsSync(targetPath)) return fallback
  try {
    return JSON.parse(readFileSync(targetPath, 'utf8'))
  } catch {
    return fallback
  }
}

export function loadOrCreateSecretKey(configDir, envSecret = '') {
  const trimmed = typeof envSecret === 'string' ? envSecret.trim() : ''
  if (trimmed.length >= 16) {
    return createHash('sha256').update(trimmed, 'utf8').digest()
  }
  const keyPath = join(configDir, '.secret.key')
  if (existsSync(keyPath)) {
    const raw = readFileSync(keyPath, 'utf8').trim()
    if (raw.length >= 32) {
      return createHash('sha256').update(raw, 'utf8').digest()
    }
  }
  const generated = randomBytes(32).toString('hex')
  writeFileAtomic(keyPath, `${generated}\n`, { mode: 0o600 })
  return createHash('sha256').update(generated, 'utf8').digest()
}

export function encryptSecret(plaintext, keyBuffer) {
  if (!plaintext) return null
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', keyBuffer, iv)
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ])
  const tag = cipher.getAuthTag()
  return {
    alg: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: encrypted.toString('base64'),
  }
}

export function decryptSecret(envelope, keyBuffer) {
  if (!envelope || typeof envelope !== 'object') return ''
  try {
    const iv = Buffer.from(envelope.iv, 'base64')
    const tag = Buffer.from(envelope.tag, 'base64')
    const data = Buffer.from(envelope.data, 'base64')
    const decipher = createDecipheriv('aes-256-gcm', keyBuffer, iv)
    decipher.setAuthTag(tag)
    const plain = Buffer.concat([decipher.update(data), decipher.final()])
    return plain.toString('utf8')
  } catch {
    return ''
  }
}

export function maskSecret(secret) {
  if (!secret) return ''
  if (secret.length <= 8) return '****'
  return `${secret.slice(0, 4)}****${secret.slice(-4)}`
}

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(password, salt, 64).toString('hex')
  return `scrypt$${salt}$${derived}`
}

export function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false
  const parts = stored.split('$')
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false
  const [, salt, hexHash] = parts
  const expected = Buffer.from(hexHash, 'hex')
  const actual = scryptSync(password, salt, expected.length)
  return (
    actual.length === expected.length && timingSafeEqual(actual, expected)
  )
}
