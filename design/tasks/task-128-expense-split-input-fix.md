# 任务交接单：修复记账拆分手动输入、联动补齐与恢复功能

## 状态与待确认

- 状态：**已确认，可实现**（用户于 2026-12-01 明确反馈记账拆分手动输入在手机端无法删除/无法输入，且修改一项时另一分类未联动变更，要求修复输入框、联动更新并增加恢复功能）。
- 待确认问题：无。

## 规则编号

- Spec：`design/data/record-period-view.spec.md`（`RPV-026`，验收 `AC-RPV-027`；沿用 `RPV-007`、`RPV-008`、`RPV-011`）。

## 允许修改范围

- `src/lib/expensePeriod.ts`、`src/lib/expensePeriod.test.ts`：新增手输／比例输入规范化与解析、另一分类联动补齐纯函数及直接测试。
- `src/components/ExpenseSplitFields.tsx`：修复移动端／桌面端输入框受控草稿状态（支持清空、退格、小数录入）、联动更新对应分类，并新增「恢复均分」（及已改默认时的「恢复默认」）按钮。
- 不得修改 `CategoryAllocation` 数据模型、持久化结构、Karma 计算或统计分桶规则。

## 验收场景

- 覆盖 `AC-RPV-027`（手输与比例清空／小数输入、两分类与三分类联动补齐、超额保护、恢复均分／恢复默认）。
- 执行 `expensePeriod.test.ts`、`npx tsc -b --pretty false`、目标 ESLint 与 `npm run build`，并记录实现对账。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账（2026-12-01）

- `RPV-026`：`src/lib/expensePeriod.ts` 新增纯函数 `normalizeSplitDraft`、`parseSplitDraftValue` 与 `rebalanceSplitValues`；`src/components/ExpenseSplitFields.tsx` 将手输与比例输入框改为 `type="text"` 配合 `inputMode="decimal" / "numeric"` 及本地草稿态，解决手机端退格删除回弹、无法清空与小数录入受阻问题；修改任一分类时自动联动补齐对应分类的剩余额（两分类联动另一项，三及以上分类优先补齐末尾未编辑项，超额时下限为 0 并保留总额／100% 校验）；手输／比例模式新增「恢复均分」按钮，存在默认规则且已改动时提供「恢复默认」按钮。
- 工程检查：`expensePeriod.test.ts` 7/7（含 `AC-RPV-027`）全部通过；`npx tsc -b --pretty false`、改动文件 ESLint 与 `npm run build` 均通过（构建保留既有的纸纹／植物 SVG 路径与包体积提示）。
