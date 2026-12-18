# Karma Actions 统一动作语义层规格说明 (`KL-A01`)

- **适用版本**：Karma Loop v3（`schemaVersion = 1`）
- **API 版本标识**：`kl-a01.v1`
- **状态**：待确认
- **配套交付物**：
  - 设计意图：[actions.intent.md](file:///e:/0Project/item/karma-loop-v3/design/integrations/actions.intent.md)
  - 安全与权限隔离规格：[actions-security.spec.md](file:///e:/0Project/item/karma-loop-v3/design/integrations/actions-security.spec.md)
  - OpenAPI 3.1 契约：[actions.openapi.yaml](file:///e:/0Project/item/karma-loop-v3/design/integrations/actions.openapi.yaml)
  - 静态联调与验收夹具：[actions-fixtures.json](file:///e:/0Project/item/karma-loop-v3/design/integrations/actions-fixtures.json)
  - 实施任务交接单：[task-kl-a01-actions.md](file:///e:/0Project/item/karma-loop-v3/design/tasks/task-kl-a01-actions.md)

---

## 1. 架构分层与模块边界（规则 `ACT-ARCH-001`）

```
HTTP 路由层 (server/routes/actions.mjs)
  │  解析认证头/Cookie、CORS、响应信封 { code, msg, data }
  ▼
动作执行引擎 (server/action-service.mjs)
  │  动作注册表查找 → 版本校验 → Schema 校验 → 权限/Scope 校验
  │  → 幂等判断 → 调用领域业务服务 → 写入执行记录 → 生成结构化反馈
  ▼
共享业务服务 (server/habit-service.mjs)        ← 同时可被 server/device-service.mjs 复用
  │  SQLite BEGIN IMMEDIATE 事务、account_data 读取与 revision 递增、
  │  account_data_revisions 增量补丁写入
  ▼
共享领域纯函数 (shared/habit-domain.mjs)       ← 单一事实源（与前端测试对齐）
     IANA 时区 + dayStartHour 日界、习惯类型分类、进度/连胜/计划进度、
     权威 Karma 计分、打卡创建与撤销
```

### 1.1 与 `KL-D01` Device API 的关系（规则 `ACT-COMPAT-001`）

1. **零破坏兼容**：现有 `/api/device/*` 全部端点、请求/响应结构、ETag、`device_mutations` 表与 `kl_dev_*` 凭证格式保持 **100% 不变**。
2. **认证体系完全复用**：`/api/actions/*` 直接复用现有用户会话（`auth.sessionUser`）与设备凭证（`devices.authenticateDevice`），**不新建第二套设备注册、配对或 Token 表**。
3. **领域逻辑单一来源**：`server/habit-service.mjs` 封装基于 `shared/habit-domain.mjs` 与 `server/db.mjs` 的事务性习惯读写操作；Actions 与 Device API 共享同一套领域计算规则与 `account_data_revisions` 增量同步通道，确保任一入口写入后，Web / Android 均可通过 `GET /api/data/diff` 增量同步。

### 1.2 共享领域层必修正项（规则 `ACT-DOM-001`）

在复用 `shared/habit-domain.mjs` 前，必须完成以下 4 项对齐修正（不破坏既有导出签名）：

1. **修正 `streakBonusCap` 公式（对齐 `HS-004`）**：
   - `effectiveSteps = enabled ? Math.min(completedStreak, cap) : 0`
   - `bonusPoints = effectiveSteps * perPeriod`
   - 同步修正 `server/habit-domain-parity.test.mjs` 中的对应断言，并增加与 `src/lib/habitStreak.ts` 的交叉对照用例。
2. **支持 `habit.dayStartHour`（对齐 `src/lib/date.ts`）**：
   - `normalizeDayStartHour(hour)` 限制在 `0..23` 整数，默认 `0`。
   - `getDateKeyInTimeZone(value, timeZone, dayStartHour)` 与 `periodWindowKeys(period, now, timeZone, dayStartHour)` 在计算日期键前对时刻减去 `dayStartHour * 3_600_000` 毫秒，再按 IANA 时区格式化；确保 `00:00–dayStartHour:00` 归属前一个习惯日。
3. **补全 `applyUndoCheckIn` 关联 `KarmaEntry` 清理**：
   - 若删除的 `CheckIn` 存在关联计时器（`timedActivities` 中 `checkInId === checkInId`），除移除该 `TimedActivity` 外，同步移除 `karmaEntries` 中 `source?.type === 'check-in' && source?.recordId === linkedTimer.id` 的记录，与 `usePrototypeStore.ts` `removeTimerInState` 完全一致。
4. **新增计划完成度纯函数 `calculatePlanProgress(habits, progressMap)`**：
   - 与 `src/lib/habitProgress.ts` `calculatePlanRingProgress`（`HP-004`）公式完全一致：`overallPercent = Math.round(sum(progressPercent) / habits.length)`，`completedHabits = count(periodTarget > 0 && periodProgress >= periodTarget)`。

---

## 2. 动作协议定义（规则 `ACT-PROTO-001`）

每个在 `ActionRegistry` 中注册的动作均具备以下元数据契约：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `actionId` | `string` | 稳定全局唯一标识，格式 `<domain>.<verb>`（如 `habit.checkIn`） |
| `version` | `integer` | 语义主版本号，Phase 1 均为 `1` |
| `title` | `string` | 面向用户的简短动作名称（如 `"完成习惯打卡"`） |
| `description` | `string` | 面向用户/快捷指令平台的动作说明 |
| `kind` | `'query' \| 'mutation' \| 'navigation'` | 动作语义类型；Phase 1 仅使用 `query` 与 `mutation` |
| `executionTarget` | `'server' \| 'client' \| 'hybrid'` | 执行位置；Phase 1 均为 `'server'` |
| `requiredScopes` | `string[]` | 执行所需逻辑权限 Scope（如 `["actions:habit:write"]`） |
| `idempotency` | `'none' \| 'required'` | `query` 为 `'none'`，`mutation` 强制 `'required'` |
| `confirmation` | `'none' \| 'optional' \| 'required'` | 确认要求；Phase 1 均为 `'none'` |
| `undoable` | `boolean` | 是否支持通过 `POST /api/actions/executions/:id/undo` 精准撤销 |
| `inputSchema` | `object` | 轻量 JSON Schema（Draft 2020-12 子集），用于文档导出与内置校验器校验 |
| `outputSchema` | `object` | 轻量 JSON Schema，描述 `data.result` 结构 |

> **零重型依赖原则**：使用项目内置的轻量 Schema 校验器（纯 ESM 函数，校验类型、必填字段、枚举、数值边界、字符串长度与正则），不引入 `ajv` / `zod` 等额外生产依赖。

### 2.1 第一阶段动作清单（`v1`）

| actionId | version | kind | requiredScopes | idempotency | undoable | 习惯类型限制 |
| --- | --- | --- | --- | --- | --- | --- |
| `habit.listToday` | `1` | `query` | `["actions:read"]` | `none` | `false` | 不限（返回全部未归档习惯） |
| `habit.getProgress` | `1` | `query` | `["actions:read"]` | `none` | `false` | 不限（含已归档习惯的只读查询可查或按未归档处理：默认查未归档，若 `includeArchived: true` 可查） |
| `habit.checkIn` | `1` | `mutation` | `["actions:habit:write"]` | `required` | `true` | **仅限 `single`**（`!timed && !allowMultipleCheckInsPerDay`） |
| `habit.increment` | `1` | `mutation` | `["actions:habit:write"]` | `required` | `true` | **仅限 `counter`**（`!timed && allowMultipleCheckInsPerDay`） |
| `habit.undoCheckIn` | `1` | `mutation` | `["actions:habit:write"]` | `required` | `false` | 按明确 `checkInId` 定位，不限习惯类型 |

---

## 3. 统一执行管线与语义（规则 `ACT-EXEC-001`）

所有 `POST /api/actions/execute` 请求严格按以下 8 步执行，新增动作只需注册描述符与 `handler`，无需重写公共流程：

```
1. 动作查找      → 按 actionId 查找注册表；不存在返回 404 / 40400
2. 版本校验      → version 缺省默认最新稳定版 (1)；不匹配返回 400 / 40000
3. 身份与权限校验 → 解析可信 Principal（UserSession 或 DeviceBearer）；
                   校验 principal.scopes 包含 action.requiredScopes；缺失返回 403 / 40300；
                   应用对应维度限流
4. 输入校验      → 按 action.inputSchema 严格校验 input（拒绝非法类型/越界/未知危险字段）；
                   校验时区（显式 context.timezone / input.timezone > principal.defaultTimezone > Asia/Shanghai）；
                   若 action.idempotency === 'required'，强制校验 idempotencyKey（Body 或 Header `Idempotency-Key`）
5. 幂等判断      → （仅 mutation）在 SQLite BEGIN IMMEDIATE 事务内，先惰性清理过期记录，
                   再查 action_executions(user_id, idempotency_key)：
                   - 存在且 request_hash 相同 → 直接返回原执行结果（HTTP 200，status: "replayed"，idempotentReplay: true）
                   - 存在但 request_hash 不同 → 抛出 409 / 40900（幂等键冲突）
6. 调用业务服务  → 在同一 BEGIN IMMEDIATE 事务内调用 server/habit-service.mjs：
                   读取最新 account_data → 校验习惯归属/类型/时间窗/单日规则 → 执行领域变更
                   → 原子更新 account_data（revision + 1）与 account_data_revisions
7. 持久化执行记录 → （仅 mutation）在同一事务内写入 action_executions（含 undo_payload_json 与 30 天有效期）
8. 生成统一反馈  → 组装 { executionId, actionId, version, kind, status, idempotentReplay, revision, result, feedback, executedAt } 返回
```

### 3.1 关键执行不变量

1. **禁止 GET 写入（`ACT-EXEC-002`）**：所有变更数据的操作必须通过 `POST /api/actions/execute` 或 `POST /api/actions/executions/:id/undo` 执行，禁止任何 `GET` 端点修改业务数据。
2. **禁止计数 toggle 语义（`ACT-EXEC-003`）**：`habit.increment` 永远只执行正向递增（`delta ∈ [1, 20]`，默认 `1`），绝不通过重复调用反向减少；减少必须通过明确的 `habit.undoCheckIn` 或 `POST /api/actions/executions/:id/undo`。
3. **习惯类型严格互斥（`ACT-EXEC-004`）**：
   - `habit.checkIn` 仅允许 `classifyHabitType(habit) === 'single'`；若目标为 `counter` 返回 `409 / 40900`（提示使用 `habit.increment`）；若目标为 `timed` 返回 `409 / 40900`（提示计时习惯暂不支持直接打卡）。
   - `habit.increment` 仅允许 `classifyHabitType(habit) === 'counter'`；若目标为 `single` 返回 `409 / 40900`（提示使用 `habit.checkIn`）；若目标为 `timed` 返回 `409 / 40900`。
   - 已归档习惯（`habit.archivedAt` 非空）禁止执行 `habit.checkIn` / `habit.increment`（返回 `409 / 40900`）。
4. **普通习惯重复完成规则（`ACT-EXEC-005`）**：
   - 相同 `idempotencyKey` + 相同规范化参数：属于网络超时重试，返回 `200` + `status: "replayed"` + `idempotentReplay: true`，**不重复打卡、不重复加分、不递增 `revision`**。
   - 不同 `idempotencyKey` 在同一习惯日再次提交 `habit.checkIn`：遵循当前业务规则，返回 `409 / 40900`（`该习惯当日已完成打卡`），不写库。
5. **计数习惯连续递增与事务原子性（`ACT-EXEC-006`）**：
   - 不同 `idempotencyKey` 允许合法连续递增。
   - 当 `delta > 1`（如 `delta = 3`）时，在同一个 `BEGIN IMMEDIATE` 事务内顺序创建 `delta` 条 `CheckIn`（`id = "act-ci-<uuid>"`），共用该次执行的权威连胜单次积分，一次性更新 `account_data`（`revision + 1`）并记录全部 `checkInIds` 至 `undo_payload_json`；若任一步骤失败则整个事务回滚，绝不产生部分写入。
6. **离线/补录时间窗与重放语义（`ACT-EXEC-007`）**：
   - `habit.checkIn` 与 `habit.increment` 均支持历史 `occurredAt`（ISO-8601），允许窗口为 **`[now - 14天, now + 5分钟]`**；早于 14 天或晚于服务端时间 5 分钟均返回 `400 / 40000`。
   - **归属与连胜规则**：单日去重、周期窗口与连胜计算均以 `occurredAt` 在有效时区（`input.timezone > context.timezone > principal.defaultTimezone > Asia/Shanghai`）并叠加 `habit.dayStartHour` 后的习惯日为准；补录按 `occurredAt` 时刻之前已完成前置周期计分，**不追溯修改**后续已落盘的历史 `CheckIn.karmaPoints`，若补录使前置周期达标，则此后新产生的打卡立即享受更新后的连胜加成。
   - **幂等重放快照语义**：幂等重放（`200` + `status: "replayed"` + `idempotentReplay: true`）返回**首次执行落盘时的历史快照**（`revision`、`executionId`、`result`（含完整 `habitProgress`）与 `executedAt` 均与首次一致）；若需当前最新状态，客户端应再调用 `habit.listToday` / `habit.getProgress`。
   - **30 天幂等过期后的防重复闭环**：`action_executions` 保留 30 天，而离线 `occurredAt` 有效期仅 14 天（`14d < 30d`）。超过 30 天幂等记录清理后，携带原 `occurredAt` 的旧事件会直接被 14 天时间窗以 `400 / 40000` 拒绝（固件严禁在重放时用当前时间覆盖离线事件原 `occurredAt`）。
   - **双表不混用约束**：`action_executions` 与 `device_mutations` 相互独立，同一设备离线队列必须统一走单一写入路径（Karma Hub 统一走 Actions API，不得混用 `/api/device/sync/batch`）。
7. **精准撤销语义与 `idempotencyKey` 规则（`ACT-EXEC-008`）**：
   - `habit.undoCheckIn`：**强制要求**提供 `checkInId` 与 `idempotencyKey`（Body 或 `Idempotency-Key` Header），仅删除该条记录（及其关联计时器/`rewardTiming: 'start'` `KarmaEntry`/单成员 `groupId` 解组），绝不盲目撤销“最近一条”。
   - `POST /api/actions/executions/:id/undo`：`idempotencyKey` 为**可选（强烈建议固件/弱网客户端必传，Body 或 `Idempotency-Key` Header）**；传入时享有 30 天幂等重放（`200 replayed`）与参数冲突拒绝（`409`），不传则服务端生成一次性键，网络超时重试将触发 `409`（`该执行记录已撤销`）。
   - 仅针对 `action_executions` 中 `user_id = principal.userId` 且 `undoable = 1` 的记录执行撤销；若目标记录已被用户提前手动删除，返回 `409 / 40900`。
8. **并发安全（`ACT-EXEC-009`）**：
   - 所有写入均在 SQLite `BEGIN IMMEDIATE` 写锁事务内执行“读最新 `account_data` → 校验 → 写 `account_data` + `account_data_revisions` + `action_executions`”，由 SQLite 单写者串行化保证并发请求不丢计数、不重复发放积分。

---

## 4. 五个第一阶段动作的详细输入/输出契约

### 4.1 `habit.listToday`（v1，`query`）

- **Input**：
  - `planId?: string`（可选，按计划过滤；缺省返回全部未归档习惯）
  - `limit?: integer`（可选，`1..200`）
  - `offset?: integer`（可选，`>= 0`，默认 `0`）
  - `timezone?: string`（可选，标准 IANA 时区，优先级高于 `context.timezone`）
- **Output (`data.result`)**：
  - `serverTime`, `dateKey`, `timezone`, `tzOffsetMinutes`, `revision`
  - `karma: { total, today }`
  - `activePlanId`, `plans: Array<{ id, name, schedule? }>`
  - `planProgress`: 当前 `planId`（或 `activePlanId`）对应的 `{ planId, name, totalHabits, completedHabits, overallPercent }`（无计划时为 `null`）
  - `habits: Array<ActionTodayHabit>`：
    - **确定性稳定排序**：计划内习惯优先于独立习惯；计划之间按 `plan.sortOrder` 升序（无值排后，同值保持原顺序，最终按 `id` 兜底）；同计划内及独立习惯内部按 `habit.sortOrder` 升序（同规则兜底）。
    - **`timed` 习惯 `canCheckIn` 语义**：`canCheckIn` 表示当前 Actions Phase 1 是否允许直接执行 `habit.checkIn` / `habit.increment`，因此 `timed` 习惯恒返回 `canCheckIn: false`。
  - `paging: { total, offset, limit, hasMore, nextOffset }`：多页拉取时客户端须记录首页 `revision`（`R0`），若后续页 `revision !== R0` 须丢弃分片并从 `offset = 0` 重新拉取（习惯数 ≤ 200 时建议优先单次拉取）。
  - `activeTimers: Array<ActionActiveTimer>`

### 4.2 `habit.getProgress`（v1，`query`）

- **Input**：
  - `habitId: string`（必填）
  - `timezone?: string`（可选）
- **Output (`data.result`)**：
  - `serverTime`, `dateKey`, `timezone`, `tzOffsetMinutes`, `revision`
  - `habit: ActionTodayHabit`
  - `planSummary: { planId, name, totalHabits, completedHabits, overallPercent } | null`
  - `karma: { total, today }`

### 4.3 `habit.checkIn`（v1，`mutation`，`undoable: true`）

- **Input**：
  - `habitId: string`（必填）
  - `occurredAt?: string`（可选，ISO-8601，需在 `[now - 14d, now + 5m]` 内）
  - `note?: string`（可选，自动 trim，最大 200 字符）
  - `timezone?: string`（可选）
- **Output (`data.result`)**：
  - `checkIn: CheckInRecord`
  - `habitProgress: ActionTodayHabit`（**必填**，首次执行与幂等重放均返回该次执行时的完整习惯进度快照）
  - `karma: { total, today }`
- **Undo Payload（内部持久化）**：`{ "type": "checkins.remove", "checkInIds": ["act-ci-..."] }`

### 4.4 `habit.increment`（v1，`mutation`，`undoable: true`）

- **Input**：
  - `habitId: string`（必填）
  - `delta?: integer`（可选，默认 `1`，范围 `1..20`）
  - `occurredAt?: string`（可选，ISO-8601，需在 `[now - 14d, now + 5m]` 内）
  - `note?: string`（可选，自动 trim，最大 200 字符）
  - `timezone?: string`（可选）
- **Output (`data.result`)**：
  - `delta: integer`
  - `checkIns: CheckInRecord[]`（长度等于 `delta`）
  - `habitProgress: ActionTodayHabit`（**必填**，首次执行与幂等重放均返回该次执行时的完整习惯进度快照）
  - `karma: { total, today }`
- **Undo Payload（内部持久化）**：`{ "type": "checkins.remove", "checkInIds": ["act-ci-...", ...] }`

### 4.5 `habit.undoCheckIn`（v1，`mutation`，`undoable: false`）

- **Input**：
  - `checkInId: string`（必填）
  - `timezone?: string`（可选）
- **Output (`data.result`)**：
  - `deletedCheckInId: string`
  - `habitId: string`
  - `karmaDelta: integer`（负数或 0）
  - `habitProgress: ActionTodayHabit | null`（**必填但可为 `null`**，若对应习惯已归档或已删除则为 `null`；而 `POST /api/actions/executions/:id/undo` 不包含 `habitProgress` 字段）
  - `karma: { total, today }`

---

## 5. HTTP 接口概览

所有响应沿用 [server/api.mjs](file:///e:/0Project/item/karma-loop-v3/server/api.mjs) 的 `{ code, msg, data }` 信封与统一 `ErrorCode`。

| 方法与路径 | 用途 | 认证方式 | 所需 Scope |
| --- | --- | --- | --- |
| `GET /api/actions` | 列出当前调用方有权执行的已注册动作子集（按 `principal.scopes` 过滤，最小暴露原则） | UserSession 或 DeviceBearer | `actions:read` |
| `GET /api/actions/:id` | 获取单个动作元数据及输入/输出 Schema（若当前主体缺少该动作所需 Scope，返回 `403 / 40300`） | UserSession 或 DeviceBearer | `actions:read` + 该动作 `requiredScopes` |
| `POST /api/actions/execute` | 统一执行任意已注册动作（`query` 返回 `200`；`mutation` 首次应用返回 `201`，幂等重放返回 `200`） | UserSession 或 DeviceBearer | 按动作声明（`actions:read` 或 `actions:habit:write`） |
| `GET /api/actions/executions/:id` | 查询当前账号下指定变更执行记录 | UserSession 或 DeviceBearer | `actions:read` |
| `POST /api/actions/executions/:id/undo` | 精准撤销当前账号下指定可撤销执行记录 | UserSession 或 DeviceBearer | `actions:habit:write` |

---

## 6. 数据持久化与保留策略（规则 `ACT-DATA-001`）

### 6.1 是否新增 `action_executions` 表的评估结论

**结论：需要新增最小化 `action_executions` 表**，原因如下（满足复杂度升级门）：

1. **现有 `device_mutations` 表不可直接复用**：`device_mutations` 的 `device_id` 列为 `NOT NULL REFERENCES device_tokens(id)`，无法承载 Web / Android 用户会话发起的动作执行记录（无 `device_id`）。
2. **执行查询与精准撤销的现实需求**：`GET /api/actions/executions/:id` 与 `POST /api/actions/executions/:id/undo` 必须通过稳定的 `execution_id` 定位原执行产生的目标业务记录 ID（`undo_payload_json`）并记录撤销状态（`undone_at`）。
3. **保护 KL-D01 零破坏**：不修改 `device_mutations` 表结构，避免影响现有 `KL-D01` 设备同步与测试。

### 6.2 表结构（新增至 `server/db.mjs`）

```sql
CREATE TABLE IF NOT EXISTS action_executions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_type TEXT NOT NULL,          -- 'user' | 'device'
  actor_id TEXT NOT NULL,            -- userId 或 deviceId
  source TEXT NOT NULL,              -- 'web' | 'native-app' | 'device'
  action_id TEXT NOT NULL,
  action_version INTEGER NOT NULL,
  idempotency_key TEXT NOT NULL,
  request_hash TEXT NOT NULL,        -- SHA-256(canonicalActionRequest)
  status TEXT NOT NULL,              -- 'applied' | 'undone'
  revision INTEGER NOT NULL,
  result_json TEXT NOT NULL,         -- 仅含结构化结果与反馈，不含敏感凭据
  undoable INTEGER NOT NULL DEFAULT 0,
  undo_payload_json TEXT,            -- 仅含最小目标 ID 列表，如 {"type":"checkins.remove","checkInIds":[...]}
  undone_at TEXT,
  undone_by_execution_id TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  UNIQUE (user_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS action_executions_user_created
  ON action_executions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS action_executions_expires
  ON action_executions(expires_at);
```

### 6.3 保留期限、隐私最小化与不建表边界

- **仅记录 `mutation`**：`query` 动作（`habit.listToday`、`habit.getProgress`）**不写入** `action_executions`，避免无意义的写放大。
- **幂等有效期与保留策略**：**30 天**（`expires_at = created_at + 30 * 86400_000`），每次写入前在事务内惰性清理 `expires_at <= nowMs` 的过期记录，与 `device_mutations` 保持一致。
- **敏感数据最小化**：
  - 绝不存储 `Authorization` 头、`kl_session` Cookie、`kl_dev_*` 明文或密码。
  - 请求参数仅存不可逆 `request_hash`（`SHA-256`），不落盘原始请求体。
  - 本阶段不涉及私人长文本日记或消费明细，后续扩展动作时严禁在 `result_json` 中冗余复制私人正文。
- **不新建快捷方式表**：本阶段不创建 `user_shortcuts` 或自动化规则表。

---

## 7. 计时动作前瞻设计（Phase 2 预留，本阶段不实施）

仅记录审计后的接口方向，待服务端补齐计时状态机与超时自动结算后再立项：

- 计划动作：`habit.startTimer`（v1）、`habit.finishTimer`（v1）、`habit.cancelTimer`（v1），需权限 Scope `actions:timer:write`（对应设备 `device:timer`）。
- 跨设备前置条件：
  1. 将 `startHabitTimer`、`finishTimerInState`、`removeTimerInState` 与自动到期结算抽离至 `shared/habit-domain.mjs`。
  2. 服务端在读取 `habit.listToday` / 执行计时写动作前，统一按 `autoEndAt <= now` 语义判断到期状态，消除多端时钟漂移导致的双端重复结算。
  3. 明确 `rewardTiming === 'start'` 与 `rewardTiming === 'end'` 在多端取消/撤销时的积分守恒不变量。
