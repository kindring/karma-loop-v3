# 任务交接单: task-kl-a02 统一动作层 Phase 2 扩展 (`KL-A02`)

- **状态**：已确认，可实现（用户已确认 4 大分组、惰性自动结算、复用现有设备 Scope）
- **关联文档**：
  - [actions-phase2.spec.md](file:///e:/0Project/item/karma-loop-v3/design/integrations/actions-phase2.spec.md)
  - [actions.spec.md](file:///e:/0Project/item/karma-loop-v3/design/integrations/actions.spec.md)
  - [actions.openapi.yaml](file:///e:/0Project/item/karma-loop-v3/design/integrations/actions.openapi.yaml)
  - [actions-fixtures.json](file:///e:/0Project/item/karma-loop-v3/design/integrations/actions-fixtures.json)
- **规则编号**：`ACT2-ARCH-001`、`ACT2-TIMER-001`、消费记录守则（仅合法金额必填、标签计分）

## 允许修改范围

1. **新增文件**：
   - `shared/activity-domain.mjs`（计时状态机 + 惰性自动结算 + 事件/记账/标签积分纯函数）
   - `server/activity-service.mjs`（事务性计时、事件、记账、标签与统计查询服务）
   - `server/actions-phase2.test.mjs`（Phase 2 全量验收测试）
2. **修改文件**：
   - `server/action-service.mjs`（注册 Phase 2 12 个动作、用户会话增加 `actions:timer:write`、`undoExecution` 支持 `timer.remove` / `events.remove` / `transactions.remove`）
   - `server/index.mjs`（初始化并注入 `activityService`）
   - `design/integrations/actions.openapi.yaml`、`design/integrations/actions-fixtures.json`、`design/integrations/external-device-integration-guide.md`

## 验收场景（`AC-A02-01` ~ `AC-A02-08`）

- `AC-A02-01`：计时习惯 `habit.startTimer` → `timer.listActive` → `timer.finish` 正确生成 `CheckIn` 并计算连胜权威积分；非计时习惯被 `409` 拒绝；`rewardTiming='start'` 取消时完整回退起始积分。
- `AC-A02-02`：惰性自动结算：已过 `autoEndAt` 的计时器在查询/取消/完成时按 `autoEndAt` 结算，不丢记录、不重复计分。
- `AC-A02-03`：自由事件计时 `event.startTimer` → `timer.finish` 正确生成 `EventRecord` 与标签 `KarmaEntry`；支持 `executions/:id/undo` 撤销启动。
- `AC-A02-04`：生活事件 `event.create` / `event.listToday` / `event.delete` 正确维护标签 Karma 与 14 天离线窗，支持精准撤销。
- `AC-A02-05`：快速记账 `transaction.create` 仅传合法 `amount` 即可保存（默认 `"未分类"`），标签计分 + `transactionBaseKarma` 与 Web 一致，`transaction.listToday` 汇总金额准确，支持撤销。
- `AC-A02-06`：`tag.list` 与 `stats.summary` 准确返回未归档标签、今日与本周 Karma/打卡/事件/消费汇总。
- `AC-A02-07`：权限与隔离：仅含 `device:read` 的只读设备调用所有 Phase 2 写动作返回 `403`；已绑定带 `device:read + device:checkin + device:timer` 的设备无需重配即可调用全部 17 个动作；跨账号访问返回 `404`。
- `AC-A02-08`：Phase 1 全部 15 项测试与 `KL-D01` 设备测试零回归。

## 待确认问题

（无 — 已全部确认）
