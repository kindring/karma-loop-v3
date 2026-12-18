import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  assertSafeStagingTarget,
  detectAutoUpdateMode,
  evaluateFastUpdateGuards,
  syncDistLive,
} from './deploy-staging.mjs'

test('STG-FAST-006: guards block dependency, Dockerfile, and DB schema changes', () => {
  const prev = {
    envFingerprint: {
      hash: 'env-1',
      parts: {
        packageRuntime: 'pkg-1',
        pnpmLock: 'lock-1',
        dockerfile: 'df-1',
        supervisor: 'sup-1',
      },
    },
    dbSchemaHash: 'schema-1',
  }

  const same = evaluateFastUpdateGuards({
    previousState: prev,
    currentEnv: prev.envFingerprint,
    currentSchemaHash: 'schema-1',
  })
  assert.equal(same.allowed, true)

  const depChanged = evaluateFastUpdateGuards({
    previousState: prev,
    currentEnv: {
      hash: 'env-2',
      parts: { ...prev.envFingerprint.parts, pnpmLock: 'lock-2' },
    },
    currentSchemaHash: 'schema-1',
  })
  assert.equal(depChanged.allowed, false)
  assert.match(depChanged.reasons[0], /pnpmLock/)

  const schemaChanged = evaluateFastUpdateGuards({
    previousState: prev,
    currentEnv: prev.envFingerprint,
    currentSchemaHash: 'schema-2',
  })
  assert.equal(schemaChanged.allowed, false)
  assert.match(schemaChanged.reasons[0], /Schema/)
})

test('STG-FAST-006: auto update mode distinguishes frontend, server, all, and none', () => {
  const prev = { frontendHash: 'f1', serverHash: 's1' }
  assert.equal(
    detectAutoUpdateMode({ previousState: prev, currentFrontendHash: 'f1', currentServerHash: 's1' }),
    'none',
  )
  assert.equal(
    detectAutoUpdateMode({ previousState: prev, currentFrontendHash: 'f2', currentServerHash: 's1' }),
    'frontend',
  )
  assert.equal(
    detectAutoUpdateMode({ previousState: prev, currentFrontendHash: 'f1', currentServerHash: 's2' }),
    'server',
  )
  assert.equal(
    detectAutoUpdateMode({ previousState: prev, currentFrontendHash: 'f2', currentServerHash: 's2' }),
    'all',
  )
})

test('STG-FAST-001: production directory names are rejected by staging target guard', () => {
  assert.throws(() => assertSafeStagingTarget('X:\\docker\\karma-loop'), /安全拦截/)
  assert.doesNotThrow(() => assertSafeStagingTarget('X:\\docker\\karma-loop-staging'))
})

test('STG-FAST-003 & STG-FAST-005: syncDistLive supports additive assets-only then atomic index flip with pruning', () => {
  const root = mkdtempSync(join(tmpdir(), 'karma-dist-sync-'))
  try {
    const v1 = join(root, 'v1')
    const v2 = join(root, 'v2')
    const live = join(root, 'dist-live')
    mkdirSync(join(v1, 'assets'), { recursive: true })
    mkdirSync(join(v2, 'assets'), { recursive: true })

    writeFileSync(join(v1, 'index.html'), '<html>v1</html>')
    writeFileSync(join(v1, 'assets', 'app-v1.js'), 'console.log(1)')
    writeFileSync(join(v2, 'index.html'), '<html>v2</html>')
    writeFileSync(join(v2, 'assets', 'app-v2.js'), 'console.log(2)')

    syncDistLive(v1, live, { phase: 'full' })
    assert.equal(readFileSync(join(live, 'index.html'), 'utf8'), '<html>v1</html>')
    assert.equal(existsSync(join(live, 'assets', 'app-v1.js')), true)

    // Phase 1 of joint update: add new assets while preserving v1 index.html & v1 asset
    syncDistLive(v2, live, { phase: 'assets-only' })
    assert.equal(readFileSync(join(live, 'index.html'), 'utf8'), '<html>v1</html>')
    assert.equal(existsSync(join(live, 'assets', 'app-v1.js')), true)
    assert.equal(existsSync(join(live, 'assets', 'app-v2.js')), true)

    // Phase 2 of joint update: flip index.html & prune old v1 asset
    syncDistLive(v2, live, { phase: 'full' })
    assert.equal(readFileSync(join(live, 'index.html'), 'utf8'), '<html>v2</html>')
    assert.equal(existsSync(join(live, 'assets', 'app-v1.js')), false)
    assert.equal(existsSync(join(live, 'assets', 'app-v2.js')), true)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
