# Karma Loop 外部设备与第三方客户端接入指南（86 盒子 / 实体屏 / 自动化通用）

- **适用服务端版本**：Karma Loop v3（`KL-D01` + `KL-A01`）
- **适用接入方**：86 盒子中控屏（Linux / Android / ESP32-S3）、桌面快捷指令、Home Assistant / 第三方自动化工具及外接开发 AI
- **线上生产基址**：`https://karma.kindring.cn`
- **局域网测试基址**：`http://192.168.2.5:4273`（仅限内网 Staging 联调）

> **给接入方 AI 的阅读说明**：本文档为自包含接入入口，按「配对认证 → 动作执行 → 撤销与容错 → 可选嵌入式增强」组织。若需字段级 Schema 或完整静态测试样例，请直接查阅文末「参考目录」中的 OpenAPI 与 Fixtures 文件。

---

## 1. 通用协议约定

### 1.1 统一响应信封

所有 `/api/*` 接口均返回统一 JSON 信封：

```json
{
  "code": 0,
  "msg": "ok",
  "data": {}
}
```

### 1.2 常见业务错误码

| HTTP | `code` | 含义 | 端侧处理建议 |
| --- | --- | --- | --- |
| `200` / `201` | `0` | 成功（`201` 表示变更首次写入，`200` 表示查询或幂等重放） | 正常渲染 `data` |
| `400` | `40000` / `40001` | 参数/版本/时区/幂等键格式无效，或离线时间超期，或配对码无效 | 不自动重试，提示错误并修正输入 |
| `401` | `40100` | 未认证、Token 无效、已过期或已被用户吊销 | 清除本地失效 Token，引导用户重新配对 |
| `403` | `40300` | 设备缺少所需 Scope（例如只读设备尝试写操作） | 隐藏或禁用无权限按钮，不重试 |
| `404` | `40400` | 动作、习惯、打卡记录或执行记录不存在（或不属于当前账号） | 刷新今日列表同步最新状态 |
| `409` | `40900` | 普通习惯今日已完成、习惯类型与动作不匹配、已撤销、或幂等键参数冲突 | 提示 `msg`，刷新本地状态 |
| `429` | `42900` | 触发限流（读 60 次/分，写 30 次/分），响应附带 `Retry-After` 头与 `data.retryAfter` 秒数 | 按 `Retry-After` 退避重试 |
| `500` | `50000` | 服务端异常 | 若为写请求，**保留原 `idempotencyKey` 重试** |

### 1.3 请求头约定

- 写请求必须携带：`Content-Type: application/json`
- 认证头：`Authorization: Bearer kl_dev_<64位hex>`
- 幂等键：可通过 Body 的 `idempotencyKey` 或请求头 `Idempotency-Key` 传递（格式 `^[A-Za-z0-9._:-]{8,64}$`）

---

## 2. 第一步：设备配对与凭证获取（`KL-D01`）

**严禁在设备端保存用户邮箱或密码，也不要调用 `/api/login`。**

1. 用户在 Karma Loop Web/App 设置页生成 6 位一次性配对码（有效期 5 分钟，不含 `0/O/1/I`）。
2. 设备（如 86 盒子）用户输入该 6 位配对码后，调用认领接口换取长期凭证（默认有效期 365 天，仅在本次响应返回一次明文）：

```http
POST /api/device/pair/claim
Content-Type: application/json

{
  "pairCode": "K7M4P9",
  "hardwareId": "86box-livingroom-01",
  "firmwareVersion": "1.0.0",
  "deviceName": "客厅 86 盒子"
}
```

成功响应（`201 Created`）：

```json
{
  "code": 0,
  "msg": "ok",
  "data": {
    "deviceId": "dev-8f1c9a2e-4b3d-4c11-9e2a-112233445566",
    "deviceName": "客厅 86 盒子",
    "deviceToken": "kl_dev_0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    "accountFingerprint": "acc_9f8e7d6c5b4a3210",
    "scopes": ["device:read", "device:checkin", "device:timer"],
    "timezone": "Asia/Shanghai",
    "tzOffsetMinutes": 480,
    "pairedAt": "2026-12-15T04:01:12.000Z",
    "expiresAt": "2027-12-15T04:01:12.000Z"
  }
}
```

- 将 `deviceToken` 与 `accountFingerprint` 持久化到设备安全存储（NVS / Keystore / 受限配置文件），**严禁打印到明文日志**。
- **凭证失效重配安全约束**：收到 `401` 重新配对后，比对新旧 `accountFingerprint`：一致才允许继续重放 14 天内本地离线队列；不一致（或本地无旧指纹）必须清空/隔离旧队列，禁止跨账号自动重放。
- 设备 Scope 自动映射为 Actions 权限：
  - `device:read` → `actions:read`（允许查询今日习惯、习惯进度、执行记录与动作目录）
  - `device:checkin` → `actions:habit:write`（允许打卡、计数增加、撤销）
  - `device:timer` → `actions:timer:write`（预留给 Phase 2 计时写入）

---

## 3. 第二步：主推业务接口 — Karma Actions（`KL-A01`）

86 盒子、桌面屏及自动化客户端**优先统一调用 `/api/actions/*`**，所有积分、连胜加成、跨日/自定义日切点（`dayStartHour`）与计划进度均由服务端权威计算。

### 3.1 端点总览

| 方法与路径 | 说明 |
| --- | --- |
| `GET /api/actions` | 发现当前设备**有权执行**的动作列表（按 Scope 自动过滤，最小暴露） |
| `GET /api/actions/:id` | 获取单个动作元数据及输入/输出 Schema（无权返回 `403`） |
| `POST /api/actions/execute` | 统一执行入口（支持全部 `query` 与 `mutation` 动作） |
| `GET /api/actions/executions/:id` | 查询某次变更执行记录（仅限当前账号） |
| `POST /api/actions/executions/:id/undo` | 按 `executionId` 精准撤销某次打卡或计数操作 |

### 3.2 Phase 1 支持的 5 个动作

| `actionId` | `kind` | 适用习惯类型 | 幂等键 | 可撤销 | 说明 |
| --- | --- | --- | --- | --- | --- |
| `habit.listToday` | `query` | 全部未归档习惯 | 不需要 | 否 | 拉取今日习惯卡片、计划总进度、Karma 与活跃计时（只读） |
| `habit.getProgress` | `query` | 指定 `habitId` | 不需要 | 否 | 查询单个习惯的当日状态、周期进度、连胜与所属计划摘要 |
| `habit.checkIn` | `mutation` | **仅 `single`** | **必填** | **是** | 完成普通习惯打卡；同日新请求返回 `409`，不会重复加分 |
| `habit.increment` | `mutation` | **仅 `counter`** | **必填** | **是** | 计数习惯正向增加（`delta` 默认 `1`，范围 `1..20`）；**严禁 toggle** |
| `habit.undoCheckIn` | `mutation` | 按 `checkInId` | **必填** | 否 | 精确撤销指定的单条 `checkInId`，不影响同习惯其他记录 |

### 3.2B Phase 2 新增 12 个扩展动作（`KL-A02`，已绑定设备免重配直接使用）

| `actionId` | `kind` | 所需设备 Scope | 可撤销 | 说明 |
| --- | --- | --- | --- | --- |
| `timer.listActive` | `query` | `device:read` | 否 | 查看当前进行中的习惯与事件计时器（自动惰性反映到期状态） |
| `habit.startTimer` | `mutation` | `device:timer` | **是** | 启动计时习惯（仅限 `timed` 习惯；`durationMinutes` 默认取习惯预期时长或 30 分钟） |
| `event.startTimer` | `mutation` | `device:timer` | **是** | 启动自由事件计时（`title` 可省略，默认 `"未命名计时"`，方便设备单纯先计时；`durationMinutes: null` 表示不限时） |
| `timer.finish` | `mutation` | `device:timer` | 否 | 结束计时器并生成对应 `CheckIn` 或 `EventRecord`（支持可选 `title` 结束时后补标题，含 `totalElapsedSeconds` 与 `pausedSeconds`） |
| `timer.pause` | `mutation` | `device:timer` | 否 | 暂停进行中的计时器（暂停计入总耗时统计，暂停期间不自动结束） |
| `timer.resume` | `mutation` | `device:timer` | 否 | 恢复已暂停的计时器并顺延 `autoEndAt`，返回 `resumedPauseSeconds` |
| `timer.postpone` | `mutation` | `device:timer` | 否 | 延后进行中计时器的自动结束时间（`minutes` 1..240，默认 10 分钟） |
| `timer.cancel` | `mutation` | `device:timer` | 否 | 取消未到期计时器并回退起始奖励；若已过 `autoEndAt` 则自动结算 |
| `event.create` | `mutation` | `device:checkin` | **是** | 快速记录生活事件（`title` 必填，`tagIds`/`note`/`occurredAt` 可选，按标签计分） |
| `event.listToday` | `query` | `device:read` | 否 | 查看今日（或指定 `dateKey`）生活事件列表 |
| `event.delete` | `mutation` | `device:checkin` | 否 | 按明确 `eventId` 删除生活事件及关联 Karma/计时器 |
| `transaction.create` | `mutation` | `device:checkin` | **是** | 快速记一笔（**仅 `amount > 0` 必填**，`category` 默认 `"未分类"`，标签计分） |
| `transaction.listToday` | `query` | `device:read` | 否 | 查看今日（或指定 `dateKey`）消费记录与 `expenseTotal` |
| `tag.list` | `query` | `device:read` | 否 | 获取账号可用标签（置顶优先）与分组 |
| `stats.summary` | `query` | `device:read` | 否 | 获取今日与本周 Karma、习惯完成、事件、消费与活跃计时统计 |

> **习惯类型互斥规则（端侧渲染按钮必看）**：
> - `habit.habitType === "single"` → 展示「打卡」按钮，调用 `habit.checkIn`（`isCompletedToday === true` 时置灰为「今日已完成」）。
> - `habit.habitType === "counter"` → 展示「+1」按钮，调用 `habit.increment`（可连续多次点击，每次生成新的 `idempotencyKey`）。
> - `habit.habitType === "timed"` → **Phase 1 `canCheckIn` 恒为 `false`，仅只读展示 `activeTimer` 状态**，禁止调用 `habit.checkIn` 或 `habit.increment`（服务端会返回 `409`）。
> - **离线重放统一走 Actions API**：离线队列直接按顺序调用 `POST /api/actions/execute`（携带原始 `occurredAt` 与原 `idempotencyKey`，14 天内有效；**严禁与 `/api/device/sync/batch` 混用**，避免跨 `action_executions`/`device_mutations` 双表重复执行）。
> - **分页一致性**：习惯列表按计划 `sortOrder` → 计划内习惯 `sortOrder` → 独立习惯 `sortOrder` 稳定排序；若使用 `offset/limit` 分页，须校验各页 `revision` 与首页一致，若变化须从 `offset = 0` 重新拉取。

### 3.3 核心调用示例

#### (1) 拉取今日习惯与计划进度（`habit.listToday`）

```http
POST /api/actions/execute
Authorization: Bearer kl_dev_<token>
Content-Type: application/json

{
  "actionId": "habit.listToday",
  "version": 1,
  "input": {
    "timezone": "Asia/Shanghai"
  }
}
```

响应关键字段：
- `data.revision`：当前账号数据版本号
- `data.result.karma`：`{ total, today }`
- `data.result.planProgress`：`{ planId, name, totalHabits, completedHabits, overallPercent }`
- `data.result.habits[]`：每个习惯的 `id`、`name`、`iconId`、`habitType`、`todayCount`、`isCompletedToday`、`periodProgress`、`periodTarget`、`progressPercent`、`unit`、`canCheckIn`、`streak`、`todayCheckInIds`、`activeTimer`

#### (2) 普通习惯打卡（`habit.checkIn`）

```http
POST /api/actions/execute
Authorization: Bearer kl_dev_<token>
Content-Type: application/json

{
  "actionId": "habit.checkIn",
  "version": 1,
  "idempotencyKey": "86box-20261215-112000-a1b2c3",
  "input": {
    "habitId": "habit-read",
    "note": "客厅打卡"
  },
  "context": {
    "timezone": "Asia/Shanghai"
  }
}
```

响应关键字段（首次成功 `201`，同键重放 `200` 且 `idempotentReplay: true`）：
- `data.executionId`：用于后续一键撤销（如 `"act_exec_..."`）
- `data.result.checkIn`：服务端生成的打卡记录（含权威 `karmaPoints`）
- `data.result.habitProgress`：打卡后该习惯的最新进度快照（可直接局部刷新卡片）
- `data.result.karma`：最新 `{ total, today }`
- `data.feedback`：`{ level, title, message, karmaDelta, undoable, undoExecutionId }`（可直接作为屏幕 Toast 显示）

#### (3) 计数习惯增加（`habit.increment`）

```http
POST /api/actions/execute
Authorization: Bearer kl_dev_<token>
Content-Type: application/json

{
  "actionId": "habit.increment",
  "version": 1,
  "idempotencyKey": "86box-20261215-112500-d4e5f6",
  "input": {
    "habitId": "habit-water",
    "delta": 1
  },
  "context": {
    "timezone": "Asia/Shanghai"
  }
}
```

#### (4) 一键撤销刚才的操作（`POST /api/actions/executions/:id/undo`）

当用户误触打卡或计数后，直接用上一步返回的 `data.executionId` 撤销（若上次 `delta = 3`，会原子回退该次创建的全部 3 条记录）：

```http
POST /api/actions/executions/act_exec_9a1b2c3d-4e5f-4a6b-8c7d-000000000002/undo
Authorization: Bearer kl_dev_<token>
Content-Type: application/json

{
  "idempotencyKey": "86box-undo-20261215-112510-f9e8d7",
  "timezone": "Asia/Shanghai"
}
```

如需撤销历史某条具体打卡记录（如从 `todayCheckInIds` 选择），可调用 `POST /api/actions/execute`（`actionId: "habit.undoCheckIn"`, `input: { checkInId }`）。

---

## 4. 第三步：按需配合的嵌入式增强能力（`KL-D01`）

使用同一把 `kl_dev_*` Token，86 盒子还可按需使用以下 `KL-D01` 能力：

1. **省流轮询（`ETag` / `304`）**：
   - 轮询 `GET /api/device/today?timezone=Asia/Shanghai` 时带上上次响应的 `If-None-Match: <ETag>`；数据未变化时直接返回 `304 Not Modified`（空包体）。
2. **断网离线缓存批量补传**：
   - 网络中断时可将离线打卡/撤销操作（含 `clientMutationId` 与 `occurredAt`）暂存本地，恢复联网后调用 `POST /api/device/sync/batch`（单次最多 50 条，离线时间窗 14 天内有效）。
3. **小尺寸图标素材（适配中控屏 / LVGL）**：
   - `GET /art-packs/c2-minimal-doodle/device-manifest.json`（或 `c2-soft-pencil`）获取按 `Habit.iconId` 映射的轻量 PNG 列表与 `sha256`，增量缓存至本地即可。

---

## 5. 端侧开发红线与联调检查清单

- **必须（MUST）**：
  1. 每次用户**新点击**写操作生成唯一的 `idempotencyKey`（8–64 位 `[A-Za-z0-9._:-]`）；**网络超时重试时必须复用原 `idempotencyKey`**。
  2. 以服务端返回的 `data.result.habitProgress`、`data.result.karma` 与 `data.feedback` 为准更新界面。
  3. 生产环境强制 HTTPS 并开启 TLS 证书校验。
  4. 收到 `401 / 40100` 时立即停止轮询并引导重新配对。
- **禁止（MUST NOT）**：
  1. 禁止在请求体中传 `userId`、`karmaPoints` 等客户端伪造字段（服务端会忽略或拒绝）。
  2. 禁止用不同参数复用同一个 `idempotencyKey`（会触发 `409 / 40900` 冲突）。
  3. 禁止使用 `GET` 请求修改任何数据。
  4. 禁止对计数习惯实现“再点一次就取消”的 toggle 逻辑。
  5. 禁止用 `kl_dev_*` 调用 `/api/data*`、`/api/shop/*`、`/api/backups*` 等用户会话接口（服务端硬隔离返回 `401`）。

---

## 6. 参考目录（供接入方 AI 按需查阅）

所有文档均位于仓库 `design/integrations/` 目录下：

| 文件路径 | 定位与用途 |
| --- | --- |
| `design/integrations/external-device-integration-guide.md` | **本文档**：86 盒子与外部客户端统一接入总入口 |
| `design/integrations/actions.spec.md` | `KL-A01` 动作语义层完整规格（执行管线、5 个动作细节、幂等与撤销规则） |
| `design/integrations/actions-security.spec.md` | `KL-A01` 认证上下文、Scope 映射、账号隔离、限流与日志脱敏规则 |
| `design/integrations/actions.openapi.yaml` | `KL-A01` OpenAPI 3.1 完整接口契约（推荐直接喂给代码生成 AI） |
| `design/integrations/actions-fixtures.json` | `KL-A01` 标准请求/响应与错误码联调夹具 |
| `design/integrations/device-security.spec.md` | `KL-D01` 设备 6 位配对码流程、`kl_dev_*` 凭证生命周期与安全红线 |
| `design/integrations/device-api.spec.md` | `KL-D01` 设备配对接口、离线批量同步与轻量 PNG 图标素材方案 |
| `design/integrations/device-api.openapi.yaml` | `KL-D01` OpenAPI 3.1 接口契约（配对 + `today` ETag + `sync/batch`） |
| `design/integrations/device-api-fixtures.json` | `KL-D01` 静态联调样例 |
