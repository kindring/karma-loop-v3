# 任务交接单：习惯图标库

## 状态

- 已确认，可实现。用户于 2026-11-19 明确确认本交接单方案。

## 待确认问题

- 无。

## 关联规则

- `design/features/habit-icon-library.intent.md` 的 `AC-HICON-001` 至 `AC-HICON-004`。
- `design/data/habit-icon-library.spec.md` 的 `HICON-001` 至 `HICON-004`；保留 `HCAL-001` 至 `HCAL-004` 的月历日期与次数规则。

## 当前实现差异

- 习惯没有可保存的图标选择；习惯卡片和今日页各自猜图标，月历固定粉花。

## 复杂度升级门

- 当前问题：习惯数据没有图标标识，用户选定外观后无法保存并在卡片、今日页和月历一致显示。
- 对应需求：用户本轮要求习惯可选图标并形成可复用图标库。
- 最简单的纯界面状态不足：刷新后会丢失选择，其他页面也无法读取。
- 不增加可选 `iconId` 的现实后果：已选图标不能随习惯持久化；只新增这一字段，不引入新存储层或迁移。

## 允许修改范围

- `src/types/domain.ts` 的 `Habit` 可选图标字段。
- `src/features/habits/components/HabitFormModal.tsx`、`HabitCard.tsx`、`HabitCalendar.tsx`、`HabitIcon.tsx` 及其下必要的图标选择器组件。
- `src/features/dashboard/components/HabitItem.tsx`、`HabitIcon.tsx` 中的习惯图标呈现。
- `src/components/icons/` 或 `src/features/habits/components/` 下固定图标库及其直接相关测试；仅在当前真实兼容风险要求时修改直接相关存储测试。
- 不修改打卡事实、目标和积分算法、月历日期统计、服务端存储格式或其他页面。

## 验收场景

- `AC-HICON-001` 至 `AC-HICON-004`；执行必要的持久化、TypeScript、相关测试和构建检查。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

当前规格可直接实现。

## 实现对账

- `HICON-001`：`Habit.iconId` 为可选的固定图标 ID；表单新建默认粉花，现有习惯新增／更新流程整体保存该字段，无需迁移。
- `HICON-002`：`resolveHabitIconId` 对缺失或未知值回退粉花；旧习惯数据保持原样。
- `HICON-003`：习惯表单中的“图标”按钮展开 8 项预览与名称，选中态和可访问名称可辨；选择后收起，取消表单不保存。
- `HICON-004`：习惯卡片、今日页和月历共用 `HabitLibraryIcon`；月历日期、次数和未来日判断未改。
- 验证：图标目录与回退测试 5 项断言通过；存储测试 4 项通过，其中新增图标保存／读取断言；TypeScript、目标文件 ESLint（无警告）及 Vite 生产构建通过。未完成浏览器实机截图验收。
