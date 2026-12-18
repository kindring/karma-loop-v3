# Karma Loop — 网页下载 APK 与 App 发版管理工具 Spec

- **状态**：已确认，已实现
- **核心原则**：最小充分、不改动业务数据 Schema、APK 文件不打入 Docker 镜像、零新增第三方重型依赖。

---

## 一、总体方案

由 **服务端发布托管** + **网页端下载与管理界面** + **本地一键编译发版 CLI（`pnpm app:release`）** 三部分组成：

1. **APK 文件独立持久化（REL-001）**：
   - 存放目录由可选环境变量 `KARMA_RELEASES_DIR` 指定，默认 `<dirname(KARMA_DATA_FILE)>/releases`（云端即 `/srv/karma-loop/data/releases`，自动随现有数据卷持久化，无需修改云服务器挂载即可启用；同时不进入 SQLite，也不参与 `backup-service` 的数据库快照打包，避免备份膨胀）。
   - 目录结构：
     - `releases/manifest.json`：版本索引（`id`、`versionName`、`versionCode`、`channel` (`stable`|`beta`)、`fileName`、`sizeBytes`、`sha256`、`releaseNotes`、`publishedAt`、`isLatest`）
     - `releases/files/<id>.apk`：原子写入（`.tmp -> rename`），严格校验扩展名与 ZIP/APK 魔数（`PK\x03\x04`）及路径防穿越。
   - **容量上限**：上传路由独立配置 `bodyLimit: 50 * 1024 * 1024`（50 MB）；同步更新 Nginx/Caddy 示例与云端反代说明将 APK 上传上限调整至 `50m`。

2. **服务端 API 设计（REL-002）**：
   - **公开只读接口（用于网页下载与后续 App 检查更新）**：
     - `GET /api/app-releases/latest`：返回当前最新推荐版本元数据（含 `downloadUrl`、`versionName`、`versionCode`、`sizeBytes`、`sha256`、`releaseNotes`、`publishedAt`）；无已发布版本时返回 `{ latest: null }`。
     - `GET /api/app-releases`：返回已发布版本列表（按时间倒序）。
     - `GET /api/app-releases/:id/download`：流式返回 `.apk`（`Content-Type: application/vnd.android.package-archive`、`Content-Disposition: attachment; filename="karma-loop-<versionName>.apk"`、`X-Release-Sha256`、`Cache-Control: public, max-age=3600`；现有 `http-cache.mjs` 自动跳过二进制二次压缩）。
   - **管理员发版接口（主管理员登录会话 `requireBackupAdmin` 或独立发布令牌 `KARMA_RELEASE_API_TOKEN` >= 32 字符，与备份令牌隔离）**：
     - `POST /api/app-releases`：上传 `.apk` 并写入元数据（接收二进制流 `application/vnd.android.package-archive` / `application/octet-stream`，元数据通过 `X-Release-Version-Name`、`X-Release-Version-Code`、`X-Release-Channel`、`X-Release-Notes`（Base64/UTF-8 编码）传入，零新增 multipart 依赖！），默认自动设为最新（可传 `X-Release-Set-Latest: 0` 仅上传不切最新）。
     - `POST /api/app-releases/:id/set-latest`：将指定历史版本设为当前推荐下载版本（支持一键回滚）。
     - `DELETE /api/app-releases/:id`：删除指定历史版本并清理 `.apk` 文件（若删掉当前最新，自动回退次新版本或置空）。

3. **网页端下载入口与新版提示（REL-003，克制不打扰）**：
   - **登录页（`AuthPage.tsx`）底部**：仅在 Web 浏览器端（`!isNativeApp()`）且存在已发布最新 APK 时显示一行轻量下载入口（`下载 Android 客户端 vX.Y.Z · 6.2 MB`）。
   - **设置 -> 关于应用（`SettingsAppReleaseCard.tsx`）**：仅保留公开只读的 **Android 客户端** 下载卡片，展示最新版本号、大小、更新时间、更新说明、SHA-256 摘要与“下载 APK”按钮（无发版表单，保持主应用清爽）。
   - **网页端新版 App 提示（`AppUpdateNotice.tsx`，挂载于 `AppLayout.tsx`）**：仅在 Web 浏览器端（`!isNativeApp()`）检查 `/api/app-releases/latest?channel=stable`；若存在已发布版本且其 `id` 与本地 `localStorage` 已忽略的版本不同，在界面上方展示轻量可关闭提示条（`发现新版 Android App · vX.Y.Z` +“立即下载”+ 关闭）；点击关闭或下载后记住当前 `id`，直到服务端发布新版本才会再次提示。原生 Capacitor App 内始终隐藏。

4. **NAS Manager 图形化发版管理界面（REL-004）**：
   - 将图形化 App 发版管理统一收口在 **NAS Manager（`deploy/nas-manager/`，默认端口 `4280`）**，主应用前端不暴露运维上传界面。
   - 凭据独立加密存储：`settings.json` 中 `releaseTokenEnc`（对应 `KARMA_RELEASE_API_TOKEN`）与 `backupTokenEnc` 严格隔离，支持界面配置、掩码展示与单独清除。
   - Manager 后端提供同源登录态保护的发版代理接口（支持切换 `target=production|staging`）：
     - `GET /api/app-releases`：拉取目标环境已发布列表
     - `POST /api/app-releases`：接收浏览器二进制 `.apk` 上传（上限 50 MB），附带加密保存的 `KARMA_RELEASE_API_TOKEN` 转发到目标环境并记录审计日志
     - `POST /api/app-releases/:id/set-latest`：一键切换推荐版本（秒级回滚）
     - `DELETE /api/app-releases/:id`：删除历史版本
   - Manager Web UI 新增 **Android App 发版管理** 卡片：支持切换云端生产 / 本地 Staging 测试版、选择 `.apk` 上传并填写版本号/versionCode/渠道/更新说明、查看列表与一键设为最新/下载/删除。

5. **本地一键编译与快捷推送 CLI（`pnpm app:release` & `pnpm app:push`，REL-005）**：
   - 脚本：`deploy/release-apk.mjs`，命令：
     - `pnpm app:release`：改 `android/app/build.gradle` 版本号 -> `pnpm build` -> `cap sync android` -> Gradle 正式签名构建 -> 校验 SHA-256 并归档至 `deploy/artifacts/apk/` 与 NAS `X:\docker\karma-loop-apks\`；带 `--publish` 时直接上传发布。
     - `pnpm app:push`（`node deploy/release-apk.mjs --push-only`）：**免重新编译**，直接推送指定 `--apk` 或自动选取 `deploy/artifacts/apk/` 最新已归档 `.apk`（自动读取同名 `.meta.json` 中的版本号、versionCode 与更新说明），支持 `--target prod|staging` 或 `--url` 与 `--token`（或环境变量 `KARMA_RELEASE_URL` / `KARMA_RELEASE_API_TOKEN`），上传后自动复核 SHA-256 一致。

---

## 二、验收场景

- **AC-REL-01（上传与校验）**：主管理员或 `KARMA_RELEASE_API_TOKEN` 可上传有效 `.apk` 并写入 `manifest.json`；非 APK 文件或未鉴权请求被拒绝（400/401/403）；备份令牌 `KARMA_BACKUP_API_TOKEN` 无法调用发版接口。
- **AC-REL-02（下载与回滚）**：公开访问 `GET /api/app-releases/latest` 与 `GET /api/app-releases/:id/download` 返回正确字节与 `X-Release-Sha256`；调用 `set-latest` 可即时回滚网页端默认下载版本。
- **AC-REL-03（网页端展示与新版提示）**：Web 端登录页底部与设置“关于应用”页提供只读 APK 下载入口；有新版本发布时 Web 端展示轻量“发现新版 App”提示且关闭后按版本 `id` 记住不再重复打扰；原生 Capacitor App 内不展示下载或更新提示。
- **AC-REL-04（Manager 图形发版与 CLI 推送）**：NAS Manager 界面支持独立保存 `KARMA_RELEASE_API_TOKEN` 并对云端/Staging 图形化上传 APK、设为最新、删除；`pnpm app:release` 与 `pnpm app:push` 单测覆盖版本号递增、最新归档自动发现、APK 归档元数据生成与 HTTPS 推送校验。
- **AC-REL-05（回归零破坏）**：`pnpm test:server`、`pnpm typecheck`、`pnpm build` 全部通过；SQLite 数据与现有备份逻辑完全不受影响。
