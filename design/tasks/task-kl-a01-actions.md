# 任务交接单: task-kl-a01 统一动作语义层实施 (`KL-A01`)

- **状态**：已确认，可实现（已合并用户确认：`GET /api/actions` 按主体 Scope 过滤返回有权子集、`habit.increment` 默认 1 上限 20、共享领域逻辑修正纳入 KL-A01 并分阶段独立验证）
- **关联文档**：
  - [actions.intent.md](file:///e:/0Project/item/karma-loop-v3/design/integrations/actions.intent.md)
  - [actions.spec.md](file:///e:/0Project/item/karma-loop-v3/design/integrations/actions.spec.md)
  - [actions-security.spec.md](file:///e:/0Project/item/karma-loop-v3/design/integrations/actions-security.spec.md)
  - [actions.openapi.yaml](file:///e:/0Project/item/karma-loop-v3/design/integrations/actions.openapi.yaml)
  - [actions-fixtures.json](file:///e:/0Project/item/karma-loop-v3/design/integrations/actions-fixtures.json)
  - 关联设备规格：[device-api.spec.md](file:///e:/0Project/item/karma-loop-v3/design/integrations/device-api.spec.md)
- **规则编号**：`ACT-ARCH-001`、`ACT-COMPAT-001`、`ACT-DOM-001`、`ACT-PROTO-001`、`ACT-EXEC-001`–`ACT-EXEC-009`、`ACT-DATA-001`、`ACT-SEC-001`–`ACT-SEC-004`

---

## 1. 代码复用清单

| 现有模块 | 复用方式 |
| --- | --- |
| [shared/habit-domain.mjs](file:///e:/0Project/item/karma-loop-v3/shared/habit-domain.mjs) | 唯一习惯领域纯函数源（修正 `streakBonusCap`、`dayStartHour`、关联 `KarmaEntry` 清理并新增 `calculatePlanProgress` 后直接复用） |
| [server/db.mjs](file:///e:/0Project/item/karma-loop-v3/server/db.mjs) | 复用 `withImmediateTransaction`、`getData`、`updateData`（自动维护 `revision` 与 `account_data_revisions`）、`normalizeData` |
| [server/auth-service.mjs](file:///e:/0Project/item/karma-loop-v3/server/auth-service.mjs) | 复用 `auth.sessionUser(request)` 与 `isNativeClientRequest(request)`，不重复建设用户认证 |
| [server/device-service.mjs](file:///e:/0Project/item/karma-loop-v3/server/device-service.mjs) | 复用 `requireDevice` 鉴权与设备滑动窗口限流逻辑，不重复建设设备认证 |
| [server/api.mjs](file:///e:/0Project/item/karma-loop-v3/server/api.mjs) | 复用 `ok`、`ApiError`、`ErrorCode` 与统一跨站/JSON 校验钩子 |

---

## 2. 允许修改范围（审查确认后方可开始编码）

### 2.1 计划新增文件

1. `server/habit-service.mjs`：共享习惯业务服务（在 `BEGIN IMMEDIATE` 事务内封装 `listTodayHabits`、`getHabitProgress`、`checkInHabit`、`incrementHabit`、`undoHabitCheckIn`，供 Actions 与 Device API 共用）。
2. `server/action-service.mjs`：动作注册表（5 个 Phase 1 动作定义 + 轻量 Schema 校验器）与统一执行引擎（查动作 → 校验版本/权限/输入 → 幂等控制 → 调 `habit-service` → 持久化 `action_executions` → 构造反馈与撤销）。
3. `server/routes/actions.mjs`：注册 5 个 HTTP 端点（`GET /api/actions`、`GET /api/actions/:id`、`POST /api/actions/execute`、`GET /api/actions/executions/:id`、`POST /api/actions/executions/:id/undo`）。
4. `server/actions.test.mjs`：覆盖全部 15 条验收场景（`AC-A01-01` ~ `AC-A01-15`）。

### 2.2 计划修改文件

1. `shared/habit-domain.mjs`：
   - 修正 `calculateHabitStreak` 的 `streakBonusCap` 为封顶阶数（对齐 `HS-004` 与 `src/lib/habitStreak.ts`）；
   - 为日期/周期/进度/连胜/打卡校验增加 `dayStartHour` 支持（默认 `0`，完全向后兼容）；
   - 补齐 `applyUndoCheckIn` 对 `rewardTiming: 'start'` 关联 `KarmaEntry` 的清理；
   - 新增 `calculatePlanProgress` 纯函数与可选的 `expectedHabitType` 校验参数。
2. `server/habit-domain-parity.test.mjs`：
   - 更新 `streakBonusCap` 对照断言，补充 `dayStartHour`、关联 `KarmaEntry` 清理及与前端 `habitStreak.ts`/`habitProgress.ts` 等价性验证用例。
3. `server/db.mjs`：
   - 在 `openDatabase` 中新增 `action_executions` 表及索引；
   - 新增 `getActionExecutionById`、`getActionExecutionByIdempotencyKey`、`saveActionExecution`、`markActionExecutionUndone`、`purgeExpiredActionExecutions` 辅助函数。
4. `server/device-service.mjs`：
   - 暴露可复用的设备鉴权与限流校验方法供 `action-service.mjs` 调用（保持 `/api/device/*` 行为 100% 不变）。
5. `server/index.mjs`：
   - 初始化 `habitService` 与 `actionService`，注册 `registerActionRoutes`，并在 `onResponse` 日志钩子中输出脱敏后的 `actionId` / `actorType`。

### 2.3 明确禁止修改

- 不修改前端业务页面、UI 样式与 `usePrototypeStore.ts`。
- 不修改 `/api/device/*` 现有路径、请求/响应字段或 `device_mutations` 表结构。
- 不新增第三方 npm 依赖。

---

## 3. 数据库影响与兼容性风险

- **数据库变更**：仅在 `server/db.mjs` 新增 1 张表 `action_executions` 及 2 个索引；不改动 `users`、`account_data`、`account_data_revisions`、`sessions`、`device_pair_codes`、`device_tokens`、`device_mutations`。
- **部署注意**：因新增表导致 `dbSchemaHash` 变化，云端生产上线须走备份 + 版本化容器镜像升级流程，不可使用热切换补丁绕过。
- **兼容性风险与缓解**：
  1. `shared/habit-domain.mjs` 修正 `streakBonusCap` 后，此前使用 KL-D01 对 `streakBonusPerPeriod > 1` 习惯打卡的未来计分将与 Web 端对齐（历史已落盘 `CheckIn.karmaPoints` 不回溯修改）。
  2. `KL-D01` 原 `POST /api/device/checkins` 仍允许对 `single` 与 `counter` 习惯打卡（未指定 `expectedHabitType` 时保持原行为），因此零破坏 KL-D01 既有测试与固件联调。

---

## 4. 验收测试清单（`AC-A01-01` ~ `AC-A01-15`）

| 编号 | 验收场景 | 验证要点 |
| --- | --- | --- |
| `AC-A01-01` | 普通习惯正常完成 | `habit.checkIn` 返回 `201`，写入 `CheckIn`、递增 `revision` 与 `account_data_revisions`，返回权威连胜积分与 `undoable: true` 反馈 |
| `AC-A01-02` | 重复请求不会重复打卡或奖励积分 | 相同 `idempotencyKey` + 相同参数重放返回 `200` + `idempotentReplay: true`；不同 `idempotencyKey` 同日二次打卡返回 `409 / 40900`，积分与 `revision` 均不增加 |
| `AC-A01-03` | 计数习惯正确增加数量 | `habit.increment`（`delta = 1` 及 `delta = 3`）正确创建对应条数 `CheckIn` 并累计权威积分与 `todayCount` |
| `AC-A01-04` | 不同请求标识允许合法连续计数 | 对计数习惯使用不同 `idempotencyKey` 连续调用 `habit.increment`，每次均正向累加，绝不出现 toggle 撤销 |
| `AC-A01-05` | 相同请求标识但参数不一致时拒绝执行 | 复用已有 `idempotencyKey` 但修改 `habitId` / `delta` / `actionId` 时返回 `409 / 40900`，数据库无写入 |
| `AC-A01-06` | 撤销指定打卡记录，其他记录不受影响 | 通过 `habit.undoCheckIn` 或 `POST /api/actions/executions/:id/undo` 仅删除目标 `checkInId`，同习惯其他记录、积分与 `groupId` 规则保持准确 |
| `AC-A01-07` | 不同账号无法访问或操作彼此习惯 | 主账号与子账号、或两个独立账号之间互相操作 `habitId` / `checkInId` / `executionId`（含伪造请求体 `userId`）均返回 `404 / 40400` 且零数据泄漏 |
| `AC-A01-08` | 无写入权限的设备不能执行写入动作 | 仅含 `["device:read"]` 的设备调用 `habit.checkIn` / `habit.increment` / `habit.undoCheckIn` / `executions/:id/undo` 均返回 `403 / 40300` |
| `AC-A01-09` | 不同习惯类型不能执行不兼容的动作 | `habit.checkIn` 作用于 `counter` 或 `timed` 习惯返回 `409 / 40900`；`habit.increment` 作用于 `single` 或 `timed` 习惯返回 `409 / 40900` |
| `AC-A01-10` | 跨日和时区行为与现有领域逻辑一致 | 覆盖东八区 `00:00–08:00` 跨日、周一/月初切分及 `dayStartHour > 0`（如凌晨 4 点）边界，与 `shared/habit-domain.mjs` 与前端一致 |
| `AC-A01-11` | 网络超时后重新提交能够返回一致结果 | 模拟首次提交成功但客户端未收到响应后携带原 `idempotencyKey` 重试，返回相同的 `executionId`、`checkIn.id`、`revision` 与 `karma` |
| `AC-A01-12` | 数据库事务异常不会产生部分写入 | 注入事务内写入失败（如 `delta = 3` 写入阶段抛出异常），验证 `account_data`、`account_data_revisions` 与 `action_executions` 完整回滚 |
| `AC-A01-13` | Web 原有操作与 Actions 操作产生等价业务结果 | 对同一初始快照分别执行 Web 领域逻辑（含连胜封顶、`dayStartHour`、关联计时器撤销）与 Actions 操作，校验 `CheckIn`、`karmaPoints`、进度与 `GET /api/data/diff` 增量同步完全等价 |
| `AC-A01-14` | KL-D01 现有接口契约保持兼容 | 运行既有 `server/device.test.mjs` 与 `server/habit-domain-parity.test.mjs` 全量通过，无接口或字段回归 |
| `AC-A01-15` | 并发打卡时不会出现计数丢失或重复积分 | 对普通习惯并发发起多个不同 `idempotencyKey` 打卡仅 1 个成功其余 `409`；对计数习惯并发发起 N 个不同 `idempotencyKey` 递增最终计数精确增加 N 且无丢分 |

---

## 5. 待确认问题

（无 — 已全部确认）
