# 任务交接单：Karma Loop Android App · Phase 1C（安全认证与跨设备云同步）

- **状态**：已确认，可实现（用户已确认启动 Phase 1C，并确认 `activePlanId`/`themeId` 并发修改时保留本机偏好）
- **待确认问题**：无
- **依据规格**：[android-app.spec.md](file:///e:/0Project/item/karma-loop-v3/design/app/android-app.spec.md) 第 4 节（规则 `APP-1C-001` – `APP-1C-004`、`SYNC-PREF-001`）

## 允许修改范围
- 服务端最小安全扩展：
  - `server/auth-service.mjs`（`readToken` 优先读取 `Authorization: Bearer <token>`，回退既有 Cookie；`issueSession` 返回 token；新增 `isNativeClientRequest` 仅作响应格式协商）
  - `server/account-service.mjs`（登录/注册/初始化仅在请求头带 `X-Karma-Client: native-app` 时在响应体附带 `sessionToken`）
  - `server/index.mjs`（精确白名单 CORS 中间件 + `GET /api/health` 连通性探测端点）
  - `server/native-auth.test.mjs`（新增测试覆盖 Bearer 认证、Web 不暴露 Token、白名单 CORS 与拒绝未知源、`/api/health`）
- Android Keystore 安全存储与传输层：
  - `android/app/src/main/java/com/karmaloop/app/SecureTokenPlugin.java`（新增：基于 `AndroidKeyStore` AES-256-GCM 硬件密钥库加密存储 Bearer Token）
  - `android/app/src/main/java/com/karmaloop/app/MainActivity.java`（注册 `SecureTokenPlugin`）
  - `src/lib/native/secureToken.ts`（新增：Keystore 插件 TS 封装，Web 端空实现）
  - `src/lib/native/serverConfig.ts`（新增：非敏感服务器地址与最近云账号元数据持久化、Release 强制 HTTPS 校验）
  - `src/lib/api.ts`（Web 端保持原样；Native 端走 `CapacitorHttp` 拼接 `serverOrigin` + `Authorization: Bearer` + `X-Karma-Client: native-app`）
- 三方同步状态机加固与 UI 入口：
  - `src/lib/mergeAccountData.ts` & `src/lib/mergeAccountData.test.ts`（落地 `SYNC-PREF-001`：`themeId`/`activePlanId` 双端并发修改保留本机偏好）
  - `src/lib/accountSync.ts` & `src/lib/accountSync.test.ts`（扩展 `offline` / `auth_expired` 状态、接入可选 `AccountRepository` 持久化基线、`409` 合并后 `merged === remote` 幂等短路、前台/联网后台静默对账）
  - `src/app/AccountContext.tsx`、`src/app/App.tsx`（原生端云账号缓存秒开 + 后台静默同步 + 本地↔云端平滑切换与本机数据合并导入）
  - `src/features/account/AccountSettingsCard.tsx`、`src/features/account/SyncBanner.tsx`、`src/features/settings/SettingsPage.tsx`（服务器地址配置/连通性测试、登录/重登、同步状态与立即同步按钮）

## 验收场景
1. **安全边界**：Bearer Token 仅经 Android Keystore AES-256-GCM 加密落盘，绝不出现在 `localStorage`；Web 浏览器登录响应不含 `sessionToken`；Release 构建拒绝非 HTTPS 服务器地址；服务端 CORS 仅放行白名单源。
2. **三方同步与并发**：单测覆盖 Bearer 登录/读写/登出、409 丢包重试幂等短路、`offline` / `auth_expired` 状态保留本地草稿、`themeId`/`activePlanId` 并发修改保留本机偏好、删除与修改冲突保护。
3. **真机与 Web 回归**：ESLint、`pnpm typecheck`、`pnpm cap:sync`、全部前端单测与 `pnpm test:server` 全绿；编译更新 APK 并安装到真机 `22041211AC` 验证离线秒开与本地/云端切换零崩溃。
