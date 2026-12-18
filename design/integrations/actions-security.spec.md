# Karma Actions 安全与权限隔离规格 (`KL-A01`)

- **关联主规格**：[actions.spec.md](file:///e:/0Project/item/karma-loop-v3/design/integrations/actions.spec.md)
- **关联设备安全规格**：[device-security.spec.md](file:///e:/0Project/item/karma-loop-v3/design/integrations/device-security.spec.md)
- **状态**：待确认

---

## 1. 安全红线（规则 `ACT-SEC-001`）

1. **身份与来源必须来自可信认证上下文**：
   - `principal.userId`、`principal.actorType`、`principal.actorId`、`principal.scopes`、`principal.source` 只能由服务端根据已验证的会话或设备 Token 派生。
   - **严禁**从请求体（如 `userId`、`accountId`、`ownerId`、`source`、`scopes`）、Query 参数或伪造请求头（如 `X-User-Id`、`X-Device-Id`）读取或覆盖身份与权限。
   - 注：`X-Karma-Client: native-app` 仅作为现有协议响应标识，不具备任何提权能力；`source` 仅用于审计记录，不参与鉴权决策。
2. **禁止新建绕过式认证系统**：
   - `/api/actions/*` 仅接受两类既有凭证：
     - **用户会话**：Web Cookie `kl_session` 或 `Authorization: Bearer <sessionToken>`（经 `auth.sessionUser(request)` 校验，明确拒绝 `kl_dev_*` 前缀）。
     - **设备凭证**：`Authorization: Bearer kl_dev_<64hex>`（经 `device_tokens` 表校验 `token_hash`、`revoked_at IS NULL`、`expires_at` 及 `users.enabled = 1`）。
   - 无有效凭证的请求一律返回 `401 / 40100`。
3. **严格账号与子账号隔离**：
   - 主账号与子账号在 `users` 表中为独立 `user_id`，各自拥有独立的 `account_data(user_id)` 与 `action_executions(user_id)`。
   - 所有动作查询、打卡、计数、执行记录查询（`GET /api/actions/executions/:id`）与撤销（`POST /api/actions/executions/:id/undo`）均强制以 `principal.userId` 作为唯一数据隔离键。
   - 主账号无法通过 Actions 操作子账号习惯，子账号也无法访问主账号或其他子账号习惯；跨账号访问目标 `habitId`、`checkInId` 或 `executionId` 时，统一返回 `404 / 40400`（不泄露其他账号资源是否存在）。
4. **设备最小权限（Scope）强约束**：
   - 设备凭证进入 Actions 层时，按白名单严格映射为 Actions 逻辑 Scope，**绝不授予超出设备原 Scope 的权限**：

| 设备 Token Scope (`device_tokens.scopes_json`) | 映射的 Actions Scope | 允许的 Phase 1 操作 |
| --- | --- | --- |
| `device:read` | `actions:read` | `GET /api/actions`（仅返回当前主体有权执行的子集）、`GET /api/actions/:id`（仅限有权动作）、`GET /api/actions/executions/:id`、`habit.listToday`、`habit.getProgress` |
| `device:checkin` | `actions:habit:write` | `habit.checkIn`、`habit.increment`、`habit.undoCheckIn`、`POST /api/actions/executions/:id/undo` |
| `device:timer` | `actions:timer:write` | Phase 2 计时写入动作（Phase 1 不开放写入） |

   - 仅含 `["device:read"]` 的只读设备调用任意写动作或撤销端点时，立即返回 `403 / 40300`（`缺少所需操作权限`），且不触达数据库写入逻辑。
   - 仅含 `["device:checkin"]` 而不含 `device:read` 的设备，不可调用 `habit.listToday`、`habit.getProgress` 或 `GET /api/actions/executions/:id`（返回 `403 / 40300`）。
   - 用户会话（Web / Android 登录态）默认拥有 `["actions:read", "actions:habit:write"]`。
5. **保持 KL-D01 隔离边界不被削弱**：
   - Device Token 依然只能访问 `/api/device/*` 与 `/api/actions/*`（受 Scope 约束），**继续被严格禁止**访问 `/api/data*`、`/api/subaccounts*`、`/api/backups*`、`/api/shop/*`、`/api/device/pair/code`、`/api/device/bindings*` 等用户管理与整包接口。

---

## 2. 防重放、防篡改与幂等安全（规则 `ACT-SEC-002`）

1. **禁止 GET 写入与 CSRF 保护**：
   - 所有写入动作必须通过 `POST` + `Content-Type: application/json` 提交；沿用 [server/api.mjs](file:///e:/0Project/item/karma-loop-v3/server/api.mjs#L36-L67) 的跨站 `Origin` 校验与 `SameSite=Strict` Cookie 保护。
2. **权威计算不可篡改**：
   - 服务端忽略客户端传入的任何 `karmaPoints`、`streakBonus`、`revision`、`userId` 等伪造字段；积分与连胜加成完全由服务端依据最新 `account_data` 计算。
3. **幂等键格式与冲突拒绝**：
   - `idempotencyKey` 须满足 `/^[A-Za-z0-9._:-]{8,64}$/`。
   - 规范化哈希 `request_hash = SHA-256(JSON.stringify({ actionId, version, input: canonicalInput }))`。
   - 若同一 `user_id` 使用相同 `idempotencyKey` 提交了不同的 `actionId`、`version` 或 `input`（即 `request_hash` 不一致），立即拒绝并返回 `409 / 40900`（`幂等键冲突`），防止重放劫持或误覆盖。
4. **撤销权限与防越权**：
   - `POST /api/actions/executions/:id/undo` 必须同时校验：
     - 调用方具备 `actions:habit:write` Scope；
     - `action_executions.id = :id AND action_executions.user_id = principal.userId`；
     - `action_executions.undoable = 1`。

---

## 3. 限流与防滥用（规则 `ACT-SEC-003`）

| 端点类别 | 限流维度 | 阈值 | 超限响应 |
| --- | --- | --- | --- |
| `GET /api/actions*` 及 `query` 类执行 | `actorKey`（`user:<id>` 或 `device:<id>`） | 每分钟最多 60 次 | `429 / 42900` |
| `mutation` 类执行与 `POST /api/actions/executions/:id/undo` | `actorKey`（`user:<id>` 或 `device:<id>`） | 每分钟最多 30 次 | `429 / 42900` |

> 若调用方为设备凭证，直接复用设备维度的滑动窗口限流策略，防止同一设备通过混用 `/api/device/*` 与 `/api/actions/*` 绕过限流。

---

## 4. 敏感信息与日志脱敏（规则 `ACT-SEC-004`）

1. **数据库脱敏**：`action_executions` 严禁保存 `Authorization` 头、`kl_session`、`kl_dev_*` Token 或密码；原始输入仅保存 `SHA-256` 摘要 `request_hash`。
2. **服务端日志脱敏**（沿用 [server/index.mjs](file:///e:/0Project/item/karma-loop-v3/server/index.mjs#L168-L183) `onResponse` 钩子）：
   - 仅记录 `requestId`、`method`、`path`、`actorType`、`deviceId`（仅设备态）、`actionId`、`status`、`code`、`durationMs`。
   - 严禁记录 `Authorization`、`Cookie`、`idempotencyKey` 之外的敏感凭据或完整 `note` 文本。
3. **响应缓存头**：
   - `POST /api/actions/execute`、`GET /api/actions/executions/:id`、`POST /api/actions/executions/:id/undo` 统一返回 `Cache-Control: private, no-store`。
   - `GET /api/actions` 与 `GET /api/actions/:id` 返回 `Cache-Control: private, no-cache`。
