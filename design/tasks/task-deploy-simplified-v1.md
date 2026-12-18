# 最小实施任务单：简化长期部署（阶段 A + 阶段 B / V1）

- **任务编号**：`task-deploy-simplified-v1`
- **状态**：已确认，可实现（当前执行阶段 A，阶段 A 验收通过后进入阶段 B）
- **对应规格**：
  - [simplified-long-term-deploy.spec.md](file:///e:/0Project/item/karma-loop-v3/design/deploy/simplified-long-term-deploy.spec.md)
  - [backup-api-audit.md](file:///e:/0Project/item/karma-loop-v3/design/deploy/backup-api-audit.md)
- **规则编号**：`SDEPLOY-001`、`SDEPLOY-002`、`SDEPLOY-003`、`SDEPLOY-004`、`SDEPLOY-005`

---

## 一、已确认决策（待确认问题：无）

1. **云服务器管理方式**：优先跑通 NAS staging，再部署云服务器；NAS 继续使用 UGOS Docker 图形化管理；云服务器优先原生 Docker Compose（如已有面板则直接复用），日常备份零 SSH/SFTP/SCP。
2. **镜像构建与分发**：同时支持 Docker Registry 与 `docker save/load`；现阶段优先使用 `docker save/load` 完成实际镜像构建、NAS staging 部署与持久化/恢复测试，重要版本同步归档至 NAS，并记录版本号、Git commit、镜像架构、镜像 digest 和归档文件 SHA-256。
3. **NAS 端口、保留与 Manager V1 补充**：默认端口 `4273`（staging）/ `4280`（manager）/ `4373`（restore），部署前自动检测端口冲突；每小时检查 + 无变化跳过（已审计确认 `stateDigest` 完整覆盖 `users`、`account_data`、`push_subscriptions` 全部持久化业务表）；GFS `24h / 14d / 8w / 12m` + 升级前/人工锁定重要备份保护机制；Manager V1 提供带认证的独立 Web 管理界面且配置/日志/归档独立持久化。

---

## 二、分步实施范围（严格最小）

### 阶段 A（步骤 1–4：镜像实构 + NAS Staging + 云部署确认）

- **允许新增/修改**：
  - 新增 `deploy/nas-staging/compose.yaml` 与 `.env.example`（可直接导入 UGOS Docker，独立目录与端口 `4273`，`KARMA_SECURE_COOKIE=0` 仅限局域网测试）
  - 新增 `deploy/nas-restore/compose.yaml` 与 `.env.example`（按需启动，端口 `4373`，独立目录，用于步骤 7 恢复演练）
  - 按需微调 `deploy/DEPLOYMENT.md`（补充你选定的云服务器管理方式与镜像分发命令）
- **实机验证动作**：
  - 执行 `docker build` 构建实机镜像（验证 `Dockerfile` 多阶段构建一次通过）；
  - 在 NAS 独立目录启动 `karma-loop-staging`，写入一条测试记录，执行容器重建（`force-recreate`），确认记录与数据库完整留存。

### 阶段 B（步骤 6–7：备份 API 最小扩展 + `karma-loop-manager` V1 + 恢复演练）

- **允许修改（服务端最小改动）**：
  - `server/backup-service.mjs`：`publicVersionEntry` 补齐 `sha256`、`stateDigest`，新增只读快照导出方法（全量直出 / 增量临时物化为 `.sqlite.gz`）
  - `server/routes/backups.mjs` & `server/index.mjs`：支持最小权限 `KARMA_BACKUP_API_TOKEN` 鉴权，新增 `GET /api/backups/:id/download`
  - `.env.example`：补充 `KARMA_BACKUP_API_TOKEN` 注释项
  - `server/backup.test.mjs`：补充最小权限令牌（允许查/创/下、拒绝恢复/删除/清理/业务接口）与下载 SHA-256 校验单测
- **允许新增（NAS 运维容器 V1，完全独立目录）**：
  - `deploy/nas-manager/`（含 `Dockerfile`、`compose.yaml`、`.env.example`、轻量 Node 24 服务源码与单页管理界面、核心校验/归档单测）

### 严格禁止范围

- 禁止修改 `X:\docker\karma-loop` 及任何真实生产 SQLite 文件。
- 禁止改动 Karma Loop 现有业务数据 Schema、前端记账/习惯/商店逻辑与 Android 工程。
- 禁止为 `karma-loop-manager` 挂载 `/var/run/docker.sock` 或开放远程命令执行接口。
- 禁止提前实现 V2（远程升级、回滚、多服务器管理、统一基础设施平台）。

---

## 三、验收场景

- **AC-SD-01（镜像实构）**：`Dockerfile` 实机 `docker build` 零错误完成，产出的镜像内不含 `.env`、`data/`、`backups/` 与 `devDependencies`。
- **AC-SD-02（Staging 重建持久化）**：`karma-loop-staging` 在 UGOS Docker 独立启动、`/api/health` 返回 200 与正确 `imageVersion`；创建测试记录后重建容器，历史记录完整保留且 `karma-loop` 现网未受任何影响。
- **AC-SD-03（最小权限 Backup API）**：使用 `KARMA_BACKUP_API_TOKEN` 可成功调用 `GET /api/backups`、`POST /api/backups`、`GET /api/backups/:id/download`；调用 `restore`、`delete`、`prune`、`/api/data` 均返回 `401` 或 `403`。
- **AC-SD-04（下载校验与无变更跳过）**：`karma-loop-manager` V1 触发并下载一致性快照，端到端通过 SHA-256 与 SQLite `PRAGMA integrity_check` 后原子归档；数据无变更时再次触发记录 `skipped` 且不产生重复文件；模拟网络失败或哈希篡改时保留原归档并记录明确失败原因与界面告警。
- **AC-SD-05（历史保留策略）**：GFS 保留单测验证小时/日/周/月裁剪逻辑正确，不误删最新归档。
- **AC-SD-06（恢复演练闭环）**：从 `karma-loop-manager` 归档中任选一份快照解压至 `karma-loop-restore` 独立目录并启动，登录后可完整读取备份时间点的全部测试记录。
- **AC-SD-07（回归零破坏）**：`pnpm test:server`、`pnpm typecheck`、`pnpm build` 及原有 Web 设置页 `SettingsServerBackupCard` 备份管理无回归。
