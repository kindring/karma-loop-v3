# 任务交接单：周报／月报双模式与完整提示词复制

## 状态与待确认

- 状态：**已确认，可实现**（用户于 2026-12-01 回复“实现编码”）。
- 待确认问题：无。

## 规则编号

- Intent：`design/features/report-prompt-export.intent.md`（`RPE-INT-001`～`004`，验收 `AC-RPE-INT-001`～`004`）。
- Spec：`design/calculations/report-prompt-export.spec.md`（`RPE-001`～`006`，测试向量 `TV-RPE-001`～`006`）。

## 允许修改范围

- `src/lib/lifeWeeklyReport.ts`、`src/lib/lifeWeeklyReport.test.ts`：抽取共享周期聚合，新增 `resolveLifeReportMonth` 与 `buildLifeMonthlyReport`，保持 `buildLifeWeeklyReport` 兼容并补充月报测试。
- `src/lib/reportPrompt.ts`、`src/lib/reportPrompt.test.ts`（新增）：实现 3 套提示词预设、`formatReportForPrompt`、`composeFullReportPrompt` 与本地自定义提示词读写／重置纯逻辑及测试。
- `src/features/weekly-report/ReportPromptModal.tsx`（新增）：实现提示词预设切换、编辑保存、恢复默认、完整预览与一键复制（含降级复制）。
- `src/features/weekly-report/LifeWeeklyReportPage.tsx`：扩展为周报／月报双模式切换、月报视图适配、月记复用 `weeklyReflections[YYYY-MM]` 与头部「复制提示词」入口。
- 不得修改服务端接口／数据库 schema、Store 持久化结构、`KarmaEntry` 规则或其他无关页面。

## 验收场景

- 覆盖 `TV-RPE-001`～`006`、`AC-RPE-INT-001`～`004`。
- 执行相关单元测试、TypeScript 类型检查、目标 ESLint 与生产构建，并记录实现对账。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账（2026-12-01）

- `RPE-001`～`RPE-002`：`src/lib/lifeWeeklyReport.ts` 抽取共享周期聚合 `buildLifePeriodReport`，保留 `buildLifeWeeklyReport` 兼容并新增 `resolveLifeReportMonth` 与 `buildLifeMonthlyReport`（自然月边界、跨月计时切分、当月月目标展示、跨日优先最多 8 条片段）；`src/features/weekly-report/LifeWeeklyReportPage.tsx` 扩展为周报／月报双模式切换（`?mode=week` / `?mode=month`），月报适配全月柱条与习惯列表，月记复用 `weeklyReflections[YYYY-MM]`，未改服务端或 schema。
- `RPE-003`～`RPE-004`：`src/lib/reportPrompt.ts` 实现 `formatReportForPrompt`（基于真实事实输出结构化 Markdown，空分节自动省略）、`composeFullReportPrompt`、3 套场景预设（温和生活复盘、习惯与时间诊断、消费结构分析）与 `localStorage` 自定义偏好读写／恢复默认。
- `RPE-005`～`RPE-006`：`src/features/weekly-report/ReportPromptModal.tsx` 提供预设切换、可编辑提示词、恢复默认、完整提示词预览（含字数）及一键复制（Clipboard API + 降级复制与明确状态反馈）；`LifeWeeklyReportPage` 顶部接入「复制提示词」入口。
- 工程检查：`lifeWeeklyReport.test.ts` 7/7、`reportPrompt.test.ts` 4/4、`weeklyReport.test.ts` 2/2（共 13/13，覆盖 `TV-RPE-001`～`006`）全部通过；`npx tsc -b --pretty false`、目标文件 ESLint 与 `npm run build` 均通过（构建保留既有的纸纹／植物 SVG 路径与包体积提示）。
