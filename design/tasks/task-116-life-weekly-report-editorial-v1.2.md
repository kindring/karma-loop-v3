# 任务交接单：生活周报 V1.2 编辑式排版优化

## 状态与门禁

- 已确认，可实现。用户已确认 V1.2 Intent、展示 Spec、片段选择规则和验收场景；待确认问题：无。

## 规则、范围与验收

- Intent：`design/features/life-weekly-report-v1.2.intent.md`，验收 `AC-LWR12-01~07`。
- Spec：`design/calculations/life-weekly-report-v1.2.spec.md` 的 `LWR12-01~08`；V1.0 `LWR-01~10`、V1.1 `LWR11-01~07` 继续适用。
- 允许修改：`src/features/weekly-report/LifeWeeklyReportPage.tsx` 及必要的局部展示组件/样式；仅为 `LWR12-06/07` 可最小修改 `src/lib/lifeWeeklyReport.ts` 的 `moments` 只读投影及直接测试。不得改记录事实、Store、`weeklyReflections` 数据结构、API、全局主题、其他页面或已有业务统计口径。
- 验收：`AC-LWR12-01~07`、Spec 判定向量，并回归 V1.0/V1.1 受布局影响的切周、分类/片段详情、感想保存与账号隔离场景。

## 实施与检查

1. 用当前 V1.1 页面和报告结构实现局部排版；删除最外层视觉壳，保留阅读宽度。参考图只看结构，不复制演示数据或新增分享。
2. 统一习惯七日矩阵与足迹基线；保持真实单位和未来日语义。时间/消费/Karma/关键词按数据性质表达。
3. 只对片段补齐原始标题、备注和跨日期选择；继续通过现有 `RecordDetailDialog` 查看事实。周记保存仍走原 Store 与账号持久化。
4. 执行片段跨日期与字段来源、七日/单位、环图/时间图例、正负零、空数据测试；TypeScript、目标 Lint、构建及桌面/手机视觉核对，记录规则对账。

## 实现对账

- `LWR12-01~05,08`：`LifeWeeklyReportPage.tsx` 移除外层视觉壳，调整封面、共用表头习惯矩阵、七日基线、时间图例、消费环、Karma、关键词及周记布局；所有图表沿用原报告事实。分类明细、片段详情与感想保存继续走原入口。
- `LWR12-06/07`：`lifeWeeklyReport.ts` 仅修改 `moments` 的只读展示字段与跨日期筛选；`lifeWeeklyReport.test.ts` 核对原始字段、日期覆盖和五条上限。
- 检查：目标测试 6/6、TypeScript、目标 ESLint、Vite 构建通过。构建仍有现有图片路径和分包提示。本执行环境的本地预览无法从浏览器访问，桌面/手机及极端内容的视觉核对待可访问预览环境完成。
