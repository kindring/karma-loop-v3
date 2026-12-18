# Task Handover: TASK-002 今日看板精简头部与天数点状圆环联动改造

## 1. 任务状态
- **当前状态**: **已完成 (Implemented & Verified)**
- **任务编号**: `TASK-002`
- **对应 Intent**:
  - [design/pages/today.intent.md](file:///e:/0Project/item/karma-loop-v3/design/pages/today.intent.md)
- **对应 Spec**:
  - [design/calculations/habit-progress.spec.md](file:///e:/0Project/item/karma-loop-v3/design/calculations/habit-progress.spec.md)

---

## 2. 待确认问题
- **无**（所有业务规则、合并细节与点状环交互已全部由用户确认）。

---

## 3. 本次处理的差异编号 (Gaps)
1. **`GAP-HDR-001`**:
   - 页面眉标（"Today"）与本地日期（如 "9月1日 星期二"）合并为单行轻量头部；
   - 时段问候语与描述文案合并；
   - 移除“本周还剩N天”标签；
   - 缩小总 Karma 积分的视觉字号（从 `text-4xl` 调整为紧凑协调的字号 `text-xl`），与今日 Karma 形成精致小徽章组合。
2. **`GAP-DOT-001`**:
   - 周期进度圆环由原先连续闭合弧线改造为沿圆周按天数排列的**离散点 (Day Dot Ring)**（默认 7 天对应 7 个节点）；
   - 圆环中心保持常驻文案“**我在稳步前进着**”。
3. **`GAP-DOT-002`**:
   - 天数节点支持点击交互，在本地状态维护 `selectedDateKey`（默认为今日）；
   - `TodayTimeline` 时间线组件根据 `selectedDateKey` 动态过滤并展示对应日期的记录，标题自适应（如“今日时间线”或“2026-09-01 记录”），支持一键“返回今日”。

---

## 4. 引用规则与公式
- **`HP-001`**: 除零与安全周期参数保护。
- **`HP-006`**: 周期天数点圆周几何坐标计算公式 ($\theta_i = \frac{2\pi i}{N} - \frac{\pi}{2}$)。
- **`HP-007`**: 天数节点打卡状态与中心文案派生。

---

## 5. 允许修改的文件范围
- `src/lib/**`
  - `habitProgress.ts` (增加 `calculateDayDotRing` 纯函数)
  - `habitProgress.test.ts` (增加 `TV-HP-006` ~ `TV-HP-008` 测试向量)
- `src/features/dashboard/**`
  - 修改 `DashboardPage.tsx`, `TodaySummary.tsx`, `HabitProgressRing.tsx`, `HabitPlanCard.tsx`, `TodayTimeline.tsx`

---

## 6. 验收场景与测试要求
1. **工程检查**:
   - `pnpm typecheck` 通过 (0 errors)。
   - `pnpm lint` 通过 (0 errors, 0 warnings)。
   - `pnpm build` 构建成功 (用时 1.51s)。
2. **测试向量对账**:
   - `TV-HP-006` ~ `TV-HP-008` 逐项验证通过 (3/3)。
   - 全套测试向量 12/12 全部通过。
3. **页面交互验收**:
   - 首屏顶部呈现精炼的一体化头部，无“本周还剩N天”标签，Karma 积分字号小巧协调；
   - 圆环呈现为均匀分布的 7 个天数点，中心为“我在稳步前进着”；
   - 点击任一天数点，该点高亮选中，时间线即时联动切换展示该日期的记录。

---

## 7. 实现结果记录
- **实现文件**:
  - `src/lib/habitProgress.ts` (HP-006, HP-007: `calculateDayDotRing`)
  - `src/lib/habitProgress.test.ts` (TV-HP-006 ~ TV-HP-008)
  - `src/features/dashboard/components/TodaySummary.tsx` (GAP-HDR-001)
  - `src/features/dashboard/components/HabitProgressRing.tsx` (GAP-DOT-001, GAP-DOT-002)
  - `src/features/dashboard/components/HabitPlanCard.tsx` (GAP-DOT-001, GAP-DOT-002)
  - `src/features/dashboard/components/TodayTimeline.tsx` (GAP-DOT-002)
  - `src/features/dashboard/DashboardPage.tsx` (GAP-HDR-001, GAP-DOT-002)
- **测试与对账**: 12/12 测试向量全部通过
- **工程检查**: 全部通过 (typecheck: 0, lint: 0, build: 0)
