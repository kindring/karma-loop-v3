---
name: karma-loop-deploy-ops
description: >-
  Runbook and operational procedures for Karma Loop v3 deployment, NAS Staging
  fast updates, NAS Manager backups and data sync, Cloud Production versioned
  image releases, rollback, and offline recovery drills. Use this skill whenever
  the user asks to deploy a new feature, update NAS staging or cloud production,
  build and archive Docker images, sync cloud backups to local staging, roll
  back a release, or perform backup/restore maintenance.
---

# Karma Loop 部署与运维 Skill

本 Skill 规范 Karma Loop v3 的日常新功能发布、NAS Staging 快速更新、NAS Manager 备份与数据同步、云服务器正式发版及回滚/恢复演练。

> **安全铁律（任何步骤都不得违反）**
> - 严禁将任何密码、SSH 凭据、SES 密钥或 `KARMA_BACKUP_API_TOKEN` 写入仓库或日志。
> - 严禁直接复制或覆盖正在运行中的 SQLite 文件。
> - 严禁在云服务器 Production 开启 `KARMA_STAGING_HOT_RELOAD=1` 或运行 `server/staging-supervisor.mjs`。
> - 严禁向普通业务容器或 `karma-loop-manager` 挂载 `/var/run/docker.sock`。
> - 严禁未经用户明确确认操作/删除旧 NAS 目录 `X:\docker\karma-loop` 或覆盖生产数据库。

---

## 一、环境拓扑速查

| 环境 | 访问地址 | 宿主机路径 | 运行方式与职责 |
| :--- | :--- | :--- | :--- |
| **本机开发** | `http://127.0.0.1:4173` | `e:\0Project\item\karma-loop-v3` | `pnpm dev` 热更新编码与单测 |
| **NAS Staging（最新测试）** | `http://192.168.2.5:4273` | `X:\docker\karma-loop-ops\staging\` | `karma-loop-ops` 项目内，支持免重镜像快速更新 |
| **NAS Manager（备份运维）** | `http://192.168.2.5:4280` | `X:\docker\karma-loop-ops\manager\` | HTTPS 拉取云端快照、SHA-256 + SQLite 校验、GFS + 锁定保护、同步数据至 Staging |
| **NAS Restore（按需演练）** | `http://192.168.2.5:4373` | `X:\docker\karma-loop-ops\restore\` | `compose.yaml` 中 `profiles: ["restore"]`，默认不自启 |
| **NAS 镜像归档** | — | `X:\docker\karma-loop-images\<version>\` | 离线 `.tar.gz` + `.sha256` + `.meta.json` 长期归档 |
| **云服务器 Production** | `https://karma.kindring.cn` | `/srv/karma-loop/` | 原生 Docker Compose + Nginx HTTPS，按明确镜像版本号发布 |

---

## 二、开发新功能后的标准部署流程（4 步闭环）

### 第 1 步：本地验证（必做）

```powershell
pnpm typecheck
pnpm test:server
pnpm build
```

若改动涉及 `deploy/nas-manager/` 或 `deploy/deploy-staging.mjs`，额外运行：

```powershell
node --test deploy/nas-manager/manager.test.mjs deploy/deploy-staging.test.mjs
```

### 第 2 步：部署到 NAS Staging 真机测试（日常免重建镜像）

只要**未改动** `package.json` 生产依赖、`pnpm-lock.yaml`、`Dockerfile`、`server/staging-supervisor.mjs` 或 `server/db.mjs` 表结构/Schema 版本，直接一条命令秒级更新（自动识别 `X:\docker\karma-loop-ops\staging`）：

```powershell
# 自动判断更新范围（仅前端 0 重启 / 仅后端优雅重启 / 前后端联合切换）
pnpm deploy:staging --url http://192.168.2.5:4273

# 或显式指定模式：
pnpm deploy:staging --frontend --url http://192.168.2.5:4273
pnpm deploy:staging --server --url http://192.168.2.5:4273
pnpm deploy:staging --all --url http://192.168.2.5:4273
```

- **如需用云端最新真实数据测试新功能**：打开 `http://192.168.2.5:4280`（NAS Manager）-> 点击 **“拉取云端最新并同步至本地测试版”** -> 在 `http://192.168.2.5:4273` 验收（不影响云端生产库）。
- **测试翻车快速回退 Staging 代码**（绝不改动测试数据库）：
  ```powershell
  pnpm deploy:staging --rollback --url http://192.168.2.5:4273
  ```
- **触发守卫拦截时**：若命令提示依赖 / Dockerfile / Supervisor / 数据库 Schema 变更而被拒绝，请按下方第三节执行完整镜像构建（涉及 Schema 变更须先备份并做兼容/迁移验证）。

### 第 3 步：打包并归档正式版本镜像

确认 NAS Staging 验收无误后，分配明确的版本号（如 `v0.1.4` / `v1.0.0`，建议同步打 Git Tag），启动 Docker Desktop 后执行：

```powershell
node deploy/build-and-archive.mjs --version v0.1.4 --platform linux/amd64
```

脚本会在 `deploy/artifacts/` 生成：
- `karma-loop-v0.1.4-linux-amd64.tar.gz`
- `karma-loop-v0.1.4-linux-amd64.tar.gz.sha256`
- `karma-loop-v0.1.4-linux-amd64.tar.gz.meta.json`（含版本号、Git commit、架构、镜像 Digest、归档 SHA-256）

将以上 3 个文件同步留底至 NAS 归档目录 `X:\docker\karma-loop-images\v0.1.4\` 并复核 SHA-256。

### 第 4 步：云服务器正式更新与验收（`karma.kindring.cn`）

1. **升级前强制锁定备份（必做）**：
   - 打开 `http://192.168.2.5:4280` 点击 **“升级前保护备份（锁定）”**（备注本次升级目标版本）；
   - 或在云端执行：`sudo docker exec karma-loop node server/backup.mjs create --full --note "pre-v0.1.4"`。
2. **导入新版本镜像**（方式 A 离线包 / 方式 B 镜像仓库）：
   ```bash
   # 方式 A：上传归档包与 .sha256 到云端临时目录后校验导入
   sha256sum -c karma-loop-v0.1.4-linux-amd64.tar.gz.sha256
   gunzip -c karma-loop-v0.1.4-linux-amd64.tar.gz | sudo docker load

   # 方式 B（若后续接入 ACR/GHCR 镜像仓库）：
   # cd /srv/karma-loop && sudo docker compose pull
   ```
3. **更新版本号并重建容器**（只改 `KARMA_IMAGE_VERSION`，保留 `.env` 其余密钥与 `/srv/karma-loop/data` 数据卷）：
   ```bash
   cd /srv/karma-loop
   # 编辑 .env：KARMA_IMAGE_VERSION=v0.1.4
   sudo docker compose up -d
   ```
4. **上线验证**：
   ```bash
   curl -fsS https://karma.kindring.cn/api/health
   ```
   确认返回 `"status":"ok"` 且 `"imageVersion":"v0.1.4"`，并在浏览器/手机登录核对新功能与历史数据无误。
5. **版本回滚**（若上线发现异常）：
   - **无数据库 Schema 破坏**：将 `/srv/karma-loop/.env` 中 `KARMA_IMAGE_VERSION` 改回上一版本（如 `v0.1.3`），执行 `sudo docker compose up -d` 即可秒级回退。
   - **涉及数据库 Schema 变更**：先停止容器，将升级前在 NAS Manager 锁定的 `.sqlite.gz` 解压核验后替换回 `/srv/karma-loop/data/karma-loop.sqlite`（`chown 1000:1000`），再切回旧版镜像启动。

---

## 三、常见维护场景速查

### 1. 服务器与本地程序版本打包与切换（免重建镜像，零 SSH / 零 docker.sock）
若仅改动前端页面与服务端业务逻辑（未变动 `package.json` 生产依赖或 `server/db.mjs` 数据库 Schema），可使用纯 Node 24 程序包并在 Manager 网页端统一管理本地测试版与云端服务器版本：
```powershell
# 打包程序版本并自动入库到 NAS Manager（X:\docker\karma-loop-ops\manager\programs\）
pnpm release:program --version v0.1.7 --notes "本次更新说明"
```
打开 `http://192.168.2.5:4280` -> **服务器与本地程序版本管理**：
- 先点击 **“部署到本地测试版”** 在 `:4273` 验收；
- 验收无误后点击 **“部署到云服务器”**，云端 Supervisor 会校验依赖/Schema 指纹后优雅切换并自动核验健康检查（失败自动回滚）；
- 下方 **“切换目标环境实际运行版本”** 支持随时对本地测试版或云服务器一键切换/回滚至任意已安装历史版本或基础镜像 `builtin`（绝不改动数据库）。

### 1B. 更新 NAS Staging 基础镜像（新增 npm 依赖 / 改 Dockerfile / 改数据库 Schema 时）
1. 运行 `node deploy/build-and-archive.mjs --version vX.Y.Z --platform linux/amd64` 并拷贝归档到 `X:\docker\karma-loop-images\vX.Y.Z\`。
2. 在 UGOS **Docker -> 镜像 -> 导入** 导入该 `.tar.gz`。
3. 更新 `X:\docker\karma-loop-ops\.env` 中的 `STAGING_IMAGE_VERSION=vX.Y.Z`，在 UGOS **Docker -> 项目 -> `karma-loop-ops`** 点击重建。

### 2. 更新 NAS Manager 自身（已支持秒级热更新，免重建镜像）
`karma-loop-ops` 中 `karma-loop-manager` 通过挂载 `./manager/app` + `./manager/runtime` 并运行 `src/manager-supervisor.mjs`，支持免重建 Docker 镜像秒级热更新：
```powershell
# 推送最新 Manager 代码与界面到 NAS 并自动健康检查
pnpm deploy:manager --url http://192.168.2.5:4280

# 如需回滚 Manager 上一版本（不动配置与归档）
pnpm deploy:manager --rollback --url http://192.168.2.5:4280
```
仅在需要更换底层 Node 基础镜像时，才需重打包 `karma-loop-manager` 镜像并在 UGOS 导入重建。

### 3. 离线恢复演练（绝不触碰生产库）
1. 从 `http://192.168.2.5:4280` 下载目标归档（或直接取 `X:\docker\karma-loop-ops\manager\archives\<id>.sqlite.gz`）。
2. 解压为 `X:\docker\karma-loop-ops\restore\data\karma-loop.sqlite`（确认权限属主 `1000:1000`）。
3. 启动 `karma-loop-restore`（`docker compose --profile restore up -d`），访问 `http://192.168.2.5:4373` 登录核对数据；演练完毕后停止容器并清理 `restore/data` 临时副本。

### 4. Android APK 打包、Manager 托管与推送发布
- **仅改服务端 / 换云服务器 IP（稳定域名 `https://karma.kindring.cn` 不变）**：**无需**重打或重装 APK。
- **正式签名 APK 编译入库（由 Manager 统一托管与推送）**：
  ```powershell
  # 1. 自动递增 versionCode、同步 Capacitor、正式签名构建并自动同步入库到 NAS Manager（X:\docker\karma-loop-ops\manager\apks）
  pnpm app:release --version 1.0.1 --bump --notes "本次更新说明"

  # 2. 若已编好包，免重新编译直接同步最新正式包入库到 Manager（默认 --target manager）：
  pnpm app:push

  # （也可直接通过 CLI 跳过界面推到指定环境）
  pnpm app:push --target staging --token <KARMA_RELEASE_API_TOKEN>
  pnpm app:push --target prod --token <KARMA_RELEASE_API_TOKEN>
  ```
- **由 NAS Manager 图形化推送发布（`http://192.168.2.5:4280`）**：
  - 打开 Manager -> **Android 正式签名 APK 仓库与推送发布**，即可看到所有已归档正式签名 APK；
  - 点击 **“推送到 Staging”** 先在测试版验收，再点击 **“推送发布到云端”**（Manager 自动校验本地与远端 SHA-256 一致，并可随时在下方线上版本列表一键回滚推荐版本或下架）。
- **网页端下载与新版提示**：主网页端保持只读清爽，登录页底部与 **设置 -> 关于应用** 提供公开 APK 下载；当 Manager 推送新版本后，Web 端顶部自动弹出轻量可关闭的“新版 App”下载提示（原生 Android App 内自动隐藏）。
- **签名密钥安全**：正式签名密钥位于本地未入库的 `android/karma-loop-release.jks` 与 `android/keystore.properties`，长期归档副本独立存于 NAS `X:\docker\karma-loop-keystore\`（与 Manager 挂载目录物理隔离），严禁提交 Git。

---

## 四、关联脚本与文档

- 快速更新脚本：[deploy-staging.mjs](../../../deploy/deploy-staging.mjs)
- 镜像构建与归档脚本：[build-and-archive.mjs](../../../deploy/build-and-archive.mjs)
- NAS 单项目编排：[deploy/nas-ops/compose.yaml](../../../deploy/nas-ops/compose.yaml)
- 云服务器部署清单：[CLOUD-DEPLOYMENT-CHECKLIST.md](../../../deploy/CLOUD-DEPLOYMENT-CHECKLIST.md)
- 运维架构规格：[simplified-long-term-deploy.spec.md](../../../design/deploy/simplified-long-term-deploy.spec.md)
