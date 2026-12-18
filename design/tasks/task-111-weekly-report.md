# 任务交接单：本周周报

## 状态与待确认

- 已确认，可实现。用户已确认记录页入口、本地周一至周日、现存习惯去重并显示打卡次数、本周支出总额与随记录变化更新。
- 待确认问题：无。

## 规则编号与允许修改范围

- `design/features/weekly-report.intent.md`：`WR-D01/02`、`AC-WR-001~004`。
- `design/calculations/weekly-report.spec.md`：`WR-001~004`。
- 允许修改范围：`src/features/records/RecordsPage.tsx` 的周报展示局部、必要的局部展示组件、`src/lib/weeklyReport.ts` 及其必要测试。不得改记录事实、Store 数据模型、持久化、Karma 或现有支出报表口径。
- 验收场景：`AC-WR-001~004`。

## 实现要点

- 仅从现有账号事实计算当前周只读结果；无新持久化字段、依赖或导航。
- 完成 `AC-WR-001~004` 后执行相关测试与工程检查。

## 实现对账

- `WR-001~004`：`src/lib/weeklyReport.ts` 从当前周、当前账号原始事实计算范围、习惯去重与次数、支出总额；`src/lib/weeklyReport.test.ts` 覆盖跨周、重复打卡、收入排除和事实移除。
- `WR-D01/02`：`RecordsPage.tsx` 在累计摘要后展示 `WeeklyReportCard.tsx`，按现有 Store 数据更新，跨本地午夜刷新周范围；不改变原支出筛选和报表。
