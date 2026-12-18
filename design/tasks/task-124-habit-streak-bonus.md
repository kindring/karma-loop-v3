# 任务交接单：习惯周期连胜与可配置 Karma 加成

## 状态与待确认

- 状态：**已确认，可实现**（用户于 2026-11-30 回复“确认，可实现”）。
- 待确认问题：无。

## 规则编号

- Intent：`design/features/habit-streak.intent.md`（`HS-INT-001`～`004`，验收 `AC-HS-INT-001`～`003`）。
- Spec：`design/calculations/habit-streak.spec.md`（`HS-001`～`007`，测试向量 `TV-HS-001`～`006`）。

## 允许修改范围

- `src/types/domain.ts`：`Habit` 增加可选 `streakBonusPerPeriod?: number` 与 `streakBonusCap?: number`。
- `src/lib/habitStreak.ts`（新增纯函数模块）与 `src/lib/habitStreak.test.ts`（新增直接测试）：实现 `calculateHabitStreak` 及本地日历周期回溯。
- `src/features/habits/habitFormLogic.ts`、`src/features/habits/habitFormLogic.test.mjs`、`src/features/habits/components/HabitFormModal.tsx`：在「更多设置」增加连胜加成开关、每周期加成与封顶阶数输入及校验。
- `src/stores/usePrototypeStore.ts`、`src/stores/timedActivities.test.ts`、`src/stores/usePrototypeStore.test.ts`：`addCheckIn`、`startHabitTimer`、`backfillTimedActivity` 结算有效单次 Karma 快照与提示。
- `src/features/dashboard/components/HabitItem.tsx`、`src/features/habits/components/HabitCard.tsx`：展示有效单次 Karma 与生效时的紧凑连胜标识。
- 不得修改 `KarmaEntry` 汇总算法、历史打卡记录、计划汇总进度或持久化 schema 版本。

## 验收场景

- 覆盖 `TV-HS-001`～`006` 与 `AC-HS-INT-001`～`003`。
- 执行相关单元测试、TypeScript 类型检查、目标 ESLint 与生产构建，并记录实现对账。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账（2026-11-30）

- `HS-001`～`HS-004`：`src/types/domain.ts` 为 `Habit` 增加可选 `streakBonusPerPeriod?: number` 与 `streakBonusCap?: number`；`src/lib/habitStreak.ts` 实现纯函数 `calculateHabitStreak` 与 `formatHabitStreakLabel`，按有效周期（日／周／月）本地日历向前逐期回溯截至上一完整周期的连续达标期数，中断归零、按 `min(completedStreak, streakBonusCap) * streakBonusPerPeriod` 阶梯封顶计算，未开启或旧数据缺省时恒为 `0`。
- `HS-005`：`src/stores/usePrototypeStore.ts` 在 `addCheckIn`、`startHabitTimer` 与 `backfillTimedActivity` 中按有效周期派生有效单次分值写入 `CheckIn.karmaPoints` / `TimedActivity.rewardPoints` 快照，并在普通打卡 Toast 中体现连胜来源；撤销打卡与取消计时沿用既有快照等额冲销。
- `HS-006`：`src/features/habits/habitFormLogic.ts` 新增 `parseHabitStreakInputs` 校验正整数输入；`src/features/habits/components/HabitFormModal.tsx` 在「更多设置」单次 Karma 奖励下方增加默认关闭的「开启连胜加成」配置区（每周期加成、封顶阶数及实时上限预览），编辑已开启连胜的习惯时自动展开回显。
- `HS-007`：`src/features/dashboard/components/HabitItem.tsx` 与 `src/features/habits/components/HabitCard.tsx` 显示当前有效单次 Karma，并在 `bonusPoints > 0` 时展示紧凑连胜徽标（未开启或未生效时不渲染）。
- 工程检查：`habitStreak.test.ts` 5/5、`habitFormLogic.test.mjs` 6/6、`timedActivities.test.ts` 8/8、`habitProgress.test.ts`、`usePrototypeStore.test.ts`（16/16 向量）均通过；`npx tsc -b --pretty false`、目标文件 ESLint、`npm run build` 均通过（构建保留既有的纸纹／植物 SVG 路径与包体积提示）。
