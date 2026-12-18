# 任务交接单：放大习惯详情印章

## 状态与待确认

- 已确认，可实现。用户于 2026-11-23 明确要求放大印章，并允许跨越区域。
- 待确认问题：无。

## 关联规则与现状

- `design/features/record-detail-card.intent.md` 的 `RDC-INT-021`、`RDC-INT-022`、`AC-RDC-INT-017` 至 `AC-RDC-INT-018`。
- `design/data/record-detail-card.spec.md` 的 `RDC-022`、`RDC-023`、`TV-RDC-019` 至 `TV-RDC-020`。沿用 `RDC-017` 至 `RDC-021` 的状态 SVG、主题和精简信息行。
- [代码事实] 习惯详情的状态印章目前为 76px，受主信息 `flex` 行约束；辅助信息位于独立下方区块。

## 允许修改范围

- 仅 `src/features/records/components/RecordDetailDialog.tsx` 中习惯卡主体及辅助区的局部布局、印章尺寸；必要的直接相关局部样式。
- `design/tasks/task-073-habit-detail-larger-stamp.md`：填写实现对账。
- 不修改三张 SVG 文件、状态映射与派生算法、其他三类详情、全局主题、领域模型、Store、入口、菜单、关闭或编辑删除逻辑。

## 验收场景

- `AC-RDC-INT-017` 至 `AC-RDC-INT-018`、`TV-RDC-019` 至 `TV-RDC-020`。
- TypeScript、目标 lint、构建通过；可进入页面时核对 320px 手机和桌面的长名称、标签、备注、三种印章与底部时间。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账

- `RDC-022/023`：习惯卡主体改为双列内容区，三张状态印章在手机为 96px、较宽屏幕为 108px，并跨习惯名称与序号／标签两行；文字始终占独立列，备注在其下方占完整宽度。无辅助信息时，内容区仅由真实名称与印章决定高度，底部时间／Karma 保持独立。
- 其他三类卡片的内容、三张 SVG、状态选择、主题颜色和弹窗操作未改。
- 检查：`tsc -b --pretty false`、目标 ESLint、Vite 构建通过；构建 CSS 含 96px／108px 双列宽度。构建仍有既有的 500 kB chunk 提示。浏览器页面需登录，未做实际视觉和点击验收。
