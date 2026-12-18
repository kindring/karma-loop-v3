# 任务交接单：极简消费记录

## 任务状态

- [x] 已确认，可实现（用户确认 `minimal-expense-record.intent.md`）

## 待确认问题

- 无

## 关联规则

- `design/features/minimal-expense-record.intent.md`：`ME-001` 至 `ME-009`、`AC-ME-001` 至 `AC-ME-008`
- `design/data/transaction-category-tree.spec.md`：`CT-002`、`CT-003`、`CT-004`、`CT-005`
- `design/calculations/tag-karma.spec.md`：`TK-006` 系统快捷项特例

## 允许修改范围

- `src/types/domain.ts`
- `src/lib/transactionSubcategories.ts`、新增必要的快捷项纯函数及其测试
- `src/lib/storage.ts`、`src/lib/exportData.ts`
- `src/stores/usePrototypeStore.ts` 及其测试
- `src/components/layout/QuickActionFAB.tsx`、`src/components/TransactionSubcategorySelect.tsx`、新增记账表单组件
- `src/features/records/components/RecordEditModal.tsx`、`src/features/records/RecordsPage.tsx`
- `src/features/dashboard/components/KarmaFeedback.tsx`
- `src/components/layout/AppLayout.tsx`、`src/features/dashboard/DashboardPage.tsx`、`src/features/habits/HabitsPage.tsx`（撤销提示全局显示）
- `src/features/settings/SettingsPage.tsx`
- `src/components/TagManagementModal.tsx`、`src/features/settings/components/SettingsTagCard.tsx`、`SettingsStatsCard.tsx`、`src/features/habits/HabitsPage.tsx`（分类与标签文案分离）

## 验收场景

- 完成 `AC-ME-001` 至 `AC-ME-008`。
- 旧消费、旧“生活”分类、自定义子分类、事件和习惯标签逻辑继续可用。
- 完成 TypeScript、构建、相关 lint 与核心事实／持久化测试。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现与检查

- `ME-001` 至 `ME-004`：共享极简新建表单、未分类保存、快捷项默认关联及基于历史记录的排序。
- `ME-005`：全局保存提示提供撤销入口，沿用消费与 Karma 条目的级联删除。
- `ME-006`：默认界面只显示金额、快捷项、保存；高级字段收进“更多”，相关分类／标签文案分离。
- `ME-007` 至 `ME-009`：日用旧值映射、自定义大类、咖啡 0 分标签与可持久化的快捷关联规则。
- TypeScript、改动文件 ESLint、Vite 构建通过；记账事实向量 11/11、记录管理 3/3、导出 9/9 通过；默认表单渲染与新偏好持久化检查通过。
