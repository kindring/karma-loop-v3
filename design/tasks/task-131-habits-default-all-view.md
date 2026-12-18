# 任务交接单：习惯页默认「全部」快速打卡视图

- **状态**：已确认，可实现（用户已明确确认按所属计划轻量分组展开 + 「全部」视图隐藏大块计划概览卡）
- **待确认问题**：无
- **依据规格**：`design/pages/habits.intent.md`（规则 `HB-ALL-001` – `HB-ALL-005`，验收 `AC-HB-009` – `AC-HB-011`）

## 允许修改范围（最小局部修改）
- `src/features/habits/components/HabitPlanTabs.tsx`
- `src/features/habits/HabitsPage.tsx`

## 规则与实现要点
1. **路由状态驱动视图模式（`HB-ALL-001`, `HB-ALL-003`, `HB-ALL-004`）**：
   - 在 `HabitsPage` 中用 `searchParams.get('plan')` 决定当前筛选：
     - 缺省（`null`）或指向不存在的计划 ID → `'all'`（全部）
     - `'independent'` → `'independent'`（独立习惯）
     - 有效计划 ID → 对应 `HabitPlan`
   - 不改动 `usePrototypeStore` 的 `activePlanId` 持久化结构与导入导出协议；仅在用户显式点选具体计划、编辑/新建计划或提交习惯时同步更新 `activePlanId`，保证今日页 `CompactHabitCalendar` 与「新建习惯」默认计划预选行为不受破坏。
   - 点击底部导航/侧边栏「习惯」（`NavLink to="/habits"`）天然清空 `?plan=`，一键回到「全部」快速打卡视图。
2. **计划选择条与周期概览（`HB-ALL-002`, `HB-ALL-003`）**：
   - `HabitPlanTabs` 接收 `selectedScope: 'all' | 'independent' | string` 与 `onSelectScope`，在横向胶囊条最左侧新增 `全部 N`（`N` 为全部计划习惯 + 独立习惯总数）。
   - `selectedScope === 'all'` 时隐藏暖光计划周期概览卡（`sd-hero-sunlit`），将首屏空间直接让给习惯列表。
   - 选中具体计划或 `independent` 时，原样渲染该分类的暖光周期概览卡与 `···`（编辑/删除计划）菜单。
3. **「全部」视图按计划轻量分组展开（`HB-ALL-001`, `HB-ALL-002`）**：
   - 依次渲染包含习惯的每个计划分组，以及包含习惯的「独立习惯」分组（空分组不在全部视图中占行；若所有计划和独立习惯均为空，展示原有空状态引导）。
   - 每组上方渲染一条轻量小标题行：左侧为计划名（或「独立习惯」），右侧为本周期达成计数 `已完成 / 总数`（极轻次级字重）；轻点组标题可直接切入该计划详情视图，零额外按钮噪音。
   - 组内习惯列表复用现有响应式容器（移动端单张手账白纸细线分隔，桌面端 `lg:grid-cols-2 xl:grid-cols-3` 多列网格）与 `HabitCard`。
4. **新建与删除行为（`HB-ALL-005`）**：
   - 「全部」视图打开 `HabitFormModal` 时，`initialPlanId` 取 `activePlanId || habitPlans[0]?.id || ''`；提交后若当前在「全部」视图，保留在「全部」视图不强制跳转；若在具体计划视图把习惯改归属到别的计划，按原逻辑切入目标计划。
   - 新建计划后切入该新建计划 `?plan=<newPlanId>`；删除正在查看的计划后，清除 `?plan=` 回到「全部」。

## 验收场景
1. `AC-HB-009`：进入 `/habits` 默认选中 `全部`，首屏直接按所属计划轻量分组显示所有习惯且无顶部大块概览卡，可直接完成普通/计数/计时打卡。
2. `AC-HB-010`：点击横向计划条中的任意计划或「独立习惯」，展示对应单一分类的暖光周期概览卡、编辑/删除计划菜单与习惯列表；点击「全部」或底部导航「习惯」立即返回全部视图。
3. `AC-HB-011`：桌面端（`1280px`）与移动端（`375px`）零溢出、零重叠；新建/编辑/删除习惯与计划、月历、总月历、长期愿景均正常可用；`eslint`、`pnpm typecheck`、`pnpm build` 与既有单测全部通过。
