# 任务交接单：实现数据导出功能（记录页与设置页导出入口）

## 1. 任务状态

- [x] 已确认，可实现

## 2. 待确认问题

- 无

## 3. 关联规则与规格

- `design/pages/records.intent.md`（AC-RP-009）
- `design/pages/settings.intent.md`（AC-SET-001 ~ AC-SET-005）
- `design/data/export-data.spec.md`（EX-001 ~ EX-005, AC-EXP-001 ~ AC-EXP-005）
- `design/project.intent.md`

## 4. 允许修改范围

- `src/lib/exportData.ts`（导出核心纯函数与文件下载工具）
- `src/lib/exportData.test.ts`（导出算法与转义单元测试）
- `src/components/icons/index.tsx`（补充 DownloadIcon / ExportIcon）
- `src/features/records/components/RecordsHeader.tsx`（增加导出按钮入口）
- `src/features/records/components/RecordExportModal.tsx`（记录页导出格式弹窗）
- `src/features/records/RecordsPage.tsx`（挂载导出弹窗与触发逻辑）
- `src/features/settings/SettingsPage.tsx`（完整实现设置页、数据概览卡片与备份卡片）
- `src/features/settings/components/*`（设置页子组件：数据统计摘要、备份导出区块）

不得修改未经许可的外部架构与全局路由，严禁跳过规格直接编码。

## 5. 验收场景

- [x] `AC-EXP-001` 在 `exportData.ts` 中实现 `formatRecordsToCsv`，输出以 `\uFEFF` UTF-8 BOM 开头，包含 `发生时间,行为类型,名称或分类,金额(元),关联标签,Karma变动,备注,记录ID`。
- [x] `AC-EXP-002` CSV 转义规则正确：含有 `,`、`"`、换行符的字段被双引号包裹且内部双引号翻倍转义。
- [x] `AC-EXP-003` 在 `exportData.ts` 中实现 `formatFullBackupToJson`，包含规范的 `version`、`exportedAt`、`summary` 与完整的持久化数据。
- [x] `AC-EXP-004` 记录页 (`/records`) 顶部提供“导出”按钮，点击呼出弹窗，可选择导出 CSV 报表或 JSON 数据，文件名带时间戳并自动触发下载。
- [x] `AC-EXP-005` 设置页 (`/settings`) 呈现本地数据概览（计划数、记录数、标签数、总 Karma）以及全量备份 JSON 导出和行为明细 CSV 导出按钮，点击可触发下载。
- [x] `AC-EXP-006` 运行 `npx -y tsx src/lib/exportData.test.ts` 单元测试全部通过，`pnpm typecheck` 无类型错误。

## 6. 实现前置检查

- [x] 存在对应任务文件。
- [x] 任务状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

结论：实现前置条件已全部满足，准予编码实现。
