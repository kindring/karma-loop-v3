# 任务交接单：记录页阶段消费查看

## 任务状态

- [x] 已确认，可实现（用户于 2026-11-09 逐项确认）。

## 待确认问题

- 无。

## 关联规则

- `design/features/record-period-view.intent.md`：`RPV-INT-001` 至 `RPV-INT-004`，`AC-RPV-INT-001` 至 `AC-RPV-INT-003`。
- `design/data/record-period-view.spec.md`：`RPV-001` 至 `RPV-012`，`AC-RPV-001` 至 `AC-RPV-010`。

## 允许修改范围

- 上述 Intent、Spec、本交接单及 `design/pages/records.intent.md`、`design/data/transaction-category-tree.spec.md` 中直接相关的阶段查看／一笔总额与可选统计拆分描述。
- `src/features/records/RecordsPage.tsx`、其阶段选择、金额趋势、类目统计与详情组件，以及现有记录筛选／列表／导出组件的必要调用点。
- `src/types/domain.ts`、`src/stores/usePrototypeStore.ts` 中仅限消费的可选逐笔拆分及同类目组合默认规则、保存／修改／停用／自定义大类重命名同步。
- `src/components/QuickExpenseModal.tsx`、`src/features/records/components/RecordEditModal.tsx` 中按需展开拆分配置的必要表单改动。
- `src/lib/storage.ts`、`src/lib/exportData.ts`、`src/lib/mergeAccountData.ts`、`server/db.mjs` 中仅限新增默认规则映射的快照保留与合并。
- `src/lib` 中直接相关的日期范围、趋势分桶、类目份额与消费统计纯函数及必要测试；`server/server.test.mjs` 中仅限快照保留验证。
- 不新增服务端表，不改其他页面或默认记账必填项。

## 验收场景

- 完成 `AC-RPV-001` 至 `AC-RPV-010` 与 `AC-RPV-INT-001` 至 `AC-RPV-INT-003`。
- TypeScript、相关 ESLint、构建与必要测试通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现与对账

- [x] `RPV-001` 至 `RPV-005`：记录页阶段切换、列表与导出范围、金额趋势、类目额度与详情已实现。
- [x] `RPV-006` 至 `RPV-011`：逐笔均分／比例／手输、主类目兜底、同顶层大类组合默认、取消本次与停用默认已实现。
- [x] `RPV-012`：逐笔配置和默认映射随本地快照、服务端快照、JSON 备份及多客户端三方合并保存；自定义大类改名与删除同步处理。
- [x] 日期边界、金额守恒、默认复用与多客户端合并测试通过；TypeScript、相关 ESLint、Prettier、前端构建和服务端测试通过。
