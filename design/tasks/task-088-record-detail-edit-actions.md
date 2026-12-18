# 任务交接单：时间线与首页详情恢复编辑

## 状态与待确认

- 已确认，可实现。用户于 2026-11-24 明确反馈详情卡弹窗编辑功能丢失，要求恢复；不新增普通习惯打卡编辑能力。
- 待确认问题：无。

## 审计与规则

- Intent：`RDC-INT-060` 至 `RDC-INT-061`；验收 `AC-RDC-INT-054` 至 `AC-RDC-INT-055`。
- Spec：`RDC-060` 至 `RDC-061`；验收 `TV-RDC-062` 至 `TV-RDC-064`。本轮覆盖旧 `RDC-007` 的入口编辑限制。
- `RecordDetailDialog` 只渲染来源 `target.actions`。记录页 `RecordCard` 已传编辑，时间表 `TimedSchedule` 已传计时编辑；时间线 `TimelineNodeItem` 与首页 `TodayTimeline` 目前仅传删除／撤销，故其详情菜单缺编辑。当前菜单位于页眉下、卡内右侧，静态 CSS 未发现被纸边轮廓裁掉的证据；验收仍需实际检查菜单。

## 允许修改范围

- `src/features/timeline/components/TimelineNodeItem.tsx`、`TimelineDayGroup.tsx`、`src/features/timeline/TimelinePage.tsx`：把当前可编辑记录的动作接入详情，并复用现有编辑界面。
- `src/features/dashboard/components/TodayTimeline.tsx`：同样接入消费、事件、已结束计时编辑。
- `src/features/timeline/components/TimedActivityEditDialog.tsx`：仅为时间线与首页共用的计时编辑表单；预填与更新沿用现有 `TimedSchedule` 的标题／起止时间验证和 `updateTimedActivity`。两个页面需同一功能，故抽取这一局部组件，避免复制两套表单与保存逻辑。
- 必要的直接测试文件和本交接单对账可修改；不得改 `RecordDetailDialog` 的视觉、Store/API、数据模型、Karma、纸边、主题、其他页面或依赖。

## 实现要点

1. 时间线和首页的消费、普通事件按原始 ID 从当前 Store 获取记录，给详情菜单传编辑动作，使用 `RecordEditModal` 的 `mode="edit"`。已结束计时按 `TimedActivity.id` 获取并打开共享计时编辑表单。不能把计时事件误送普通事件编辑。
2. 普通未计时习惯不显示编辑项；保留现有删除／撤销项和确认流程。菜单选择编辑由 `RecordDetailDialog` 先关闭详情，随后执行 `onSelect`，新表单不得被详情遮罩阻挡。
3. 计时表单只编辑现有可编辑字段：标题、开始、结束；按既有时间有效性验证，保存调用 `updateTimedActivity`，取消不写入。不新增记录字段或新业务规则。
4. 核查 320px 菜单可见、可点，记录页与时间表已有编辑不回退。

## 验收场景

- `TV-RDC-062` 至 `TV-RDC-064`：两入口消费／事件／计时编辑进入、预填、取消、保存；普通习惯无编辑；删除确认不误触；320px 菜单可见。
- 执行 TypeScript、目标 ESLint、生产构建，并用实际 UI 验证至少一条时间线或首页编辑链。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账

- `RDC-060`：时间线 `TimelineNodeItem`（含聚合打卡成员）和首页 `TodayTimeline` 在详情 selection 为消费、普通事件或已结束计时时传入对应编辑动作；普通习惯仍仅撤销。原删除／撤销项及确认流程未改。
- `RDC-061`：`TimelinePage` 与 `TodayTimeline` 按原始 ID 从 Store 查找交易、事件或已结束计时；消费／事件复用 `RecordEditModal`，计时共用 `TimedActivityEditDialog`，只预填并更新标题与起止时间。详情先关闭，再出现编辑弹窗；取消不写入。
- 工程检查：`corepack pnpm typecheck`、本地 ESLint 对五个改动的 TSX、`corepack pnpm build` 均通过。构建仅有既有的纸纹／植物 SVG 路径与 chunk 大小提示。实际 UI 点击链由主 Agent 验收。
