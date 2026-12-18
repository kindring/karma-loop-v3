# 任务交接单：实现全量行为时间线页面（TimelinePage 与按日分组轴）

## 1. 任务状态

- [x] 已确认，可实现

## 2. 待确认问题

- 无

## 3. 关联规则与规格

- `design/pages/timeline.intent.md`
- `design/data/timeline-view.spec.md`
- `design/project.intent.md`
- 规则编号：`TL-001` 至 `TL-006`，`AC-TL-001` 至 `AC-TL-006`，`AC-TLD-001` 至 `AC-TLD-005`

## 4. 允许修改范围

- `src/lib/timelineGrouping.ts`（纯函数：按日分组与日期头格式化）
- `src/lib/timelineGrouping.test.ts`（对应单元测试）
- `src/features/timeline/TimelinePage.tsx`
- `src/features/timeline/components/*`（页面子组件：`TimelineHeader.tsx`, `TimelineFilterBar.tsx`, `TimelineDayGroup.tsx`, `TimelineNodeItem.tsx` 等）
- `src/components/icons/index.tsx`（如有需补充图标）

不得修改核心路由结构，严禁跳过规格直接编码。

## 5. 验收场景

- [x] `AC-REC-TL-001` 在 `/timeline` 页面完整展示纵向时间轴流，按自然日倒序分组。
- [x] `AC-REC-TL-002` 每日分组头部展示友好日期（今天/昨天/周几）、当日记录数与当日净 Karma 汇算值。
- [x] `AC-REC-TL-003` 轴上节点根据行为类型（打卡/消费/事件）分别呈现对应视觉图标、颜色导轨点、发生时间、金额或标题、备注与标签。
- [x] `AC-REC-TL-004` 支持类型筛选（全部/打卡/支出/事件），筛选后即时重整时间流，无记录的空日自动收起。
- [x] `AC-REC-TL-005` 在节点上支持直接撤销打卡或删除消费/事件记录，二次确认后即时刷新时间流与总 Karma。
- [x] `AC-REC-TL-006` 对应单元测试 `timelineGrouping.test.ts` 全部通过，`pnpm typecheck` 无类型错误。

## 6. 实现前置检查

- [x] 存在对应任务文件。
- [x] 任务状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

结论：实现前置条件已全部满足，准予编码实现。
