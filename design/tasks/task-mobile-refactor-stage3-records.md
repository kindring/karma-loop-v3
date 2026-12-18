# 任务交接单：移动端布局重构 · 阶段 3（记录页面）

- **状态**：已确认，可实现（用户已确认 `stage3-records-preview.md` 移动端预览方案）
- **待确认问题**：无
- **依据规格**：`design/mobile-layout-refactor.spec.md` 第 1、2、3 节（阶段 3）与第 4 节功能可达性核对

## 允许修改范围（严格限定记录页列表视图相关组件）
- `src/features/records/RecordsSectionPage.tsx`（移除外层独立视图栏，交由 `RecordsPage` 统一融合至手账顶栏）
- `src/features/records/RecordsPage.tsx`（融合 `列表/时间线` 细线切换与按需 `筛选` 按钮；移动端隐藏重复的完整 `WeeklyReportCard`，桌面端保留；透传批量合并开关）
- `src/features/records/components/RecordsHeader.tsx`（标题区整合轻量「回顾」入口与「···」次级菜单收纳导出/批量合并/快捷新建；桌面端保留快捷按钮）
- `src/features/records/components/RecordsSummaryCards.tsx`（收敛为单行紧凑摘要条，点击支出仍展开 `ExpensePeriodPanel`）
- `src/features/records/components/RecordsFilterBar.tsx`（移动端默认收起、按需展开或有激活条件时展示；桌面端保持常驻筛选行）
- `src/features/records/components/RecordsList.tsx`（支持外部触发批量合并模式，移动端去除常驻合并链接；保持清晰日期分组与细线日记纸面）
- `src/features/records/components/RecordCard.tsx`（统一 5 要素日记行：左时间 `HH:mm`、内容图标、标题与补充、右结果；习惯打卡优先 `HabitLibraryIcon`，历史缺习惯安全回退 `HabitCheckIcon`；支出/事件使用语义线性图标；保持真实时间倒序且不改动数据库记录）

## 验收场景
1. 375px 首屏直接展示当天真实生活记录（无 6 层常驻工具栏与重复周报大卡），默认保持原有真实时间顺序。
2. 习惯打卡正确显示对应习惯主题包素材，删除或不存在的历史习惯打卡安全回退线性图标不破图。
3. 顶部「回顾」直达 `/records/weekly`、「筛选」按需展开类型/搜索/标签、点支出展开 `ExpensePeriodPanel`、「···」菜单可触发导出与批量合并打卡。
4. 全 8 断点（`320/375/390/430/768/1023/1024/1280px`）零横向溢出、零重叠、桌面端 `>= 1024px` 布局无回归；输出同尺寸改前/改后对照截图与 6 项验收报告。
