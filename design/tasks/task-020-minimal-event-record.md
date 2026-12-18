# 任务交接单：极简事件记录弹窗

## 任务状态

- [x] 已确认，可实现（用户于 2026-11-04 确认）。

## 待确认问题

- 无。

## 关联规则

- `design/features/minimal-event-record.intent.md`：`ER-001` 至 `ER-005`；`AC-ER-001` 至 `AC-ER-003`。

## 允许修改范围

- `design/features/minimal-event-record.intent.md`、`design/features/quick-action-fab.intent.md` 与本交接单。
- 新增 `src/components/QuickEventModal.tsx`。
- `src/components/layout/QuickActionFAB.tsx`。
- `src/features/records/components/RecordEditModal.tsx`。
- 直接相关的必要测试。

## 验收场景

- 完成 `AC-ER-001` 至 `AC-ER-003`。
- 不改变已有事件编辑流程、事件数据模型与 Karma 规则。
- TypeScript、相关 ESLint 与构建通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现与检查

- `ER-001` 至 `ER-003`：两个新建入口共用 `QuickEventModal`；默认显示名称、当前时间、标签和保存，备注按需展开。
- `ER-004`：弹窗遮罩不处理点击，取消或 Escape 关闭并重置表单；提交复用现有事件与 Karma Store 规则。
- `ER-005`：记录页编辑已有事件仍使用原表单。
- TypeScript、相关 ESLint、Vite 构建通过；事件 Store 测试 15/15，通过服务端渲染核对默认字段。
