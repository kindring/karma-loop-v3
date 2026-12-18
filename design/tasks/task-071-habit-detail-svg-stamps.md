# 任务交接单：习惯详情 SVG 状态印章

## 状态与待确认

- 已确认，可实现。用户于 2026-11-23 要求将 `public` 新增 SVG 用于习惯打卡界面，并进一步明确仅在详情卡内按状态使用。
- 待确认问题：无。

## 关联规则与现状

- `design/features/record-detail-card.intent.md` 的 `RDC-INT-017` 至 `RDC-INT-018`、`AC-RDC-INT-013` 至 `AC-RDC-INT-014`。
- `design/data/record-detail-card.spec.md` 的 `RDC-017` 至 `RDC-019`、`TV-RDC-014` 至 `TV-RDC-016`。沿用 task-070 的习惯详情骨架、次数、主题、菜单与关闭规则；本任务只覆盖右侧印章形态和选择。
- [代码事实] 目前右侧为组件内绘制的圆形双环“已完成” SVG；`public` 有圆形完成、方形邮戳、星形达成三张新 SVG，资源内各有固定墨色。`HabitCard` 已有周期进度算法，计划周期可能覆盖习惯周期。

## 允许修改范围

- `src/features/records/components/RecordDetailDialog.tsx` 及直接相关局部样式：仅习惯详情右侧装饰改用对应 SVG，并使墨色取当前应用主题。
- `src/lib/recordDetail.ts`、`src/lib/recordDetail.test.ts`：按所选打卡事实和有效周期派生互斥状态，覆盖直接规则测试；必要时将计划周期传入派生函数。
- 必要时仅调整 `public/round-complete.svg`、`public/rectangle-postmark.svg`、`public/achievement-seal.svg` 的可主题化表现，不改图片含义和图形。
- `design/tasks/task-071-habit-detail-svg-stamps.md`：填写实现对账。
- 不改习惯管理卡、首页、其他三类详情、领域模型、Store、进度算法、计分、编辑／删除／撤销、全局主题配置、入口或依赖。

## 验收场景

- `AC-RDC-INT-013` 至 `AC-RDC-INT-014`、`TV-RDC-014` 至 `TV-RDC-016`。
- 直接相关测试、类型检查、目标 lint 和构建通过；尽可能在 320px 与四套主题下核对三图、长名称及菜单关闭。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账

- `RDC-017/018`：`getRecordDetail` 对同习惯打卡按 `occurredAt/id` 排序，仅比较所选记录加入前后的周期进度；所属计划周期优先于习惯自身周期。恰好跨过正数目标时选择达成星章，否则多次次数目标选择方章，其余选择圆章。后续打卡不会改变该记录的选择。
- `RDC-019`：`RecordDetailDialog` 的习惯主体右侧使用对应的 `public` SVG 作为 CSS 蒙版，以当前 `--color-accent` 着色，保留资源的形状与透明层次；76px、无按钮语义或点击效果。其他三类详情、菜单与关闭动作未改。
- 检查：`tsc -b --pretty false`、目标 ESLint、Vite 构建通过；`recordDetail.test.ts` 经项目已有 esbuild 内存打包后运行，6/6 通过，覆盖同时间排序、达成阈值、计划周期覆盖、完成天数及缺失习惯回退。构建包含三张 SVG，仍有既有 500 kB chunk 提示。登录限制下未做浏览器实际视觉和点击验收。
