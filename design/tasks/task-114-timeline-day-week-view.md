# 任务交接单：记录时间线日／周浏览

## 状态

- 已确认，可实现。用户于 2026-11-27 要求在记录页面时间线增加日／周视图切换，日视图可继续查看上一天并直接显示在下方。本交接单按现有周一起始约定和现有每日时间线实现收敛。

## 待确认问题

- 无。

## 关联规则

- `design/pages/timeline.intent.md`：`TL-INT-029` 至 `TL-INT-031`、`AC-TL-025` 至 `AC-TL-027`。
- `design/data/timeline-view.spec.md`：`TL-029` 至 `TL-031`、`AC-TLD-023` 至 `AC-TLD-025`。
- 原 `TL-007/008/011/024/025` 的日内排序、互斥类型与中轴交错继续适用；计时与 Karma 日期归属不变。

## 当前实现审计

- `TimelinePage` 仅按 `selectedDateKey` 构建一个日期的条目、统计、Karma、标签和时间表。日期选择直接切换该日，没有日／周模式及连续回看。
- `TimelineDayGroup` 已承载单日中轴手账，可以按日期重复使用；当前纸面标题只有“今日记录／当日记录”，多日并列时需补足具体日期。
- `periodWindow('week', date)` 已按本地周一至周日计算，但周日到周一展示顺序和日期增减须按本地日历日期处理。

## 允许修改范围

- 上述 Intent、Spec 与本交接单。
- `src/features/timeline/TimelinePage.tsx`、`components/TimelineHeader.tsx`、`components/TimelineDayGroup.tsx` 中直接相关的切换、日期标题、摘要与多日渲染，以及必要的局部样式。
- `src/lib/date.ts` 或 `src/lib/timelineGrouping.ts` 中确需的本地日期／日期范围辅助函数，和直接相关的必要测试。
- 不改 Store、持久化模型、记录事实、计分、单日内排序、时间轴样式、详情与编辑／删除逻辑；不增加新依赖或导航入口。

## 验收场景

- 完成 `AC-TL-025` 至 `AC-TL-027`、`AC-TLD-023` 至 `AC-TLD-025`。重点核对日模式连续追加、周日到周一顺序、空日、跨月年、切换重置、过滤与摘要口径。
- 日内记录保持原中轴时间线与最新在上；详情和撤销／删除继续可用，日视图时间表仍指向所选日期。
- TypeScript、相关 ESLint、必要测试和生产构建通过；窄屏多日浏览无横向溢出。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账与工程检查

- `TL-INT-029/030`、`TL-029`：`timelineVisibleDateKeys` 以本地自然日生成日视图连续日期或所选周的周日到周一；`TimelinePage` 的日／周切换、日期选择均重置已追加日期。日视图按钮每次追加一天到下方。
- `TL-INT-031`、`TL-030/031`：`TimelinePage` 按每个可见日期分别筛选并复用单日紧凑投影，空日保留日期和短提示；页头范围、Karma 与未过滤数量按可见日期汇总。`TimelineDayGroup` 标明具体日期；时间表仅在日视图显示并继续使用定位日期。
- `src/lib/timelineGrouping.view.test.ts` 覆盖跨年连续追加、周日锚点与跨年周。通过 esbuild 打包该测试后运行 `node --test`，2 项通过。
- `corepack pnpm typecheck`、目标文件 ESLint、`corepack pnpm build` 和 `git diff --check` 通过。构建仅有既有静态资源路径与 chunk 体积提示。
