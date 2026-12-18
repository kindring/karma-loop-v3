# 任务交接单：时间线「推进 xxx」标识与愿景多段推进视图

## 状态与待确认

- 状态：**已确认，可实现**（用户于 2026-12-02 明确要求时间线显示为「推进 xxx」以作特殊标识，且在愿景界面直接看见对应愿景的多段推进情况）。
- 待确认问题：无。

## 规则编号

- Intent：`design/features/long-term-vision.intent.md`（`LTV-INT-006`）。
- Spec：`design/data/long-term-vision.spec.md`（`LTV-009`～`LTV-010`，测试向量 `TV-LTV-007`～`TV-LTV-008`）。

## 允许修改范围

- `src/types/domain.ts`：`EventRecord` 与 `TimedActivity` 增加可选 `visionId?: string`。
- `src/lib/visions.ts`、`src/lib/visions.test.ts`：新增 `formatVisionProgressTitle`、`formatVisionCompletionTitle`、`buildVisionProgressLog` 及测试向量 `TV-LTV-007`～`TV-LTV-008`。
- `src/stores/usePrototypeStore.ts`：`recordVisionProgress`、`startVisionTimer`、`finishTimerInState`、`setVisionStatus` 写入 `visionId` 与「推进 xxx / 完成 xxx」标题。
- `src/features/visions/VisionsPanel.tsx`：在每条愿景卡片直接渲染多段推进轨迹（时间、时长、备注、展开全部、运行中状态）及点击打开详情与编辑。
- 不得修改既有时间线聚合算法、Karma 公式、服务端表结构或非愿景记录行为。

## 验收场景

- 覆盖 `TV-LTV-001`～`008`。
- 执行单元测试、TypeScript 类型检查、目标 ESLint 与生产构建，并记录实现对账。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账（2026-12-02）

### 规则与实现对应

- **`LTV-009`（时间线与记录「推进 xxx / 完成 xxx」标识及 `visionId` 关联）**：
  - `src/types/domain.ts`：为 `EventRecord`、`TimedActivity` 新增可选 `visionId?: string`（不改变 `DATA_SCHEMA_VERSION`，向后兼容历史数据）。
  - `src/lib/visions.ts`：新增 `formatVisionProgressTitle`、`formatVisionCompletionTitle`（避免重复拼接前缀）。
  - `src/stores/usePrototypeStore.ts`：`recordVisionProgress`、`startVisionTimer` 写入 `formatVisionProgressTitle(target.title)` 与 `visionId`；`finishTimerInState` 保留 `timer.visionId` 写入落盘的 `EventRecord`；`setVisionStatus(id, 'done', { recordCompletionEvent: true })` 写入 `formatVisionCompletionTitle(target.title)` 与 `visionId`。
- **`LTV-010`（愿景卡片实时多段推进轨迹与详情交互）**：
  - `src/lib/visions.ts`：新增 `VisionProgressSegment`、`VisionProgressLog` 与 `buildVisionProgressLog`，实时按 `visionId` 聚合该愿景的所有推进/完成事件（按时间倒序）与进行中的计时器，统计总段数与累计耗时。
  - `src/features/visions/VisionsPanel.tsx`：每张愿景卡片直接渲染「推进轨迹（共 N 段）」垂直多段列表（展示时间、时长、备注，超过 3 段可展开/收起；若有运行中计时器显示 `计时进行中` 标识）；点击任意一段可打开 `RecordDetailDialog`，并支持继续编辑（`TimedActivityEditDialog` / `RecordEditModal`）或删除记录。

### 工程检查结果

- 单元测试：`src/lib/visions.test.ts`（7/7，覆盖 `TV-LTV-001`～`008`）与 `src/stores/timedActivities.test.ts`（9/9）打包执行全部通过（16/16）。
- TypeScript：`npx tsc -b --pretty false` 通过（0 errors）。
- ESLint：`npx eslint src/types/domain.ts src/lib/visions.ts src/lib/visions.test.ts src/stores/usePrototypeStore.ts src/features/visions/VisionsPanel.tsx` 通过（0 errors, 0 warnings）。
- 生产构建：`npm run build` 通过。
