# 任务交接单：Round 2 第一批次 — Task 01（全局按钮层级与 FAB 防遮挡）、Task 02（今日首页）、Task 03（记录页数据语义）

- **状态**：已确认，可实现
- **依据规格**：[mobile-ux-polish-round2.spec.md](file:///e:/0Project/item/karma-loop-v3/design/mobile-ux-polish-round2.spec.md)
- **待确认问题**：无

---

## 规则编号与要求

- **R2-BTN-01（全局四级按钮层级）**：主提交操作使用 `bg-accent-strong text-white`；日常打卡/计数/计时操作统一使用浅色主题按钮（`bg-accent-soft text-accent-strong border border-accent/25`）；完成态采用轻量文字与对勾（无沉重灰框）；编辑/管理采用低视觉重量样式；全量使用主题 CSS 变量。
- **R2-FAB-01（今日页零遮挡）**：移动端（`< 1024px`）在 `/today` 隐藏右下角浮动 FAB，并在 `TodaySummary` 顶部提供紧凑 `+ 记录` 入口呼出原有 4 项速记菜单（记一笔 / 记录事件 / 开始计时 / 记个愿景）；桌面端（`>= 1024px`）保留浮动 FAB。
- **R2-TODAY-01（默认紧凑周视图 + 可展开完整月历）**：`CompactHabitCalendar` 默认呈现选中日期所在自然周（周一至周日）单行 7 列周条，支持按周切换与一键「展开月历 / 收起月历」切换回完整 4–6 行月历，完整保留日期联动时间线、周期下划线与当日习惯清单展开。
- **R2-TODAY-02（区分今日完成态与周期目标态）**：`HabitItem` 右侧仅表达今日操作/今日完成态；副标题清晰区分「今日状态/次数」与「本周期进度/已达标」，不混淆两者。
- **R2-REC-01（记录页三口径语义清晰）**：`RecordsSummaryCards` 明确标注「今日」「全量累计」「当前筛选」统计范围；筛选激活时展示当前筛选的条数、支出与 Karma 及全量总数对照；不改动任何业务计算规则与历史数据。

---

## 允许修改范围

- `src/styles/global.css`（更新 `.check-in-button` 为浅色主题日常操作层级）
- `src/components/TimerHabitAction.tsx`（日常「开始」改为浅色主题按钮；完成态改为轻量文字与对勾）
- `src/features/habits/components/HabitCard.tsx`（同步移动端/桌面端日常打卡按钮与完成态至统一层级）
- `src/components/layout/QuickActionFAB.tsx`（抽出共享速记菜单或在 `/today` `< 1024px` 隐藏浮动按钮）
- `src/features/dashboard/components/TodaySummary.tsx`（移动端接入紧凑 `+ 记录` 速记入口）
- `src/features/dashboard/components/CompactHabitCalendar.tsx`（默认周视图 + 可展开完整月历）
- `src/features/dashboard/components/HabitItem.tsx`、`src/features/dashboard/components/HabitPlanCard.tsx`（区分今日状态与周期目标状态、应用统一按钮层级）
- `src/features/records/RecordsPage.tsx`、`src/features/records/components/RecordsSummaryCards.tsx`（明确区分今日 / 当前筛选 / 全量累计统计范围）

---

## 验收场景

1. `/today`、`/habits`、`/records` 在 `320 / 375 / 390 / 430 / 768 / 1023 / 1024 / 1280px` 八断点无横向溢出、无 FAB 遮挡习惯按钮。
2. `/today` 移动端默认展示单行紧凑周视图，首屏直接完整展示今日习惯行动项；点击「展开月历」可展开完整 4–6 行月历并支持切换月份与查看历史日期记录；点击 `+ 记录` 可呼出全部 4 项速记弹窗。
3. `/today` 与 `/habits` 的日常打卡 / `+1` / `开始` 为浅色主题按钮，已完成为轻量文字+对勾，新建/保存为深色实心按钮，切换主题时颜色随主题变量自动变化。
4. `/records` 顶部摘要在未筛选态明确标注「今日」与「累计支出 / 累计 Karma」，在筛选态明确标注「当前筛选」范围数值，且点击支出仍打开消费报表。
5. `eslint`、`typecheck`、`build` 与全部单元测试通过，并提供 `320px / 375px / 1280px` 改造前后对照截图。
