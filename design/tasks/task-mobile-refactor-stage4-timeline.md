# 任务交接单：阶段 4 — 时间线页面（`/records?view=timeline`）移动端手账式重构

- **状态**：已确认，可实现
- **依据规格**：[mobile-layout-refactor.spec.md](file:///e:/0Project/item/karma-loop-v3/design/mobile-layout-refactor.spec.md)（阶段 4 与修订补充约束）
- **前置阶段**：阶段 1、阶段 2、阶段 3 均已验收通过
- **待确认问题**：无

---

## 规则编号与要求

- **TL-M1（单行顶部控制与视图一致）**：统一与阶段 3 记录页一致的编辑式标题与 `列表 / 时间线` 下划线切换；移除多层常驻工具栏，将「日 / 周」切换与移动端按需「筛选」集中在顶部紧凑区域。
- **TL-M2（紧凑周日期带）**：以周日期带统一日期导航，支持上一周/下一周、点击日期查看当天、点击月份打开完整日期选择器、当天有记录时显示轻量圆点标记，避免重复展示日期信息。
- **TL-M3（六自然时段分组）**：按 `凌晨（00:00–04:59）`、`清晨（05:00–08:59）`、`上午（09:00–11:59）`、`午后（12:00–17:59）`、`傍晚（18:00–20:59）`、`夜晚（21:00–23:59）` 组织，仅展示有记录的时段；保持真实发生时间顺序，不自动聚合改序。
- **TL-M4（裸布局与连续时间轴）**：普通时间线节点采用裸布局、轻量分隔线与连续时间轴，不为每个普通节点套独立重卡片；周视图与空日期不出现大面积空状态容器。
- **TL-M5（素材与图标分离及安全回退）**：习惯打卡与关联习惯的计时节点优先使用 `HabitLibraryIcon`；关联习惯已删除时安全回退线性图标；支出、事件、非习惯计时、愿望使用语义线性图标。
- **TL-M6（业务功能与桌面端完整保留）**：保留日/周视图切换、6 类筛选、历史日加载与折叠、时间表与补录（`TimedSchedule`）、合并打卡展开及详情/编辑/撤销删除；桌面端（`>= 1024px`）布局与功能正常。

---

## 允许修改范围

- `src/features/timeline/timelinePeriods.ts`（新增：六时段划分与周日期带纯函数）
- `src/features/timeline/timelinePeriods.test.mjs`（新增：对应单元测试）
- `src/features/timeline/components/TimelineHeader.tsx`（重构为紧凑周日期带与月份日期选择器）
- `src/features/timeline/components/TimelineFilterBar.tsx`（支持移动端按需展开与窄屏自然换行）
- `src/features/timeline/components/TimelineNodeItem.tsx`（裸布局连续轴节点 + `HabitLibraryIcon` 与安全回退）
- `src/features/timeline/components/TimelineDayGroup.tsx`（六时段分组 + 连续垂直轴 + 轻量分隔线）
- `src/features/timeline/TimelinePage.tsx`（统一顶部布局、按需筛选、无重复日期与空容器治理）

不修改数据库结构、Store 数据逻辑或全局样式变量。

---

## 验收场景

1. `320px / 375px / 390px / 430px / 768px / 1023px / 1024px / 1280px` 八断点均无横向溢出、无 FAB 与底栏重叠。
2. `375px` 首屏无需滚动即见紧凑周日期带、清晨/上午时段标题与多条时间线内容，且日期不重复显示。
3. 周日期带支持上一周/下一周切换、点击日期切换当天、点击月份打开日期选择器、有记录日期显示圆点。
4. 现有习惯节点显示 `HabitLibraryIcon`（`img[data-habit-semantic]`），已删历史习惯安全回退线性 `svg` 无破图，支出/事件显示线性 `svg`。
5. 日/周视图切换、按需筛选展开、历史日折叠/加载、时间表与补录入口均正常工作。
6. `eslint`、`typecheck`、`build` 与单元测试全部通过。
