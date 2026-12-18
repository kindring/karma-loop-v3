# 任务交接单：主页总月历移到上方

## 状态

- 已确认，可实现。用户于 2026-11-19 明确要求主页总月历从下方改放上方。

## 待确认问题

- 无。

## 关联规则

- `design/pages/today.intent.md` 的 `TODAY-CAL-001`、`TODAY-CAL-002`、`AC-TODAY-CAL-001`、`AC-TODAY-CAL-002`。
- `design/calculations/habit-total-calendar.spec.md` 的 `HTCAL-006`，`design/features/habit-total-calendar.intent.md` 的 `AC-HTCAL-008`。
- `design/pages/today-mobile.spec.md` 的主页总月历位置修订；旧首屏打卡数量目标由用户最新位置要求覆盖，打卡动作仍须可达。

## 当前实现差异

- `/today` 目前在欢迎区、计时区和习惯／时间线主内容之后渲染总月历；用户要在欢迎区之后立即看到月历。

## 允许修改范围

- `src/features/dashboard/DashboardPage.tsx` 中现有 `HabitTotalCalendar` 的渲染顺序：放在 `TodaySummary` 之后、`ActiveTimers` 和习惯／时间线主内容之前；仅必要的局部间距。
- 不改 `HabitTotalCalendar` 本身、数据与图标规则、Store、其他页面或现有打卡和时间线业务逻辑。

## 验收场景

- `/today` 手机和桌面均按欢迎区 → 总月历 → 计时区 → 习惯／时间线主内容排列；月历换月与点击日期清单仍正常。
- 320px、375px、390px 手机宽度无横向溢出；月历下方的计时、快捷打卡和时间线可滚动到达并正常操作；桌面双栏保持原有交互。
- TypeScript、目标 ESLint 与生产构建通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账

- `DashboardPage` 的渲染顺序已调整为 `TodaySummary` → `HabitTotalCalendar` → `ActiveTimers` → `HabitPlanCard`／`TodayTimeline` 主内容；总月历数据与交互组件未改。
- 总月历与欢迎区间隔为手机 16px、桌面 24px；主内容与前一区块间隔相应调整。月历仍使用原七列自适应宽度，未新增固定宽度元素。
- TypeScript、目标文件 ESLint 与 Vite 生产构建通过；未完成浏览器截图验收。
