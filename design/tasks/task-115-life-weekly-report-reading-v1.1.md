# 任务交接单：生活周报 V1.1 阅读体验优化

## 状态与门禁

- 已确认，可实现。用户已确认 V1.1 Intent、Spec 与验收场景；待确认问题：无。
- `task-113` 阶段二已完成，页面、聚合输出和个人感想持久化链路已核对；V1.1 以此为基线。

## 规则、范围与验收

- Intent：`design/features/life-weekly-report-v1.1.intent.md`；Spec：`design/calculations/life-weekly-report-v1.1.spec.md` 的 `LWR11-01~07`。V1.0 `LWR-01~10` 继续约束事实计算。
- 允许修改：`src/features/weekly-report/LifeWeeklyReportPage.tsx` 及其必要局部展示组件/样式、`src/components/icons/WeeklyLandscape.tsx` 或同目录必要图标；只有在展示数据缺失时才可最小扩展 `src/lib/lifeWeeklyReport.ts` 的只读投影及直接测试。不得改 V1.0 统计规则、账号持久化、Store、API、其他页面或全局主题变量。
- 验收：`AC-LWR11-01~07` 和 V1.1 Spec 验证向量；同时回归 V1.0 `AC-LWR-01~08` 中受布局影响的入口、切周、数据、片段、感想与明细场景。

## 实现与检查

1. 以已核对的阶段二组件/聚合输出为基线；保留真实片段、主题、感想及详情操作。
2. 将周控件和关键数据并入封面，建立章节节奏；按数据性质绘制七日足迹、习惯足迹、时间组成、消费环图、Karma 视觉。参考图数字和分享入口不进入产品。
3. 核对本地当前周未来日、无记录日、历史周、缺失习惯图标、不同习惯单位、分摊小额分类、正/负/零 Karma 和移动窄屏。运行直接测试、类型检查、Lint、构建，做桌面与手机视觉检查并记录规则对账。

## 实现对账

- `LWR11-01/02`：`LifeWeeklyReportPage.tsx` 把周切换、日期选择和四项摘要放入封面；七日柱图按当前本地日期把未来日显示为“—”，过去无记录日显示 0。
- `LWR11-03/04`：`lifeWeeklyReport.ts` 只读补充习惯图标、七日打卡次数及同名活动时长组成；页面分别展示目标原单位和真实计时比例，不改 V1.0 事实归属。
- `LWR11-05/06/07`：消费环图和图例共用分类分摊额及颜色，Karma 独立展示净变化；生活主题、原文片段、分类明细和已持久化感想沿用阶段二能力。
- `lifeWeeklyReport.test.ts` 5 个测试通过；TypeScript、目标 ESLint、Vite 构建通过。临时视觉预览未完成，桌面与手机的实际浏览器布局尚未验收；预览文件已清理。
