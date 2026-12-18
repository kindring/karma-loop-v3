# 任务交接单：习惯详情精简信息行

## 状态与待确认

- 已确认，可实现。用户于 2026-11-23 提供习惯详情参考图，并明确“今日第 n 次”过于繁琐。
- 待确认问题：无。参考图中的 400 ml 不是当前打卡事实字段。

## 关联规则与现状

- `design/features/record-detail-card.intent.md` 的 `RDC-INT-019`、`RDC-INT-020`、`AC-RDC-INT-015` 至 `AC-RDC-INT-016`。
- `design/data/record-detail-card.spec.md` 的 `RDC-020`、`RDC-021`、`TV-RDC-017` 至 `TV-RDC-018`。沿用 `RDC-015` 的序号资格和派生、`RDC-017` 至 `RDC-019` 的状态 SVG 与主题。
- [代码事实] 习惯卡把“今日／当日第 N 次”作为独立主题色胶囊，标签另起一行；日期时间和 Karma 已位于底部。

## 允许修改范围

- 仅 `src/features/records/components/RecordDetailDialog.tsx` 的习惯卡辅助区文案与局部排版。可复用现有样式和标签节点。
- `design/tasks/task-072-habit-detail-reference-layout.md` 填写实现对账。
- 不修改 `recordDetail.ts` 的序号和印章算法、SVG 文件、其他三类卡、全局主题、领域模型、Store、入口、菜单或编辑删除逻辑；不新增数量字段或依赖。

## 验收场景

- `AC-RDC-INT-015` 至 `AC-RDC-INT-016`、`TV-RDC-017` 至 `TV-RDC-018`。
- TypeScript、目标 lint、构建通过；能进入页面时检查 320px 宽度、长名称、标签换行与空辅助区。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账

- `RDC-020`：习惯卡将原“今日／当日第 N 次”胶囊改为低对比度的“第 N 次”；序号资格与派生保持原规则，底部日期提供时间语境。
- `RDC-021`：习惯卡把非空序号与标签放在可换行的紧凑信息行，备注仍按需另起一行；全空时沿用 `hasAuxiliary` 不渲染辅助区。其他三类卡、三张状态 SVG、底部时间与 Karma、菜单及关闭交互未改。
- 检查：`tsc -b --pretty false`、目标 ESLint、Vite 生产构建通过；构建仍有既有的 500 kB chunk 提示。浏览器页面需登录，本轮未做实际视觉与点击验收。
