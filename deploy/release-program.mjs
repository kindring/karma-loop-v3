import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import {
  computeDbSchemaHash,
  computePackageRuntimeHash,
} from '../server/program-release-service.mjs'

const repoRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))

function flagValue(args, name) {
  const idx = args.indexOf(name)
  if (idx < 0 || idx + 1 >= args.length) return null
  return args[idx + 1]
}

function listFilesRecursive(dirPath, filterFn = () => true) {
  if (!existsSync(dirPath)) return []
  const out = []
  const walk = (current) => {
    for (const ent of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, ent.name)
      if (ent.isDirectory()) {
        walk(full)
      } else if (ent.isFile() && filterFn(full, ent.name)) {
        out.push(full)
      }
    }
  }
  walk(dirPath)
  out.sort((a, b) => a.localeCompare(b))
  return out
}

function readGitShortCommit() {
  const res = spawnSync('git', ['rev-parse', '--short', 'HEAD'], {
    cwd: repoRoot,
    encoding: 'utf8',
  })
  return res.status === 0 ? res.stdout.trim() : 'nogit'
}

export function buildProgramBundle({
  rootDir = repoRoot,
  version,
  notes = '',
} = {}) {
  const cleanVersion = String(version ?? '').trim()
  if (!cleanVersion || !/^v?[0-9A-Za-z._-]{1,40}$/.test(cleanVersion)) {
    throw new Error('请通过 --version <vX.Y.Z> 指定合法程序版本号')
  }
  const distDir = join(rootDir, 'dist')
  const serverDir = join(rootDir, 'server')
  const sharedDir = join(rootDir, 'shared')
  const pkgPath = join(rootDir, 'package.json')
  if (!existsSync(join(distDir, 'index.html'))) {
    throw new Error(`找不到前端构建产物 ${distDir}，请先运行 pnpm build`)
  }
  if (!existsSync(join(serverDir, 'index.mjs'))) {
    throw new Error(`找不到服务端入口 ${serverDir}/index.mjs`)
  }

  const distFiles = listFilesRecursive(distDir)
  const serverFiles = listFilesRecursive(
    serverDir,
    (_full, name) =>
      name.endsWith('.mjs') &&
      !name.endsWith('.test.mjs') &&
      name !== 'staging-supervisor.mjs',
  )
  const sharedFiles = listFilesRecursive(
    sharedDir,
    (_full, name) => name.endsWith('.mjs') && !name.endsWith('.test.mjs'),
  )

  const files = []
  for (const full of [...distFiles, ...serverFiles, ...sharedFiles, pkgPath]) {
    const rel = relative(rootDir, full).replace(/\\/g, '/')
    files.push({
      path: rel,
      contentBase64: readFileSync(full).toString('base64'),
    })
  }

  const packageRuntimeHash = computePackageRuntimeHash(rootDir)
  const dbSchemaHash = computeDbSchemaHash(rootDir)
  const gitCommit = readGitShortCommit()
  const builtAt = new Date().toISOString()

  const payload = {
    format: 'karma-program-v1',
    version: cleanVersion,
    notes: String(notes ?? '').trim(),
    gitCommit,
    packageRuntimeHash,
    dbSchemaHash,
    builtAt,
    files,
  }
  const gzBuffer = gzipSync(Buffer.from(JSON.stringify(payload), 'utf8'), {
    level: 6,
  })
  const sha256 = createHash('sha256').update(gzBuffer).digest('hex')
  const safeVer = cleanVersion.replace(/[^A-Za-z0-9._-]/g, '_')
  const fileName = `karma-loop-program-${safeVer}.klpkg.gz`

  return {
    fileName,
    gzBuffer,
    meta: {
      fileName,
      version: cleanVersion,
      notes: payload.notes,
      gitCommit,
      packageRuntimeHash,
      dbSchemaHash,
      fileCount: files.length,
      sizeBytes: gzBuffer.length,
      sha256,
      builtAt,
    },
  }
}

async function main() {
  const args = process.argv.slice(2)
  if (args.includes('--help') || args.includes('-h')) {
    console.log(`Karma Loop 程序版本打包入库工具（供 NAS Manager 一键推送到本地测试版与云服务器）

用法：
  pnpm release:program --version v0.1.6 [--notes "本次更新说明"] [--skip-build]
                       [--manager-dir X:\\docker\\karma-loop-ops\\manager\\programs]`)
    return
  }

  const version = flagValue(args, '--version')
  if (!version) {
    throw new Error('请指定版本号，例如：pnpm release:program --version v0.1.6')
  }
  const notes = flagValue(args, '--notes') ?? ''
  const skipBuild = args.includes('--skip-build')

  if (!skipBuild) {
    console.log('[Program] 步骤 1/2：构建前端产物 (pnpm build)')
    const pnpmCmd = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
    const res = spawnSync(pnpmCmd, ['build'], {
      cwd: repoRoot,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    })
    if (res.status !== 0) {
      throw new Error(`pnpm build 失败（exit ${res.status}）`)
    }
  }

  console.log(`[Program] 步骤 2/2：打包程序版本 ${version} 并校验指纹`)
  const { fileName, gzBuffer, meta } = buildProgramBundle({
    rootDir: repoRoot,
    version,
    notes,
  })

  const localDir = join(repoRoot, 'deploy', 'artifacts', 'programs')
  mkdirSync(localDir, { recursive: true })
  const localPkgPath = join(localDir, fileName)
  writeFileSync(localPkgPath, gzBuffer)
  writeFileSync(`${localPkgPath}.sha256`, `${meta.sha256}  ${fileName}\n`, 'utf8')
  writeFileSync(
    `${localPkgPath}.meta.json`,
    `${JSON.stringify(meta, null, 2)}\n`,
    'utf8',
  )

  const managerProgramsDir =
    flagValue(args, '--manager-dir') ??
    process.env.KARMA_MANAGER_PROGRAMS_DIR ??
    'X:\\docker\\karma-loop-ops\\manager\\programs'

  if (existsSync('X:\\docker')) {
    mkdirSync(managerProgramsDir, { recursive: true })
    copyFileSync(localPkgPath, join(managerProgramsDir, fileName))
    copyFileSync(
      `${localPkgPath}.sha256`,
      join(managerProgramsDir, `${fileName}.sha256`),
    )
    copyFileSync(
      `${localPkgPath}.meta.json`,
      join(managerProgramsDir, `${fileName}.meta.json`),
    )
    console.log(
      `[Program] 已自动同步入库至 NAS Manager：${join(managerProgramsDir, fileName)}`,
    )
  }

  console.log('[Program] 打包完成：')
  console.log(JSON.stringify(meta, null, 2))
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
