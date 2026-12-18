# 任务交接单：服务端独立目录增量备份与版本管理

- **状态**：已确认，可实现（用户本轮明确确认：Web 设置页主账号管理 + CLI + 定时自动增量；基线 SQLite 全量 + 按账号 revision 变更 gzip 增量；1 小时周期有变更自动备份，恢复前自动备份）
- **待确认问题**：无

## 核心规则与不变量

1. **目录强隔离（BK-001）**：
   - 默认备份目录为项目根目录下 `backups/`（与 `data/` 同级），支持通过环境变量 `KARMA_BACKUP_DIR` 覆盖。
   - 严禁备份目录等于或位于数据库所在 `data/` 目录内（亦不允许 `data/` 位于备份目录内），违背时在初始化阶段直接报错拒绝。
2. **真增量与零冗余（BK-002）**：
   - 首个版本或增量链长度达到上限（默认 `12`，`KARMA_BACKUP_MAX_CHAIN`）或显式指定全量时，生成一致性 SQLite 全量基线（`versions/<id>.base.sqlite.gz`，通过 `node:sqlite` `backup()` 导出后 gzip 压缩，紧急时可直接解压为独立 `.sqlite` 文件）。
   - 其余增量版本仅将相对上一版本发生变更（`revision` 或内容摘要变化）的 `account_data` 行，以及发生变更的 `users` / `push_subscriptions` 表数据压缩写入 `versions/<id>.delta.json.gz`。
   - 每次备份前计算当前数据库状态摘要 `stateDigest`；若与最新版本一致且未传 `force: true`，自动跳过，不生成空版本。
3. **原子恢复与防误操作（BK-003）**：
   - 恢复前先校验恢复链（基线 + 全部增量）的文件存在性与 SHA-256 校验和，并校验每个账号 `payload` 通过 `normalizeData`；任何校验失败均不得改动线上数据库。
   - 恢复前自动执行一次 `trigger: 'pre-restore'` 安全备份（若当前状态相对最新版本有变更）。
   - 恢复过程在单次 `BEGIN IMMEDIATE ... COMMIT` 事务中原地同步 `users`、`account_data`、`push_subscriptions`，兼容 Windows/Linux 在线句柄不锁死；恢复后递增 `account_data.revision`（`max(当前, 目标) + 1`）防止多端旧缓存版本号撞车，同时保留仍有效账号的登录会话并清理被停用/不存在账号的会话。
4. **链完整性保护（BK-004）**：
   - 删除中间增量或旧全量基线、或按 `keepCount` 清理旧版本时，自动将受影响的直接子版本重算增量或晋升为新的全量基线（`.base.sqlite.gz`），确保索引中任意留存版本永远可完整独立恢复。
   - `manifest.json` 仅记录安全元数据（版本号、时间、类型、备注、体积、校验和与统计计数），严禁写入密码哈希、会话令牌或业务明文；写入采用临时文件原子重命名。
5. **权限隔离（BK-005）**：
   - Web API（`/api/backups*`）仅允许服务器主管理员访问：若配置 `KARMA_BACKUP_ADMIN_EMAIL` 则仅匹配该主账号；未配置时默认为首个创建的根账号（`parent_user_id IS NULL` 最早记录）。其他独立注册用户与子账号均返回 `403`。

## 允许修改范围
- `server/backup-service.mjs`（新增：核心增量备份、版本索引、校验、恢复、删除/晋升与清理）
- `server/routes/backups.mjs`（新增：`/api/backups*` 管理路由）
- `server/backup.mjs`（升级 CLI：`create / list / restore / delete / prune / verify`，兼容旧单文件 `.sqlite` 参数）
- `server/db.mjs`（新增 `primaryOwnerId` 查询）
- `server/account-service.mjs`（新增 `canManageBackups` / `requireBackupAdmin` 并在 `/api/session` 暴露 `canManageBackups`）
- `server/index.mjs`（接入备份服务、定时自动增量任务与 `/api/backups*` 路由）
- `src/app/AccountContext.tsx`（扩展 `AccountUser.canManageBackups`）
- `src/features/settings/components/SettingsServerBackupCard.tsx`（新增：仅管理员可见的服务器版本管理卡片）
- `src/features/settings/SettingsPage.tsx`（挂载 `SettingsServerBackupCard`）
- `server/backup.test.mjs`（新增：单元测试 + HTTP 权限与防篡改测试）
- `.gitignore`、`.env.example`、`README.md`

## 验收场景
1. **目录隔离**：备份目录落在 `data/` 外；尝试将备份目录设在 `data/` 内时明确报错。
2. **自动与手动增量**：首次全量生成可解压的 `.sqlite.gz`，无数据变化自动跳过；发生单账号修改后仅保存该账号增量（体积显著更小）；超过链长自动新建全量基线。
3. **版本回滚与安全快照**：从任意增量或全量版本恢复后，数据精准回到目标版本，且自动生成回滚前安全快照、网页端立即刷新出恢复后数据。
4. **删除与保留清理**：删除旧基线、中间增量或执行“仅保留最近 N 个版本”后，所有保留版本均仍可通过校验并完整恢复。
5. **权限与校验安全**：仅主管理员可见并调用 `/api/backups*`；其他独立注册账号及子账号返回 `403`；篡改备份文件后恢复报错且不污染线上数据库。
