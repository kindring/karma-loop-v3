# 任务交接单：记账子类型

## 任务状态

- [x] 已确认，可实现（用户确认一笔一记录、子类型独立于 Tag，并要求支持自定义）

## 待确认问题

- 无

## 关联规则

- `design/data/transaction-subtype.spec.md`：`TS-001` 至 `TS-007`、`AC-TS-001` 至 `AC-TS-005`
- `design/features/quick-action-fab.intent.md`：场景 15
- `design/pages/records.intent.md`：`AC-RP-011`

## 允许修改范围

- `src/types/domain.ts`
- `src/lib/transactionSubcategories.ts` 及其必要测试
- `src/lib/storage.ts`、`src/lib/exportData.ts`
- `src/stores/usePrototypeStore.ts` 及其必要测试
- `src/components/layout/QuickActionFAB.tsx`、`src/components/TransactionSubcategorySelect.tsx`
- `src/features/records/components/RecordEditModal.tsx`、`RecordCard.tsx`、`RecordsList.tsx`
- `src/features/records/RecordsPage.tsx`
- `src/features/settings/SettingsPage.tsx`
- `src/lib/recordManagement.ts`

## 验收场景

- 完成 `AC-TS-001` 至 `AC-TS-005`；现有无子类型记录仍可展示和编辑。
- 修改子类型不改变标签和 Karma 计算；每次提交只创建一条消费事实。
- 自定义选项随本地数据和完整 JSON 备份保存。

## 实现与检查

- `TS-001` 至 `TS-004`：两个记账弹窗、`Transaction` 字段与 Store 新增／更新行为。
- `TS-005`：记录卡片、搜索、时间线及 CSV 记录名称。
- `TS-006`、`TS-007`：旧数据空子类型兼容、自定义选项本地保存和 JSON 备份。
- 工程检查：构建、TypeScript、改动文件 ESLint 通过；记账事实向量 8/8 通过；自定义选项持久化检查通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。
