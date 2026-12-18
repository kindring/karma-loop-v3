# App Spec: Karma Loop Android App 架构与实现规格（修订版 v2）

- **状态**：已根据架构审查反馈修订（**Phase 1A 已批准实施**；Phase 1B / 1C 待 Phase 1A 验收后再确认进入）
- **关联意图**：[android-app.intent.md](file:///e:/0Project/item/karma-loop-v3/design/app/android-app.intent.md)
- **技术路线**：Capacitor 8.x（锁定稳定版）+ 现有 React 19 / Vite 7 / Tailwind v4 / Zustand 前端 + 可选 Fastify 5 / SQLite 后端

---

## 1. 锁定技术版本与官方工具链基线

### 1.1 Capacitor 8.x 锁定版本（已向 npm Registry 核实）
禁止盲目升级至 Capacitor 9.x 或混装跨大版本插件。

| 阶段 | 包名 | 锁定版本 | 用途 |
| --- | --- | --- | --- |
| **Phase 1A** | `@capacitor/core` | `8.6.3` | 运行时核心 + 内置 `SystemBars` Edge-to-Edge API |
| **Phase 1A** | `@capacitor/cli` | `8.6.3` | `cap sync` / `cap add android`（devDependency） |
| **Phase 1A** | `@capacitor/android` | `8.6.3` | Android 官方原生工程模板与 Bridge |
| **Phase 1A** | `@capacitor/app` | `8.1.2` | Android 返回键监听、前后台生命周期、URL Deep Link |
| **Phase 1A** | `@capacitor/splash-screen` | `8.0.2` | 启动页控制（首屏就绪后平滑隐藏） |
| **Phase 1B** | `@capacitor/filesystem` | `8.1.6` | 应用私有目录原子 JSON 快照读写（Phase 1B 引入） |
| **Phase 1C** | Android Keystore 安全存储桥 | 待 Phase 1C 锁定 | 仅存储 Bearer Token，不落普通 Preferences/LocalStorage |
| **Phase 2A** | `@capacitor/local-notifications` | `8.3.1` | 计时器本地通知提醒（Phase 2A 引入） |
| **Phase 2B** | `@capacitor/haptics` / `@capacitor/share` | `8.0.2` / `8.0.3` | 触觉反馈与原生系统分享（Phase 2B 引入） |

### 1.2 Android 原生工具链要求与本机实测审计
Capacitor 8.6.3 官方 Android 模板基线：
- **JDK**：**JDK 21**（必需）
- **Android SDK**：**compileSdk / targetSdk = 36**，搭配 `build-tools;36.0.0` 及模板对应 Gradle / AGP
- **Edge-to-Edge**：使用 Capacitor 8 内置 `SystemBars`（不再混用废弃的旧版 StatusBar 硬覆盖模式）

**本机（Windows）环境实测结果（2026-12-07）**：
- `C:\Users\24601\AppData\Local\Android\Sdk`：**已存在**（含 `cmdline-tools/latest`、`platform-tools` `adb 35.0.1`、`emulator`、AVD `Pixel_3a_API_34_extension_level_7_x86_64`）
- `platforms`：`android-29`、`android-34`；`build-tools`：`34.0.0` → **缺 `platforms;android-36` 与 `build-tools;36.0.0`**（可通过已有 `sdkmanager` 安装）
- `JAVA_HOME` / JDK：PATH 为 Java 9.0.1，Android Studio `jbr` 为 OpenJDK 17.0.6 → **缺 JDK 21**（需安装 Temurin/OpenJDK 21 并指向局部 `JAVA_HOME` 后方可编译 APK）

---

## 2. Phase 1A：原生外壳与可安装 APK（当前已批准）

> **Phase 1A 范围铁律**：仅搭建原生外壳、配置 SystemBars/安全区/键盘/返回键/启动页与图标、复用现有 `dist/`、验证五大页面与 Web 回归。**严禁在 Phase 1A 内重构 `storage.ts`、`accountSync.ts` 或 `server/` 认证/同步逻辑。**

- **`APP-1A-001` 工程与打包配置**：
  - 新增 `capacitor.config.ts`（`appId: 'com.karmaloop.app'`，`appName: 'Karma Loop'`，`webDir: 'dist'`，`android.adjustMarginsForEdgeToEdge: 'auto'` 或显式 `SystemBars` 策略，见下）。
  - 复用 `pnpm build` 生成的 `dist/`，通过 `pnpm cap:sync` 同步至 `android/`；不改变现有 Web 构建输出与路由。
- **`APP-1A-002` SystemBars 与现代 Android Edge-to-Edge**：
  - 使用 `@capacitor/core` 内置 `SystemBars` 插件（`SystemBars.setStyle`），遵循 Capacitor 8 官方 Edge-to-Edge 模式（Android 15/16 不依赖已废弃的 `window.setStatusBarColor`）：
    - 5 套主题背景均属浅色柔粉彩，统一将系统栏图标设为深色内容风格（`SystemBarsStyle.Light`），页面根背景色（`var(--color-page)`）自然延伸至系统栏区域；
    - 顶部内容区与底部导航栏正确消费系统栏安全区 inset（`--kl-safe-top`、`--kl-safe-bottom`），避免与状态栏、手势导航条重叠。
  - 在 `applyAppTheme(themeId)` 中同步更新 `<meta name="theme-color">` 并触发原生 `SystemBars` 样式同步（Web 端无副作用）。
- **`APP-1A-003` Android 硬件/手势返回键分级栈**：
  - 新增 `src/lib/native/backButton.ts`：
    1. 优先触发最顶层已注册的弹层关闭回调（Modal / Bottom Sheet / Dialog）；
    2. 若处于二级视图或历史栈可回退（如习惯月历、总月历、设置子页 `?section=...`、周报详情 `/records/weekly`、具体计划 `?plan=...`）→ 回退上一级；
    3. 若处于非 `/today` 的主路由（`/habits`、`/records`、`/shop`、`/settings`）→ 导航回 `/today`；
    4. 已在 `/today` 顶层 → 弹出轻量 Toast「再按一次退出 Karma Loop」，2 秒内再次按下调用 `App.exitApp()`。
- **`APP-1A-004` 键盘与安全区**：
  - 保持 Android `windowSoftInputMode="adjustResize"` 与现有 `useVisualViewport` 兼容，验证新建习惯弹窗与记账 Bottom Sheet 弹出输入法时保存按钮可达、不被系统导航条遮挡。
- **`APP-1A-005` 启动页与图标**：
  - 复用现有手绘风格图标生成 Android Adaptive Icon（暖米白背景 `#f4f5f0` + 前景图形）与冷启动 `SplashScreen`，首屏渲染完成后隐藏启动页。
- **`APP-1A-006` Debug 联调与页面验证**：
  - Phase 1A 因尚未实施 Phase 1B 本地模式与 Phase 1C 安全认证，APK 真机/模拟器验证五大页面时可通过调试模式指向本地预览服务（或官方 Dev Server URL 调试），**仅限 Debug 构建**，不得将调试配置写入 Release 默认配置。

---

## 3. Phase 1B：纯本地离线模式与可靠持久化规格（待 Phase 1A 验收后确认）

- **`APP-1B-001` 脱离服务器独立运行**：
  - 全新安装支持直接进入「本机独立模式」，无需填写服务器或注册账号即可完整使用今日、习惯、记账/事件/计时、收获（本地愿望兑换/实现与插花解锁）、设置与导出能力。
- **`APP-1B-002` `AccountRepository` 持久化适配层**：
  - 新增统一异步仓储接口 `AccountRepository`，屏蔽底层存储介质差异，保留未来从 JSON 快照平滑迁移至本地 SQLite 的扩展口：
    - **Web 端实现**：保持现有 `localStorage` 持久化与 `accountSync` 行为不变（零回归）。
    - **Android 端实现（Phase 1B 优先方案）**：写入应用私有目录（`Directory.Data`，卸载前及应用更新后系统自动保留，不受 WebView `localStorage` 5MB 配额及缓存清理影响）。
- **`APP-1B-003` 原子 JSON 快照与异常恢复**：
  - 单账户存储目录按 `encodeNamespace(serverOrigin, accountId)` 隔离（如 `accounts/local__default/`、`accounts/<sha256(origin)>__<userId>/`），杜绝切换服务器或切换账号串数据。
  - 写入流程：**写临时文件 `snapshot.tmp.json` → 校验可解析 JSON → 将现有 `snapshot.json` 备份为 `snapshot.bak.json` → 原子替换 `snapshot.json`**。
  - 读取恢复：若 `snapshot.json` 损坏或解析失败，自动回退读取 `snapshot.bak.json` 并标记修复日志；如两份均无法识别高版本 Schema，保留原文件拒绝覆盖。
- **`APP-1B-004` 快照信封结构（Envelope）**：
  ```json
  {
    "envelopeVersion": 1,
    "namespaceKey": "local::default",
    "serverOrigin": null,
    "accountId": "local",
    "dataSchemaVersion": 1,
    "localVersion": 42,
    "syncedRevision": 0,
    "pendingSync": false,
    "updatedAt": "2026-12-07T06:00:00.000Z",
    "data": { "...PersistentData..." },
    "syncBase": null
  }
  ```
  - 完整持久化：`localVersion`（本地单调递增版本）、`syncedRevision`（上次对齐服务端版本）、`pendingSync`（待同步标记）、`data`（Local 当前态）、`syncBase`（持久化三方合并基线 Base，仅在 `pendingSync === true` 时保留，同步完成后清空或对齐）。
  - 兼容现有 `migratePersistentData` 逐版 Schema 升级链。

---

## 4. Phase 1C：安全认证与跨设备同步规格（含现有代码只读审计结论）

### 4.1 现有持久化与同步实现只读审计（基于 2026-12-07 源码）
已只读审计 `src/lib/storage.ts`、`src/lib/accountSync.ts`、`src/lib/mergeAccountData.ts`、`server/auth-service.mjs`、`server/data-service.mjs`、`server/db.mjs`：

| 审计维度 | 现状实现 | 审计发现与 Phase 1C 风险/对策 |
| --- | --- | --- |
| **Base / Local / Remote 持久化** | `accountSync.ts` 在 `localStorage` 中以 `karma_loop_account_<userId>` 存 `{ revision, pending, data, base? }`，仅 `pending===true` 时存 `base`。 | ① 未按 `serverOrigin` 隔离 Key，切服同 `userId` 会碰撞；② 依赖 `localStorage` 无原子写入与 `.bak` 恢复；Phase 1B 迁入 `AccountRepository` 原子信封彻底解决。 |
| **同步状态机** | `idle \| syncing \| saved \| error \| conflict`（`accountSync.ts:10`）。 | 缺少显式 `offline`（断网暂存）与 `auth_expired`（401 待重登）状态，导致离线场景与真错误混淆；Phase 1C 扩充为 `idle \| offline \| syncing \| saved \| auth_expired \| error \| conflict`。 |
| **单账号并发互斥** | `sending` + `shopActionRunning` + `generation` 单调代数锁。 | 同进程单账号串行互斥已成立；但 `AccountRepository` 异步写盘后需保证「先落盘成功，再发起网络 `flush`」，并通过单账号异步队列串行化磁盘写入防止旧快照覆盖新快照。 |
| **同步中本地新增保护** | `flush()` 在 `PUT` 前执行 `data = pending; pending = null`，期间新修改写入新 `pending`，`finally` 自动续传；异常时 `pending = pending ?? data`。 | 保护逻辑基本正确；但 `PUT` 成功后若期间发生了新本地修改，`base` 已被更新为 `data`（刚提交成功的快照），而下一次 `flush` 仍能基于新 `base` 做 3-way 合并，语义成立。需补充单元测试覆盖「`PUT` 期间新增 → 返回 409 → 合并新 `pending`」全路径。 |
| **服务端版本冲突检测** | `server/db.mjs:234` 使用 `UPDATE account_data SET payload = ?, revision = revision + 1 WHERE user_id = ? AND revision = ? RETURNING revision` 乐观锁 CAS；冲突返回 HTTP 409 + `REVISION_CONFLICT (40901)`。 | 单节点 SQLite 乐观锁可靠；但当服务端已提交 `N→N+1` 而移动端掉线未收到响应时，重试发旧 `revision=N` 会收 409，客户端拉取 `remote (N+1)` 后 `mergeAccountData` 得出 `same(merged, remote)` 仍会多余再 `PUT` 一次。**对策**：Phase 1C 客户端在 `same(merged, remote)` 时直接短路标为 `saved` 并更新 `revision`，实现天然幂等。 |
| **跨设备删除语义** | `mergeAccountData.ts:14-52` `mergeByKey` 支持真正三方删除：单端删除且另一端未改 → 删除生效；一端删除另一端修改 → 返回 `null` 触发显式冲突并保留本地草稿。 | 语义安全，无静默吞数据；Phase 1C 需补齐移动端冲突解决交互（查看冲突项 / 以本机覆盖 / 以云端覆盖）。 |
| **Karma 流水、愿望兑换与计时结算冲突** | ① 服务端 `applyShopAction` / `fulfillWish` 走 `BEGIN IMMEDIATE` 事务 + 余额校验 + `recordId` 防重；② `data-service.mjs:17` 强制校验 `shopFactsUnchanged`，禁止普通 `PUT /api/data` 篡改商城事实；③ `mergeAccountData` 检查双端同时消费导致负余额时判冲突；④ 同 `id` 计时活动双端同时结束/删除会触发 `mergeByKey` 冲突，避免重复发放 Karma。 | **关键发现**：`usePrototypeStore` 的 `redeemWish`/`fulfillWish`/`unlockAsset` 强绑定服务端 `/api/shop/*`。因此：**① 纯本地模式（Phase 1B）** 需走本地事务路径执行余额与幂等校验；**② 云同步模式（Phase 1C）** 商城兑换/兑现保持「联网服务端权威执行」（不伪造离线兑换绕过 `shopFactsUnchanged`），离线点击兑换给出清晰提示「兑换需联网确认余额」；**③ 服务端无需强改表结构**（现有 `account_data` + `sessions` + `BEGIN IMMEDIATE` 已保证单服并发安全），仅在 Phase 1C 视多端高频同步需要评估是否增加轻量 `client_mutation_id` 幂等缓存。 |
| **UI 偏好伪冲突** | `mergeAccountData.ts:217-222` 对 `activePlanId`、`themeId` 原使用严格 `choose`，两端切不同主题离线后会触发整库 `conflict`。 | **已确认规则 `SYNC-PREF-001`**：双端并发修改 `activePlanId` 或 `themeId` 时保留本机偏好（`local`），不阻塞业务数据同步。 |

### 4.2 安全认证规格（Phase 1C）
- **`APP-1C-001` 服务器地址与凭据物理分离**：
  - 服务器地址（非敏感配置）存于普通本地配置；
  - Bearer `sessionToken` **必须**使用 Android Keystore 支持的安全存储方案（如基于 Android Keystore AES-256-GCM 加密的原生安全存储插件）持久化，**严禁**写入 `localStorage`、`sessionStorage` 或明文 `Preferences`。
- **`APP-1C-002` `X-Karma-Client` 角色边界**：
  - `X-Karma-Client: native-app` **仅作为响应协议格式协商标识**（告知登录/注册接口除 `Set-Cookie` 外额外返回 `sessionToken`），**绝不**作为可信客户端身份凭证或放宽任何服务端鉴权/限流/权限校验。
- **`APP-1C-003` 传输安全（HTTPS / Mixed Content）**：
  - **Release 构建默认仅允许 HTTPS**（`android:usesCleartextTraffic="false"`，禁止任意 HTTP 连接）。
  - **Debug 构建**通过独立的 `android/app/src/debug/res/xml/network_security_config.xml` 仅对显式声明的局域网联调地址放行 HTTP，并在 Phase 1C 实机验证 WebView `https://localhost` → HTTP 内网 API 的 Mixed Content 限制策略（必要时 Debug 切换 `androidScheme: 'http'` 或原生 HTTP 通道）。
- **`APP-1C-004` 服务端最小扩展**：
  - `server/auth-service.mjs`：`readToken` 优先读取 `Authorization: Bearer <token>`，回退既有 `kl_session` Cookie；Web 端保持纯 `HttpOnly` Cookie 行为。
  - `server/index.mjs`：精确白名单 CORS（仅放行 Capacitor 约定源及显式配置源，禁止通配符 `*` + 凭据）。

---

## 5. Phase 2A：本地通知与计时生命周期规格（修正版）

- **`APP-2A-001` 权限分层治理**：
  - 明确区分两类系统权限：
    1. **通知展示权限**：Android 13+ `POST_NOTIFICATIONS`（未授权无法展示任何通知）。
    2. **精确闹钟权限**：Android 12+ `SCHEDULE_EXACT_ALARM`（受系统设置与厂商电池策略约束；无精确闹钟权限时降级为非精确调度或仅前景提醒，并在设置页清晰说明）。
  - **明确能力边界**：不承诺在 Android 被用户「强制停止（Force Stop）」、权限被拒或厂商极致省电拦截时仍能准时触发通知。
- **`APP-2A-002` 持久化时间戳驱动恢复**：
  - 计时器运行态完全依据持久化记录中的 `startedAt` / `expectedDurationMinutes` / `autoEndAt` 恢复计算，**不依赖**后台 JavaScript 定时器持续运行。
- **`APP-2A-003` 通知职责单一化**：
  - 本地通知**仅负责响铃与视觉提醒**，以及点击后唤醒 App 跳转对应页面；**绝不在通知回调或后台广播中直接执行计时结算、写入打卡或发放 Karma**，结算统一由用户回到 App 前台按既有 `finishTimerInState` 规则完成。
- **`APP-2A-004` 必测异常场景矩阵**：
  1. 通知权限拒绝 / 精确闹钟权限关闭；
  2. 计时进行中 App 被系统回收进程后重新打开；
  3. 手机重启后计时器时间戳恢复；
  4. 用户提前手动结束或取消计时（必须撤销待发通知，杜绝误响）；
  5. 跨午夜（跨日）计时恢复与结算。

---

## 6. Phase 2B：触觉反馈与原生分享规格
- **`APP-2B-001` 克制的 Haptics**：通过 `src/lib/native/haptics.ts` 在习惯打卡、计数 +1、保存记账、愿望兑换、删除确认触发对应震动等级，设置页提供开关（默认开），Web 端空实现。
- **`APP-2B-002` 原生分享导出**：升级 `downloadBlobFile`，Android 端写入 `Directory.Cache/<filename>` 后调起 `@capacitor/share` 系统分享面板，导出 JSON/CSV 可完整回导恢复；Web 端保持原 Blob 下载。

---

## 7. Phase 3：桌面小组件与 Deep Link 规格（修正版）
- **`APP-3-001` 两款小组件形态（首版不做 Widget 内直接打卡）**：
  - **4×1 快捷记录条**：显示今日 Karma + `记一笔` / `记一事` / `计时` 按钮，点击通过 Deep Link（`karmaloop://quick/expense|event|timer`）唤醒 App 打开对应 Bottom Sheet。
  - **4×2 今日节奏卡片**：显示日期、今日习惯完成度及前 3–4 条待办习惯，统一通过 Deep Link 唤醒 App（点击标题进 `/today`，点击习惯区进 `/habits`）执行打卡，不在 Widget 进程内直接修改业务数据。
- **`APP-3-002` 规范化快照契约**：
  - 快照必须包含 `schemaVersion`、`accountKey`（`serverOrigin + accountId`）、`updatedAt`、`dateKey`、当前主题色与今日精简摘要。
  - **退出账号或切换服务器时必须立即清空旧快照并刷新小组件为未登录/待同步占位态**，防止隐私残留。
  - **跨日过期处理**：小组件渲染时比对 `snapshot.dateKey !== deviceTodayKey`，过期时不展示错误的昨日数字，而是展示「新的一天 · 轻点刷新」提示。
- **`APP-3-003` Deep Link 排队机制**：
  - 新增 `pendingDeepLink` 队列，覆盖三种启动路径：
    1. **热启动（Store 已水合）**：立即导航并打开对应弹窗；
    2. **冷启动（App 刚拉起，Store 尚未水合）**：先暂存 `pendingDeepLink`，待 `App` 进入 `ready` 且 Store 水合完成后一次性消费并清空；
    3. **未登录/拦截态**：在用户完成模式选择或登录后消费，避免 Deep Link 丢失或报错。
