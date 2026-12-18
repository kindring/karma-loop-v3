import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createAppServer } from '../server/index.mjs'
import {
  parseGradleVersion,
  publishApkToServer,
  resolveLatestArchivedApk,
  resolvePublishTargetUrl,
  updateGradleVersion,
} from './release-apk.mjs'

test('AC-REL-04: parseGradleVersion and updateGradleVersion bump Android versionCode/versionName cleanly', () => {
  const sample = `
android {
    defaultConfig {
        applicationId "com.karmaloop.app"
        versionCode 1
        versionName "1.0.0"
    }
}`
  const parsed = parseGradleVersion(sample)
  assert.deepEqual(parsed, { versionCode: 1, versionName: '1.0.0' })

  const updated = updateGradleVersion(sample, {
    versionCode: 2,
    versionName: '1.1.0',
  })
  assert.deepEqual(parseGradleVersion(updated), {
    versionCode: 2,
    versionName: '1.1.0',
  })
})

test('AC-REL-04: publishApkToServer uploads APK and verifies returned SHA-256 against server', async () => {
  const root = mkdtempSync(join(tmpdir(), 'karma-cli-release-'))
  const releaseApiToken = 'cli-release-token-0123456789abcdef0123456789'
  const app = await createAppServer({
    dbPath: join(root, 'data', 'karma-loop.sqlite'),
    backupDir: join(root, 'backups'),
    releasesDir: join(root, 'releases'),
    backupIntervalMs: 0,
    releaseApiToken,
  })
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done))
  const base = `http://127.0.0.1:${app.server.address().port}`

  try {
    const apkFile = join(root, 'test.apk')
    writeFileSync(
      apkFile,
      Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('cli-apk-body')]),
    )
    const published = await publishApkToServer({
      url: base,
      token: releaseApiToken,
      apkPath: apkFile,
      versionName: '1.0.0',
      versionCode: 1,
      channel: 'stable',
      notes: 'CLI 自动发布测试',
    })
    assert.equal(published.versionName, '1.0.0')
    assert.equal(published.releaseNotes, 'CLI 自动发布测试')
    assert.equal(published.isLatest, true)
  } finally {
    await app.close()
    rmSync(root, { recursive: true, force: true })
  }
})

test('AC-REL-04: resolveLatestArchivedApk and resolvePublishTargetUrl power pnpm app:push', () => {
  const root = mkdtempSync(join(tmpdir(), 'karma-push-resolve-'))
  try {
    const apk1 = join(root, 'karma-loop-v1.0.0-c1-release.apk')
    writeFileSync(apk1, Buffer.from([0x50, 0x4b, 0x03, 0x04, 1]))
    writeFileSync(
      `${apk1}.meta.json`,
      JSON.stringify({
        versionName: '1.0.0',
        versionCode: 1,
        channel: 'stable',
        releaseNotes: '首版正式签名',
      }),
    )

    const picked = resolveLatestArchivedApk(root)
    assert.equal(picked.apkPath, apk1)
    assert.equal(picked.versionName, '1.0.0')
    assert.equal(picked.versionCode, 1)
    assert.equal(picked.releaseNotes, '首版正式签名')

    assert.equal(
      resolvePublishTargetUrl({ target: 'prod', env: {} }),
      'https://karma.kindring.cn',
    )
    assert.equal(
      resolvePublishTargetUrl({ target: 'staging', env: {} }),
      'http://192.168.2.5:4273',
    )
    assert.equal(
      resolvePublishTargetUrl({ url: 'https://custom.example.com/', env: {} }),
      'https://custom.example.com',
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
