# 任务交接单：计划与习惯周期轮转

## 任务状态

- [x] 已确认，可实现。用户于 2026-11-18 确认草案并要求实现。

## 待确认问题

- 无。

## 关联规则

- `CR-INT-001` 至 `CR-INT-006`；`CR-001` 至 `CR-007`。
- 现有 `HP-001`、`HP-003`、`HP-004` 与计时规则 `TA-002`、`TA-003`。

## 当前实现审计

- `HabitPlan` 无周期；所有 `Habit` 都在 `HabitPlan.habits` 中，不能创建独立习惯。
- `calculateHabitProgress` 将所有历史打卡与演示基准相加；完成天数目标未按本地日期去重，因而不会自动轮转且可能虚增。
- 首页半圆固定从本周周一取七天，接收全部计划的打卡；切换计划时日期节点仍混入其他计划。
- `HabitFormModal` 可设单个习惯的日／周／月，`PlanFormModal` 未设周期。现有存储、账号合并、导出均以计划嵌套习惯为前提。

## 允许修改范围

- 领域与计算：`src/types/domain.ts`、`src/lib/habitProgress.ts`、`src/lib/date.ts`；相关 `src/lib/habitProgress.test.ts`。
- 数据保存与同步：`src/lib/storage.ts`、`src/lib/mergeAccountData.ts`、`server/db.mjs`、`src/stores/usePrototypeStore.ts`；对应存储、合并和服务端测试。按最小范围处理旧计划每周默认、独立习惯集合与账号合并冲突。
- 习惯及首页界面：`src/features/habits/**`、`src/features/dashboard/components/HabitPlanCard.tsx`、`HabitProgressRing.tsx`、`HabitItem.tsx`、`TodayTimeline.tsx`；只修改周期、独立习惯归属与打卡展示。
- 独立习惯的既有读取路径：`src/features/records/RecordsPage.tsx`、`src/features/timeline/TimelinePage.tsx`、`src/features/settings/SettingsPage.tsx`、`src/components/TagManagementModal.tsx`、`src/lib/tagManagement.ts`、`src/lib/exportData.ts`，以及直接关联的测试。仅使查找、标签管理与导出覆盖独立习惯。
- `src/mocks/demoData.ts` 中会造成跨周期虚假进度的静态基准，以及直接关联测试。若上述路径还有直接调用习惯查找的局部文件，可在本交接单记录原因后纳入，不扩展其他业务。

## 验收场景

- 执行 `cycle-rotation.spec.md` 的 `AC-CR-001` 至 `AC-CR-009`，并核对 Intent 中七个用户场景。
- 刷新、切换计划和跨日保持打开后进度正确；旧打卡及 Karma 不丢失。
- TypeScript、相关测试与构建通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定最终允许修改范围。
- [x] 已指定验收场景。

## 实现对账（2026-11-18）

- `CR-001`、`CR-002`、`CR-003`：计划周期及独立习惯归属由领域数据和存储承载；`periodWindow` 按本地日历求半开窗口，`calculateHabitProgress` 只统计窗口内事实，完成天数去重。
- `CR-004`、`CR-007`：习惯页按当前计划成员汇总；首页半圆明确显示本周活跃天数并过滤到当前计划成员。独立习惯选中时首页提供独立打卡列表；跨午夜刷新当前窗口，同时保留用户手动选择的历史日期。
- `CR-005`、`CR-006`：当日限制从实际打卡事实求出；轮转不写入清零记录，原打卡与 Karma 保留。习惯移动保持 ID，移出计划时继承原计划周期。
- 持久化、服务端规范化、账号合并、标签管理、导出、记录与时间线查找均接入独立习惯；旧计划缺少周期时按周解释。
- 验证：计算向量 17/17，存储／合并／导出／移动相关测试 20/20，服务端测试 9/9，TypeScript 与生产构建通过。全量 ESLint 仅剩 `RecordsFilterBar.tsx` 既有未使用 `FilterIcon` 报错，与本任务无关。
