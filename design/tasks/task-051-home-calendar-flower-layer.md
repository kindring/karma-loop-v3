# 任务交接单：组合花层级与主页总月历

## 状态

- 已确认，可实现。用户于 2026-11-19 明确要求全花组合改为下层大花、上层旋转缩小的小花，并在主页显示月历。

## 待确认问题

- 无。

## 关联规则

- `design/calculations/habit-total-calendar.spec.md` 的 `HTCAL-003` 全花新绘制规则、`HTCAL-006` 主页复用；保留 `HTCAL-001`、`HTCAL-002`、`HTCAL-004`、`HTCAL-005` 和混合异形图标规则。
- `design/features/habit-total-calendar.intent.md` 的 `AC-HTCAL-002`、`AC-HTCAL-005`、`AC-HTCAL-007`、`AC-HTCAL-008`。
- `design/pages/today.intent.md` 的 `TODAY-CAL-001`、`TODAY-CAL-002`、`AC-TODAY-CAL-001`、`AC-TODAY-CAL-002`。

## 当前实现差异

- 总月历全花日期格仍把最多三朵同尺寸花横向错位、半透明混合；用户要求底层大花、上层旋转小花且上层遮挡底层细节。
- `/today` 目前只有欢迎区、计时区、习惯／时间线主内容，没有总月历。

## 允许修改范围

- `src/features/habits/components/HabitTotalCalendar.tsx` 中全花叠加图案与主页复用所需的头部呈现；混合图标路径和日期／清单行为仅作必要的局部适配。
- `src/features/dashboard/DashboardPage.tsx` 中读取现有习惯并在主内容下方嵌入同一总月历组件。
- 仅必要的直接相关组件／布局测试和样式。
- 不改数据模型、Store、图标目录、总月历聚合算法、打卡／积分规则、单习惯月历或其他页面。

## 验收场景

- `AC-HTCAL-002`、`AC-HTCAL-005`、`AC-HTCAL-007`、`AC-HTCAL-008`、`AC-TODAY-CAL-001`、`AC-TODAY-CAL-002`；全花两朵与三朵、混合图标、320px 手机和桌面布局均核对。
- 相关测试、TypeScript、目标 ESLint 与生产构建通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账

- `HTCAL-003`：全花日期格以居中的 28px／36px 完整花为底层，第二朵使用不透明 18px／24px 图标旋转 25°，第三朵使用不透明 14px／18px 图标反向旋转 25° 继续覆盖；混合图标仍沿用原尺寸错位叠放。
- `HTCAL-006`、`TODAY-CAL-001`、`TODAY-CAL-002`：`DashboardPage` 在欢迎区、计时区及习惯／时间线主内容之后嵌入同一 `HabitTotalCalendar`，传入全部现存习惯；主页不渲染返回按钮，习惯页保留返回入口。两处各自维护月份与日期选择状态。
- 验证：原总月历聚合测试 10 项断言通过；TypeScript、目标 ESLint 与 Vite 生产构建通过。移动端 28px 外框位于约 39px 的日期格内；未完成浏览器截图验收。
