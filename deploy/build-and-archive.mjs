import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createWriteStream, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { createGzip } from 'node:zlib'

const repoRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))

function flagValue(args, name, fallback) {
  const index = args.indexOf(name)
  if (index < 0 || index + 1 >= args.length) return fallback
  return args[index + 1]
}

function runSync(cmd, args, options = {}) {
  const result = spawnSync(cmd, args, {
    cwd: repoRoot,
    encoding: 'utf8',
    ...options,
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(
      `${cmd} ${args.join(' ')} 失败（exit ${result.status}）：\n${result.stderr || result.stdout}`,
    )
  }
  return (result.stdout ?? '').trim()
}

async function main() {
  const args = process.argv.slice(2)
  const version = flagValue(args, '--version', 'v0.1.0-staging')
  const imageName = flagValue(args, '--image', 'karma-loop')
  const platform = flagValue(args, '--platform', 'linux/amd64')
  const outDir = resolve(
    repoRoot,
    flagValue(args, '--out-dir', join('deploy', 'artifacts')),
  )
  const skipBuild = args.includes('--skip-build')

  const gitCommit = runSync('git', ['rev-parse', '--short', 'HEAD'])
  const gitFullCommit = runSync('git', ['rev-parse', 'HEAD'])
  const imageRef = `${imageName}:${version}`

  // Confirm Docker daemon is reachable
  const serverInfo = runSync('docker', [
    'info',
    '--format',
    '{{.ServerVersion}} ({{.OSType}}/{{.Architecture}})',
  ])
  console.log(`[Docker] 引擎已就绪: ${serverInfo}`)

  if (!skipBuild) {
    console.log(`[Build] 开始构建 ${imageRef} (platform=${platform}, commit=${gitCommit})`)
    runSync(
      'docker',
      [
        'build',
        '--platform',
        platform,
        '--build-arg',
        `KARMA_IMAGE_VERSION=${version}`,
        '--build-arg',
        `VCS_REF=${gitCommit}`,
        '-t',
        imageRef,
        '.',
      ],
      { stdio: 'inherit' },
    )
  }

  const inspectJson = JSON.parse(runSync('docker', ['image', 'inspect', imageRef]))[0]
  if (!inspectJson) {
    throw new Error(`未找到已构建镜像：${imageRef}`)
  }

  const archTag = `${inspectJson.Os}-${inspectJson.Architecture}`
  const safeVersion = version.replace(/[^A-Za-z0-9._-]/g, '_')
  const archiveName = `${imageName}-${safeVersion}-${archTag}.tar.gz`
  const archivePath = join(outDir, archiveName)
  mkdirSync(dirname(archivePath), { recursive: true })

  console.log(`[Archive] 导出镜像归档至 ${archivePath}`)
  const hasher = createHash('sha256')
  const dockerSave = spawn('docker', ['save', imageRef], {
    cwd: repoRoot,
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  let stderrBuf = ''
  dockerSave.stderr.on('data', (chunk) => {
    stderrBuf += chunk.toString()
  })

  const gzip = createGzip({ level: 6 })
  const outStream = createWriteStream(archivePath)
  gzip.on('data', (chunk) => hasher.update(chunk))

  const [saveCode] = await Promise.all([
    new Promise((resolveExit, rejectExit) => {
      dockerSave.on('error', rejectExit)
      dockerSave.on('close', resolveExit)
    }),
    pipeline(dockerSave.stdout, gzip, outStream),
  ])

  if (saveCode !== 0) {
    throw new Error(`docker save 失败（exit ${saveCode}）：${stderrBuf}`)
  }

  const archiveSha256 = hasher.digest('hex')
  const archiveSizeBytes = statSync(archivePath).size
  const metadata = {
    image: imageRef,
    version,
    gitCommit,
    gitFullCommit,
    architecture: `${inspectJson.Os}/${inspectJson.Architecture}`,
    imageId: inspectJson.Id,
    imageDigest: inspectJson.RepoDigests?.[0] ?? inspectJson.Id,
    archiveFile: archiveName,
    archiveSizeBytes,
    archiveSha256,
    builtAt: new Date().toISOString(),
  }

  const shaFile = `${archivePath}.sha256`
  const metaFile = `${archivePath}.meta.json`
  writeFileSync(shaFile, `${archiveSha256}  ${archiveName}\n`, 'utf8')
  writeFileSync(metaFile, `${JSON.stringify(metadata, null, 2)}\n`, 'utf8')

  console.log('[Done] 镜像构建与归档元数据：')
  console.log(JSON.stringify(metadata, null, 2))
}

await main()
