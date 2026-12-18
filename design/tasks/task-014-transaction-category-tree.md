# 任务交接单：消费分类树多选

## 任务状态

- [x] 已确认，可实现（用户确认一笔总金额、多选分类节点、扁平标签独立计算 Karma；事件仍可选标签）

## 待确认问题

- 无

## 关联规则

- `design/data/transaction-category-tree.spec.md`：`CT-001` 至 `CT-007`、`AC-CT-001` 至 `AC-CT-005`

## 允许修改范围

- `src/types/domain.ts`
- `src/lib/transactionSubcategories.ts`、`src/lib/recordManagement.ts`、`src/lib/exportData.ts` 及必要测试
- `src/stores/usePrototypeStore.ts` 及必要测试
- `src/components/TransactionSubcategorySelect.tsx`、`src/components/layout/QuickActionFAB.tsx`
- `src/features/records/components/RecordEditModal.tsx`、`RecordCard.tsx`、`RecordsList.tsx`
- `src/features/records/RecordsPage.tsx`

## 验收场景

- 完成 `AC-CT-001` 至 `AC-CT-005`。
- 自定义子节点仍按类别保存，并在刷新后可复用。
- 旧单路径记录兼容，事件表单与标签 Karma 计算保持原有行为。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现与检查

- `CT-001`、`CT-002`：记账表单使用两层分类树，可选择多个路径并添加自定义子节点。
- `CT-003` 至 `CT-005`、`CT-007`：Store 将去重路径保存到一条消费记录，旧字段保留首条路径；Karma 只按扁平标签计算，事件标签逻辑不变。
- `CT-006`：记录页、时间线、搜索及 CSV 使用所有分类路径；JSON 备份保存原始记录。
- TypeScript、Vite 构建、改动文件 ESLint 通过；记账事实向量 9/9 通过。
