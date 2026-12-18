# 任务交接单：记录时间选择入口可操作

## 状态与待确认

- 已确认，可实现。用户本轮指出新增与编辑弹窗点击时间后没有显示“选择时间”按钮，要求修复。
- 待确认问题：无。

## 现状与规则

- `QuickExpenseModal`、`QuickEventModal`、`RecordEditModal` 均从时间入口调用隐藏 `datetime-local` 的 `showPicker()`，回退为 `click()`；输入控件使用 `size-px opacity-0 pointer-events-none`，没有可见的选择按钮或可操作兜底。
- `QR11-INT-012`、`QR11-013`、`TV-QR11-013`：新增消费与事件的时间选择区可见、可操作。
- `RP-EDIT-005`、`RM-EDIT-005`、`AC-RM-EDIT-005`：编辑消费与事件预填原时间，点击后可见选择区。以上本轮规则覆盖原 `QR11-005`／`RM-EDIT-002` 的隐藏输入直达方式。

## 允许修改范围

- `src/components/QuickExpenseModal.tsx`、`src/components/QuickEventModal.tsx`、`src/features/records/components/RecordEditModal.tsx` 的时间入口、时间控件与紧邻的展开交互；可补必要的直接测试及本任务实现对账。
- 不改 Store、数据模型、时间值转换与保存校验、金额／分类／事件名称、备注／标签规则、Karma 或其他弹窗。

## 实施与验收

1. 三类弹窗均在点击时间后显示紧凑的 `datetime-local` 输入和明确的“选择时间”按钮。按钮打开浏览器原生选择器；不支持时输入仍可直接编辑。时间区可收起再展开，已选草稿不丢。
2. 新增记录在未实际选择／编辑时间时，仍按提交时刻保存；选择后辅助栏摘要更新并按已选时间保存。编辑记录的输入预填原时间；仅打开或收起时间区、取消原生选择器均不改变原时间。
3. 320px 窄屏下时间区、底部提交和其他辅助入口可触达；备注与标签草稿保持。执行 TypeScript、目标 ESLint、必要直接测试与构建；记录无法完成的浏览器实测。

## 复杂度边界

仅替换不可见、不可操作的时间入口呈现，不新增时间字段、依赖或自定义日历。

## 实现对账与检查

- `QR11-INT-012/013`、`RP-EDIT-005`、`RM-EDIT-005`：三窗时间入口改为可展开／收起；展开后显示可编辑的 `datetime-local` 与“选择时间”按钮。按钮调用原生 `showPicker()`，失败时聚焦可见输入供直接编辑。时间草稿仍保存在原 `occurredAtLocal` 状态中。
- 新增窗未改时间时继续提交空 `occurredAtLocal`，编辑窗继续预填原时间；提交与时间校验代码未改。备注和标签的辅助入口仍可切换。
- 三个目标组件的 TypeScript 检查、目标文件 ESLint 与 Vite 构建通过；全量 TypeScript 复核通过。浏览器及真实设备时间选择器未实测。
