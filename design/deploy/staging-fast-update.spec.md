# Karma Loop — NAS Staging 前后端快速更新 Spec

- **状态**：已确认，可实现
- **定位**：仅限 NAS `karma-loop-staging` 高频开发测试使用；**严禁**用于云服务器 Production（生产继续严格使用带明确版本号的 Docker 镜像发布）。
- **核心前提**：零新增 npm 依赖、零 SSH、零 `docker.sock`、不重建镜像与容器、不触碰现有 NAS 现网 `karma-loop`。

---

## 一、架构选型：为什么采用轻量 Supervisor + 更新完成标记

对比 `node --watch` 与自研轻量 `server/staging-supervisor.mjs`：

| 对比项 | `node --watch` | 轻量 Supervisor + 完成标记（选用） |
| :--- | :--- | :--- |
| 多文件同步期间防频繁重启 | 差（每写入一个文件即触发重启，易读到半同步状态） | **优**（全部文件先写入独立版本目录 `releases/<id>/`，仅在最后原子写 `current.json` 时触发一次重启） |
| 复用优雅停机 | 弱 | **优**（发送 `SIGTERM` 等待既有 `installGracefulShutdown` 完整关闭 Fastify 与 SQLite） |
| 启动失败防高速崩溃循环 | 无 | **优**（指数退避 + 自动回退上一健康版本） |
| 前后端联合更新一致性 | 无法协调 | **优**（先备齐前后端文件 -> 切换后端并过 `/api/health` -> 原子切换前端 `index.html`） |
| Windows SMB -> Linux 兼容 | inotify 跨 SMB 不可靠 | **优**（定时只读轮询 `current.json`，不依赖 inotify 与软链接） |

---

## 二、目录隔离与运行时规则（STG-FAST-001 ~ STG-FAST-006）

### STG-FAST-001：只读代码挂载与数据强隔离
- Staging 容器通过固定镜像提供 Node 24 + 生产 `node_modules` + Fastify + SQLite 运行环境。
- 新增独立只读挂载 `${KARMA_RUNTIME_DIR:-./runtime}:/app/staging-runtime:ro`，目录结构：
  - `runtime/current.json`：当前激活指针（`releaseId`, `serverReleaseId`, `frontendReleaseId`, `serverRev`, `frontendRev`, `mode`, `updatedAt`）
  - `runtime/releases/<releaseId>/{dist,server,release.json}`：不可变历史版本目录（默认保留最近 5 个，供回滚）
  - `runtime/dist-live/`：供 `@fastify/static` 直接托管的当前前端目录（无需软链接）
  - `runtime/deploy-state.json`：部署侧状态与上次部署文件/依赖/Schema 指纹
- **严格隔离**：`deploy:staging` **仅**写入 `<target>/runtime/`，严禁触碰 `data/`（SQLite 及日志）、`backups/`、`.env` 或现网 `X:\docker\karma-loop`。

### STG-FAST-002：生产安全边界
- Production 镜像默认 `CMD ["node", "server/index.mjs"]` 与根目录 `compose.yaml` 保持不变。
- `server/staging-supervisor.mjs` 强制校验 `KARMA_STAGING_HOT_RELOAD=1`，否则拒绝启动。
- `server/index.mjs` 仅增加两处可选环境变量支持（未设置时与生产行为 100% 一致）：
  - `KARMA_DIST_DIR`：自定义静态资源根目录
  - `KARMA_STAGING_RELEASE_ID`：设置时附加到 `/api/health` 的 `data.stagingReleaseId`

### STG-FAST-003：前端免重启热更新（`--frontend`）
- 先构建 `dist/` 并拷贝至 `runtime/releases/<id>/dist/`；
- 向 `runtime/dist-live/` 采用**先增后切再清**策略：先复制新增静态/哈希资源，再以 `.tmp -> rename` 原子替换 `index.html` 与根级入口文件，最后清理旧版无用哈希文件；
- 不递增 `serverRev`，Supervisor 不重启后端进程；既有 `server/http-cache.mjs` 基于文件 `ETag` 自动失效旧缓存。

### STG-FAST-004：后端标记重启、防崩溃风暴与自动回滚（`--server`）
- 先将完整 `server/*.mjs` 复制到 `runtime/releases/<id>/server/`；全部就绪后原子写入 `current.json`（递增 `serverRev`）；
- Supervisor 检测到 `serverRev` 变化后：
  1. 向旧子进程发 `SIGTERM`（最多等 10s 优雅停机，超时才 `SIGKILL`）；
  2. 启动新版本 `node /app/staging-runtime/releases/<id>/server/index.mjs`（注入 `KARMA_STAGING_RELEASE_ID` 与 `KARMA_DIST_DIR=/app/staging-runtime/dist-live`）；
  3. 探活 `GET http://127.0.0.1:4173/api/health`（最长 12s）；
  4. 若新版本启动报错或探活失败：若有已知健康的上一版本 `lastGoodServerReleaseId`，**立即自动回退启动上一健康版本**，并标记失败版本为 `rejected` 不再重试；若同一版本运行期意外崩溃，采用指数退避（1s → 2s → 4s → 8s → 上限 30s），防止无限高速重启。

### STG-FAST-005：前后端联合更新一致性（`--all`）与显式回滚（`--rollback`）
- 联合更新顺序：构建并准备 `releases/<id>/{dist,server}` -> 向 `dist-live/` 增量写入新哈希资源（不覆盖旧 `index.html`）-> 原子更新 `current.json` 触发后端重启并等待 `/api/health` 确认 `stagingReleaseId === <id>` -> 立即原子切换 `dist-live/index.html` -> 清理过期旧哈希资源。
- 若后端健康检查失败，立即中止前端切换并将 `current.json` 恢复至上一版本指针，避免前端新/后端旧状态。
- `--rollback`：将 `current.json` 与 `dist-live/` 切回上一个已保留的历史版本并执行 `/api/health` 验证；**绝不修改或回滚 SQLite 数据库**。

### STG-FAST-006：自动范围判断与硬拦截守卫（`pnpm deploy:staging`）
- 默认模式对比当前代码与上次部署记录（`deploy-state.json`），自动决定执行 `frontend`、`server`、`all` 或提示无变更跳过。
- **依赖 / 运行环境守卫**：若 `package.json`（`dependencies`/`engines`/`packageManager`）、`pnpm-lock.yaml`、`Dockerfile` 或 `server/staging-supervisor.mjs` 指纹相对基线发生变化，**直接拒绝快速更新**（exit 1）并提示执行完整镜像构建。
- **数据库 Schema 守卫**：若 `server/db.mjs` 的表结构 DDL 或 `DATA_SCHEMA_VERSION` 相对上次部署发生变化，**直接拒绝快速更新**（exit 1）并提示进入独立备份与迁移流程。
