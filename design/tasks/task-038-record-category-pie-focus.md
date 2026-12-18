# 任务交接单：饼图扇区焦点外观

## 任务状态

- [x] 已确认，可实现（用户本轮明确要求）。

## 待确认问题

- 无。

## 关联规则

- `design/features/record-period-view.intent.md`：`RPV-INT-009`、`AC-RPV-INT-008`。
- `design/data/record-period-view.spec.md`：`RPV-021`、`AC-RPV-020`；保留 `RPV-014` 与 `RPV-020` 的选中和金额提示。

## 允许修改范围

- 上述 Intent、Spec 与本交接单。
- `src/features/records/components/ExpensePeriodPanel.tsx` 中饼图扇区的焦点样式及直接相关测试。
- 不改其他图表、统计、类目详情、Store、服务端或持久化。

## 验收场景

- 完成 `AC-RPV-020` 与 `AC-RPV-INT-008`；`AC-RPV-019` 的提示和详情不回退。
- TypeScript、相关 ESLint、构建与必要测试通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账

- `RPV-021`：仅为饼图扇区添加默认无轮廓、键盘 `focus-visible` 自定义轮廓样式；保留 `tabIndex`、点击、Enter／空格选中和原金额提示逻辑。
- 验证：报表组件测试 5 项及 TypeScript、相关 ESLint、Prettier、Vite 构建通过。
