# 任务交接单：习惯连胜历史目标隔离与旧记录继承

## 状态与待确认

- 状态：**已确认，可实现**（用户于 2026-12-01 回复“符合预期”）。
- 待确认问题：无。

## 规则编号

- Intent：`design/features/habit-streak.intent.md`（`HS-INT-005`，验收 `AC-HS-INT-004`）。
- Spec：`design/calculations/habit-streak.spec.md`（`HS-008`～`HS-009`，测试向量 `TV-HS-007`～`TV-HS-010`）。

## 允许修改范围

- `src/types/domain.ts`：新增 `HabitTargetHistoryEntry` 与 `Habit.targetHistory?: HabitTargetHistoryEntry[]`。
- `src/lib/habitStreak.ts`、`src/lib/habitStreak.test.ts`：按 `windowEndKey <= entry.untilDateKey` 解析各历史周期目标并补充测试向量 `TV-HS-007`～`TV-HS-010`。
- `src/stores/usePrototypeStore.ts`、`src/stores/timedActivities.test.ts`：`updateHabit` 在 `target` 变更时按 `HS-008` 记录变更前目标快照（同周期不重复覆盖），并补充 Store 端到端测试。
- 不得修改 UI 表单字段、当前周期进度公式（`CR-003`）、历史 `CheckIn` 或持久化 schema 版本。

## 验收场景

- 覆盖 `TV-HS-007`～`TV-HS-010`、`AC-HS-INT-004`。
- 执行相关单元测试、TypeScript 类型检查、目标 ESLint 与生产构建，并记录实现对账。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账（2026-12-01）

- `HS-008`：`src/types/domain.ts` 新增 `HabitTargetHistoryEntry` 与 `Habit.targetHistory?: HabitTargetHistoryEntry[]`；`src/lib/habitStreak.ts` 新增纯函数 `recordHabitTargetHistory`，并在 `src/stores/usePrototypeStore.ts` 的 `updateHabit` 中于目标（`type` 或 `count`）变化时按变更前有效周期起点 `untilDateKey` 写入旧目标快照，同周期二次修改不覆盖已有分界，不改目标时不写入。
- `HS-009`：`src/lib/habitStreak.ts` 中 `calculateHabitStreak` 回溯每个历史完整周期 `[windowStart, windowEnd)` 时按 `windowEndKey <= entry.untilDateKey` 解析当时生效目标（未命中回退至当前 `habit.target`）；旧习惯开启连胜直接继承既有打卡历史，调高或调低目标均不追溯改写旧周期连胜结果。
- 工程检查：`habitStreak.test.ts` 8/8（覆盖 `TV-HS-001`～`010`）、`timedActivities.test.ts` 9/9、`cycleRotation.test.ts` 2/2、`usePrototypeStore.test.ts`（16/16 向量）均通过；`npx tsc -b --pretty false`、目标文件 ESLint 与 `npm run build` 均通过（构建保留既有的纸纹／植物 SVG 路径与包体积提示）。
