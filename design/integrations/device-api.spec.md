# Karma Loop Device API 规格说明 (`KL-D01`)

- **适用版本**：Karma Loop v3（`schemaVersion = 1`）
- **目标设备**：Karma Hub（ESP32-S3 触摸屏实体设备）及未来同类受限嵌入式终端
- **配套交付物**：
  - OpenAPI 3.1 契约：[device-api.openapi.yaml](file:///e:/0Project/item/karma-loop-v3/design/integrations/device-api.openapi.yaml)
  - 联调静态样例：[device-api-fixtures.json](file:///e:/0Project/item/karma-loop-v3/design/integrations/device-api-fixtures.json)
  - 安全与凭证规格：[device-security.spec.md](file:///e:/0Project/item/karma-loop-v3/design/integrations/device-security.spec.md)
  - 实施交接单：[task-139-kl-d01-device-api.md](file:///e:/0Project/item/karma-loop-v3/design/tasks/task-139-kl-d01-device-api.md)

---

## 1. 架构原则与共享领域模块 (`shared/habit-domain.mjs`)

### 1.1 共享纯函数抽离（规则 `DEV-DOM-001`）
为避免前后端重复实现打卡与积分规则，新增前后端共用的无副作用 ESM 模块 `shared/habit-domain.mjs`，涵盖：
1. **时区安全的日期与周期窗口**（`getDateKeyInOffset`, `periodWindowInOffset`, `isSameLocalDay`）：
   - 显式接收 `tzOffsetMinutes`（相对 UTC 的偏移分钟数，如东八区 `+480`，合法范围 `-720..840`，默认 `480`）。
   - 所有日/周（周一至周日）/月窗口切分均基于 `tzOffsetMinutes`，**彻底消除服务端 UTC 时区与用户本地时区的 00:00–08:00 跨日偏差**。
2. **习惯查找与有效周期解析**（`findHabitById`, `listAllHabits`, `resolveEffectiveSchedule`）：
   - 统一检索 `habitPlans[].habits` 与 `independentHabits`。
   - 若习惯位于某个 `HabitPlan` 内且该计划设置了 `plan.schedule`，则有效周期为 `plan.schedule`，否则为 `habit.schedule`。
3. **周期进度与可打卡性**（`calculateHabitProgress`）：
   - 与原 [src/lib/habitProgress.ts](file:///e:/0Project/item/karma-loop-v3/src/lib/habitProgress.ts) 算法 100% 一致：
     - `todayCount`：当日该习惯 `CheckIn` 条数。
     - `periodProgress`：`completion-days` 统计本周期去重自然日数；`check-in-count` 统计本周期打卡总次数。
     - `canCheckIn`：`habit.allowMultipleCheckInsPerDay || todayCount === 0`（若存在正在运行的同习惯计时器，今日视图同时标记 `activeTimer`）。
4. **连胜与权威积分计算**（`calculateHabitStreak`, `createCheckInRecord`, `removeCheckInRecord`）：
   - 与原 [src/lib/habitStreak.ts](file:///e:/0Project/item/karma-loop-v3/src/lib/habitStreak.ts) 算法 100% 一致，完整支持 `targetHistory` 历史目标快照与 `streakBonusPerPeriod` / `streakBonusCap`。
   - `createCheckInRecord` 由服务端计算 `karmaPoints = habit.karmaPoints + streak.bonusPoints`，**绝不信任客户端传入的任何积分值**。
   - `removeCheckInRecord` 与原 [usePrototypeStore.ts](file:///e:/0Project/item/karma-loop-v3/src/stores/usePrototypeStore.ts#L1004-L1039) `undoCheckIn` 保持一致：删除目标 `CheckIn`、级联移除关联的 `TimedActivity`（`checkInId === id`），且若原 `groupId` 仅剩 1 条记录则清除其 `groupId`。

> **前端零大重构约束**：`src/lib/habitProgress.ts` 与 `src/lib/habitStreak.ts` 保持对外导出签名不变，测试层新增**一致性对照测试**验证 `shared/habit-domain.mjs` 与原前端实现输出完全一致。

---

## 2. 统一协议约定

- **Base URL**：`https://karma.kindring.cn`（开发/局域网测试可指向 `http://192.168.2.5:4273`）。
- **响应信封**：沿用 [server/api.mjs](file:///e:/0Project/item/karma-loop-v3/server/api.mjs) 的 `{ code, msg, data }` 结构。
- **鉴权头**：
  - 用户态接口（如生成配对码、查看/吊销设备）：沿用现有用户会话（Cookie 或 `Authorization: Bearer <sessionToken>`）。
  - 设备态接口（`GET /api/device/today` 等）：`Authorization: Bearer kl_dev_<token>`。
- **时区参数**：
  - 统一使用标准 IANA 时区字符串 `timezone`（如 `"Asia/Shanghai"`，默认 `"Asia/Shanghai"`），优先级：`query/body.timezone > device.timezone > "Asia/Shanghai"`。
  - `POST /api/device/pair/claim` 与 `GET /api/device/today` 同时返回当前时刻派生出的 `tzOffsetMinutes`（整型分钟数，如 `480`）供嵌入式端展示参考。
- **字符集与体量控制**：UTF-8 JSON；`GET /api/device/today` 针对典型账户（<= 30 个习惯）控制在 **4–12 KB** 内，适配 ESP32-S3 内存预算。

---

## 3. 核心接口规格（KL-D01 最小闭环）

### 3.1 `POST /api/device/pair/code`（用户态）
- **权限**：已登录用户（Web / Android），**禁止 Device Token 调用**。
- **请求体**：`{ deviceName?: string, scopes?: string[], timezone?: string }`
  - `deviceName`：默认 `"Karma Hub"`，长度 `1..40`。
  - `scopes`：默认 `["device:read", "device:checkin", "device:timer"]`，仅允许白名单子集。
  - `timezone`：标准 IANA 时区字符串，默认 `"Asia/Shanghai"`。
- **行为**：生成 6 位大写字母数字一次性配对码（剔除易混淆字符 `0/O/1/I`），有效期 **5 分钟（300 秒）**，仅存储哈希，同一用户最多保留 3 个未过期待认领配对码。
- **响应（201）**：`{ pairCode, expiresAt, expiresInSeconds: 300, deviceName, scopes, timezone }`。

### 3.2 `POST /api/device/pair/claim`（公开，受严格限流）
- **权限**：公开端点（无需登录），按 IP 限流（每分钟最多 5 次失败，10 分钟内失败 10 次锁定 15 分钟，超限返回 `429 / 42900` 及 `Retry-After`）。
- **请求体**：`{ pairCode: string, hardwareId?: string, firmwareVersion?: string, deviceName?: string }`
- **行为**：原子校验并一次性消费配对码 -> 创建 `device_tokens` 记录 -> 生成明文凭证 `kl_dev_<64位hex>`（仅此一次返回，服务端只存 `SHA-256`）。
- **响应（201）**：`{ deviceId, deviceName, deviceToken, accountFingerprint, scopes, timezone, tzOffsetMinutes, pairedAt, expiresAt }`。
  - `accountFingerprint`：稳定、不可逆、无 PII 的账户指纹（`acc_<16位hex>`），供设备重配后判断是否仍为原账号。

### 3.3 设备管理补充端点（用户态，支撑可撤销绑定）
- `GET /api/device/bindings`：列出当前用户所有已绑定设备（不含 `token_hash` 与明文）。
- `DELETE /api/device/bindings/:deviceId`：立即吊销指定设备（设置 `revoked_at`），吊销后该设备后续所有请求立即返回 `401 / 40100`。

### 3.4 `GET /api/device/today`（设备态，`device:read`）
- **Query**：`?timezone=Asia/Shanghai&planId=<optional>&offset=0&limit=<optional 1..200>`
- **条件缓存（ETag / 304）**：
  - 响应携带 `Cache-Control: private, no-cache` 与弱 `ETag`（包含 `userId`、`revision`、`dateKey`、`timezone`、`planId`、`offset`、`limit`）。
  - 请求携带 `If-None-Match` 且命中时返回 `304 Not Modified`（空响应体）。
- **响应 `data` 结构**：
  - `apiVersion`: `"kl-d01.v1"`
  - `serverTime`（ISO-8601 UTC）
  - `dateKey`（如 `"2026-12-14"`）
  - `timezone`（如 `"Asia/Shanghai"`）
  - `tzOffsetMinutes`（如 `480`）
  - `revision`（当前 `account_data.revision`）
  - `karma`: `{ total: number, today: number }`
  - `activePlanId`: `string`
  - `plans`: `Array<{ id, name, schedule? }>`
  - `habits`: `Array<DeviceTodayHabit>`（按计划 `sortOrder` → 计划内习惯 `sortOrder` → 独立习惯 `sortOrder` 确定性稳定排序；其中 `timed` 习惯的 `canCheckIn` 固定为 `false`）
  - `paging`: `{ total, offset, limit, hasMore, nextOffset }`
  - `activeTimers`: `Array<{ id, title, habitId?, visionId?, startedAt, autoEndAt? }>`

### 3.5 `POST /api/device/checkins`（设备态，`device:checkin`）
- **请求体**：
  ```json
  {
    "clientMutationId": "hub-a1b2-0001",
    "habitId": "habit-read",
    "occurredAt": "2026-12-14T09:15:00.000Z",
    "note": "早读 20 分钟"
  }
  ```
- **规则**：
  1. `clientMutationId` 必填（`8..64` 位 `[A-Za-z0-9._:-]`）。
  2. `occurredAt` 可选，默认服务端当前时间；若客户端提供（用于离线补录），必须落在合法时间窗 **`[now - 14天, now + 5分钟]`** 内，超出返回 `400 / 40000`（离线事件超期）。
  3. 服务端在单个 SQLite `BEGIN IMMEDIATE` 事务内：
     - 查 `device_mutations(user_id, client_mutation_id)`：若存在则直接返回原结果 + `idempotentReplay: true`。
     - 读取最新 `account_data`，校验习惯存在；若 `!allowMultipleCheckInsPerDay` 且目标日已有打卡，返回 `409 / 40900`（`今日已完成打卡`），不重复写库。
     - 计算权威 `karmaPoints = habit.karmaPoints + streakBonus`，生成 `CheckIn`（`id = "dev-ci-<uuid>"`）。
     - 递增 `account_data.revision`、写入 `account_data_revisions` 增量补丁（确保 Web/App 端通过 `GET /api/data/diff` 自动同步）、写入 `device_mutations`。
- **响应（201 / 幂等重放 200）**：
  `{ status: "applied" | "duplicate", idempotentReplay: boolean, revision, checkIn, habitProgress, karma: { total, today } }`

### 3.6 `DELETE /api/device/checkins/:id`（设备态，`device:checkin`）
- **Query / Header**：支持 `clientMutationId`（可选 Query `?clientMutationId=...` 或 Header `Idempotency-Key`）。
- **行为**：在 `BEGIN IMMEDIATE` 事务内执行 `removeCheckInRecord`（含关联计时器清理与 `groupId` 解组）；若目标 `checkIn` 不存在且之前无同 `clientMutationId` 记录，返回 `404 / 40400`；若已由同 `clientMutationId` 撤销，返回 `200` + `idempotentReplay: true`。
- **响应（200）**：`{ status: "applied" | "duplicate", idempotentReplay: boolean, revision, deletedCheckInId, karma: { total, today } }`。

### 3.7 `POST /api/device/sync/batch`（设备态，`device:checkin`）
- **用途**：设备断网期间在本地 Flash/NVS 队列缓存离线操作，恢复联网后按操作顺序批量提交。
- **请求体**：
  ```json
  {
    "tzOffsetMinutes": 480,
    "mutations": [
      { "clientMutationId": "hub-001", "type": "checkin.create", "habitId": "habit-1", "occurredAt": "2026-12-13T10:00:00.000Z" },
      { "clientMutationId": "hub-002", "type": "checkin.delete", "checkInId": "dev-ci-xxx" }
    ]
  }
  ```
- **限制与语义**：
  - 单次最多 `50` 条 `mutations`（超出返回 `400`）。
  - 服务端按数组顺序在事务内逐条处理：单条业务校验失败（如重复单次打卡、离线超 14 天、习惯已删除）记录为 `status: "rejected"` + `errorCode`/`reason`，**不阻断队列中后续合法操作**。
  - 若所有变更均产生有效修改，合并写入一次 `revision` 递增及 `account_data_revisions` 补丁。
- **响应（200）**：`{ revision, summary: { applied, duplicate, rejected }, results: Array<{ clientMutationId, status, checkInId?, errorCode?, reason? }>, karma: { total, today } }`。

---

## 4. 可靠性与并发保障

| 场景 | 保障机制 |
| --- | --- |
| **断网超时重试** | `device_mutations` 表主键 `(user_id, client_mutation_id)` 与 `account_data` 更新在同一 `BEGIN IMMEDIATE` 事务提交，绝不重复打卡或重复加分。 |
| **幂等记录保留期限** | `device_mutations` 保留 **30 天**（`expires_at = created_at + 30d`），每次设备写入顺带惰性清理过期记录。 |
| **离线事件有效期** | 客户端传入的 `occurredAt` 限制在 **`now - 14 天` 至 `now + 5 分钟`**；超过 14 天的离线记录拒绝入账（`40000`），防止过期脏数据污染历史周期连胜。 |
| **设备与网页同时打卡并发** | SQLite `BEGIN IMMEDIATE` 串行化事务保证设备写操作始终读取最新 `revision` 并原子自增，同时写入 `account_data_revisions`；网页端下次同步收到 `diff` 自动合并，不再出现无谓数据覆盖。 |
| **积分权威性** | 服务端忽略请求体中任何 `karmaPoints` 字段，始终依据 `account_data` 内最新的 `Habit` 配置与历史 `CheckIn` 计算权威积分。 |

---

## 5. LVGL 轻量图标素材生成方案

- **现状**：正式素材包 `public/art-packs/c2-minimal-doodle/assets/*.webp` 与 `c2-soft-pencil/assets/*.webp` 均为 512×512 透明 WebP（单张 15–50 KB），且旧版 8 枚装饰图标为前端内联 SVG。
- **原则**：**保持 `Habit.iconId` 编码 100% 不变**，不污染现有 Web/Android 打包体积。
- **构建脚本方案（KL-D01 落地）**：
  - 新增脚本 `scripts/build-device-icons.mjs`（构建期离线运行，不增加线上 VPS CPU/内存负载）：
    - 输入：`public/art-packs/{c2-minimal-doodle,c2-soft-pencil}/manifest.json` + 对应 `.webp` 资源（及 8 枚旧版装饰图标的栅格化源）。
    - 输出目录：`public/art-packs/<packId>/device-png-64/`（以及可选 `device-png-48/`）：
      - 每枚图标生成 **64×64 RGBA PNG**（开启调色板/压缩优化，单张约 **2–4 KB**），文件名与 `iconId` 确定性映射（如 `life.book_open` -> `life-book-open.png`）。
      - 输出轻量清单 `public/art-packs/<packId>/device-manifest.json`：
        ```json
        {
          "packId": "c2-minimal-doodle",
          "size": 64,
          "format": "png",
          "icons": {
            "life.book_open": { "path": "device-png-64/life-book-open.png", "sha256": "...", "bytes": 3120 }
          }
        }
        ```
  - **ESP32-S3 使用方式**：
    1. 推荐在固件 Flash 中预置默认包（`c2-minimal-doodle`）的 44 枚 64×64 PNG 或构建期转换的 LVGL RGB565 `.bin`，实现 0ms 瞬时渲染。
    2. 联网时按 `GET /art-packs/<packId>/device-manifest.json` 比对 `sha256`，仅增量下载新增或更新的 PNG 至 LittleFS / SD 卡缓存。
