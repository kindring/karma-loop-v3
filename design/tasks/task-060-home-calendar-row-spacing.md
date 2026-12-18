# 任务交接单：主页月历日期行上边距

## 状态

- 已确认，可实现。用户于 2026-11-20 明确要求“月历中每行增加一些上边距”；按当前主页欢迎横幅内紧凑月历的日期行处理。

## 待确认问题

- 无。

## 关联规则

- `design/pages/today.intent.md` 的 `TODAY-CAL-004`、`AC-TODAY-CAL-004`；保留 `TODAY-CAL-001` 至 `TODAY-CAL-003` 的月份、日期选择与周期下划线规则。

## 当前差异

- [代码事实] `CompactHabitCalendar` 的星期标题和日期网格仅有 `mt-0.5`；网格为七列且星期行之间没有纵向空隙。每格固定 `h-[30px]` 并以 `overflow-hidden` 裁切。
- [代码事实] 单习惯 `HabitCalendar` 有独立的日期格内部 `pt-1.5`／`sm:pt-2`，是另一视图；本次无需改动。

## 允许修改范围

- 仅 `src/features/dashboard/components/CompactHabitCalendar.tsx` 中日期网格的纵向间距相关类名；如确有必要，可微调该网格内日期格高度以保证图标与周期下划线不被裁切。
- 不改习惯详情和习惯页总月历、日期／周期计算、Store、数据模型、图标、业务交互或其他页面；不增加组件或依赖。

## 验收场景

- `AC-TODAY-CAL-004`。保留现有月历 4 至 6 周行、前后月灰字、周期下划线、今天与选中态、日期点击及清单行为。
- 320px、375px、390px 和桌面宽度目视核对，七列不横向溢出；TypeScript 与构建通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账

- `TODAY-CAL-004`：`CompactHabitCalendar.tsx` 的日期网格改为 `mt-1 gap-y-1`，星期标题后及每个星期行之间均为 4px 空隙；日期格结构与高度未变。
- `TODAY-CAL-001` 至 `TODAY-CAL-003`：日期、周期与交互逻辑未修改。
- TypeScript、目标文件 ESLint 与 Vite 生产构建通过。七列保持 `grid-cols-7`，日期格保留 `min-w-0 overflow-hidden`；尚未进行 320px、375px、390px 和桌面浏览器目视核对。
