# 任务交接单：V8 三类极简记录弹窗

## 状态与待确认

- 已确认，可实现。用户于 2026-11-24 明确要求三类新建记录弹窗核心字段优先、辅助字段渐进展开，并要求消费分类必选与计时手动结束。
- 待确认问题：无。

## 规则与现状

- Intent：`QR-INT-001` 至 `004`；验收 `AC-QR-INT-001` 至 `004`。Spec：`QR-001` 至 `006`；验收 `TV-QR-001` 至 `004`。
- `QuickExpenseModal` 与 `QuickEventModal` 默认显示时间独立字段和完整 `TagMultiSelect`；计时默认显示完整标签面板。消费现仅金额必填，事件和计时名称在 UI/Store 均必填。`TimedActivity.autoEndAt` 类型已可选，但当前 `startEventTimer(undefined)` 默认30分钟，`ActiveTimers` 忽略无截止且 finish/cancel/postpone 假定必有截止。

## 允许修改范围

- `src/components/QuickExpenseModal.tsx`、`QuickEventModal.tsx`、`QuickTimerModal.tsx`：三窗布局、渐进辅助栏、分类提交校验、时长交互。可用同文件最少量最近分类派生，不增新数据层。
- `src/features/dashboard/components/ActiveTimers.tsx`、`src/stores/usePrototypeStore.ts`：仅独立计时无截止的创建、显示和结束/取消/延后守卫。`startHabitTimer` 与已有自动模式保持原规则。
- `src/stores/timedActivities.test.ts` 与必要直接 UI 测试、三窗局部 CSS 样式可修改；不改领域模型、持久化 schema、服务端推送、标签/分类数据算法、RecordEditModal、其他页面和依赖。

## 实施与验收

1. 先实现核心字段布局：消费金额+分类；事件名称；计时名称+默认时长。统一关闭、标题、主要按钮位置，内容自适应并可滚动。
2. 再实现辅助栏：消费/事件“备注、标签、时间”互斥展开，计时标签按需展开。切换不丢已输入状态，收起有简短值摘要；默认不见标签搜索/推荐。时间未改仍由提交时刻生成。
3. 计时补 60 分钟、自定义正整数分钟、无截止手动模式；Store 用 `null` 与 `undefined` 区分，首页能显示和操作。保持旧 30 分钟自动模式。
4. 核对四主题、320px、键盘遮挡、长内容及 reduced motion；测试消费分类必选/多级、事件仅标题、计时四种时长、手动模式与已有编辑预填。运行 TypeScript、目标 ESLint、必要测试、构建。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账

- `QR-001`：`QuickExpenseModal` 新建提交校验金额与分类；展示最近三条去重分类路径，保留完整多级选择及原有拆分流程。
- `QR-002`、`QR-003`：`QuickEventModal` 与 `QuickExpenseModal` 默认收起备注、标签和时间，三个辅助区互斥展开，已输入值与标签搜索在切换时保留；紧凑栏显示已填摘要。
- `QR-004`、`QR-005`：`QuickTimerModal` 默认 30 分钟，提供 60 分钟、自定义分钟数和手动结束；`usePrototypeStore` 以 `null` 表示无截止，`ActiveTimers` 显示并可结束、取消或延后该计时。
- `QR-006`：三窗采用自适应高度、可滚动内容与固定底部主按钮；320px 页面已核对展开布局，事件与记账的时间摘要列宽已调整以完整呈现。保留现有详情编辑流程。
- 工程检查：TypeScript、改动文件 ESLint、生产构建通过；`timedActivities.test.ts` 本地打包后 6 项测试通过。全仓 ESLint 当前因未改动的 `RecordsFilterBar.tsx` 中未使用 `FilterIcon` 报错。
