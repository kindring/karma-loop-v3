# 任务交接单：四类统一记录卡片与操作菜单

## 状态与待确认

- 已确认，可实现。用户于 2026-11-23 明确四类卡片色系、单一主信息、右上角“···”操作入口、隐藏空字段和插画可选。
- 待确认问题：无。参考图只作视觉参考，图中文字不形成业务规则。

## 规则与现状

- `design/features/record-detail-card.intent.md` 的 `RDC-INT-005` 至 `RDC-INT-009`、`AC-RDC-INT-004` 至 `AC-RDC-INT-006`；`design/data/record-detail-card.spec.md` 的 `RDC-005` 至 `RDC-009`、`TV-RDC-004` 至 `TV-RDC-007`。这些新规则覆盖 task-067 的消费／事件只读卡限制；原事实读取与弹层关闭规则继续适用。
- `design/features/timed-activity.intent.md` 的 `TA-INT-010`；`design/pages/timeline.intent.md`、`records.intent.md`、`today.intent.md` 中的新入口覆盖旧的详情卡入口描述。
- [代码事实] 当前 `RecordDetailDialog` 只支持消费／事件，卡内无菜单；时间线、主页时间线、记录列表仍外露各自删除／编辑按钮，打卡不能进入详情。`TimedSchedule` 对关联事件段另放“编辑时间段”，其余段点击直接进编辑。合并打卡在 `CheckInGroupDetails` 展开并可按成员撤销。

## 允许修改范围

- `src/features/records/components/RecordDetailDialog.tsx`、`src/lib/recordDetail.ts`：扩展四类详情身份、字段、颜色及“···”菜单；在 `src/lib/recordDetail.ts` 按 `RDC-009` 派生习惯当日次数，并在 `src/lib/recordDetail.test.ts` 补直接测试。
- `src/features/records/RecordsPage.tsx`、`components/RecordsList.tsx`、`components/RecordCard.tsx`、`components/CheckInGroupDetails.tsx`：把本轮详情入口和既有编辑／删除／成员撤销动作接入菜单；复用现有表单与确认。
- `src/features/timeline/TimelinePage.tsx`、`components/TimelineDayGroup.tsx`、`components/TimelineNodeItem.tsx`、`components/TimedSchedule.tsx`，`src/features/dashboard/components/TodayTimeline.tsx`：接入四类详情、移走条目外露操作，时间表计时卡菜单复用原编辑并为删除加确认。若必须复用既有确认组件，仅在 `src/features/records/components/RecordDeleteDialog.tsx` 或 `src/features/timeline/components/TimelineDeleteDialog.tsx` 局部调整；允许必要的局部样式。
- 不改 `HabitCard` 习惯配置、`ActiveTimers` 进行中控制、计时结算、Store 动作、领域模型、Karma、存储、时间线排序、其他页面；不加插画或依赖。

## 验收

- `AC-RDC-INT-004` 至 `AC-RDC-INT-006`、`TV-RDC-004` 至 `TV-RDC-007`；四类卡均可在适用入口读取对应原始事实，空字段隐藏；习惯卡突出按 `RDC-009` 派生的当日次数，计时卡突出完整时长。
- 现有消费／事件编辑、删除确认、习惯撤销、计时时段编辑及级联删除、合并打卡展开与成员撤销均可用；点击卡片和打开菜单不写数据。
- 320px 手机与桌面手动核对可读、菜单和焦点操作；TypeScript、直接相关测试和构建通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账

- `RDC-005/006/009`：`recordDetail.ts` 按消费、事件、单次打卡与已完成计时的当前事实派生详情；关联打卡／事件优先解析为一张计时卡。习惯次数按目标记录本地日和同一 `habitId` 统计全部打卡（含合并成员）。弹层分别用蜜桃橙、奶油黄、薄荷绿、淡紫浅色，主信息为金额、事件标题、当日次数、完整计时时长；辅信息只展示现有非空字段，标题复用现有小图标，无插画。
- `RDC-007/008`：`RecordDetailDialog` 右上角“···”只展示来源传入的既有动作。记录列表编辑沿用原表单、删除／撤销沿用 `RecordDeleteDialog`；单日与主页时间线删除／撤销沿用 `TimelineDeleteDialog`；时间表计时编辑沿用原表单，卡片菜单和编辑表单中的删除均先打开同一确认，再调用既有 `deleteTimedActivity`。确认弹层自动聚焦取消按钮；取消不修改记录。
- `RDC-INT-006`：时间线、主页时间线、记录列表的普通单条记录及时间表完成段均可打开卡片；合并组保持展开与解除合并，成员单独打开习惯／计时卡并从菜单撤销；进行中计时和习惯管理页未改。
- 检查：`recordDetail.test.ts` 三项测试覆盖分类标签、完成计时优先、跨日完整时长与当日打卡次数（含合并成员及撤销后重算）；`tsc -b --pretty false`、目标 ESLint、`vite build` 通过，仅有既有的 500 kB chunk 提示。按 320px 宽度检查弹层有视口内边距、最大高度滚动及长文本换行。尝试浏览器手动核对时当前环境无可用浏览器，未取得实际截图或点击验收。
