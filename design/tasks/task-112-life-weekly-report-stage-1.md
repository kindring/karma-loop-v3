# 任务交接单：生活周报阶段一

## 状态

- 已确认，可实现。用户已确认对应 Intent、Spec、规则口径及验收场景；待确认问题：无。

## 规则与允许修改范围

- Intent：`design/features/life-weekly-report.intent.md`；Spec：`design/calculations/life-weekly-report.spec.md` 的 `LWR-01~05`、`LWR-08`、`LWR-10`。
- 允许修改：`src/app/router.tsx`、`src/features/records/components/WeeklyReportCard.tsx`、新增 `src/features/weekly-report/` 页面及必要组件、`src/components/icons/` 中封面轻量插画、`src/lib/` 中周报纯函数及必要测试。只读订阅现有 Store；不改事实模型、Store 写入、服务端 API/数据库、现有支出报表。
- 验收：`AC-LWR-01~05`、`AC-LWR-08` 中阶段一部分及 Spec 对应向量。

## 交接说明

- 先做入口与周导航，再接纯函数和纵向页面。封面本地轻量 SVG，图表用简单条形/周分布；不加新依赖。当前记录页简版“本周”卡片保留。
- 实现后执行核心计算测试、路由/日期与跨周用例、TypeScript、ESLint、构建和桌面/移动阅读检查；记录规则对账。

## 实现对账

- `LWR-01`：`lifeWeeklyReport.ts` 解析 URL 周次、ISO 周号及本地周窗口；`LifeWeeklyReportPage.tsx` 提供前后周与历史日期选择，未来周返回当前周。
- `LWR-02~04`：聚合函数从原始打卡、消费、事件与计时事实生成足迹、习惯和跨周时长；关联计时不重复计入记录数，习惯的次／天／分钟分开显示。
- `LWR-05`：复用 `summarizeExpenses` 计算支出分类及分摊金额，收入不抵扣。
- `LWR-08/10`：Karma 从打卡与流水各取一次；页面只使用事实驱动的固定文案。现有“本周”摘要保留并增加入口。
- `lifeWeeklyReport.test.ts` 的 3 个向量通过；`tsc -b`、目标 ESLint、Vite 构建通过。尚未完成浏览器设备视觉核对。
