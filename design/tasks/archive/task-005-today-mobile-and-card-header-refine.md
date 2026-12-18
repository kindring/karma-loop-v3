# Task Handover: TASK-005 今日页移动端字号点数适配与周期卡片头部精简

## 1. 任务状态
- **当前状态**: **已完成 (Implemented & Verified)**
- **任务编号**: `TASK-005`
- **对应 Intent**:
  - [design/pages/today.intent.md](file:///e:/0Project/item/karma-loop-v3/design/pages/today.intent.md)
- **对应 Spec**:
  - [design/calculations/habit-progress.spec.md](file:///e:/0Project/item/karma-loop-v3/design/calculations/habit-progress.spec.md)

---

## 2. 待确认问题
- **无**（所有调整项已完全明确）。

---

## 3. 本次处理的差异编号 (Gaps)
1. **`GAP-HDR-MOBILE`**:
   - 移动端下日期问候语调小字号 (`text-sm sm:text-base md:text-xl`)；
   - 移动端下 Karma 徽标区域**仅展示今日获得的点数 (`今日 +X`)**，桌面端（`sm` 及以上）才展示总 Karma。
2. **`GAP-CARD-CLEAN`**:
   - `HabitPlanCard` 剔除原顶部的“周期计划”标题行、习惯总数胶囊以及周期的描述简介 (`plan.description`)；
   - 将**周期计划名称 (`plan.name`)** 移动至半圆弧中心，置于常驻话语“我在稳步前进着”上方，形成一体化居中聚焦排版。

---

## 4. 允许修改的文件范围
- `src/features/dashboard/components/TodaySummary.tsx`
- `src/features/dashboard/components/HabitPlanCard.tsx`
- `src/features/dashboard/components/HabitProgressRing.tsx`

---

## 5. 验收场景与测试要求
1. **工程检查**:
   - `pnpm typecheck` 通过 (0 errors)。
   - `pnpm lint` 通过 (0 errors, 0 warnings)。
   - `pnpm build` 构建成功 (用时 1.04s)。
2. **页面交互与响应式验收**:
   - 手机端屏幕宽度下，问候文字小巧不溢出，且只展示“今日 +X”；桌面端下展开展示总 Karma；
   - 习惯卡片顶部无独立的“周期计划”与描述文字，卡片从半圆弧直接开启；
   - 半圆弧中心依次呈现：计划名称、"我在稳步前进着"、本周期记录天数统计。

---

## 6. 实现结果记录
- **实现文件**:
  - `src/features/dashboard/components/TodaySummary.tsx` (GAP-HDR-MOBILE: 移动端字号缩小与 Karma 徽标响应式切换)
  - `src/features/dashboard/components/HabitProgressRing.tsx` (GAP-CARD-CLEAN: 圆弧中心呈现计划名称)
  - `src/features/dashboard/components/HabitPlanCard.tsx` (GAP-CARD-CLEAN: 剔除冗余头部与描述行)
- **工程检查**: 全部通过 (typecheck: 0, lint: 0, build: 0)
