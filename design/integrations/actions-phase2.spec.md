# Karma Actions Phase 2 扩展规格说明 (`KL-A02`)

- **适用版本**：Karma Loop v3（`schemaVersion = 1`，`kl-a01.v1` 增量兼容扩展）
- **状态**：已确认，可实现（用户已确认 4 大动作分组、计时器惰性自动结算、复用现有设备 Scope 策略）
- **前置基础**：[actions.spec.md](file:///e:/0Project/item/karma-loop-v3/design/integrations/actions.spec.md)、[actions-security.spec.md](file:///e:/0Project/item/karma-loop-v3/design/integrations/actions-security.spec.md)
- **任务交接单**：[task-kl-a02-actions-phase2.md](file:///e:/0Project/item/karma-loop-v3/design/tasks/task-kl-a02-actions-phase2.md)

---

## 1. 架构与兼容性原则（规则 `ACT2-ARCH-001`）

1. **零数据库 Schema 变更**：完全复用现有 `account_data`、`account_data_revisions` 与 `action_executions` 表（`undo_payload_json` 支持 `checkins.remove`、`timer.remove`、`events.remove`、`transactions.remove`）。
2. **复用现有设备 Scope（已绑定设备免重配）**：
   - `device:read` → `actions:read`（全部查询动作：`timer.listActive`、`event.listToday`、`transaction.listToday`、`tag.list`、`stats.summary`）
   - `device:checkin` → `actions:habit:write`（`event.create`、`event.delete`、`transaction.create` 及撤销）
   - `device:timer` → `actions:timer:write`（`habit.startTimer`、`event.startTimer`、`timer.finish`、`timer.cancel` 及撤销）
   - 用户会话默认同时具备 `actions:read`、`actions:habit:write`、`actions:timer:write`。
3. **单一领域逻辑源**：新增无副作用共享模块 `shared/activity-domain.mjs`（与 `shared/habit-domain.mjs` 并列），确保与 `src/stores/usePrototypeStore.ts` 计分、计时自动结算与撤销规则完全一致。

---

## 2. 计时器跨设备惰性自动结算规则（规则 `ACT2-TIMER-001`）

- 每次**查询**计时器（`timer.listActive`）或**变更**计时器（`habit.startTimer`、`event.startTimer`、`timer.finish`、`timer.cancel`）时，先执行 `settleExpiredTimers(data, nowDate)`：
  - 筛选所有 `!timer.endedAt && timer.autoEndAt && Date.parse(timer.autoEndAt) <= nowMs` 的计时器；
  - 按 `endedAt = timer.autoEndAt`、`endReason = 'auto'` 结算：
    - 习惯计时：生成 `CheckIn`（`id = "timed-check-in-" + timer.id`，`karmaPoints = timer.rewardTiming === 'start' ? 0 : (timer.rewardPoints ?? 0)`）；
    - 事件计时：生成 `EventRecord`（`id = "timed-event-" + timer.id`）及标签积分 `KarmaEntry`（`id = "timed-karma-" + timer.id`）。
- **读写分离原则**：`query` 仅在内存视图中反映到期结算结果，不触发数据库写入；`mutation` 在同一 `BEGIN IMMEDIATE` 事务内连同本次操作原子持久化。
- **取消已到期计时器**：与前端 `cancelTimedActivity` 一致，若调用 `timer.cancel` 时计时器已过 `autoEndAt`，按自动结束结算而非丢弃。

---

## 3. Phase 2 新增 11 个动作清单（均 `version: 1`）

| `actionId` | `kind` | `requiredScopes` | `undoable` | 核心规则与输入要点 |
| --- | --- | --- | --- | --- |
| `timer.listActive` | `query` | `["actions:read"]` | `false` | 返回当前活跃计时器列表（已过滤/反映到期状态）及 `karma` |
| `habit.startTimer` | `mutation` | `["actions:timer:write"]` | `true` | 仅限 `habitType === 'timed'` 且未归档、当前无同习惯活跃计时器；`durationMinutes` 默认取 `habit.expectedDurationMinutes ?? 30`（1..720）；按 `rewardTiming` 处理开始/结束积分 |
| `event.startTimer` | `mutation` | `["actions:timer:write"]` | `true` | `title` 必填（1..80），`tagIds?`，`durationMinutes?`（默认 30，`null` 表示不限时） |
| `timer.finish` | `mutation` | `["actions:timer:write"]` | `false` | `timerId` 必填；手动或按 `autoEndAt` 结束并产出 `CheckIn` 或 `EventRecord` |
| `timer.cancel` | `mutation` | `["actions:timer:write"]` | `false` | `timerId` 必填；未到期则删除计时器及 `rewardTiming='start'` 积分记录；已到期则自动结算 |
| `event.create` | `mutation` | `["actions:habit:write"]` | `true` | `title` 必填（1..80），`tagIds?`、`note?`、`occurredAt?`（14 天窗）、`startedAt?`；标签积分自动写入 `KarmaEntry` |
| `event.listToday` | `query` | `["actions:read"]` | `false` | `dateKey?`（默认今日）、`timezone?`、`limit?`、`offset?`；返回指定日事件列表与分页 |
| `event.delete` | `mutation` | `["actions:habit:write"]` | `false` | `eventId` 必填；级联删除关联 `KarmaEntry` 与 `TimedActivity` |
| `transaction.create` | `mutation` | `["actions:habit:write"]` | `true` | 遵循消费记录守则：**仅 `amount > 0` 必填**，`category`（默认 `"未分类"`）、`subcategory?`、`tagIds?`、`note?`、`occurredAt?` 均可选；积分 = 标签总分 + `transactionBaseKarma` |
| `transaction.listToday` | `query` | `["actions:read"]` | `false` | `dateKey?`、`timezone?`、`limit?`、`offset?`；返回当日消费记录与 `expenseTotal` |
| `tag.list` | `query` | `["actions:read"]` | `false` | `includeArchived?`（默认 `false`）；返回标签列表（`pinned` 优先）与 `tagGroups` |
| `stats.summary` | `query` | `["actions:read"]` | `false` | `timezone?`；返回今日与本周汇总（Karma、打卡数、完成习惯数、事件数、消费笔数与总额、活跃计时数） |

> 合计新增 **12 个动作**（加上 Phase 1 的 5 个习惯动作，共 **17 个统一动作**）。
