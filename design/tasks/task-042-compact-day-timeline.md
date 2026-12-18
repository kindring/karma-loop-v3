# 任务交接单：紧凑日时间线

## 任务状态

- [x] 已确认，可实现。用户于 2026-11-11 要求参考附图调整 `/timeline`，长无记录时段省略为短空白；本交接单只采纳图中与现有记录浏览相关的日期、概览、筛选、时间轴和类型卡片。

## 待确认问题

- 无。

## 关联规则

- `design/pages/timeline.intent.md`：`TL-INT-007` 至 `TL-INT-010`、`AC-TL-007` 至 `AC-TL-009`；修订后的 `AC-TL-001`。
- `design/data/timeline-view.spec.md`：`TL-007` 至 `TL-010`、`AC-TLD-006` 至 `AC-TLD-009`。
- 已确认 `TA-010`、`TA-014` 的跨天裁剪与完成记录归属、`CIM-003`／`CIM-006` 的合并展示、既有 `TL-001`／`TL-003`／`TL-006` 的日期、Karma 与删除规则继续有效。

## 当前实现审计

- `/timeline` 已有日期分组、概览、四种类型筛选、带类型色的节点卡和独立的 `TimedSchedule`，但没有统一的选中日视图。
- 主列表按 `occurredAt` 倒序且节点间距固定；独立时间表按整日 00:00–24:00 比例铺开，长无记录时段仍占明显空间。
- 现有 AppLayout 已提供全局导航和快捷入口，无需在本页复制。

## 允许修改范围

- 上述 Intent、Spec、本交接单与直接受影响的时间线设计文档。
- `src/features/timeline/TimelinePage.tsx`、`src/features/timeline/components/TimelineHeader.tsx`、`TimelineFilterBar.tsx`、`TimelineDayGroup.tsx`、`TimelineNodeItem.tsx`、`TimedSchedule.tsx`，以及页面内日期选择、概览、紧凑时间轴所需的局部组件和样式。
- `src/lib/timelineGrouping.ts`、`src/lib/recordManagement.ts`、`src/lib/date.ts` 仅在选中日投影、起止排序、裁剪或概览计算确需时修改；直接相关的必要测试可同步修改或新增。
- 不修改计时、打卡、事件的原始事实和计分规则；不新增图表库、导航或 FAB。

## 验收场景

- 完成 `AC-TL-007` 至 `AC-TL-009`、`AC-TLD-006` 至 `AC-TLD-009`，同时保持 `TA-010`、`TA-014` 的跨天归属及 `TL-006` 的删除联动。
- 默认今天、可选历史日期；概览与筛选后的时间轴数据一致。长空段压缩、短间隔有序；重叠时段和点记录独立可读；跨天计时显示完整起止且时间表按日裁剪。
- 手机与桌面宽度下日期、概览、类型卡及操作均可用；TypeScript、相关 ESLint、必要测试和构建通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现与检查

- `TL-007`：`projectCompactDayTimeline` 按选中日与可见项计算起点、终点和升序；跨天计时起点裁剪至当日 00:00，原完整时间段仍显示于卡片。
- `TL-008`：按前面项目已覆盖的最晚终点计算空档，30 分钟起固定 12px，小于 30 分钟使用有限间距；筛选后重新投影。
- `TL-009`／`TL-010`：顶部日期与 Karma、未筛选日概览、类型筛选和粉／紫／绿卡片；主卡保留日程标题，窄屏卡片内容纵向排列；补录时间表收至次要入口并跟随所选日，保留原编辑与删除。
- 相关计时与紧凑投影测试 5/5、TypeScript、改动文件 ESLint、Vite 构建通过。
