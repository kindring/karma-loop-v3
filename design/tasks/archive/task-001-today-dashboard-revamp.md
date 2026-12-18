# Task Handover: TASK-001 今日看板架构调整与周期进度圆环实现

## 1. 任务状态
- **当前状态**: **已完成 (Implemented & Verified)**
- **任务编号**: `TASK-001`
- **对应 Intent**:
  - [design/pages/today.intent.md](file:///e:/0Project/item/karma-loop-v3/design/pages/today.intent.md)
  - [design/features/quick-action-fab.intent.md](file:///e:/0Project/item/karma-loop-v3/design/features/quick-action-fab.intent.md)
  - [design/features/habit-check-in.intent.md](file:///e:/0Project/item/karma-loop-v3/design/features/habit-check-in.intent.md)
- **对应 Spec**:
  - [design/calculations/habit-progress.spec.md](file:///e:/0Project/item/karma-loop-v3/design/calculations/habit-progress.spec.md)
  - [design/calculations/karma-calculation.spec.md](file:///e:/0Project/item/karma-loop-v3/design/calculations/karma-calculation.spec.md)

---

## 2. 待确认问题
- **无**（所有业务规则与设计细节已全部由用户确认）。

---

## 3. 本次处理的差异编号 (Gaps)
1. **`GAP-FAB-001`**: 移除主页平铺的 `QuickActions` 卡片，在全局布局 `AppLayout` 中引入常驻悬浮按钮 (FAB)。
2. **`GAP-FAB-002`**: 实现 FAB 菜单展开动效及点击后唤起专属弹窗交互（若在今日页点击习惯打卡平滑滚动定位）。
3. **`GAP-RING-001`**: 在 `HabitPlanCard` 顶部新增 `HabitProgressRing`（周期进度圆环），中心展示文案“我在稳步前进着”与综合达成百分比。
4. **`GAP-RING-002`**: 调整习惯列表层级，将快捷打卡项置于周期进度圆环下方，移除原内部线性条，专注快捷打卡。
5. **`GAP-HP-001`**: 提取纯函数计算逻辑（规则 `HP-001` ~ `HP-005`），加入除零保护与单元测试。

---

## 4. 引用规则与公式
- **`HP-001`**: 除零保护与安全目标处理。
- **`HP-002`**: 习惯周期进度与封顶百分比计算。
- **`HP-003`**: 习惯打卡可用性及按钮状态判定。
- **`HP-004`**: 计划周期圆环综合完成率计算与中心文案派生（文案：“我在稳步前进着”）。
- **`HP-005`**: SVG 圆环描边周长与偏移量纯函数计算。
- **`KC-001` ~ `KC-004`**: Karma 积分与撤销冲销结算。

---

## 5. 允许修改的文件范围
- `src/features/dashboard/**`
  - 修改 `DashboardPage.tsx`, `HabitPlanCard.tsx`, `HabitItem.tsx`
  - 新增 `HabitProgressRing.tsx`
  - 移除/替换 `QuickActions.tsx` 为全局组件
- `src/components/layout/**`
  - 在 `AppLayout.tsx` 挂载 `QuickActionFAB`
- `src/components/**`
  - 新增 `QuickActionFAB.tsx` 及模态弹窗组件
- `src/lib/**`
  - 新增 `habitProgress.ts`, `habitProgress.test.ts`, `karmaCalculation.ts`

---

## 6. 验收场景与测试要求
1. **工程检查**:
   - `pnpm typecheck` 通过，无类型报错。
   - `pnpm lint` 通过。
   - `pnpm build` 构建成功。
2. **测试向量对账**:
   - `TV-HP-001` ~ `TV-HP-005` 逐项验证通过 (5/5)。
   - `TV-KC-001` ~ `TV-KC-004` 逐项验证通过 (4/4)。
3. **页面交互验收**:
   - 看板主页顶部无冗余的 `QuickActions` 平铺卡片；
   - 习惯卡片顶部呈现带有“我在稳步前进着”的周期圆环；
   - 圆环下方平铺显示习惯快捷打卡列表；
   - 点击右下角 FAB 能够平滑展开选项并响应交互。

---

## 7. 实现结果记录
- **实现文件**:
  - `src/lib/habitProgress.ts` (HP-001 ~ HP-005)
  - `src/lib/karmaCalculation.ts` (KC-001 ~ KC-004)
  - `src/lib/date.ts` (isToday 纯函数时间传参支持)
  - `src/features/dashboard/components/HabitProgressRing.tsx` (GAP-RING-001)
  - `src/features/dashboard/components/HabitItem.tsx` (GAP-RING-002, GAP-HP-001)
  - `src/features/dashboard/components/HabitPlanCard.tsx` (GAP-RING-001, GAP-RING-002)
  - `src/features/dashboard/DashboardPage.tsx` (GAP-FAB-001)
  - `src/components/layout/QuickActionFAB.tsx` (GAP-FAB-001, GAP-FAB-002)
  - `src/components/layout/AppLayout.tsx` (GAP-FAB-001)
- **测试与对账**:
  - `src/lib/habitProgress.test.ts` (TV-HP-001 ~ TV-HP-005, TV-KC-001 ~ TV-KC-004 全部 9/9 通过)
- **工程检查**: 全部通过 (typecheck: 0, lint: 0, build: 0)
