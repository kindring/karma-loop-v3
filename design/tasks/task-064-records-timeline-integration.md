# 任务交接单：时间线并入记录

## 状态

已确认，可实现。用户本轮明确要求“时间线板块融入到记录板块内”；采用记录页内切换并保留旧地址入口的最小方案。

## 待确认问题

无。

## 规则与范围

- `design/pages/records.intent.md`：`RP-TL-001` 至 `RP-TL-003`，验收 `AC-RP-TL-001` 至 `AC-RP-TL-003`。
- `design/pages/timeline.intent.md`：既有单日时间线、日期选择、类型筛选、时间表及撤销／删除规则继续适用。
- 允许修改 `src/app/router.tsx`、`src/components/layout/AppNavigation.tsx` 和 `src/features/records/` 下的记录视图切换代码；仅为嵌入所需可局部调整 `src/features/timeline/` 的标题或布局。允许增加直接相关的必要测试。
- 不修改记录数据模型、Karma 计算、时间线排序、筛选算法或持久化格式。

## 实现建议

在 `/records` 外层增加轻量视图切换，分别渲染现有 `RecordsPage` 与 `TimelinePage`，以地址查询参数表示当前视图。移除独立时间线导航，将手机底栏恢复五项；`/timeline` 仅作旧链接重定向。两页内部操作沿用现有实现。

## 验收场景

- `AC-RP-TL-001`：桌面与手机只见“记录”导航；记录默认显示列表，切到时间线后日期、筛选、查看和撤销／删除可用。
- `AC-RP-TL-002`：时间线视图刷新和旧 `/timeline` 地址均落在记录板块时间线；切回列表后报表、导出仍可用。
- `AC-RP-TL-003`：切换视图不修改记录或 Karma；浏览器前进／后退恢复对应视图。
- TypeScript 与生产构建通过；直接相关的路由／切换检查通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账

- `RP-TL-001`：`src/features/records/RecordsSectionPage.tsx` 提供“列表／时间线”切换，沿用原有两个页面。
- `RP-TL-002`：`src/app/router.tsx` 接入记录视图并将旧 `/timeline` 重定向；切换链接分别指向 `/records` 和 `/records?view=timeline`。
- `RP-TL-003`：`src/components/layout/AppNavigation.tsx` 移除独立时间线入口，手机导航恢复五项；未修改记录或 Karma 逻辑。

## 完成状态与验证

已实现。`corepack pnpm typecheck`、`corepack pnpm build` 与涉及文件的 ESLint 检查通过；地址切换、旧址重定向与导航入口已按代码路径核对。
