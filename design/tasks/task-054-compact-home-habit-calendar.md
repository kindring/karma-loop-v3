# 任务交接单：今日横幅三周习惯日历

## 状态

- 已确认，可实现。用户于 2026-11-20 明确要求主页月历缩成融入今日横幅的长方形日期条，并确认“仅显示3条”指三周日期行。

## 待确认问题

- 无。

## 关联规则

- `design/pages/today.intent.md` 的 `TODAY-CAL-001` 至 `TODAY-CAL-003`、`AC-TODAY-CAL-001` 至 `AC-TODAY-CAL-003`。
- `design/calculations/habit-total-calendar.spec.md` 的 `HTCAL-006` 至 `HTCAL-008`，复用 `HTCAL-001`、`HTCAL-002` 的习惯与打卡统计口径。
- `design/features/habit-total-calendar.intent.md` 的 `AC-HTCAL-008`；习惯页完整总月历及其验收仍有效。

## 当前实现差异

- `/today` 在欢迎横幅下方另渲染完整自然月总月历卡片，含月份导航和较大的花朵；用户要在横幅内仅看三周日期行。

## 允许修改范围

- `src/features/dashboard/DashboardPage.tsx` 移除横幅外的完整总月历嵌入，并向 `TodaySummary` 提供必要数据或由其读取现有 Store。
- `src/features/dashboard/components/TodaySummary.tsx` 嵌入三周日期条；可在 `src/features/dashboard/components/` 下新增局部紧凑日历组件。
- `src/lib/habitTotalCalendar.ts` 中增加三周窗口的纯派生函数及必要测试；若确有必要，可在 `src/features/habits/components/HabitTotalCalendar.tsx` 抽出已有标记渲染供紧凑版复用，但习惯页完整月历外观与交互不得改变。
- 仅必要的横幅局部样式；不改习惯数据模型、Store 业务动作、图标目录、打卡／积分规则、习惯页完整月历或其他页面。

## 验收场景

- 2026-11-20（周五）窗口为 11 月 2 日至 22 日，恰三行×七列；跨月／跨年仍连续 21 天，本地周一滚动窗口。
- 主页横幅内欢迎与今日 Karma 后呈现紧凑日期条，只有三周日期行、简短日期范围和星期标题，无月份导航或返回按钮；习惯页完整月历仍可换月。
- 同日多习惯、单习惯多次打卡的计数与习惯页相同；紧凑标记按 `HTCAL-008` 缩小，点击有记录日期在横幅内展开完整清单，重复点击关闭；无记录与未来日无入口。
- 320px、375px、390px 手机屏幕不横向溢出，未展开的横幅仅增加约 130px 高且文字不裁切；桌面横幅内也保持三周布局，计时、快捷打卡及时间线继续可用。
- 相关测试、TypeScript、目标 ESLint 与生产构建通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账

- `HTCAL-007`：`getCompactHabitCalendarDays` 以本地本周周一为锚，向前两周生成连续 21 天；复用完整总月历的现存习惯与打卡统计，跨月、跨年不补空格。主页原有跨日定时刷新会在本地周一触发新窗口。
- `HTCAL-008`、`TODAY-CAL-001` 至 `TODAY-CAL-003`：`TodaySummary` 横幅内嵌三周×七列日期条，单图标 18px，全花层级 18／14／11px，混合图标各 18px；仅有记录且非未来的日期可点击，清单在横幅内展开，显示全部习惯的原尺寸图标、名称与次数。`DashboardPage` 不再渲染横幅外完整月历，习惯页完整月历未改。
- 紧凑条的范围、星期标题与三行日期的静态高度约 125px；320px 横幅内约 254px，七列约 36px/格，24px 混合图案容于格内且格子限制溢出。未完成浏览器截图验收。
- 验证：总月历与三周窗口测试 16 项断言通过；TypeScript、目标 ESLint、Vite 生产构建通过。
- 日期格布局复核：18px SVG 与包装元素明确使用 `block`／`leading-none`，避免默认行盒基线使花朵被 30px 日期格裁切；格高和图标尺寸未变。该修正后 TypeScript、目标 ESLint、Vite 构建再次通过。
