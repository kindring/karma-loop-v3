import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createManagerSupervisor } from './src/manager-supervisor.mjs'

const managerDir = resolve(fileURLToPath(new URL('.', import.meta.url)))

function getFreePort() {
  return new Promise((resolvePort, reject) => {
    const srv = createServer()
    srv.once('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address()
      srv.close(() => resolvePort(port))
    })
  })
}

test('Manager supervisor hot-reloads on current.json change and auto-rolls back broken release', async () => {
  const root = mkdtempSync(join(tmpdir(), 'karma-mgr-sup-'))
  const runtimeDir = join(root, 'runtime')
  const configDir = join(root, 'config')
  const logsDir = join(root, 'logs')
  const archivesDir = join(root, 'archives')
  const port = await getFreePort()

  const relGood = 'mgr-good-001'
  const relBad = 'mgr-bad-002'
  cpSync(join(managerDir, 'src'), join(runtimeDir, 'releases', relGood, 'src'), {
    recursive: true,
  })
  cpSync(
    join(managerDir, 'public'),
    join(runtimeDir, 'releases', relGood, 'public'),
    { recursive: true },
  )
  mkdirSync(join(runtimeDir, 'releases', relBad, 'src'), { recursive: true })
  writeFileSync(
    join(runtimeDir, 'releases', relBad, 'src', 'server.mjs'),
    'console.error("intentional manager boot failure"); process.exit(1);\n',
    'utf8',
  )

  const supervisor = createManagerSupervisor({
    runtimeDir,
    port,
    host: '127.0.0.1',
    pollIntervalMs: 100,
    healthTimeoutMs: 5000,
    healthPollMs: 100,
    baseEnv: {
      ...process.env,
      MANAGER_CONFIG_DIR: configDir,
      MANAGER_LOGS_DIR: logsDir,
      MANAGER_ARCHIVES_DIR: archivesDir,
      MANAGER_AUTO_BACKUP: '0',
    },
    logger: { info: () => {} },
  })

  try {
    await supervisor.start()
    const h0 = await (
      await fetch(`http://127.0.0.1:${port}/api/manager/health`)
    ).json()
    assert.equal(h0.ok, true)
    assert.equal(h0.releaseId, 'builtin')

    // Switch to good release
    writeFileSync(
      join(runtimeDir, 'current.json'),
      JSON.stringify({ releaseId: relGood, rev: 1 }),
      'utf8',
    )
    await supervisor.pollOnce()
    const h1 = await (
      await fetch(`http://127.0.0.1:${port}/api/manager/health`)
    ).json()
    assert.equal(h1.ok, true)
    assert.equal(h1.releaseId, relGood)

    // Switch to broken release -> must auto-rollback to relGood
    writeFileSync(
      join(runtimeDir, 'current.json'),
      JSON.stringify({ releaseId: relBad, rev: 2 }),
      'utf8',
    )
    await supervisor.pollOnce()
    const h2 = await (
      await fetch(`http://127.0.0.1:${port}/api/manager/health`)
    ).json()
    assert.equal(h2.ok, true)
    assert.equal(h2.releaseId, relGood)
  } finally {
    await supervisor.stop()
    rmSync(root, { recursive: true, force: true })
  }
})
