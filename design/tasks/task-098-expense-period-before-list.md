# 任务交接单：支出阶段消费置于列表上方

## 状态与待确认

- 已确认，可实现。用户于 2026-11-24 明确要求「支出列，将阶段消费放置于列表上方」。
- 待确认问题：无。“支出列”按当前列表页的「支出」类型筛选理解；沿用已有阶段消费面板与期间状态。

## 规则与当前差异

- Intent：`design/pages/records.intent.md` 的 `RP-IDX-INT-009`、`AC-RP-IDX-009`，覆盖先前 `RP-IDX-INT-001` 的报表位置。
- Spec：`design/data/record-list-index.spec.md` 的 `RLI-011`、`AC-RLI-009`，覆盖先前 `RLI-005` 的报表位置。
- 当前 `RecordsPage` JSX 为筛选→`RecordsList`→仅支出显示的 `ExpensePeriodPanel`；`reportRef` 在面板外层，期间范围已传给列表、可见条数和筛选导出。

## 允许修改范围

- 仅 `src/features/records/RecordsPage.tsx`：移动现有支出面板 JSX 块到 `RecordsList` 之前，保持原条件、`reportRef`、props、状态和处理函数。
- 不改列表行、筛选栏、面板内部、导出算法、Store、数据模型、时间线或其他页面；不加依赖和新状态。

## 实施与验收

1. 在筛选条之后、列表之前呈现现有 `{expenseView ? ... ExpensePeriodPanel ... : null}` 块；删除原列表后的同一块，不能重复渲染。
2. 支出筛选下检查面板在日期列表上方，其他类型无面板；累计支出摘要点击仍滚动且聚焦面板。
3. 切换阶段期间，检查下方支出列表、筛选条可见数量和筛选导出仍使用 `expenseRange`；手机窄屏保持自然纵向顺序且无溢出。
4. 运行 TypeScript、目标 ESLint、构建及必要直接检查，记录实现对账。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账与工程检查

- `RP-IDX-INT-009`／`RLI-011`：`RecordsPage` 中原有 `{expenseView ? ... ExpensePeriodPanel ... : null}` 块完整移至 `RecordsFilterBar` 后、`RecordsList` 前；旧位置已删除，面板仅渲染一次。`reportRef`、条件、props、各状态回调及 `expenseRange` 对列表／数量／导出的联动代码未变。
- 直接检查 `RecordsPage.tsx` JSX 顺序为筛选栏（295 行）→唯一 `ExpensePeriodPanel`（308 行）→`RecordsList`（333 行）。
- `corepack pnpm typecheck`、目标 `RecordsPage.tsx` ESLint、`corepack pnpm build` 均通过。构建仅有既有静态资源路径和 chunk 体积提示。
- 主 Agent 在真实 6173 页面验收：支出筛选下，阶段消费位于首个日期组上方（桌面与 320px）；事件筛选不显示面板。点击累计支出摘要仍定位并聚焦面板；切换上一期使范围从 11/23–11/29 变为 11/16–11/22，下方支出列表计数从 7 变为 28 且首个日期组同步变化。320px 无横向溢出。
