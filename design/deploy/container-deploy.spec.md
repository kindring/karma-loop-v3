# Karma Loop 第二阶段：标准化容器部署 Spec

- **状态**：已确认，可实现
- **对应需求**：《Karma Loop 长期运营与可迁移部署方案》第四节（第二阶段：标准化容器部署）
- **前提文档**：[deployment-audit.md](file:///e:/0Project/item/karma-loop-v3/design/deploy/deployment-audit.md)
- **约束**：不改动业务数据结构、计算规则或前后端技术栈；不提前实施第三/四/五阶段（NAS 自动拉取脚本、Dev/Prod 双环境脚本、Android 签名/双开、发布/回滚脚本）。

---

## 一、核心规则

### DEPLOY-2-001：自包含多阶段镜像构建（零运行时联网依赖）
- 使用官方稳定基础镜像 `node:24-bookworm-slim`（满足 `engines.node >= 24.15.0` 与内置 `node:sqlite`）。
- 通过 `corepack` 启用锁定的 `pnpm@11.19.0`。
- **Stage 1 (`builder`)**：安装完整依赖（`--frozen-lockfile`）并执行 `pnpm build` 生成 `dist/`。
- **Stage 2 (`deps`)**：单独安装生产依赖（`pnpm install --prod --frozen-lockfile`），消除 `devDependencies`。
- **Stage 3 (`runtime`)**：
  - 仅复制 `package.json`、`server/`、生产 `node_modules/` 与编译产物 `dist/`。
  - **严禁**将本地 `.env`、`data/`、`backups/`、`android/`、`.git/`、`art-source/` 打入构建上下文（由 `.dockerignore` 强约束）。
  - 以非 root 用户 `node` 运行，预先创建并授权 `/app/data` 与 `/app/backups` 挂载点目录。
  - `CMD ["node", "server/index.mjs"]`，容器启动时零联网操作。

### DEPLOY-2-002：镜像版本管理机制
- `Dockerfile` 声明 `ARG KARMA_IMAGE_VERSION=dev` 与 `ARG VCS_REF=unknown`，并注入：
  - `ENV KARMA_IMAGE_VERSION=${KARMA_IMAGE_VERSION}`
  - OCI 标准标签：`org.opencontainers.image.title`、`org.opencontainers.image.version`、`org.opencontainers.image.revision`
- 推荐镜像标签规范：
  - 正式发布：`karma-loop:v<semver>`（或 `karma-loop:<YYYYMMDD.N>`），与 Git Tag 一一对应；
  - 生产 Compose 通过 `.env` 中的 `KARMA_IMAGE` 与 `KARMA_IMAGE_VERSION` 显式锁定版本，**不在生产依赖隐式 `:latest` 漂移**；
  - 支持 `docker save | gzip` 归档镜像包至 NAS 并离线 `docker load`，实现无公网镜像仓库依赖的可迁移部署。

### DEPLOY-2-003：持久化数据与备份隔离
- `compose.yaml` 仅挂载两个独立宿主机本地目录（均位于运行主机的本地可靠磁盘，禁止 NFS/SMB 挂载）：
  - `${KARMA_DATA_DIR:-./data}:/app/data`（SQLite 数据库及轮转日志 `logs/server.log`）
  - `${KARMA_BACKUP_HOST_DIR:-./backups}:/app/backups`（服务端一致性增量备份目录，严格位于数据目录外部）
- 宿主机端口默认仅绑定环回地址 `127.0.0.1:${KARMA_HOST_PORT:-4173}:4173`，由反向代理统一终结 HTTPS。
- 环境变量全部通过外部 `.env` 注入（`env_file: .env`），禁止将任何密钥硬编码在 `compose.yaml`。

### DEPLOY-2-004：容器健康检查与优雅停机（重建零数据丢失）
- `GET /api/health` 保持匿名可访问与既有响应结构兼容，执行轻量数据库探活（`SELECT 1`），并在 `data` 中返回：
  - `status: 'ok'`
  - `version: CODE_VERSION`
  - `imageVersion: process.env.KARMA_IMAGE_VERSION ?? 'unversioned'`
  - 数据库不可用时返回 HTTP 503。
- `Dockerfile` 与 `compose.yaml` 均配置基于 Node 内置 `fetch('http://127.0.0.1:4173/api/health')` 的 `HEALTHCHECK`（无需在镜像中额外安装 `curl`）。
- `server/index.mjs` CLI 入口增加 `SIGTERM` 与 `SIGINT` 优雅停机处理（幂等防重入）：收到信号后调用 `app.close()`（停止定时器、等待正在执行的 `pushScan`/`autoBackupRun` 完成、关闭 HTTP 监听、调用 `db.close()`），正常退出 `0`；`compose.yaml` 配置 `init: true` 与 `stop_grace_period: 15s`。

### DEPLOY-2-005：反向代理配置示例与部署文档
- 提供两套主流 HTTPS 反向代理示例：
  - `deploy/Caddyfile.example`（零运维自动 HTTPS，透传上游压缩与缓存头）
  - `deploy/nginx.conf.example`（TLS 终结、`X-Forwarded-Proto`、12 MB 请求体上限以匹配服务端 10 MB `bodyLimit`、保留 `ETag` 与压缩头）
- 提供 `deploy/DEPLOYMENT.md`：覆盖新云服务器首次部署、镜像构建与版本升级、容器重建数据留存验证、离线镜像迁移及从旧 NAS 挂载平滑切换说明。

---

## 二、验收场景

1. **AC-DEP-01（Compose 配置校验）**：`docker compose config` 在 `.env.example`（或等价环境变量）下无语法或变量错误，正确解析镜像版本、独立数据/备份卷、环回端口、`healthcheck`、`init: true` 与 `stop_grace_period`。
2. **AC-DEP-02（健康检查与版本可见）**：`GET /api/health` 返回 200 及 `{ status: 'ok', version, imageVersion }`；当 SQLite 连接已关闭或探活失败时返回 503。
3. **AC-DEP-03（优雅停机）**：真实启动 `node server/index.mjs` 子进程并发送停机信号（或单元测试验证停机处理函数），服务等待 `app.close()` 完成后以退出码 `0` 退出，SQLite 完整关闭且不损坏数据。
4. **AC-DEP-04（容器重建数据不丢失）**：镜像不打包数据库文件（`.dockerignore` 排除 `data/`、`backups/`、`.env`）；重新创建容器后，挂载的宿主机 `data/karma-loop.sqlite` 完整保留并可正常读取历史记录（若本机 Docker 引擎运行则实测；否则说明待 Docker 引擎启动后复测）。
5. **AC-DEP-05（回归零破坏）**：`pnpm test:server`、`pnpm typecheck`、`pnpm build` 全部通过，Web 与 Android 登录/同步接口无回归。
