import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))

function flagValue(args, name) {
  const index = args.indexOf(name)
  if (index < 0 || index + 1 >= args.length) return null
  return args[index + 1]
}

export function parseGradleVersion(gradleText) {
  const codeMatch = gradleText.match(/\bversionCode\s+(\d+)/)
  const nameMatch = gradleText.match(/\bversionName\s+"([^"]+)"/)
  if (!codeMatch || !nameMatch) {
    throw new Error('无法从 android/app/build.gradle 解析 versionCode / versionName')
  }
  return {
    versionCode: Number(codeMatch[1]),
    versionName: nameMatch[1],
  }
}

export function updateGradleVersion(gradleText, { versionCode, versionName }) {
  let next = gradleText
  if (versionCode !== undefined) {
    if (!Number.isSafeInteger(versionCode) || versionCode < 1) {
      throw new Error('versionCode 须为大于 0 的整数')
    }
    next = next.replace(/\bversionCode\s+\d+/, `versionCode ${versionCode}`)
  }
  if (versionName !== undefined) {
    const clean = String(versionName).trim()
    if (!/^[0-9A-Za-z._-]{1,40}$/.test(clean)) {
      throw new Error(`无效版本号：${clean}`)
    }
    next = next.replace(/\bversionName\s+"[^"]+"/, `versionName "${clean}"`)
  }
  return next
}

function detectJavaHome() {
  if (process.env.JAVA_HOME && existsSync(process.env.JAVA_HOME)) {
    return process.env.JAVA_HOME
  }
  const adoptiumDir = 'C:\\Program Files\\Eclipse Adoptium'
  if (existsSync(adoptiumDir)) {
    const jdks = readdirSync(adoptiumDir)
      .filter((name) => name.startsWith('jdk-21'))
      .sort()
      .reverse()
    if (jdks[0]) return join(adoptiumDir, jdks[0])
  }
  return process.env.JAVA_HOME ?? ''
}

function runCommand(cmd, args, { cwd = repoRoot, env = process.env } = {}) {
  const res = spawnSync(cmd, args, {
    cwd,
    env,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  })
  if (res.error) throw res.error
  if (res.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')} 执行失败（exit ${res.status}）`)
  }
}

function readGitShortCommit() {
  const res = spawnSync('git', ['rev-parse', '--short', 'HEAD'], {
    cwd: repoRoot,
    encoding: 'utf8',
  })
  return res.status === 0 && res.stdout.trim() ? res.stdout.trim() : 'nogit'
}

export function resolvePublishTargetUrl({
  url = '',
  target = '',
  env = process.env,
} = {}) {
  const explicit = String(url ?? '').trim()
  if (explicit) return explicit.replace(/\/+$/, '')
  const normalizedTarget = String(target ?? '').trim().toLowerCase()
  if (normalizedTarget === 'staging') {
    return String(
      env.KARMA_STAGING_RELEASE_URL || 'http://192.168.2.5:4273',
    ).replace(/\/+$/, '')
  }
  if (normalizedTarget === 'prod' || normalizedTarget === 'production') {
    return String(
      env.KARMA_PROD_RELEASE_URL || 'https://karma.kindring.cn',
    ).replace(/\/+$/, '')
  }
  const fromEnv = String(env.KARMA_RELEASE_URL ?? '').trim()
  if (fromEnv) return fromEnv.replace(/\/+$/, '')
  return 'https://karma.kindring.cn'
}

export function resolveLatestArchivedApk(
  artifactsDir = join(repoRoot, 'deploy', 'artifacts', 'apk'),
) {
  if (!existsSync(artifactsDir)) {
    throw new Error(`未找到 APK 归档目录：${artifactsDir}，请先运行 pnpm app:release 编译`)
  }
  const apks = readdirSync(artifactsDir)
    .filter((name) => name.toLowerCase().endsWith('.apk'))
    .map((name) => {
      const fullPath = join(artifactsDir, name)
      return { name, fullPath, mtimeMs: statSync(fullPath).mtimeMs }
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs)

  if (apks.length === 0) {
    throw new Error(`归档目录 ${artifactsDir} 中没有 .apk 文件，请先运行 pnpm app:release 编译`)
  }

  const picked = apks[0]
  const metaPath = `${picked.fullPath}.meta.json`
  let meta = null
  if (existsSync(metaPath)) {
    try {
      meta = JSON.parse(readFileSync(metaPath, 'utf8'))
    } catch {
      meta = null
    }
  }
  const verMatch = picked.name.match(/v(\d+\.\d+\.\d+(?:-[0-9A-Za-z._-]+)?)/i)
  const codeMatch = picked.name.match(/-c(\d+)/i)
  return {
    apkPath: picked.fullPath,
    fileName: picked.name,
    versionName: meta?.versionName ?? verMatch?.[1] ?? '',
    versionCode: Number(meta?.versionCode ?? codeMatch?.[1] ?? 0),
    channel: meta?.channel === 'beta' ? 'beta' : 'stable',
    releaseNotes: typeof meta?.releaseNotes === 'string' ? meta.releaseNotes : '',
  }
}

export async function publishApkToServer({
  url,
  token,
  apkPath,
  versionName,
  versionCode,
  channel = 'stable',
  notes = '',
  setLatest = true,
  fetchImpl = globalThis.fetch,
}) {
  const cleanUrl = String(url ?? '').trim().replace(/\/+$/, '')
  if (!cleanUrl) {
    throw new Error('发布模式需要提供 --url（或环境变量 KARMA_RELEASE_URL）')
  }
  if (!token || token.length < 32) {
    throw new Error('发布模式需要提供 >= 32 字符的 --token（或环境变量 KARMA_RELEASE_API_TOKEN）')
  }
  const apkBuffer = readFileSync(apkPath)
  const localSha = createHash('sha256').update(apkBuffer).digest('hex')

  const headers = {
    authorization: `Bearer ${token}`,
    'content-type': 'application/vnd.android.package-archive',
    'x-release-version-name': encodeURIComponent(versionName),
    'x-release-version-code': String(versionCode),
    'x-release-channel': channel,
    'x-release-set-latest': setLatest ? '1' : '0',
  }
  if (notes.trim()) {
    headers['x-release-notes-base64'] = Buffer.from(
      notes.trim(),
      'utf8',
    ).toString('base64')
  }

  const res = await fetchImpl(`${cleanUrl}/api/app-releases`, {
    method: 'POST',
    headers,
    body: apkBuffer,
  })
  const json = await res.json().catch(() => null)
  if (!res.ok || json?.code !== 0 || !json?.data?.release) {
    throw new Error(
      `上传发布 APK 失败（HTTP ${res.status}）：${json?.msg ?? '未知错误'}`,
    )
  }

  const published = json.data.release
  if (published.sha256 !== localSha) {
    throw new Error(
      `服务端返回 SHA-256 与本地不一致（本地 ${localSha}，服务端 ${published.sha256}）`,
    )
  }
  return published
}

async function main() {
  const args = process.argv.slice(2)
  if (args.includes('--help') || args.includes('-h')) {
    console.log(`Karma Loop Android APK 发版与推送工具

用法：
  # 1. 编译、正式签名、归档（可选同时 --publish 发布）
  pnpm app:release [--version 1.0.1] [--code 2 | --bump] [--type release|debug]
                   [--channel stable|beta] [--notes "更新说明"]
                   [--skip-build] [--publish --target prod|staging --url <URL> --token <TOKEN>]

  # 2. 免重新编译，推送最新（或指定）已签名 APK：
  #    - 默认推送入库到 NAS Manager（X:\docker\karma-loop-ops\manager\apks），由 Manager 图形化一键发布
  #    - 也可加 --target prod|staging 直接推送到目标服务器
  pnpm app:push [--apk <path>] [--target manager|prod|staging] [--url <URL>]
                [--token <KARMA_RELEASE_API_TOKEN>] [--notes "更新说明"] [--channel stable|beta]`)
    return
  }

  const pushOnly = args.includes('--push-only')
  if (pushOnly) {
    const explicitApk = flagValue(args, '--apk')
    let picked
    if (explicitApk) {
      const resolvedApk = resolve(explicitApk)
      if (!existsSync(resolvedApk)) {
        throw new Error(`找不到指定 APK 文件：${resolvedApk}`)
      }
      const metaPath = `${resolvedApk}.meta.json`
      let meta = null
      if (existsSync(metaPath)) {
        try {
          meta = JSON.parse(readFileSync(metaPath, 'utf8'))
        } catch {
          meta = null
        }
      }
      const baseName = resolvedApk.split(/[\\/]/).pop() ?? ''
      const verMatch = baseName.match(/v(\d+\.\d+\.\d+(?:-[0-9A-Za-z._-]+)?)/i)
      const codeMatch = baseName.match(/-c(\d+)/i)
      picked = {
        apkPath: resolvedApk,
        fileName: baseName,
        versionName: meta?.versionName ?? verMatch?.[1] ?? '',
        versionCode: Number(meta?.versionCode ?? codeMatch?.[1] ?? 0),
        channel: meta?.channel === 'beta' ? 'beta' : 'stable',
        releaseNotes: typeof meta?.releaseNotes === 'string' ? meta.releaseNotes : '',
      }
    } else {
      picked = resolveLatestArchivedApk()
    }

    const versionName = flagValue(args, '--version') ?? picked.versionName
    const versionCode = Number(flagValue(args, '--code') ?? picked.versionCode)
    const channel = flagValue(args, '--channel') ?? picked.channel ?? 'stable'
    const notes = flagValue(args, '--notes') ?? picked.releaseNotes ?? ''
    if (!versionName) {
      throw new Error('未能自动识别版本号，请通过 --version <x.y.z> 指定')
    }
    if (!Number.isSafeInteger(versionCode) || versionCode < 1) {
      throw new Error('未能自动识别 versionCode，请通过 --code <整数> 指定')
    }

    const explicitUrl = flagValue(args, '--url') ?? ''
    const targetFlag = (flagValue(args, '--target') ?? (explicitUrl ? '' : 'manager')).toLowerCase()

    if (targetFlag === 'manager') {
      const managerApksDir =
        flagValue(args, '--manager-apks-dir') ??
        process.env.KARMA_MANAGER_APKS_DIR ??
        'X:\\docker\\karma-loop-ops\\manager\\apks'
      const apkBuffer = readFileSync(picked.apkPath)
      const sha256 = createHash('sha256').update(apkBuffer).digest('hex')
      const outName = picked.fileName || `karma-loop-v${versionName}-c${versionCode}-release.apk`
      mkdirSync(managerApksDir, { recursive: true })
      const destApk = join(managerApksDir, outName)
      copyFileSync(picked.apkPath, destApk)
      const copiedSha = createHash('sha256').update(readFileSync(destApk)).digest('hex')
      if (copiedSha !== sha256) {
        throw new Error(`同步至 Manager APK 仓库 SHA-256 不一致（本地 ${sha256}，目标 ${copiedSha}）`)
      }
      writeFileSync(`${destApk}.sha256`, `${sha256}  ${outName}\n`, 'utf8')
      writeFileSync(
        `${destApk}.meta.json`,
        `${JSON.stringify(
          {
            fileName: outName,
            versionName,
            versionCode,
            buildType: outName.toLowerCase().includes('debug') ? 'debug' : 'release',
            channel,
            releaseNotes: notes,
            sizeBytes: apkBuffer.length,
            sha256,
            builtAt: new Date().toISOString(),
          },
          null,
          2,
        )}\n`,
        'utf8',
      )
      console.log(
        `[APK] 已同步入库至 NAS Manager 正式包仓库：${destApk}（SHA-256 校验通过）\n` +
          `[APK] 打开 http://192.168.2.5:4280 即可一键推送发布到 Staging 或云端生产。`,
      )
      return
    }

    const url = resolvePublishTargetUrl({
      url: explicitUrl,
      target: targetFlag,
    })
    const token =
      flagValue(args, '--token') ?? process.env.KARMA_RELEASE_API_TOKEN ?? ''

    console.log(
      `[APK] 正在推送 ${picked.apkPath} (v${versionName}, code ${versionCode}, ${channel}) -> ${url}`,
    )
    const published = await publishApkToServer({
      url,
      token,
      apkPath: picked.apkPath,
      versionName,
      versionCode,
      channel,
      notes,
      setLatest: !args.includes('--no-latest'),
    })
    console.log(
      `[APK] 推送成功并已通过 SHA-256 核验 -> id=${published.id}, download=${url}${published.downloadUrl}`,
    )
    return
  }

  const gradlePath = join(repoRoot, 'android', 'app', 'build.gradle')
  const gradleRaw = readFileSync(gradlePath, 'utf8')
  const current = parseGradleVersion(gradleRaw)

  const argVersion = flagValue(args, '--version')
  const argCode = flagValue(args, '--code')
  const shouldBump = args.includes('--bump')
  const nextVersionName = argVersion ?? current.versionName
  const nextVersionCode = argCode
    ? Number(argCode)
    : shouldBump
      ? current.versionCode + 1
      : current.versionCode

  if (
    nextVersionName !== current.versionName ||
    nextVersionCode !== current.versionCode
  ) {
    const updatedGradle = updateGradleVersion(gradleRaw, {
      versionCode: nextVersionCode,
      versionName: nextVersionName,
    })
    writeFileSync(gradlePath, updatedGradle, 'utf8')
    console.log(
      `[APK] 已更新 android/app/build.gradle -> v${nextVersionName} (versionCode ${nextVersionCode})`,
    )
  } else {
    console.log(
      `[APK] 使用当前版本号 -> v${nextVersionName} (versionCode ${nextVersionCode})`,
    )
  }

  const hasKeystore = existsSync(join(repoRoot, 'android', 'keystore.properties'))
  const buildType =
    flagValue(args, '--type') ?? (hasKeystore ? 'release' : 'debug')
  if (buildType !== 'release' && buildType !== 'debug') {
    throw new Error('--type 仅支持 release 或 debug')
  }
  if (buildType === 'release' && !hasKeystore) {
    throw new Error('缺少 android/keystore.properties，无法构建正式签名 Release APK（可加 --type debug 构建调试包）')
  }

  const channel = flagValue(args, '--channel') ?? 'stable'
  const notes = flagValue(args, '--notes') ?? ''
  const skipBuild = args.includes('--skip-build')
  const shouldPublish = args.includes('--publish')

  if (!skipBuild) {
    console.log('[APK] 步骤 1/3：执行前端构建与 Capacitor 同步 (pnpm cap:sync)')
    runCommand(process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm', ['cap:sync'])
  }

  console.log(`[APK] 步骤 2/3：执行 Gradle assemble${buildType === 'release' ? 'Release' : 'Debug'}`)
  const javaHome = detectJavaHome()
  const gradleEnv = {
    ...process.env,
    ...(javaHome ? { JAVA_HOME: javaHome } : {}),
  }
  const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew'
  runCommand(
    gradlew,
    [buildType === 'release' ? 'assembleRelease' : 'assembleDebug'],
    { cwd: join(repoRoot, 'android'), env: gradleEnv },
  )

  const builtApkPath = join(
    repoRoot,
    'android',
    'app',
    'build',
    'outputs',
    'apk',
    buildType,
    buildType === 'release' ? 'app-release.apk' : 'app-debug.apk',
  )
  if (!existsSync(builtApkPath)) {
    throw new Error(`未找到编译产物：${builtApkPath}`)
  }

  const apkBuffer = readFileSync(builtApkPath)
  const sha256 = createHash('sha256').update(apkBuffer).digest('hex')
  const sizeBytes = statSync(builtApkPath).size
  const gitCommit = readGitShortCommit()
  const safeVer = nextVersionName.replace(/[^A-Za-z0-9._-]/g, '_')
  const outFileName = `karma-loop-v${safeVer}-c${nextVersionCode}-${buildType}.apk`

  const localOutDir = join(repoRoot, 'deploy', 'artifacts', 'apk')
  mkdirSync(localOutDir, { recursive: true })
  const localApkPath = join(localOutDir, outFileName)
  copyFileSync(builtApkPath, localApkPath)

  const meta = {
    fileName: outFileName,
    versionName: nextVersionName,
    versionCode: nextVersionCode,
    buildType,
    channel,
    releaseNotes: notes,
    gitCommit,
    sizeBytes,
    sha256,
    builtAt: new Date().toISOString(),
  }
  writeFileSync(`${localApkPath}.sha256`, `${sha256}  ${outFileName}\n`, 'utf8')
  writeFileSync(
    `${localApkPath}.meta.json`,
    `${JSON.stringify(meta, null, 2)}\n`,
    'utf8',
  )

  const managerApksDir =
    flagValue(args, '--manager-apks-dir') ??
    process.env.KARMA_MANAGER_APKS_DIR ??
    'X:\\docker\\karma-loop-ops\\manager\\apks'
  const nasApkDir =
    flagValue(args, '--nas-dir') ?? 'X:\\docker\\karma-loop-apks'
  if (existsSync('X:\\docker')) {
    for (const destDir of [managerApksDir, nasApkDir]) {
      mkdirSync(destDir, { recursive: true })
      copyFileSync(localApkPath, join(destDir, outFileName))
      copyFileSync(`${localApkPath}.sha256`, join(destDir, `${outFileName}.sha256`))
      copyFileSync(`${localApkPath}.meta.json`, join(destDir, `${outFileName}.meta.json`))
      console.log(`[APK] 已同步归档至 NAS：${join(destDir, outFileName)}`)
    }
  }

  console.log('[APK] 步骤 3/3：打包与归档完成：')
  console.log(JSON.stringify(meta, null, 2))

  if (shouldPublish) {
    const url = resolvePublishTargetUrl({
      url: flagValue(args, '--url') ?? '',
      target: flagValue(args, '--target') ?? '',
    })
    const token =
      flagValue(args, '--token') ?? process.env.KARMA_RELEASE_API_TOKEN ?? ''
    const published = await publishApkToServer({
      url,
      token,
      apkPath: localApkPath,
      versionName: nextVersionName,
      versionCode: nextVersionCode,
      channel,
      notes,
      setLatest: !args.includes('--no-latest'),
    })
    console.log(
      `[APK] 已发布至 ${url} -> id=${published.id}, download=${url}${published.downloadUrl}`,
    )
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  })
}
