# 任务交接单：类目饼图金额提示

## 任务状态

- [x] 已确认，可实现（用户本轮明确要求）。

## 待确认问题

- 无。

## 关联规则

- `design/features/record-period-view.intent.md`：`RPV-INT-008`、`AC-RPV-INT-007`。
- `design/data/record-period-view.spec.md`：`RPV-020`、`AC-RPV-019`；沿用 `RPV-014` 的类目选中与详情。

## 允许修改范围

- 上述 Intent、Spec 与本交接单。
- `src/features/records/components/ExpensePeriodPanel.tsx` 中类目饼图的悬浮／聚焦状态、金额提示和必要样式；直接相关测试。
- 不改消费金额及分类统计、图例内容、趋势图、记录列表、Store、服务端或持久化；不新增图表依赖。

## 验收场景

- 完成 `AC-RPV-019` 与 `AC-RPV-INT-007`；原有 `AC-RPV-012` 的扇区、图例选中及类目详情不回退。
- TypeScript、相关 ESLint、构建与必要测试通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账

- `RPV-020`：饼图扇区悬浮和键盘聚焦显示图内背景提示；触摸点击与鼠标点击沿用类目选中，移开后保留提示及原详情。临时悬浮其他扇区优先显示其金额，移开恢复已选类目。提示只从当前阶段类目数据读取，失效类目不显示。
- 验证：报表组件测试 5 项、TypeScript、相关 ESLint、Prettier 与 Vite 构建通过。
