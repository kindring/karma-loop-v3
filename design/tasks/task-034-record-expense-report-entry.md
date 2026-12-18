# 任务交接单：支出报表入口与饼图

## 任务状态

- [x] 已确认，可实现（用户于 2026-11-09 本轮明确要求）。

## 待确认问题

- 无。

## 关联规则

- `design/features/record-period-view.intent.md`：`RPV-INT-005`、`AC-RPV-INT-004`。
- `design/data/record-period-view.spec.md`：`RPV-003`、`RPV-013` 至 `RPV-015`、`AC-RPV-011` 至 `AC-RPV-013`。
- 既有 `RPV-001`、`RPV-004`、`RPV-005` 的消费口径、趋势分桶与类目额度口径不变。

## 允许修改范围

- 上述 Intent、Spec、本交接单及 `design/pages/records.intent.md` 的对应描述。
- `src/features/records/RecordsPage.tsx`、`components/ExpensePeriodPanel.tsx`、`components/RecordsSummaryCards.tsx`、`components/RecordsFilterBar.tsx`、`components/RecordsList.tsx`、`components/RecordExportModal.tsx` 的报表显隐、日期范围联动、图表与入口必要改动。
- `src/lib/expensePeriod.ts` 仅在趋势桶标签／日期范围需要时做局部调整；直接相关测试。
- 不改消费事实、拆分配置、Store、服务端、持久化或其他页面。

## 验收场景

- 完成 `AC-RPV-011` 至 `AC-RPV-013` 与 `AC-RPV-INT-004`。
- TypeScript、相关 ESLint、构建与必要测试通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账

- `RPV-003`、`RPV-013`：记录页仅在支出筛选下渲染阶段报表；累计支出卡片切换支出并定位报表；其他筛选的列表与导出使用全日期。
- `RPV-014`：以现有阶段类目金额绘制饼图，扇区和图例均可选中原类目详情；空阶段保留空状态。
- `RPV-015`：趋势增加 ¥ 金额刻度与当前桶说明，悬浮、点击、触摸和键盘聚焦数据点可读取桶金额及日期。
- 检查：报表静态渲染测试 2 项、TypeScript、相关 ESLint、Vite 构建通过。
