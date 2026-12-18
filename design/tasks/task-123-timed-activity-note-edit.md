# 任务交接单：已完成时间段增加备注编辑与详情展示

## 状态与待确认

- 已确认，可实现。用户于 2026-11-30 提出“时间段事件增加编辑功能，方便用户点击进去后能够编辑备注”，并确认：
  1. 详情卡展示备注，从右上角“···”→“编辑时间段”进入含备注的编辑弹窗；
  2. 所有已完成时间段（独立计时事件 + 计时习惯）统一增加“备注”字段，四处入口（首页、时间线、时间表、记录页）共用编辑弹窗（名称、开始、结束、备注）。
- 待确认问题：无。

## 规则编号

- Intent：`TA-INT-013` 至 `TA-INT-014`（验收 `AC-TA-INT-010` 至 `AC-TA-INT-011`）。
- Spec：
  - `design/data/timed-activity.spec.md`：`TA-018` 至 `TA-020`（验收 `AC-TA-019` 至 `AC-TA-021`）。
  - `design/data/record-detail-card.spec.md`：`RDC-062` 至 `RDC-063`（验收 `TV-RDC-065` 至 `TV-RDC-066`）。

## 允许修改范围

- `src/stores/usePrototypeStore.ts`：`updateTimedActivity` 支持可选 `note?: string` 并写回关联 `EventRecord.note` / `CheckIn.note`。
- `src/lib/recordDetail.ts`：`getRecordDetail` 在 `kind === 'timer'` 分支读取并返回关联 `EventRecord.note` / `CheckIn.note`。
- `src/features/records/components/RecordDetailDialog.tsx`：`timer` 详情卡在标题下方 `.record-detail-inset` 渲染非空备注。
- `src/features/timeline/components/TimedActivityEditDialog.tsx`：新增“备注”多行输入并预填关联记录当前 `note`，支持可选 `onDelete` 与 `Escape` 关闭，提交传给 `updateTimedActivity`。
- `src/features/timeline/components/TimedSchedule.tsx`、`src/features/records/RecordsPage.tsx`、`src/features/records/components/RecordCard.tsx`：统一已完成时间段的“编辑时间段”入口并复用 `TimedActivityEditDialog`，移除重复内联计时编辑表单。
- 直接相关单元测试：`src/stores/timedActivities.test.ts`、`src/lib/recordDetail.test.ts`。
- 不得修改 `TimedActivity` 数据结构、Karma 计算、计时结算、补录表单语义、普通事件／消费编辑弹窗或持久化格式。

## 实施要点

1. `updateTimedActivity(id, startedAt, endedAt, title, note?)`：若传入 `note`，以 `note.trim() || undefined` 同步写入 `timer.eventRecordId` 对应 `EventRecord.note` 或 `timer.checkInId` 对应 `CheckIn.note`；省略 `note` 时保持原值；校验失败不改状态。
2. `getRecordDetail`：`kind === 'timer'` 时按 `eventRecordId` / `checkInId` 读取关联备注，空白视为无。
3. `RecordDetailDialog`：`timer` 卡在标题下方统一版心渲染非空 `detail.note`，保留换行；空值不占高度。
4. `TimedActivityEditDialog`：从 Store 按 `activity.eventRecordId` / `activity.checkInId` 初始化 `note`，提供多行备注框（`placeholder="添加备注"`）、`Escape` 取消与可选 `onDelete` 按钮，窄屏 320px 下可滚动无横向溢出。
5. `TimedSchedule`、`RecordsPage`、`RecordCard`：所有已完成时间段统一走 `TimedActivityEditDialog` 与“编辑时间段”菜单项；时间表保留“补录时间段”与编辑内删除入口。

## 验收场景

- `AC-TA-019` 至 `AC-TA-021`、`TV-RDC-065` 至 `TV-RDC-066`。
- 运行直接单元测试、TypeScript 类型检查、目标文件 ESLint 与生产构建，并记录实现对账。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账（2026-11-30）

- `TA-018` / `TA-020`：`src/stores/usePrototypeStore.ts` 中 `updateTimedActivity` 增加可选 `note?: string`，传入时以 `note.trim() || undefined` 写回关联 `EventRecord.note` / `CheckIn.note`，省略时保留原备注；时间／名称校验失败不改状态。未修改 `TimedActivity` 结构、Karma 计算或持久化格式。
- `RDC-062`：`src/lib/recordDetail.ts` 中 `getRecordDetail` 的 `timer` 分支读取并返回关联记录的非空 `note`；`src/features/records/components/RecordDetailDialog.tsx` 在时间票标题下方的 `.record-detail-inset` 渲染非空备注并保留换行，空值不渲染节点。
- `TA-019` / `RDC-063`：`src/features/timeline/components/TimedActivityEditDialog.tsx` 新增预填关联备注的多行“备注”输入框、Escape 关闭与可选删除回调；`TimedSchedule.tsx`、`RecordsPage.tsx`、`RecordCard.tsx` 统一对所有已完成时间段提供“编辑时间段”并复用该弹窗，移除记录页与时间表重复的内联编辑表单。
- 工程检查：`timedActivities.test.ts` 7/7、`recordDetail.test.ts` 8/8、`recordManagement.timed.test.ts` 4/4、`usePrototypeStore.test.ts` 16/16 均通过；`npx tsc -b --pretty false`、修改文件 ESLint、`npm run build` 均通过（构建保留既有的纸纹／植物 SVG 路径与包体积提示）。
