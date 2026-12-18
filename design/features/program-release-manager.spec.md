# Karma Loop — 服务器与本地程序版本管理 Spec

- **状态**：已确认，可实现
- **核心原则**：最小充分、零 `docker.sock`、零 SSH、零新增第三方依赖、不修改业务 SQLite Schema。

---

## 一、目标

1. 在 **NAS Manager（`:4280`）** 中同时提供 **本地版本管理（NAS Staging `:4273`）** 与 **服务器版本管理（Cloud Production `https://karma.kindring.cn`）**。
2. 支持将本地构建的程序版本包（`.klpkg.gz`，含 `dist/`、`server/*.mjs`、`package.json` 及兼容性指纹）入库到 Manager，并由 Manager 一键推送部署、切换或回滚本地与云端实际运行的程序版本。
3. 修复本地测试版运行最新代码时 `/api/health` 仍显示旧底层镜像号（`v0.1.2`）的问题：运行态版本号由当前激活的程序版本决定。

---

## 二、核心规则

- **PVM-001（兼容守卫）**：程序版本包为纯 Node 24 Gzip JSON 归档（`format: "karma-program-v1"`），携带 `packageRuntimeHash`（生产依赖指纹）与 `dbSchemaHash`（`server/db.mjs` 表结构指纹）。服务端在入库/切换前强制比对：若依赖或数据库 Schema 与当前运行镜像不一致，必须拒绝热切换（HTTP 409），要求重建 Docker 镜像。
- **PVM-002（独立持久化与原子切换）**：版本包解压至独立目录（默认 `<dirname(KARMA_DATA_FILE)>/program-releases` 或 `KARMA_STAGING_RUNTIME_DIR`），不进入 SQLite，不影响数据库备份。切换版本通过原子写 `current.json` 驱动轻量 Supervisor 优雅重启子进程，并校验 `/api/health` 返回的新 `releaseId`；若启动失败自动回滚至上一个健康版本。
- **PVM-003（最小权限鉴权隔离）**：`/api/program-releases` 全量接口仅允许专用 `KARMA_RELEASE_API_TOKEN`（>= 32 字符）或主管理员登录态访问；严禁 `KARMA_BACKUP_API_TOKEN` 调用。
- **PVM-004（真实运行版本回报）**：Supervisor 启动子进程时将当前激活版本的 `appVersion` 通过 `KARMA_IMAGE_VERSION` 透传给应用进程，使 `/api/health` 准确反映当前实际运行的程序版本号（切回 `builtin` 时恢复基础镜像版本号）。
- **PVM-005（Manager 统一管理）**：Manager 维护本地程序版本仓库（`manager/programs/`），通过 `pnpm release:program` 自动打包入库，并在网页端提供“推送并切换到本地测试版 / 云端服务器”以及“本地 / 云端已安装版本列表一键切换回滚与清理”。

---

## 三、验收场景

- **AC-PVM-01**：上传合法 `.klpkg.gz` 并激活后，Supervisor 自动切换子进程，`/api/health` 立即返回新 `imageVersion` 与 `stagingReleaseId`；切回 `builtin` 后恢复基础版本。
- **AC-PVM-02**：依赖指纹或数据库 Schema 指纹不匹配的包返回 `409` 拒绝；备份令牌 `KARMA_BACKUP_API_TOKEN` 调用返回 `401/403`。
- **AC-PVM-03**：Manager 可对本地 Staging 与云端 Production 分别查看当前运行版本、已安装版本列表、推送部署新版本包、切换/回滚历史版本与删除非运行旧版。
- **AC-PVM-04**：本地 Staging 与云端 Production 均升级至同一最新版本（`v0.1.6`），两者 `/api/health` 均准确显示 `v0.1.6`，业务数据完整性 `PRAGMA integrity_check = ok`。
