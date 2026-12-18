import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  deployManagerBundle,
  rollbackManagerBundle,
} from './deploy-manager.mjs'

test('deployManagerBundle stages app + hot-reload release, skips unchanged, and supports rollback', () => {
  const root = mkdtempSync(join(tmpdir(), 'karma-deploy-mgr-'))
  try {
    const r1 = deployManagerBundle({ targetDir: root })
    assert.equal(r1.skipped, false)
    assert.ok(existsSync(join(root, 'app', 'src', 'manager-supervisor.mjs')))
    assert.ok(existsSync(join(root, 'app', 'public', 'index.html')))
    assert.ok(
      existsSync(join(root, 'runtime', 'releases', r1.releaseId, 'src', 'server.mjs')),
    )

    // Identical content should be skipped unless forced
    const rSkip = deployManagerBundle({ targetDir: root })
    assert.equal(rSkip.skipped, true)
    assert.equal(rSkip.releaseId, r1.releaseId)

    // Forced second deploy creates a new releaseId and allows rollback
    const r2 = deployManagerBundle({ targetDir: root, force: true })
    assert.equal(r2.skipped, false)
    assert.notEqual(r2.releaseId, r1.releaseId)

    const rolled = rollbackManagerBundle({ targetDir: root })
    assert.equal(rolled.releaseId, r1.releaseId)
    const pointer = JSON.parse(
      readFileSync(join(root, 'runtime', 'current.json'), 'utf8'),
    )
    assert.equal(pointer.releaseId, r1.releaseId)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
