# 任务交接单：记账弹窗点击外部不关闭

## 1. 任务状态

- [x] 已确认，可实现（用户于 2026-11-03 确认“实现功能”）

## 2. 待确认问题

- 无

## 3. 关联规则与规格

- `design/features/quick-action-fab.intent.md`：`FAB-MODAL-001`
- `design/pages/records.intent.md`：`RP-MODAL-001`

## 4. 允许修改范围

- `src/components/layout/QuickActionFAB.tsx`：仅调整记账弹窗遮罩的关闭行为。
- `src/features/records/components/RecordEditModal.tsx`：仅调整消费记录新建／编辑弹窗遮罩的关闭行为。

## 5. 验收场景

- 从全局 FAB 打开记账弹窗，填写金额后点击弹窗外遮罩，弹窗和金额保留；点击“取消”可关闭。
- 从记录页新建或编辑消费记录，填写金额后点击弹窗外遮罩，弹窗和金额保留；点击“取消”或右上角关闭按钮可关闭。
- 快捷菜单的遮罩点击仍可收起菜单；事件弹窗的遮罩点击关闭行为不变。

## 6. 实现前置检查

- [x] 存在对应任务文件。
- [x] 任务状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 7. 实现与检查

- `FAB-MODAL-001` → `QuickActionFAB.tsx`：移除记账弹窗遮罩的关闭回调。
- `RP-MODAL-001` → `RecordEditModal.tsx`：遮罩仅在事件记录模式调用关闭回调。
- `pnpm build` 通过；本次修改的两个组件单独运行 ESLint 通过。
- 全量 ESLint 仍有 6 处既存的未使用变量错误，均位于本任务允许修改范围之外。
