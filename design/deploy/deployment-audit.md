# Karma Loop 第一阶段：现有部署审计报告

- **审计日期**：2026-12-08
- **审计范围**：本仓库 (`e:\0Project\item\karma-loop-v3`) 与当前 NAS 生产部署目录 (`X:\docker\karma-loop`)
- **审计方式**：只读检查，未修改任何生产数据库或 NAS 运行配置；所有密钥均已脱敏。
- **架构前提**：保持 React + Fastify + SQLite (`node:sqlite`) + Capacitor 技术栈不变，不改动业务数据结构与计算规则。

---

## 一、10 项部署现状审计

### 1. 前端与服务端构建方式

- **前端构建**：`pnpm build`（即 `tsc -b && vite build`，见 `package.json`），产物输出至 `dist/`。
  - 当前 `dist/` 总计约 **3.7 MB**（88 张手绘 `.webp` 约 2.63 MB，`.js` 约 895 KB，`.css` 约 123 KB，`.svg` 约 70 KB，`.json` 约 32 KB）。
  - 服务端生产模式下直接由 `@fastify/static` 托管 `dist/`，并启用分档 `Cache-Control` 与 Node 24 原生 `zlib` Brotli/Gzip 压缩（`server/http-cache.mjs`）。
- **服务端构建**：纯 ESM JavaScript（`"type": "module"`，位于 `server/*.mjs`），**无需编译/转译步骤**，无原生 C++ 插件编译依赖（使用 Node 24 内置 `node:sqlite`）。
- **现状问题**：`package.json` 的 `dependencies` 混合了前端包（`react`、`zustand`、`@capacitor/*` 等）与服务端包（`fastify`、`@fastify/static`、`web-push`、`tencentcloud-sdk-nodejs-ses`）；在容器多阶段构建中直接执行 `pnpm install --prod --frozen-lockfile` 虽无编译开销，但需注意不应在容器运行时联网安装依赖。

### 2. 当前生产启动命令

- **仓库定义**：`pnpm start` -> `node server/index.mjs`（默认监听 `HOST=127.0.0.1`、`PORT=4173`）。
- **NAS 现网 (`X:\docker\karma-loop\docker-compose.yaml`)**：
  - 通过宿主机只读挂载 `./server:/app/server:ro`、`./dist:/app/dist:ro`、`./package.json`、`./pnpm-lock.yaml`，并在容器启动命令中执行：
    `sh -c "pnpm install --prod --frozen-lockfile && exec node server/index.mjs"`
- **主要风险**：
  1. **强依赖外网启动**：每次容器重启/重建都会实时访问 npm registry 执行 `pnpm install`，断网或源抖动会导致服务起不来。
  2. **镜像与代码版本脱节**：构建产物 `dist/` 与 `server/` 来自外部目录挂载，`KARMA_IMAGE_VERSION` 未注入（日志显示 `unversioned`），无法按镜像版本追踪与回滚。
  3. **缺少优雅停机**：`server/index.mjs` CLI 入口未监听 `SIGTERM`/`SIGINT` 调用 `app.close()`，容器重建或停机时可能打断正在进行的自动备份或未正常关闭 SQLite 句柄。

### 3. Node.js 及依赖版本

- **项目要求**：`package.json` 声明 `engines.node >= 24.15.0`，`packageManager: pnpm@11.19.0`。
- **本机实测**：Node `v24.18.1`、pnpm `11.19.0`、Docker CLI `29.1.3`（当前 Windows 宿主机的 Docker Desktop Linux 引擎未启动）。
- **核心服务端依赖**：`fastify@5.12.8`、`@fastify/static@10.1.6`、`web-push@3.6.7`、`tencentcloud-sdk-nodejs-ses@^4.1.271`，SQLite 与压缩均使用 Node 24 内置模块（`node:sqlite`、`node:zlib`）。

### 4. SQLite 实际文件位置

- **路径解析逻辑**（`server/index.mjs` 第 259–260 行）：优先读取 `KARMA_DATA_FILE`，未设置时默认 `<rootDir>/data/karma-loop.sqlite`。
- **本地工作区**：`data/karma-loop.sqlite`（372,736 B，另存有 2 个历史遗留文件 `karma-loop-deploy.sqlite`、`karma-loop-deploy-current.sqlite` 与 `data/logs/`）。
- **NAS 现网**：`X:\docker\karma-loop\data\karma-loop.sqlite`（409,600 B，活跃生产库，另含历史副本与 `logs/server.log`）。
- **日志目录耦合**：服务端日志文件写于 `dirname(KARMA_DATA_FILE)/logs/server.log`（按大小轮转、保留 7 天，见 `server/rotating-log.mjs`），随数据卷一并持久化。

### 5. SQLite Journal Mode 与完整性状态

- **代码配置**（`server/db.mjs` 第 116–117 行）：
  - 打开连接设置 `timeout: 5000`，仅执行 `PRAGMA foreign_keys = ON`。
  - **未启用 WAL 模式**。
- **本地库只读 PRAGMA 实测**：
  - `journal_mode = delete`
  - `synchronous = 2`（`FULL`）
  - `integrity_check = ok`
- **评估与建议**：
  - 现有 `node:sqlite` 在线备份 API (`sqliteBackup`) 在 `delete` 与 `WAL` 模式下均能产出一致性快照；`delete` 模式下单文件拷贝最简单，但并发读/备份期间写锁竞争略高。
  - **本阶段不擅自改动生产库 Journal Mode**；待后续第三阶段制定生产备份方案时，再决定保持 `delete` 或统一在本地磁盘启用 `WAL`（并严格遵守“禁止通过网络文件系统挂载运行中 SQLite”约束）。

### 6. 现有数据库备份与恢复功能

项目已内置完整的服务端一致性备份体系（`server/backup-service.mjs`、`server/backup.mjs`、`server/routes/backups.mjs`）：

- **一致性保障**：基于 Node 24 `node:sqlite` 原生在线备份 `backup()` API，可在服务运行期间生成一致快照，不依赖直接拷贝热数据库文件。
- **增量链式机制**：全量 gzip 快照（`.base.sqlite.gz`）+ 账号修订号增量 JSON（`.delta.json.gz`），支持定时自动备份（默认 `KARMA_BACKUP_INTERVAL_MINUTES=60`，无数据变更自动跳过）、链长上限（默认 `KARMA_BACKUP_MAX_CHAIN=12`）、SHA-256 校验（`pnpm backup verify`）以及恢复前自动生成安全备份。
- **隔离防呆**：`assertBackupDirOutsideData` 强制校验备份目录不可位于数据目录内部。
- **单文件导出**：同时支持 `pnpm backup -- /path/out.sqlite` 导出标准单文件 SQLite 快照。
- **NAS 现网发现**：
  - `X:\docker\karma-loop\docker-compose.yaml` 中备份卷挂载路径存在拼写笔误（`kamra-loop` 而非 `karma-loop`），且未显式声明 `KARMA_BACKUP_DIR=/app/backups`（目前依靠 `defaultBackupDirFor` 隐式推导出 `/app/backups`）。

### 7. 环境变量与认证密钥

完整审计 `server/*.mjs` 全部 20 个环境变量：

| 分类 | 变量名 | 作用与安全要求 |
| :--- | :--- | :--- |
| 运行与网络 | `HOST`, `PORT` | 容器内应绑定 `0.0.0.0:4173`，宿主机仅暴露 `127.0.0.1:<port>:4173` 给反向代理 |
| 数据与备份 | `KARMA_DATA_FILE`, `KARMA_BACKUP_DIR`, `KARMA_BACKUP_INTERVAL_MINUTES`, `KARMA_BACKUP_MAX_CHAIN`, `KARMA_BACKUP_ADMIN_EMAIL` | 数据卷与备份卷独立挂载 |
| 安全与跨域 | `KARMA_SECURE_COOKIE`, `KARMA_CORS_ORIGINS` | HTTPS 反向代理后必须设置 `KARMA_SECURE_COOKIE=1`；`KARMA_CORS_ORIGINS` 可按需追加额外允许来源 |
| 版本追踪 | `KARMA_IMAGE_VERSION` | 由镜像构建参数注入并写入启动诊断日志与健康检查 |
| 邮件验证码 | `MAIL_PROVIDER`, `TENCENT_SES_SECRET_ID`, `TENCENT_SES_SECRET_KEY`, `TENCENT_SES_REGION`, `TENCENT_SES_FROM_EMAIL`, `TENCENT_SES_TEMPLATE_ID`, `MAIL_CODE_SECRET` | 启用 `tencent-ses` 时 `MAIL_CODE_SECRET` 须为 >= 32 字符稳定随机密钥 |
| Web Push（可选） | `KARMA_VAPID_PUBLIC_KEY`, `KARMA_VAPID_PRIVATE_KEY`, `KARMA_VAPID_SUBJECT` | 可选，用于浏览器推送提醒 |

- **高危安全发现（NAS 现网）**：
  1. `X:\docker\karma-loop\docker-compose.yaml` 将 `TENCENT_SES_SECRET_ID`、`TENCENT_SES_SECRET_KEY`、`MAIL_CODE_SECRET` **明文硬编码在 Compose 文件内**，存在误提交或备份泄漏风险；必须迁出至独立 `.env` 文件（`chmod 600`）且严禁入库。
  2. NAS 现网配置 `KARMA_SECURE_COOKIE="0"`；上线 HTTPS 域名后必须切换为 `1`。
  3. 仓库既有 `.env.example` 缺失 `KARMA_CORS_ORIGINS`、`KARMA_IMAGE_VERSION` 与可选 `KARMA_VAPID_*` 注释项。

### 8. 用户上传文件与主题素材位置

- **用户上传文件**：**无独立用户上传二进制文件**。所有用户业务数据（习惯、打卡、账单、事件、愿望、花束、周记、主题选择）均以 JSON 保存在 SQLite `account_data.payload` 中。
- **主题与手绘素材**：全部静态资产位于 `public/art-packs/*`、`public/karma-assets/*`、`public/icon-*.png`，构建时直接打包进 `dist/`（同时同步进 Android APK `assets/public`），**无需额外的用户上传持久化卷**。
- **轻微冗余**：`public/` 下有 3 个历史小压缩包（共约 17.8 KB）会随构建进入 `dist/`，不影响运行，后续可按需清理。

### 9. Android APK 签名与服务地址配置

- **包名与 SDK**（`android/app/build.gradle`）：`applicationId "com.karmaloop.app"`，`compileSdk 36`、`targetSdk 36`、`minSdk 24`、`versionCode 1`、`versionName "1.0"`。
- **签名现状**：当前仅配置了默认 Debug 签名，尚未配置正式 Release 签名密钥库（按规划归属第四阶段统一建立 Release/Dev 双版本构建与密钥归档）。
- **服务地址与迁移兼容性**：
  - APK **未硬编码任何云服务器 IP 或固定地址**。
  - 服务器地址由客户端动态配置并持久化（`src/lib/native/serverConfig.ts`），Release 强制 HTTPS（`AndroidManifest.xml` 中 `usesCleartextTraffic="false"`），Bearer Token 存储于 Android Keystore 硬件安全存储（`SecureTokenPlugin.java`）。
  - **结论**：只要 Android 正式版连接稳定 HTTPS 域名，未来更换云服务器或切换至 NAS 仅需更新 DNS 解析，**无需重新打包或重装 APK**。

### 10. 当前 Docker 及部署脚本实现

- **Git 仓库现状**：仓库内原本**无** `Dockerfile`、`.dockerignore`、`compose.yaml`、反向代理配置及生产部署文档。
- **NAS 现网现状**（`X:\docker\karma-loop`）：
  - 仅存在临时 8 行 `Dockerfile`（无多阶段构建、无产物固化、启动时 `pnpm install`、以 root 运行、无 `HEALTHCHECK`）。
  - 同时存在 `compose.yaml` 与 `docker-compose.yaml` 两份容易混淆的配置，通过 `127.0.0.1:6173:4173` 经 `frpc` 穿透暴露。

---

## 二、风险汇总与分阶段处置边界

| 风险项 | 等级 | 处置阶段 |
| :--- | :---: | :--- |
| 容器启动时联网执行 `pnpm install`，无法离线/确定性重建 | 高 | **第二阶段（本次实施）** |
| 密钥硬编码在 Compose 文件而非隔离 `.env`，`KARMA_SECURE_COOKIE=0` | 高 | **第二阶段（本次提供标准 `.env.example` 与规范；生产切换按文档执行）** |
| CLI 未监听 `SIGTERM`/`SIGINT` 调用 `app.close()`，容器重建可能中断 SQLite/备份 | 高 | **第二阶段（本次补齐优雅停机）** |
| 仓库缺少标准镜像构建、版本标记、健康检查与反向代理示例 | 中 | **第二阶段（本次实施）** |
| NAS 备份目录拼写 `kamra-loop` 及自动化拉取/校验/演练脚本 | 中 | 第三阶段（待确认后实施） |
| SQLite `journal_mode=delete` 评估、Dev/Prod 隔离、Android Release 签名与双开 | 中 | 第三/四阶段（待确认后实施） |
| 标准发布/回滚脚本与迁移/灾备手册 | 中 | 第五阶段（待确认后实施） |

---

## 三、现网保护声明

本审计全程仅执行只读检查：
- **未修改** `X:\docker\karma-loop` 下任何文件或运行中容器；
- **未修改** `data/karma-loop.sqlite` 或任何历史备份；
- 生产环境从旧 NAS 挂载方式平滑迁移至标准容器镜像时，只需按第二阶段部署文档将原有 `data/` 与 `backups/` 目录挂载至新容器对应路径即可完整保留历史数据。
