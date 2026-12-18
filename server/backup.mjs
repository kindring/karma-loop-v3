import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { DatabaseSync, backup as sqliteBackup } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { createBackupService } from './backup-service.mjs'
import { openDatabase } from './db.mjs'

const rootDir = resolve(fileURLToPath(new URL('..', import.meta.url)))

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function parseFlagValue(args, flag) {
  const index = args.indexOf(flag)
  if (index < 0 || index + 1 >= args.length) return undefined
  return args[index + 1]
}

async function main() {
  const args = process.argv.slice(2)
  const sourcePath = resolve(
    process.env.KARMA_DATA_FILE ?? resolve(rootDir, 'data', 'karma-loop.sqlite'),
  )
  const backupDir = resolve(
    process.env.KARMA_BACKUP_DIR ?? resolve(rootDir, 'backups'),
  )
  const maxChainLength = Number(process.env.KARMA_BACKUP_MAX_CHAIN ?? 12) || 12

  // Legacy compatibility: `pnpm backup -- path/to/file.sqlite` exports a standalone SQLite copy
  const command = args[0]
  if (
    command &&
    !command.startsWith('-') &&
    !['create', 'list', 'restore', 'delete', 'prune', 'verify', 'help'].includes(
      command,
    )
  ) {
    const targetPath = resolve(command)
    if (sourcePath === targetPath) {
      throw new Error('备份路径不能与数据库路径相同')
    }
    mkdirSync(dirname(targetPath), { recursive: true })
    const db = new DatabaseSync(sourcePath, { readOnly: true })
    try {
      await sqliteBackup(db, targetPath)
      console.log(`一次性 SQLite 备份已保存：${targetPath}`)
    } finally {
      db.close()
    }
    return
  }

  if (command === 'help' || args.includes('--help') || args.includes('-h')) {
    console.log(`Karma Loop 服务端增量备份工具（默认目录：${backupDir}）

用法：
  pnpm backup [create] [--full] [--force] [--note "备注"]   创建增量或全量版本
  pnpm backup list                                          查看所有备份版本
  pnpm backup restore <versionId> [--no-safety]             恢复到指定版本（默认恢复前自动备份）
  pnpm backup delete <versionId>                            删除指定版本（自动维护增量链完整）
  pnpm backup prune <keepCount>                             仅保留最近 N 个版本
  pnpm backup verify                                        校验所有备份文件完整性
  pnpm backup -- <路径.sqlite>                              导出单文件 SQLite 一致性副本`)
    return
  }

  const db = openDatabase(sourcePath)
  try {
    const service = createBackupService({
      db,
      dbPath: sourcePath,
      backupDir,
      maxChainLength,
    })

    if (!command || command === 'create' || command.startsWith('-')) {
      const mode = args.includes('--full') ? 'full' : 'auto'
      const force = args.includes('--force') || mode === 'full'
      const note = parseFlagValue(args, '--note') ?? ''
      const result = await service.createBackup({
        mode,
        trigger: 'cli',
        note,
        force,
      })
      if (result.skipped) {
        console.log(`数据无变化，已跳过本次备份（最新：${result.latest.id}）`)
      } else {
        const v = result.version
        console.log(
          `备份已创建：${v.id} [${v.kind}] (${formatBytes(v.sizeBytes)}) -> ${backupDir}`,
        )
      }
      return
    }

    if (command === 'list') {
      const info = service.status()
      console.log(
        `备份目录：${info.backupDir} | 版本数：${info.versionCount} | 总占用：${formatBytes(info.totalSizeBytes)} | 待备份变更：${info.hasPendingChanges ? '有' : '无'}`,
      )
      if (!info.versions.length) {
        console.log('（暂无备份版本）')
        return
      }
      for (const v of info.versions) {
        const noteText = v.note ? ` | ${v.note}` : ''
        console.log(
          `${v.id}  [${v.kind.padEnd(11)}]  ${v.createdAt}  ${formatBytes(v.sizeBytes).padStart(9)}  账号:${v.summary.userCount} 变更:${v.summary.changedAccountCount} 记录:${v.summary.totalRecords}${noteText}`,
        )
      }
      return
    }

    if (command === 'restore') {
      const versionId = args[1]
      if (!versionId) throw new Error('请指定要恢复的版本号，例如：pnpm backup restore <versionId>')
      const createSafetyBackup = !args.includes('--no-safety')
      const result = await service.restoreVersion(versionId, {
        createSafetyBackup,
      })
      console.log(
        `已恢复到版本：${result.restoredVersionId}（账号 ${result.summary.userCount}，记录 ${result.summary.totalRecords}）`,
      )
      if (result.safetyBackup) {
        console.log(`恢复前已自动备份当前数据：${result.safetyBackup.id}`)
      }
      return
    }

    if (command === 'delete') {
      const versionId = args[1]
      if (!versionId) throw new Error('请指定要删除的版本号')
      const result = await service.deleteVersion(versionId)
      console.log(
        `已删除版本：${result.deletedId}（剩余 ${result.remainingCount} 个版本）`,
      )
      return
    }

    if (command === 'prune') {
      const keepCount = Number(args[1])
      const result = await service.pruneVersions({ keepCount })
      console.log(
        `已清理 ${result.deletedIds.length} 个旧版本，当前保留 ${result.remainingCount} 个版本`,
      )
      return
    }

    if (command === 'verify') {
      const result = service.verifyAll()
      if (result.ok) {
        console.log(`校验通过：共检查 ${result.checkedCount} 个版本`)
      } else {
        for (const item of result.results.filter((r) => !r.ok)) {
          console.error(`损坏：${item.id} -> ${item.error}`)
        }
        process.exitCode = 1
      }
    }
  } finally {
    db.close()
  }
}

await main()
