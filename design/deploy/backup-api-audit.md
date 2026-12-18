# Karma Loop 现有备份 API 能力审计与阶段 3 最小补充方案

- **审计日期**：2026-12-08
- **状态**：审计完成，最小扩展方案待用户确认后进入阶段 3 编码（**本轮未修改任何备份接口或业务代码**）
- **审计范围**：
  - [server/backup-service.mjs](file:///e:/0Project/item/karma-loop-v3/server/backup-service.mjs)
  - [server/backup.mjs](file:///e:/0Project/item/karma-loop-v3/server/backup.mjs)
  - [server/routes/backups.mjs](file:///e:/0Project/item/karma-loop-v3/server/routes/backups.mjs)
  - [server/account-service.mjs](file:///e:/0Project/item/karma-loop-v3/server/account-service.mjs)
  - [server/http-cache.mjs](file:///e:/0Project/item/karma-loop-v3/server/http-cache.mjs)
  - [SettingsServerBackupCard.tsx](file:///e:/0Project/item/karma-loop-v3/src/features/settings/components/SettingsServerBackupCard.tsx)

---

## 一、现有备份体系能力盘点

### 1.1 `server/backup-service.mjs`（核心引擎 — 能力非常完整）

- **在线一致性快照**（第 587 行）：使用 Node 24 原生 `node:sqlite` 的 `sqliteBackup(db, tmpSqlite)` 在线备份 API 生成一致快照，经 gzip 压缩（`level: 6`）后通过 `writeFileAtomic`（临时文件 + `renameSync`）原子落盘，**完全不直接拷贝热 SQLite 文件**。
- **并发互斥保护**（第 384–389 行）：所有写操作（`createBackup`、`restoreVersion`、`deleteVersion`、`pruneVersions`）统一走 `runExclusive` 串行队列，避免并发备份/恢复竞态。
- **数据完整性与摘要**（第 142–168、590–610 行）：
  - 每个版本均记录文件字节的 `sha256`、`sizeBytes`，以及业务库状态指纹 `stateDigest`（覆盖 `users`、`account_data` 与 `push_subscriptions`）。
  - 数据无变化时（`latest.stateDigest === currentMeta.stateDigest` 且未传 `force: true`）自动跳过冗余备份（返回 `{ skipped: true, reason: 'no_changes', latest }`）。
- **任意版本物化为独立 SQLite**（第 212–231、480–545 行）：
  - 全量基线版本本身就是可直接解压恢复的 `.base.sqlite.gz`；
  - 增量版本（`.delta.json.gz`）可通过已有的 `materializeState(manifest, versionId)` + `writeStateToSqliteGz(state, targetGzPath)` 物化为完整可运行的单文件 `.sqlite.gz`，并在此前严格校验每一条账号 JSON 的合法性（`normalizeData`）。
- **安全隔离**：`assertBackupDirOutsideData`（第 44–61 行）强制校验备份目录不可与数据目录重叠。

### 1.2 `server/routes/backups.mjs`（现有 HTTP 路由）

| 方法与路径 | 当前鉴权 | 现有能力 |
| :--- | :--- | :--- |
| `GET /api/backups` | `accounts.requireBackupAdmin` | 返回备份状态摘要与倒序版本列表（`id`, `createdAt`, `kind`, `trigger`, `baseId`, `parentId`, `note`, `sizeBytes`, `summary`） |
| `POST /api/backups` | `accounts.requireBackupAdmin` | 触发服务端创建一致性快照（支持 `mode: 'full' | 'auto'`、`force`、`note`） |
| `POST /api/backups/:id/restore` | `accounts.requireBackupAdmin` | 恢复到指定版本（自动先做恢复前安全备份） |
| `DELETE /api/backups/:id` | `accounts.requireBackupAdmin` | 删除指定版本并自动维护增量链完整 |
| `POST /api/backups/prune` | `accounts.requireBackupAdmin` | 仅保留最近 N 个版本 |

### 1.3 `server/account-service.mjs` 与 `SettingsServerBackupCard.tsx`（鉴权与前端管理）

- **当前鉴权逻辑**（`account-service.mjs` 第 59–73 行）：仅允许主管理员人类账号（通过登录后的 Session Cookie 或 Bearer Token）访问所有备份路由；**尚未区分“只读+触发备份的机器凭据”与“具备恢复/删除权限的人类管理员”**。
- **前端设置页**（`SettingsServerBackupCard.tsx`）：已向 `user.canManageBackups === true` 的主管理员完整提供刷新、手动增量/全量备份、备注、恢复二次确认、删除二次确认与旧版清理功能，无需改动 UI 即可兼容新字段。
- **HTTP 压缩与缓存兼容**（`server/http-cache.mjs` 第 9–10、120 行）：`COMPRESSIBLE_CONTENT_TYPE_RE` 仅压缩文本/JSON/JS/SVG，自动跳过 `application/gzip` 二进制下载，避免二次压缩；且 `/api/*` 默认响应 `Cache-Control: no-store`，符合敏感备份传输要求。

### 1.4 `server/backup.mjs`（CLI 工具）

- 已提供 `create`、`list`、`restore`、`delete`、`prune`、`verify` 与一次性单文件导出（`pnpm backup -- <path.sqlite>`），后续在 NAS 本地做备份恢复演练时可直接复用。

---

## 二、对照阶段 3（NAS 备份容器）的差距分析

| 阶段 3 目标能力 | 现状 | 差距说明 |
| :--- | :---: | :--- |
| 1. 安全认证（**最小权限，禁止恢复/删除**） | **缺失** | 现有路由仅认人类主管理员会话，该凭据同时拥有生产 `restore`、`delete`、`prune` 及全部用户业务读写权限，不符合最小权限原则 |
| 2. 触发服务端生成 SQLite 一致性快照 | **已有** | 可直接复用 `POST /api/backups`（`{ mode: 'full', force: false }` 或 `mode: 'auto'`） |
| 3. 查询备份元数据（含校验摘要与状态指纹） | **部分已有** | `GET /api/backups` 已有，但 `publicVersionEntry`（第 360–370 行）未输出已在 `manifest.json` 中存好的 `sha256` 与 `stateDigest` |
| 4. 通过 HTTPS 下载一致性 SQLite 快照 | **缺失** | 当前没有任何 HTTP 下载端点 |
| 5. 验证 SHA-256 | **需配合 3 & 4** | 下载响应头与元数据补齐 `sha256` 后，NAS 备份容器可端到端比对 |
| 6. 执行 SQLite 完整性校验 | **NAS 容器侧实现** | NAS 备份容器解压 `.sqlite.gz` 至临时文件执行 `PRAGMA integrity_check` 与关键表计数核对，无须改动服务端 |
| 7. 原子归档至 NAS | **NAS 容器侧实现** | 校验通过后写入 `.tmp` 再 `rename` 原子落盘至 NAS 本地归档卷 |
| 8. 小时 / 日 / 周 / 月历史保留策略（GFS） | **NAS 容器侧实现** | 由 NAS 备份容器按目录/硬链接归档策略管理，不增加服务端复杂度 |
| 9. 记录任务状态及失败原因 | **NAS 容器侧实现** | NAS 备份容器输出结构化 JSON 状态文件（`last-run.json`）与轮转日志，后续可直接供统一运维面板读取 |

---

## 三、阶段 3 最小必要服务端扩展提案（待确认）

坚持“优先复用现有接口、最小必要改动、不修改现有业务数据结构”原则，服务端仅需 **3 处极小改动**：

### 改动 1：最小权限机器备份凭据（`KARMA_BACKUP_API_TOKEN`）

- 新增可选环境变量 `KARMA_BACKUP_API_TOKEN`（启用时须 >= 32 字符高强度随机串；未设置时机器令牌认证默认关闭）。
- 仅接受 `Authorization: Bearer <token>`（使用 `crypto.timingSafeEqual` 常量时间比对）。
- **严格权限白名单**（`requireBackupReadOrCreate`）：
  - **允许**：`GET /api/backups`、`POST /api/backups`、`GET /api/backups/:id/download`
  - **明确拒绝（401 / 403）**：`POST /api/backups/:id/restore`、`DELETE /api/backups/:id`、`POST /api/backups/prune`，以及所有用户账号、数据同步、商店路由。
- 现有 `SettingsServerBackupCard` 主管理员会话访问以上全部路由的能力 100% 保持不变。

### 改动 2：元数据补齐 `sha256` 与 `stateDigest`

- 在 `server/backup-service.mjs` 的 `publicVersionEntry(entry)` 中追加两个只读字段：
  - `sha256: entry.sha256`
  - `stateDigest: entry.stateDigest`
- 作用：NAS 备份容器调用 `GET /api/backups` 或 `POST /api/backups` 后，即可通过 `stateDigest` 判断内容是否真正变化，并在下载后核对 `sha256`；对现有前端完全向后兼容。

### 改动 3：新增只读快照下载路由 `GET /api/backups/:id/download`

- 鉴权：允许 `KARMA_BACKUP_API_TOKEN` 或 `accounts.requireBackupAdmin`。
- 行为：
  - 若目标版本是 `kind === 'full'`：直接读取并校验本地 `versions/<id>.base.sqlite.gz`，流式返回该压缩包。
  - 若目标版本是 `kind === 'incremental'`：在 `runExclusive` 队列内复用既有 `materializeState` + `writeStateToSqliteGz` 临时物化为独立可运行的 `.sqlite.gz` 后返回并立即清理临时文件。（*备注*：NAS 备份容器定时拉取时建议默认调用 `POST /api/backups` `{ mode: 'full', force: false }`，有变更才生成新全量基线并直接零开销下载，无变更则复用最新 `stateDigest` 跳过下载。）
- 响应头：
  - `Content-Type: application/gzip`
  - `Content-Disposition: attachment; filename="karma-loop-<id>.sqlite.gz"`
  - `Cache-Control: no-store`
  - `X-Backup-Id: <id>`
  - `X-Backup-Sha256: <实际响应体 .sqlite.gz 的 sha256>`
  - `X-Backup-State-Digest: <entry.stateDigest>`
- **一致性说明**：
  - `full` 版本来自 `sqliteBackup(db, tmpSqlite)`（保留完整表结构，含运行期表）；
  - 物化版本来自 `writeStateToSqliteGz`（包含全部核心持久化表 `users`、`account_data`、`push_subscriptions`，不含临时登录态 `sessions` 与一次性验证码）；
  - 两者均能通过 `PRAGMA integrity_check` 且可直接作为新实例的 `karma-loop.sqlite` 启动服务。

---

## 四、后续阶段 3 实施前待确认项

1. 是否批准以上 **3 处最小服务端改动**（`KARMA_BACKUP_API_TOKEN` + `sha256`/`stateDigest` + `GET /api/backups/:id/download`）？
2. NAS 备份容器的默认拉取频率与 GFS 保留份数是否采用以下默认建议（均可通过 `.env` 调整）：
   - 拉取周期：每小时一次（业务库无变更时自动跳过重复下载，仍刷新心跳状态）
   - 保留策略：`hourly: 24`、`daily: 14`、`weekly: 8`、`monthly: 12`
3. 阶段 3 实施时，是否继续保持 **独立容器镜像/Compose**（如 `deploy/nas-backup/`）与现有 NAS Karma Loop 现网零耦合？
