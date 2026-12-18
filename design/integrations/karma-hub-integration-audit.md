# Karma Loop 外部设备（Karma Hub / ESP32-S3）集成能力审计报告

- **审计基准日期**：2026-12-14
- **审计范围**：Karma Loop v3 当前代码库（只读审计，未修改业务代码）
- **目标读者**：Karma Hub（ESP32-S3 触摸屏实体设备）开发团队与开发 AI
- **线上生产基址**：`https://karma.kindring.cn`（云端生产，已启用 HTTPS / Nginx 反向代理）

---

## 1. 当前软件架构与技术栈

Karma Loop 采用 **单进程全栈单体架构**（生产环境由 Fastify 同时提供 `/api/*` REST 接口与静态 SPA 资源，内置 Node 24 原生 SQLite，零外部数据库/消息队列依赖）：

| 层级 | 技术栈 | 关键源码路径 |
| --- | --- | --- |
| **后端运行时** | Node.js `>=24.15.0`（ESM）、`fastify@5.12.8`、`@fastify/static@10.1.6` | [package.json](file:///e:/0Project/item/karma-loop-v3/package.json)、[server/index.mjs](file:///e:/0Project/item/karma-loop-v3/server/index.mjs) |
| **持久化存储** | Node 24 内置 `node:sqlite` (`DatabaseSync`)，单文件 SQLite | [server/db.mjs](file:///e:/0Project/item/karma-loop-v3/server/db.mjs) |
| **前端 Web / PWA** | React 19、TypeScript 5.9、Vite 7、Tailwind CSS v4、Zustand 5、React Router 7 | [src/app/App.tsx](file:///e:/0Project/item/karma-loop-v3/src/app/App.tsx)、[src/stores/usePrototypeStore.ts](file:///e:/0Project/item/karma-loop-v3/src/stores/usePrototypeStore.ts) |
| **Android 客户端** | Capacitor 8.6.3（WebView + `@capacitor/app` / `filesystem` / `splash-screen`） | [capacitor.config.ts](file:///e:/0Project/item/karma-loop-v3/capacitor.config.ts) |
| **邮件与推送** | 腾讯云 SES（`tencentcloud-sdk-nodejs-ses`）、Web Push（`web-push` VAPID） | [server/mail-provider.mjs](file:///e:/0Project/item/karma-loop-v3/server/mail-provider.mjs)、[server/push-service.mjs](file:///e:/0Project/item/karma-loop-v3/server/push-service.mjs) |
| **部署与运维** | Docker + `staging-supervisor.mjs`（支持程序包热切换）+ 增量 SQLite 备份 | [server/staging-supervisor.mjs](file:///e:/0Project/item/karma-loop-v3/server/staging-supervisor.mjs)、[server/backup-service.mjs](file:///e:/0Project/item/karma-loop-v3/server/backup-service.mjs) |

> **关键架构特征（设备接入必读）**：
> 1. 用户的全部业务数据（习惯、打卡、计时、记账、事件、愿景、心愿、复盘等）目前以**单条 JSON 文档**存储在 `account_data.payload` 中，并由整型 `revision` 控制乐观锁并发。
> 2. **核心计算逻辑目前全部在前端 TypeScript 纯函数中执行**（`src/lib/habitProgress.ts`、`src/lib/habitStreak.ts`、`src/lib/weeklyReport.ts`、`src/lib/lifeWeeklyReport.ts`），服务端目前只负责快照存储、分页切片、摘要/差量补丁、心愿商店防篡改保护与计时器超时推送扫描。

---

## 2. 功能实现矩阵（已实现 / 部分实现 / 计划实现）

对照 Karma Hub 所需的 8 项核心能力，逐项审计现状：

| 能力项 | 状态 | 现状事实依据 |
| --- | --- | --- |
| **1. 获取今日习惯及完成进度** | **部分实现** | 前端纯函数 [habitProgress.ts](file:///e:/0Project/item/karma-loop-v3/src/lib/habitProgress.ts) 与 [habitStreak.ts](file:///e:/0Project/item/karma-loop-v3/src/lib/habitStreak.ts) 已完整实现；但**服务端尚无直接返回“今日习惯+进度”的聚合接口**，当前需拉取 `account_data` 原始快照后由客户端自行计算。 |
| **2. 普通打卡、多次计数、计时打卡** | **部分实现** | 前端 store [usePrototypeStore.ts](file:///e:/0Project/item/karma-loop-v3/src/stores/usePrototypeStore.ts) 已完整支持普通打卡（`addCheckIn`）、每日多次计数（`allowMultipleCheckInsPerDay: true`）与计时打卡（`startHabitTimer` / `finishTimedActivity` / `cancelTimedActivity` / `postponeTimedActivity`）；但**服务端无语义化打卡接口**，所有写入均经由前端 `PATCH /api/data/diff` 或 `PUT /api/data` 提交整包/集合补丁。 |
| **3. 获取今日计划与待办** | **部分实现** | 已有「习惯计划 (`habitPlans` + `activePlanId`)」与「长期愿景 (`visions`，含 `horizon: 'week' \| 'month' \| 'long-term'`、`status: 'active' \| 'backlog' \| 'done'`)」；**暂无独立的通用 To-Do 待办清单模型**（目前以“当日待完成习惯 + 推进中愿景”构成今日行动视图）。 |
| **4. 保存活动计时记录** | **部分实现** | 已完整支持 `TimedActivity`（习惯计时、自由事件计时、愿景推进计时、补录 `backfillTimedActivity`），计时结束后自动生成对应 `CheckIn` 或 `EventRecord` 与 `KarmaEntry`；但同样**仅在前端执行状态机转换**，服务端无单独的计时开始/结束写接口。 |
| **5. 查看每日及每周生活统计** | **部分实现** | 已有 `summary.karmaBalance` 与各集合计数（服务端 [data-diff.mjs](file:///e:/0Project/item/karma-loop-v3/server/data-diff.mjs#L95-L120)），以及前端周报/生活周报计算器 [weeklyReport.ts](file:///e:/0Project/item/karma-loop-v3/src/lib/weeklyReport.ts)、[lifeWeeklyReport.ts](file:///e:/0Project/item/karma-loop-v3/src/lib/lifeWeeklyReport.ts)；**服务端暂无现成的每日/每周统计聚合接口**。 |
| **6. 获取习惯关联的图标素材** | **已实现（Web 端） / 需适配（嵌入式端）** | 图标通过 `Habit.iconId` 索引，正式素材包存放于 `public/art-packs/<packId>/` 并经静态路由 `/art-packs/...` 公开访问；但格式为 **512×512 透明 WebP**（另有 8 个旧版内置 SVG 图标），**尚无面向 ESP32-S3 的小尺寸 PNG / RGB565 预生成资源或按尺寸转码接口**。 |
| **7. 接收生活提醒** | **部分实现** | 服务端 [push-service.mjs](file:///e:/0Project/item/karma-loop-v3/server/push-service.mjs) 每 15 秒扫描 `timedActivities[].autoEndAt`，目前**仅支持浏览器 Web Push (VAPID)**，且仅覆盖计时器到期提醒，**无面向硬件设备的提醒拉取/推送通道，也无通用定时日程提醒模型**。 |
| **8. 断网记录与恢复联网同步** | **部分实现** | Web 与 Android 已实现离线缓存 + `GET /api/data/diff` + `PATCH /api/data/diff` + 409 冲突检测与 Diff 选择器；但**尚无面向外部设备的幂等操作队列接口（`Idempotency-Key` / 原子事件追加）**，ESP32-S3 直接维护整包 `account_data` 与全量摘要计算代价过高。 |
| **（关联规划）同行成长体系** | **计划实现** | 已完成设计文档 [companion-growth.intent.md](file:///e:/0Project/item/karma-loop-v3/design/features/companion-growth.intent.md) 与 [companion-growth.spec.md](file:///e:/0Project/item/karma-loop-v3/design/features/companion-growth.spec.md)，尚未进入编码。 |

---

## 3. 当前数据模型与习惯记录规则

### 3.1 SQLite 物理表结构（[server/db.mjs](file:///e:/0Project/item/karma-loop-v3/server/db.mjs#L121-L186)）

当前共有 8 张表：
1. `users (id, username, password_hash, parent_user_id, enabled, created_at)`
2. `account_data (user_id, revision, payload, updated_at)` — 业务数据主存储（JSON）
3. `account_data_revisions (user_id, revision, diff_json, digest, created_at)` — 最近变更的增量补丁历史
4. `sessions (token_hash, user_id, expires_at)` — 7 天有效期的会话表（仅存 SHA-256 哈希）
5. `registration_codes (email, purpose, requester_id, code_hash, requested_at, expires_at, attempts)`
6. `mail_attempts (id, email, purpose, requester_id, client_ip, requested_at, status, message_id, error_category, error_at)`
7. `push_subscriptions (endpoint, user_id, subscription, created_at)`
8. `push_deliveries (user_id, timer_id, deadline, endpoint)`

### 3.2 `account_data.payload` 业务结构（`schemaVersion = 1`，[src/lib/storage.ts](file:///e:/0Project/item/karma-loop-v3/src/lib/storage.ts#L22-L44)、[src/types/domain.ts](file:///e:/0Project/item/karma-loop-v3/src/types/domain.ts)）

- **习惯与计划**：
  - `habitPlans: HabitPlan[]`（每个计划含 `id, name, description?, schedule?, habits: Habit[]`）
  - `independentHabits: Habit[]`（不属于任何计划的独立习惯）
  - `activePlanId: string`（当前选中计划 ID）
  - `Habit` 关键字段：
    - `id, name, description?, iconId?`
    - `schedule: { period: 'day' | 'week' | 'month', interval: number }`（若习惯位于计划内且计划设置了 `schedule`，以计划周期为准）
    - `target: { type: 'completion-days' | 'check-in-count', count: number }`
    - `allowMultipleCheckInsPerDay: boolean`（`false` = 普通每日一次打卡；`true` = 每日可多次计数 `+1`）
    - `karmaPoints: number`（基础单次打卡点数）
    - `timed?: boolean`、`expectedDurationMinutes?: number`、`rewardTiming?: 'start' | 'end'`（计时习惯）
    - `streakBonusPerPeriod?: number`、`streakBonusCap?: number`（周期连胜附加点数与封顶）
    - `targetHistory?: Array<{ untilDateKey: string, target: HabitTarget }>`（历史目标变更快照）
    - `tagIds: string[]`
- **事实记录（5 大可分页集合 `PAGED_COLLECTIONS`）**：
  - `checkIns: CheckIn[]` — `{ id, groupId?, habitId, occurredAt (ISO-8601), karmaPoints, note?, tagIds }`
  - `timedActivities: TimedActivity[]` — `{ id, title, habitId?, visionId?, startedAt, autoEndAt?, endedAt?, endReason?: 'manual' | 'auto', tagIds, rewardTiming?, rewardPoints?, checkInId?, eventRecordId? }`
  - `transactions: Transaction[]` — `{ id, type: 'income' | 'expense', amount, currency, category, subcategory?, categoryPaths?, occurredAt, note?, tagIds }`
  - `eventRecords: EventRecord[]` — `{ id, title, occurredAt, startedAt?, note?, tagIds, visionId? }`
  - `karmaEntries: KarmaEntry[]` — `{ id, points, source: { type: 'check-in' | 'transaction' | 'event' | 'manual' | 'shop', recordId?, label }, detail, occurredAt }`
- **其他业务集合**：`tags: Tag[]`、`visions: Vision[]`、`wishes: Wish[]`、`floristryUnlocks: FloristryUnlock[]`、`bouquet: Bouquet`、`weeklyReflections: Record<string, string>`、`themeId`。

### 3.3 习惯打卡与积分核心规则（[usePrototypeStore.ts](file:///e:/0Project/item/karma-loop-v3/src/stores/usePrototypeStore.ts#L612-L760)、[habitProgress.ts](file:///e:/0Project/item/karma-loop-v3/src/lib/habitProgress.ts)）

1. **普通打卡 vs 多次计数**：
   - 当 `allowMultipleCheckInsPerDay === false` 且当日已有该 `habitId` 的 `CheckIn` 时，禁止重复打卡（`canCheckIn = false`）。
   - 当 `allowMultipleCheckInsPerDay === true` 时，当日可无限次追加 `CheckIn`（按钮显示 `＋1`）。
2. **周期进度计算**：
   - 按本地时区划分周期窗口（`day` = 当日，`week` = 自然周周一至周日，`month` = 自然月）。
   - `target.type === 'completion-days'`：统计本周期内有打卡的**去重自然日数**；`check-in-count`：统计本周期内**打卡总次数**。
3. **计时打卡规则**：
   - 仅 `habit.timed === true` 可启动习惯计时；同一 `habitId` 同时最多存在 1 个未结束（`!endedAt`）的 `TimedActivity`。
   - 默认自动结束时间 `autoEndAt` 为 `now + 30 min`（或自定义未来时间）。
   - `rewardTiming === 'start'` 时在开始计时即刻写入 `CheckIn` 并记分；`rewardTiming === 'end'`（默认）在 `finishTimedActivity` 时才生成 `CheckIn` 与积分。
   - 取消计时（`cancelTimedActivity`）会删除计时记录（若开始时已发分则同步回撤）。
4. **Karma 积分归属**：
   - 总 Karma 余额 = `sum(checkIns[].karmaPoints) + sum(karmaEntries[].points)`（服务端 `computeDataSummary` 权威计算，见 [data-diff.mjs](file:///e:/0Project/item/karma-loop-v3/server/data-diff.mjs#L95-L120)）。
   - 单次打卡 `checkIn.karmaPoints` = `habit.karmaPoints + streakBonus`（其中连胜加分按前序连续达标周期计算并受 `streakBonusCap` 封顶）。
   - 记账消费的分类本身不计分，仅关联 `Tag.karmaPoints` 触发 `KarmaEntry`。

---

## 4. 已有 API 清单、参数、响应格式与源码位置

### 4.1 统一响应信封与错误码（[server/api.mjs](file:///e:/0Project/item/karma-loop-v3/server/api.mjs)）

所有 `/api/*` JSON 接口均返回统一信封：
```json
{
  "code": 0,
  "msg": "ok",
  "data": {}
}
```
错误码：`0` (OK)、`40000` (请求无效)、`40001` (验证码无效)、`40100` (未登录)、`40101` (凭证错误)、`40300` (无权限/跨站拒绝)、`40400` (不存在)、`40900` (冲突)、`40901` (数据版本 `revision` 冲突)、`41300` (请求体过大)、`42900` (限流)、`50300` (邮件不可用)、`50000` (内部错误)。

### 4.2 完整 API 路由表

#### A. 健康检查与账号认证（[server/index.mjs](file:///e:/0Project/item/karma-loop-v3/server/index.mjs)、[server/routes/accounts.mjs](file:///e:/0Project/item/karma-loop-v3/server/routes/accounts.mjs)）
| 方法与路径 | 鉴权 | 请求参数 | 响应 `data` 示例 / 说明 |
| --- | --- | --- | --- |
| `GET /api/health` | 公开 | 无 | `{ status: "ok", version, imageVersion, stagingReleaseId? }` |
| `GET /api/setup` | 公开 | 无 | `{ needsSetup: boolean }` |
| `POST /api/setup/code` / `POST /api/setup` | 仅本机 | `{ email }` / `{ email, password, code }` | 初始化主账号 |
| `POST /api/register/code` / `POST /api/register` | 公开 | `{ email }` / `{ email, password, code }` | 注册新账号（带 `X-Karma-Client: native-app` 时额外返回 `sessionToken`） |
| `POST /api/password-reset/code` / `POST /api/password-reset` | 公开 | `{ email }` / `{ email, password, code }` | 邮箱验证码重置密码并吊销所有旧会话 |
| `POST /api/login` | 公开 | `{ email, password }`（支持旧 `username`） | Web 仅设 `HttpOnly` Cookie；带 `X-Karma-Client: native-app` 头时返回 `{ id, username, isOwner, canManageBackups, sessionToken }` |
| `GET /api/session` | 用户会话 | 无 | `{ id, username, isOwner, canManageBackups }` |
| `POST /api/logout` | 用户会话 | 无 | `{}`（销毁当前会话） |
| `GET/POST /api/subaccounts`、`PATCH /api/subaccounts/:id` | 主账号 | 子账号管理 | 列表、创建、启停、重设子账号密码 |

#### B. 业务数据读写、分页与差量同步（[server/routes/data.mjs](file:///e:/0Project/item/karma-loop-v3/server/routes/data.mjs)）
| 方法与路径 | 鉴权 | 请求参数 | 响应 `data` 示例 / 说明 |
| --- | --- | --- | --- |
| `GET /api/data` | 用户会话 | 支持 `If-None-Match` (ETag 304) | `{ revision, payload, digests, summary }`（全量快照，**不建议 ESP32-S3 调用**） |
| `GET /api/data/bootstrap` | 用户会话 | `?limit=50`（1..200），支持 ETag 304 | `{ revision, payload (分页集合仅前 N 条), summary: { karmaBalance, counts }, digests, paging }` |
| `GET /api/data/page` | 用户会话 | `?collection=all\|checkIns\|transactions\|eventRecords\|karmaEntries\|timedActivities&offset=0&limit=100&from=ISO&to=ISO`（limit 1..500） | `{ revision, collection, offset, limit, hasMore, nextOffset, collections }` |
| `GET /api/data/diff` | 用户会话 | `?sinceRevision=123&digest=...` | `status: "up-to-date" \| "diff" \| "full-sync-required"`，含 `revision, digests, summary, patch?` |
| `PATCH /api/data/diff` | 用户会话 | `{ baseRevision, patch: { collections, fields }, clientDigest? }` | `{ revision, digests, summary }`（版本不符返回 `409 / 40901`） |
| `PUT /api/data` | 用户会话 | `{ baseRevision, data }` | `{ revision, digests, summary }`（全量覆盖写，保护商城事实） |
| `POST /api/data/import` | 用户会话 | `{ baseRevision, data }` | 一次性旧数据导入 |
| `POST /api/shop/actions` / `redeem` / `fulfill` | 用户会话 | `{ revision, type, id }` | 服务端权威心愿兑换/花材解锁/履约，返回 `{ revision, payload }` |

#### C. 推送、备份与运维发布（非设备核心业务）
- **Web Push**（[server/routes/push.mjs](file:///e:/0Project/item/karma-loop-v3/server/routes/push.mjs)）：`GET /api/push/key`、`POST/DELETE /api/push/subscription`、`POST /api/push/status`。
- **备份管理**（[server/routes/backups.mjs](file:///e:/0Project/item/karma-loop-v3/server/routes/backups.mjs)）：`GET/POST /api/backups`、`GET /api/backups/:id/download` 等（支持 `KARMA_BACKUP_API_TOKEN` 最小权限 Bearer Token）。
- **APK 发布**（[server/routes/releases.mjs](file:///e:/0Project/item/karma-loop-v3/server/routes/releases.mjs)）：`GET /api/app-releases/latest`（公开）、`GET /api/app-releases/:id/download`（公开）、`POST /api/app-releases`（管理/Token）。
- **程序热更新**（[server/routes/program-releases.mjs](file:///e:/0Project/item/karma-loop-v3/server/routes/program-releases.mjs)）：`GET/POST /api/program-releases`（管理/Token）。

---

## 5. 用户身份验证与账户隔离机制

1. **双模式会话鉴权（[server/auth-service.mjs](file:///e:/0Project/item/karma-loop-v3/server/auth-service.mjs#L62-L164)）**：
   - `readToken(request)` **优先读取 `Authorization: Bearer <token>`**，其次回退读取 `Cookie: kl_session=<token>`（`HttpOnly; SameSite=Strict`）。
   - Token 为 32 字节随机十六进制串，数据库仅存 `SHA-256(token)`，默认有效期 **7 天**（`SESSION_SECONDS = 604800`），**无自动续期/Refresh Token 机制**。
   - 仅当登录/注册请求携带 `X-Karma-Client: native-app` 时，响应体才会返回 `sessionToken`（Web 端永不在响应体暴露 Token）。
2. **密码与防爆破**：
   - 密码采用 `scrypt`（`N=32768, r=8, p=3`）加随机 16 字节盐存储。
   - 登录按 `remoteIP:username` 内存计数限流（10 分钟内失败 5 次触发 `429`）。
3. **跨站与请求格式校验（[server/api.mjs](file:///e:/0Project/item/karma-loop-v3/server/api.mjs#L36-L67)）**：
   - 非 `GET/HEAD` 请求若带 `Origin` 头，必须同源或在 `allowedOrigins` 白名单内；**若外部设备（如 ESP32-S3）不发送 `Origin` 头，则不会被误拦截**。
   - 带请求体的非二进制接口必须设置 `Content-Type: application/json`。
4. **严格的账号数据隔离**：
   - 所有业务读写均从服务端会话解析 `user.id`，SQL 查询强制绑定 `WHERE user_id = ?`。
   - 即使存在 `parent_user_id`（主/子账号关系），主账号也**不能读取或写入**子账号的任何业务数据。

---

## 6. 图标素材的索引、存储与访问方式

1. **习惯图标标识（[src/types/domain.ts](file:///e:/0Project/item/karma-loop-v3/src/types/domain.ts#L18-L29)）**：
   - `Habit.iconId` 支持两类值：
     - **语义化生活/装饰 ID（主流）**：`life.<name>`（如 `life.book_open`、`life.dumbbell`、`life.alarm_clock`，共 44 个正式图标）与 `decor.<name>`，定义于 [src/lib/artAssets/lifeCatalog.ts](file:///e:/0Project/item/karma-loop-v3/src/lib/artAssets/lifeCatalog.ts)。
     - **旧版 8 个装饰 ID**：`flower-pink`、`bear-yellow`、`flower-blue`、`flower-purple`、`flower-orange`、`star-gold`、`bunny-lilac`、`moon-blue`（前端由内联 SVG 组件渲染）。
2. **素材包存储与清单索引（[src/lib/artAssets/packLoader.ts](file:///e:/0Project/item/karma-loop-v3/src/lib/artAssets/packLoader.ts)）**：
   - 正式素材包为 `c2-minimal-doodle`（默认，绒边蜡笔手账）与 `c2-soft-pencil`（彩铅绘本）。
   - 静态访问路径（无需登录，支持长期缓存 `Cache-Control` 与 ETag）：
     - 清单：`GET /art-packs/c2-minimal-doodle/manifest.json`
     - 资源：`GET /art-packs/c2-minimal-doodle/assets/life-book-open.webp`（清单中 `assets[iconId].src` 为相对路径）
3. **对 ESP32-S3 的关键限制**：
   - 当前发布的 `assets/*.webp` 均为 **512×512 透明 WebP**（单张约 15–50 KB）。ESP32-S3 上常见的 LVGL/TFT 图形栈**通常不内置 WebP 解码器，且解码 512×512 RGBA 需要约 1 MB RAM**。
   - **适配建议**：在构建产物或静态目录中由 `art-source/` 预生成一套面向硬件的轻量图标（如 `64×64` 或 `48×48` 索引色/RGBA PNG，或直接由 Karma Hub 固件内置常用 44 枚 RGB565 图标并通过 `iconId` 映射，未知图标再回落拉取服务端小尺寸 PNG）。

---

## 7. 是否已经支持外部设备访问

**结论：协议层已具备基础条件，但产品与 API 层尚未完成硬件级适配。**

- **已具备的条件**：
  - 支持标准 HTTPS JSON REST API（`https://karma.kindring.cn/api/*`）。
  - 支持无 Cookie 的 `Authorization: Bearer <token>` 鉴权，且不强制要求浏览器 `Origin` 头。
  - 已有 `GET /api/data/bootstrap`、`GET /api/data/page?from=...&to=...`、`GET /api/data/diff`、`PATCH /api/data/diff` 等轻量同步接口。
- **尚未具备的条件**：
  1. 无独立设备凭证（长期可吊销、按权限裁剪的 Device Token）与配对流程。
  2. 无面向低内存 MCU 的聚合读接口（今日习惯+进度、今日计划、每日/每周统计）。
  3. 无原子语义写接口（打卡、计数 +1、开始/结束计时）与 `Idempotency-Key` 断网重试幂等保护。
  4. 无硬件可接收的提醒拉取/推送通道与小尺寸 PNG/RGB565 图标资源。

---

## 8. 当前的数据同步、重复请求处理与冲突处理机制

1. **版本号与摘要机制（[server/data-diff.mjs](file:///e:/0Project/item/karma-loop-v3/server/data-diff.mjs)、[src/lib/accountSync.ts](file:///e:/0Project/item/karma-loop-v3/src/lib/accountSync.ts)）**：
   - 每次写入都会原子递增 `account_data.revision`（`WHERE user_id = ? AND revision = ?`），并在 `account_data_revisions` 中记录 `diff_json`（各集合的 `upserts` / `deletes` 与标量 `fields` 变更）与 128-bit 同步指纹 `digest`（`fingerprintText`，FNV-64 变体，不依赖 WebCrypto）。
   - `GET /api/data/diff?sinceRevision=R` 返回合并后的增量补丁；若历史缺失或摘要不符，返回 `status: "full-sync-required"`。
2. **冲突处理**：
   - 写入接口（`PUT /api/data`、`PATCH /api/data/diff`）携带 `baseRevision`；若与服务端当前 `revision` 不一致，立即拒绝并返回 HTTP `409`（`code: 40901`）。
   - Web/App 端遇到 409 后自动拉取最新快照，必要时弹出可视化 **冲突 Diff 选择器**（[ConflictDiffModal.tsx](file:///e:/0Project/item/karma-loop-v3/src/features/account/ConflictDiffModal.tsx)）由用户选择保留服务端/本地/逐项合并。
3. **重复请求 / 幂等性现状（重要缺口）**：
   - **目前没有通用的 `Idempotency-Key` 机制**。
   - 若设备提交了某个写请求但网络超时未收到响应，重试同一条 `PATCH /api/data/diff` 会因 `revision` 已递增而返回 `40901`；若设备未先核对即换新 `baseRevision` 重放，可能产生重复的 `CheckIn` 或 `TimedActivity`（除非设备端生成确定性 `id` 并在 `upserts` 中按同 `id` 幂等覆盖）。

---

## 9. Karma Hub 接入时可以直接复用的能力

1. **HTTPS 生产服务与统一 API 信封**（`https://karma.kindring.cn/api/*`、`ok()`、`ApiError`、`ErrorCode`）。
2. **`Authorization: Bearer` 鉴权管道与无 `Origin` 直连放行**（[server/auth-service.mjs](file:///e:/0Project/item/karma-loop-v3/server/auth-service.mjs)、[server/api.mjs](file:///e:/0Project/item/karma-loop-v3/server/api.mjs)）。
3. **单账号隔离与 SQLite 原子修订机制**（`updateData` 自动写入 `account_data_revisions`，保证设备写入后 Web 与 Android 客户端能通过现有的 `GET /api/data/diff` 毫秒级增量同步到最新打卡与计时！）。
4. **现有领域模型与纯函数算法**：`Habit`、`CheckIn`、`TimedActivity`、`Vision` 的字段定义，以及 `habitProgress.ts`、`habitStreak.ts`、`weeklyReport.ts` 中的计算规则可直接抽离为前后端共享纯函数（`shared/`），避免重复实现。
5. **素材包 ID 体系与清单结构**（`Habit.iconId` -> `manifest.json` 映射关系）。
6. **计时器超时扫描器框架**（[server/push-service.mjs](file:///e:/0Project/item/karma-loop-v3/server/push-service.mjs) 每 15 秒扫描 `timedActivities[].autoEndAt` 的逻辑与 `push_deliveries` 去重思路）。

---

## 10. 必须新增或调整的接口（面向 ESP32-S3 最小闭环）

建议统一收敛在 `/api/device/*` 命名空间下，全部返回**扁平、紧凑、单次响应 < 8–16 KB** 的 JSON（极度友好于 ESP32-S3 JSON 解析与 PSRAM 预算）：

| 接口 | 方法 | 用途与关键设计 |
| --- | --- | --- |
| `/api/device/pair/code`（用户态）& `/api/device/pair/claim`（设备态） | `POST` | 设备配对签发长期可吊销 Device Token（详见第 12 节）。 |
| `/api/device/today` | `GET` | **聚合首屏接口**：返回当日日期、当前激活计划、本人全部待完成/已完成习惯（含服务端算好的 `todayCount`、`periodProgress`、`periodTarget`、`streak`、`canCheckIn`、`iconId`、`timed`）、当前运行中的计时器列表、推进中的愿景/待办摘要、总 Karma 余额与今日 Karma、以及 `revision`。支持 `?tzOffsetMinutes=480` 按设备本地时区准确切分“今日”。 |
| `/api/device/checkins` | `POST` | **语义化原子打卡 / 多次计数**：请求体 `{ clientMutationId, habitId, occurredAt?, note? }`。服务端读取最新 `account_data` -> 校验每日单次/多次规则 -> 计算基础分+连胜加分 -> 写入 `CheckIn` 并递增 `revision`（同时写 `account_data_revisions`）。通过 `clientMutationId` 保证断网重试 100% 幂等，**彻底消除设备端 409 冲突**！ |
| `/api/device/checkins/:id` | `DELETE` | 撤销误触打卡（支持撤销刚完成的打卡）。 |
| `/api/device/timers/start` | `POST` | 开始习惯计时或自由活动计时：`{ clientMutationId, habitId?, title?, autoEndAt?, expectedDurationMinutes? }`。 |
| `/api/device/timers/:id/finish` | `POST` | 结束并保存活动计时：`{ clientMutationId, endedAt?, note? }`，自动按 `rewardTiming` 生成 `CheckIn` 或 `EventRecord` + `KarmaEntry`。 |
| `/api/device/timers/:id/cancel` | `POST` | 取消进行中的计时。 |
| `/api/device/sync/batch` | `POST` | **断网补传批量接口**：设备离线期间本地队列记录的打卡与已结束计时，恢复联网后按时间序一次提交 `{ mutations: [...] }`，服务端逐条按 `clientMutationId` 幂等重放，返回每条状态（`applied` / `duplicate` / `rejected`）与最新 `revision`。 |
| `/api/device/stats` | `GET` | `?range=day\|week&date=YYYY-MM-DD&tzOffsetMinutes=480`：返回每日或每周精简统计（打卡完成率、总打卡次数、专注计时分钟数、今日/本周 Karma 变化、消费汇总）。 |
| `/api/device/reminders` | `GET` | 返回即将到期或刚到期的提醒（当前运行计时器的 `autoEndAt`、后续可扩展习惯定时提醒），供 ESP32-S3 轮询（如每 30–60 秒）或通过 `GET /api/device/events` (SSE) 实时接收。 |
| `/art-packs/:packId/device-64/:file.png`（或 `/api/device/icons/:iconId`） | `GET` | 提供 **64×64（或 48×48）轻量 PNG** 图标（单张 2–5 KB），并带强缓存 `ETag` / `Cache-Control: immutable`，供 ESP32-S3 按需缓存至 Flash/SD 卡。 |

---

## 11. 架构决策：是否需要独立网关，还是直接扩展 Karma Loop API？

**明确结论：不需要独立网关，直接扩展 Karma Loop 现有 Fastify 服务（新增 `server/routes/device.mjs` + `server/device-service.mjs`）是当前最优方案。**

理由如下（基于实际运行环境与代码结构）：
1. **避免重复建设核心业务**：Karma Loop 的业务规则（连胜加分、周期进度、计时器状态机、Karma 余额、商城事实保护）和 SQLite 数据库都在当前进程内。新增独立网关要么必须直接共享 SQLite 文件（带来跨进程写锁与 Schema 漂移风险），要么只能包装现有 `GET/PUT /api/data`（仍需在网关里重复实现一套业务计算与冲突合并逻辑）。
2. **服务器资源约束**：生产 VPS 为 2 GB 内存且无 Swap，当前单进程 Node 24 + Fastify 仅占约 50–80 MB 内存；省去独立网关/MQTT Broker 可保持架构极简、零额外运维面与零内存开销。
3. **天然实时互通**：在同进程内通过现有 `updateData()` 提交设备变更，会自动生成 `account_data_revisions` 增量记录，Web 与 Android 客户端无需任何改造就能无缝增量同步设备打卡。
4. **未来演进平滑**：若未来设备数量增长到需要 MQTT 双向长连接或高并发边缘接入，可将 `server/device-service.mjs` 的 HTTP 契约直接前置一个轻量网关，零破坏演进。

---

## 12. 外部设备凭证、权限控制与安全设计建议

**切勿让 ESP32-S3 存储用户账号密码，也不要复用 7 天过期的全权 `sessions` Token。**

建议采用 **「用户授权配对 + 独立长期最小权限 Device Token」** 方案：

1. **新增 `device_tokens` 与 `device_mutations` 表（SQLite）**：
   - `device_tokens (id, user_id, name, token_hash, scopes, last_used_at, expires_at, revoked_at, created_at)`
   - `device_mutations (user_id, device_id, client_mutation_id, result_json, created_at, PRIMARY KEY (user_id, client_mutation_id))`（用于离线重试幂等去重，定期清理 30 天前记录）。
2. **无密码配对流程（适配无键盘触摸屏）**：
   - 方式 A（推荐，最省屏）：用户在 Web/App「设置 -> 外部设备」点击「绑定新设备」，服务端生成 5 分钟有效的 6 位一次性配对码（或二维码）；ESP32-S3 输入配对码调用 `POST /api/device/pair/claim` 换取明文 Device Token（如 `kl_dev_<32字节随机hex>`），仅此一次下发，服务端只存 `SHA-256`。
   - 设备将 Token 存入 ESP32-S3 的 **NVS 加密分区**（`nvs_flash` + Flash Encryption），绝不明文打印到串口日志。
3. **最小权限 Scope 隔离**：
   - Device Token 仅允许访问 `/api/device/*`（与公开静态图标 `/art-packs/*`），在中间件中明确标注 `principal: 'device'`。
   - **严格禁止** Device Token 访问：`/api/data`（全量导出/覆盖）、`/api/subaccounts/*`、`/api/backups/*`、`/api/shop/*`、`/api/program-releases/*`、`/api/app-releases/*`、`/api/password-reset*`。
   - 细分 Scope：`device:read`（今日习惯/统计/提醒）、`device:checkin`（打卡/撤销）、`device:timer`（计时开始/结束/取消）。
4. **可观测、可随时吊销与防刷**：
   - 用户在 Web/App 设置页可查看已绑定设备名称、最后活跃时间，支持**一键吊销**（设备丢失或转让时立即失效，不影响用户自身账号会话）。
   - 对 `/api/device/*` 单独施加温和速率限制（如单设备 60 次/分钟），并在 `server/rotating-log.mjs` 中记录 `deviceId` 与请求耗时，严禁记录 `Authorization` 头与 Token 明文。
   - 传输层强制使用 HTTPS（`https://karma.kindring.cn`），ESP32-S3 启用内置 CA 证书束（`esp_crt_bundle_attach`）校验服务器 TLS 证书，防止局域网中间人劫持。
