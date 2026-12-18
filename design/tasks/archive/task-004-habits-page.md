# 任务交接单：习惯管理与周期计划页面设计与实现

## 1. 任务状态

- [x] 已确认，可实现

## 2. 待确认问题

- 无

## 3. 关联规则与规格

- `design/project.intent.md`
- `design/pages/habits.intent.md`
- `design/calculations/habit-progress.spec.md`
- 规则 `HP-001` 至 `HP-007`

## 4. 允许修改范围

- `src/features/habits/**`
- `src/components/icons/index.tsx`
- `src/stores/usePrototypeStore.ts`
- `src/lib/habitProgress.ts`
- `src/mocks/demoData.ts` (如需扩充测试或预设习惯计划)

## 5. 验收场景

- [x] `AC-HB-001` 习惯页面展示当前激活计划下的所有习惯列表。
- [x] `AC-HB-002` 卡片清晰展示习惯名称、周期目标（如 每周 3 天）、单次 Karma、标签及周期完成进度。
- [x] `AC-HB-003` 点击新建习惯弹窗可录入完整属性并成功添加到当前计划。
- [x] `AC-HB-004` 点击编辑习惯可修改属性并实时更新。
- [x] `AC-HB-005` 点击删除习惯经过二次确认后从计划中移除。
- [x] `AC-HB-006` 支持切换不同习惯计划，习惯列表随之切换。
- [x] `AC-HB-007` 支持在习惯卡片直接打卡，并弹出 Karma 增加通知。

## 6. 变更内容

- 升级 `usePrototypeStore` 支持习惯与计划的添加、编辑、删除与切换。
- 扩充 `src/components/icons` 模块化图标库（EditIcon, TrashIcon, TargetIcon, CalendarIcon, SparklesIcon, CheckIcon, CloseIcon, PlanIcon 等）。
- 制作 `HabitsPage` 页面与组件（`HabitCard`, `HabitPlanTabs`, `HabitFormModal`, `PlanFormModal`, `DeleteConfirmDialog`, `HabitIcon`）。
- 纯函数复用 `calculateHabitProgress` 进行进度百分比与打卡可用状态派生。

## 7. 实现前置检查

- [x] 存在对应任务文件。
- [x] 任务状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

当前任务已完成实现与验证。

## 8. 实现记录

- **实现状态**: [x] 已完成
- **页面与组件**: `src/features/habits/HabitsPage.tsx`、`src/features/habits/components/*`
- **图标组件化**: `src/components/icons/index.tsx`（新增 `EditIcon`, `TrashIcon`, `TargetIcon`, `CalendarIcon`, `CheckIcon`, `CloseIcon`, `PlanIcon`, `SparklesIcon`）
- **Store 扩充**: `src/stores/usePrototypeStore.ts`（支持 `addHabit`, `updateHabit`, `deleteHabit`, `addHabitPlan`, `updateHabitPlan`, `deleteHabitPlan`）
- **纯函数对账**: `calculateHabitProgress` 纯函数测试向量 12/12 全部通过，`recordTags` 测试向量 11/11 全部通过。
- **工程检查**: `pnpm typecheck`（通过）、`pnpm lint`（通过）、`pnpm build`（通过）。
