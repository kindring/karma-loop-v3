# 任务交接单：长期愿景与推进清单

## 状态与待确认

- 状态：**已确认，可实现**（用户于 2026-12-01 回复“符合预期”）。
- 待确认问题：无。

## 规则编号

- Intent：`design/features/long-term-vision.intent.md`（`LTV-INT-001`～`005`，验收 `AC-LTV-INT-001`～`004`）。
- Spec：`design/data/long-term-vision.spec.md`（`LTV-001`～`008`，测试向量 `TV-LTV-001`～`006`）。

## 允许修改范围

- 领域与纯函数：`src/types/domain.ts`、`src/lib/visions.ts`（新增）、`src/lib/visions.test.ts`（新增）、`src/lib/tagManagement.ts`（若删标签需清理 `visions` 引用，并核对直接测试）。
- 持久化、同步与合并：`src/lib/storage.ts`、`src/lib/mergeAccountData.ts`、`server/db.mjs`、`src/stores/usePrototypeStore.ts` 及直接测试。
- 界面组件：
  - `src/features/visions/VisionFormModal.tsx`（新增：新建／编辑愿景）
  - `src/features/visions/VisionActionModals.tsx`（新增：记录推进、快速计时、标记完成确认）
  - `src/features/visions/VisionsPanel.tsx`（新增：习惯页「长期愿景」完整管理视图）
  - `src/features/dashboard/components/ActiveVisionsCard.tsx`（新增：今日页推进中轻量卡片）
  - `src/features/habits/HabitsPage.tsx`、`src/features/dashboard/DashboardPage.tsx`、`src/components/layout/QuickActionFAB.tsx`。
- 不得修改底部 5 栏导航结构、`Habit`／`Wish` 既有业务语义、Karma 汇总公式或数据库表结构。

## 验收场景

- 覆盖 `TV-LTV-001`～`006`、`AC-LTV-INT-001`～`004`。
- 执行前端单元测试、服务端测试（`npm run test:server`）、TypeScript 类型检查、目标 ESLint 与生产构建，并记录实现对账。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账（2026-12-01）

- `LTV-001`～`LTV-005`：`src/types/domain.ts` 新增 `VisionHorizon`、`VisionStatus`、`Vision`；`src/stores/usePrototypeStore.ts` 实现 `visions` 状态与 `addVision`、`updateVision`、`setVisionStatus`（含可选完成事件）、`recordVisionProgress`（自动升为推进中并生成事件与标签 Karma）、`startVisionTimer`（复用独立事件计时器并自动升为推进中）、`deleteVision`（保留历史事实）；`src/lib/tagManagement.ts` 的 `cascadeDeleteTag` 同步清理被删标签在 `visions` 中的引用。
- `LTV-006`：`src/lib/visions.ts` 实现按状态优先级（推进中 → 待安排 → 已完成）与更新时间排序及状态／时段筛选纯函数。
- `LTV-007`：新增 `VisionFormModal`、`VisionActionModals`、`VisionsPanel`、`ActiveVisionsCard`，接入 `QuickActionFAB`（「记个愿景」）、`HabitsPage`（「习惯 | 长期愿景」切换与 `?tab=visions`）与 `DashboardPage`（左栏推进中轻量卡片，空时隐藏），底栏保持 5 栏。
- `LTV-008`：`src/lib/storage.ts`、`server/db.mjs`、`src/lib/mergeAccountData.ts` 接入可选 `visions?: Vision[]`（缺省 `[]`），旧快照与三方合并向后兼容。
- 工程检查：前端单测（`visions.test.ts` 6/6、`storage.test.ts`、`mergeAccountData.test.ts`、`tagManagement.test.ts`、`usePrototypeStore.test.ts` 共 30/30）、服务端测试 `npm run test:server` 28/28、`npx tsc -b --pretty false`、目标文件 ESLint 与 `npm run build` 均全部通过（构建保留既有的纸纹／植物 SVG 路径与包体积提示）。
