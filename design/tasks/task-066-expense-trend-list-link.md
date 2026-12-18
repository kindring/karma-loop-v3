# 任务交接单：金额趋势日期与支出列表联动

## 状态

- 已确认，可实现。用户于 2026-11-23 要求点击对应日期后显示当日金额并联动下方列表，还要能取消单日选择；周／月聚合桶沿现有趋势粒度处理。

## 待确认问题

- 无。

## 规则与当前差异

- `design/features/record-period-view.intent.md` 的 `RPV-INT-011`、`AC-RPV-INT-010`。
- `design/data/record-period-view.spec.md` 的 `RPV-023` 至 `RPV-025`、`AC-RPV-023` 至 `AC-RPV-026`；保留 `RPV-004`、`RPV-015` 至 `RPV-019`、`RPV-022` 的分桶、显示、悬浮和拖选规则，`RPV-016` 的“选区不改变支出列表、筛选导出”仅由 `RPV-023` 对确认范围覆盖。
- [代码事实] 当前数据点可悬浮、点击、拖选并影响报表数字，但横轴日期标签不可点击；`ExpensePeriodPanel` 的 `selection` 只在组件内部，`RecordsPage` 传给 `RecordsList` 的范围始终是完整阶段。悬浮直接写 `selection`，因此不能把该状态原样用于列表，否则鼠标扫过就改变列表。
- [代码事实] `summarizeExpenses` 周粒度预填从阶段起点每次推进七天；阶段起点非周一时，可能漏掉末尾相交但无消费的部分周（如 2026 年第一季度的 3 月 30 日至 31 日），导致 `RPV-024` 要求的末尾日期没有可选桶。

## 允许修改范围

- `src/features/records/components/ExpensePeriodPanel.tsx`：区分悬浮预览与确认范围，接入点位／日期标签选择、再次点击取消及“查看整个周期”。
- `src/features/records/RecordsPage.tsx`：接收确认范围，将其作为支出列表、列表数量与现有筛选导出的共同范围；阶段或类型变化时清除确认范围，全量导出不受影响。
- `src/lib/expensePeriod.ts`：桶到裁切后日期范围的必要纯函数，以及 `RPV-025` 的自然周预填修正；`src/lib/expensePeriod.test.ts` 增加直接测试。`src/features/records/components/RecordsList.tsx` 仅在现有 `range` 接口不足时局部调整。允许直接相关交互测试。
- 不改全量导出、导出格式或弹窗、存储、既有桶计额及类目算法、交易编辑、其他记录类型或时间线。

## 验收场景

- `AC-RPV-023` 至 `AC-RPV-026`，并确保 `AC-RPV-021` 至 `AC-RPV-022` 的悬浮提示和拖选行为仍可用。
- TypeScript、目标测试与生产构建通过；鼠标、触摸和键盘入口可用。

## 复杂度判断

- 现有 `RecordsList.range` 已能按本地日期过滤，页面只需传递确认范围；不需要新 Store 字段、路由参数或持久化。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账

- `RPV-023`：`ExpensePeriodPanel` 将悬浮预览与点击／拖选／键盘确认分开；点位与横轴标签共用桶确认，已确认单桶再次点选或“查看整个周期”清除。拖动由数据桶开始，抬起后的合成点击由原有抑制逻辑处理，空白点击只隐藏图内提示。
- `RPV-024`：`trendSelectionRange` 将日／自然周／自然月桶映射到当前阶段内的日期范围；`RecordsPage` 将确认范围传给列表、筛选栏数量和现有筛选导出，切换阶段或类型时清除；全量导出与类目饼图仍用原数据。
- `RPV-025`：自然周预填从首个相交周的周一逐周推进，季度及 32–120 天自选范围的末尾零金额部分周不再缺失，桶内计额逻辑未变。
- 目标日期范围测试 2/2、报表面板渲染测试 5/5、TypeScript、目标文件 ESLint、Vite 构建通过。交互事件与真实设备上的鼠标／触摸／键盘操作尚未进行浏览器实测。现有 `expensePeriod.test.ts` 的其他 Store 测试在无 DOM 的 Node 环境下因 `document is not defined` 无法整文件运行，故只执行本次相关测试。
