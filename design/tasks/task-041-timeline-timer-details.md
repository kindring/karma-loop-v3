# 任务交接单：主时间线展示计时起止与总耗时

## 任务状态

- [x] 已确认，可实现。用户于 2026-11-11 明确要求在时间线展现计时开始、结束时间和总耗时。

## 待确认问题

- 无。

## 关联规则

- `design/features/timed-activity.intent.md`：`TA-INT-009`、`AC-TA-INT-007`。
- `design/data/timed-activity.spec.md`：`TA-014`、`AC-TA-013` 至 `AC-TA-015`。
- 现有 `TA-010` 的时间表和去重、`CIM-003`／`CIM-006` 的合并打卡展示及 `TL-001`／`TL-002` 的时间线日期分组与排序继续有效。

## 当前实现审计

- `/timeline` 上方独立 `TimedSchedule` 已有按日裁剪的时间条及总分钟。
- 主时间线由 `buildUnifiedTimeline` 将完成计时关联的打卡或事件当作普通时间点；目前节点只显示结束时刻，未显示开始、结束和全程耗时。运行中计时尚无关联完成事实，当前不进入主列表。

## 允许修改范围

- 本交接单及上述 Intent、Spec 中与主时间线计时详情直接相关的规则。
- `src/lib/recordManagement.ts`、`src/features/dashboard/types.ts`、`src/features/timeline/TimelinePage.tsx`、`src/features/timeline/components/TimelineNodeItem.tsx`，仅为关联节点传递并展示原计时的起止、耗时和结束方式。
- `src/features/dashboard/components/TodayTimeline.tsx`，仅为首页“今日时间线”展示相同计时详情、跨天日期及合并成员。
- `src/features/records/components/CheckInGroupDetails.tsx`，仅为两个时间线中已合并的计时打卡成员显示相同详情；以及上述文件直接相关的必要测试。
- 必要时调整上述组件直接使用的局部样式；不改计时结算、存储或独立时间表，不新增时间线类型或筛选项。

## 验收场景

- 完成 `AC-TA-013` 至 `AC-TA-015` 与 `AC-TA-INT-007`。
- `/timeline` 主列表和首页“今日时间线”均须显示同日计时的两个实际时刻及完整总分钟；跨天计时显示两端日期与完整总分钟，两个列表都按结束日归属。关联打卡／事件在各列表内不重复出现；合并打卡展开后可见成员计时详情；运行中项目维持首页“正在进行”区块展示。
- TypeScript、相关 ESLint、必要测试与构建通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现与检查

- `TA-014`：统一时间线构建时把已完成计时关联到原打卡或事件节点；两个时间线组件显示完整起止和总分钟，合并打卡在对应成员展开处显示。未生成第二个计时节点。
- 计时详情测试覆盖同日、跨天、自动结束和合并打卡；相关测试、TypeScript、改动文件 ESLint 与生产构建通过。
