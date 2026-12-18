# 任务交接单：愿望备注直接输入

## 状态

已确认，可实现。用户明确要求愿望编辑弹窗直接显示备注输入框，并在 placeholder 显示“备注”；创建与编辑复用同一表单，统一呈现。

## 待确认问题

无。

## 关联规则

- `design/features/wish-note-field.intent.md`：`WNF-INT-001` 至 `WNF-INT-002`、`AC-WNF-INT-001` 至 `AC-WNF-INT-002`。
- `design/data/wish-note-field.spec.md`：`WNF-D-001` 至 `WNF-D-002`、`AC-WNF-D-001` 至 `AC-WNF-D-002`。

## 允许修改范围

- `src/features/shop/ShopPage.tsx` 中 `WishForm` 的备注输入呈现。
- 必要时修改直接相关的界面测试。不得改愿望数据、Store、服务端、积分、插花或其他页面。

## 验收场景

`AC-WNF-INT-001` 至 `AC-WNF-INT-002`、`AC-WNF-D-001` 至 `AC-WNF-D-002`；运行 TypeScript、ESLint 与生产构建。

## 复杂度升级门

现有 textarea 和保存逻辑已足够；仅移除显隐状态与多余界面层，不需要新抽象或依赖。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。
