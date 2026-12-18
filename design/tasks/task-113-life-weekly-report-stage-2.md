# 任务交接单：生活周报阶段二

## 状态

- 已确认，可实现。用户已确认对应 Intent、Spec、规则口径及验收场景；待确认问题：无。实施顺序为阶段一完成并核对其数据结构后开展阶段二。

## 规则与允许修改范围

- Intent：`design/features/life-weekly-report.intent.md`；Spec：`design/calculations/life-weekly-report.spec.md` 的 `LWR-06~07`、`LWR-09~10`，以及 `LWR-05` 的分类明细。
- 允许修改：阶段一周报页面/聚合函数及必要测试；个人感想所需 `src/types/domain.ts` 或专用类型、`src/lib/storage.ts`、`src/stores/usePrototypeStore.ts`、`src/lib/mergeAccountData.ts`、`src/features/settings/SettingsPage.tsx`、`server/db.mjs` 及同步、导入导出和服务端相关测试。必要时复用现有记录详情组件；不重写记账、习惯、Karma 规则。
- 验收：`AC-LWR-06~08` 及 Spec 对应向量，含账号隔离、跨端合并、历史周编辑、导入导出。

## 交接说明

- 分类点击展开本周该类交易的明细，金额使用分类分摊额；片段点击打开既有记录详情，避免另造一套事实或编辑逻辑。
- 感想随当前账号快照同步，按周一键独立合并。实现后检查旧数据迁移与服务端规范化，防止整包同步丢字段。

## 实现对账

- `LWR-05/06/07`：`src/lib/lifeWeeklyReport.ts` 从已筛选事实生成分类分摊明细、去重标签计数和最多五条原文片段；`LifeWeeklyReportPage.tsx` 在对应章节展示并复用 `RecordDetailDialog` 查看原记录。
- `LWR-09`：`weeklyReflections` 随当前账号 Store 与 `/api/data` 快照保存，旧快照补空映射；`mergeAccountData` 按周键合并，同周不同编辑返回冲突；设置页全量 JSON 备份携带感想。
- `LWR-10`：只使用事实驱动的固定说明文字；无适用事实的主题、片段等章节隐藏，空周仍可写感想。
- 已通过阶段二核心测试、账号切换/旧数据/服务端规范化测试、TypeScript、目标 ESLint 与 Vite 构建。浏览器视觉尚未核对。
