# 任务交接单：单笔消费／事件详情小卡片

## 状态与待确认

- 已确认，可实现。用户于 2026-11-23 要求在时间表等界面点击单次消费或事件后弹出小卡片。
- 待确认问题：无。

## 关联规则

- `design/features/record-detail-card.intent.md` 的 `RDC-INT-001` 至 `RDC-INT-004`、`AC-RDC-INT-001` 至 `AC-RDC-INT-003`。
- `design/data/record-detail-card.spec.md` 的 `RDC-001` 至 `RDC-004`、`TV-RDC-001` 至 `TV-RDC-003`。既有 `TA-010`、`TA-014` 的时间表与计时详情和已有编辑／删除规则继续有效。
- `design/pages/timeline.intent.md`、`records.intent.md`、`today.intent.md` 的入口说明（`RP-DETAIL-001`、`TODAY-DETAIL-001`）。

## 当前差异

- 单日时间线、主页时间线及记录列表当前只显示摘要，主体不可打开同一条记录的完整详情。
- `TimedSchedule` 点击任意已完成时间段直接打开编辑；事件关联段需要详情入口，同时保留其可用的时间段编辑入口。

## 允许修改范围

- `src/features/timeline/TimelinePage.tsx`、`components/TimelineDayGroup.tsx`、`components/TimelineNodeItem.tsx`、`components/TimedSchedule.tsx`：局部接入详情打开、事件计时关联与原编辑入口。
- `src/features/dashboard/components/TodayTimeline.tsx`、`src/features/records/RecordsPage.tsx`、`src/features/records/components/RecordsList.tsx`、`RecordCard.tsx`：局部接入同一详情弹层；可在 `src/features/records/components/` 新增共享详情组件。
- 必要时在 `src/lib/` 增加记录身份到原事实的只读派生函数及直接相关测试；必要的局部样式。不得修改 `Transaction`／`EventRecord`／`TimedActivity` 数据结构、Store 动作、保存、计分、时间线排序或其他页面。

## 验收场景

- `AC-RDC-INT-001` 至 `AC-RDC-INT-003` 与 `TV-RDC-001` 至 `TV-RDC-003`。320px 手机与桌面均可完整阅读并关闭详情；原按钮不误触。
- TypeScript、直接相关测试及生产构建通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账

- `RDC-001/002`：新增 `getRecordDetail` 从当前消费／事件事实按类型和 ID 读取详情，完整分类使用现有 `formatTransactionCategory`，标签按记录 ID 顺序解析；共享 `RecordDetailDialog` 展示金额／标题、时间、标签和完整备注，空字段不占位。记录单日时间线、主页时间线及记录列表均通过独立按钮打开同一组件，打卡不进入。
- `RDC-003`：事件详情只查 `eventRecordId` 匹配且已结束的计时，显示现有 `formatTimedActivityDetail` 的完整起止、时长及自动结束标记。`TimedSchedule` 有效关联事件段打开详情，另外保留“编辑时间段”按钮；习惯及失效关联段仍按原路径编辑。
- `RDC-004`：详情为只读弹层，打开聚焦关闭按钮，Escape／关闭按钮退出，Tab 留在弹层，退出后焦点回原触发控件；原编辑／删除／撤销按钮位于独立层，不触发详情。事实消失时自动关闭；时间线／主页日期变化和页面切换不保留过期详情。
- 检查：`recordDetail.test.ts` 两项事实派生测试通过（含分类、标签顺序、缺失事实、关联计时），`tsc -b --pretty false`、目标 ESLint、`vite build` 通过；构建仍有既有的 500 kB chunk 提示。未做浏览器手动交互检查。
