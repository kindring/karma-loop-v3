# Task Handover: TASK-003 今日看板半圆天数点阵与交互优化改造

## 1. 任务状态
- **当前状态**: **已完成 (Implemented & Verified)**
- **任务编号**: `TASK-003`
- **对应 Intent**:
  - [design/pages/today.intent.md](file:///e:/0Project/item/karma-loop-v3/design/pages/today.intent.md)
- **对应 Spec**:
  - [design/calculations/habit-progress.spec.md](file:///e:/0Project/item/karma-loop-v3/design/calculations/habit-progress.spec.md)

---

## 2. 待确认问题
- **无**（半圆形态、日期分层、移除 outline 与禁用当天 hover 规则已全部由用户确认）。

---

## 3. 本次处理的差异编号 (Gaps)
1. **`GAP-SEMI-001`**:
   - 周期点阵由 360° 完整圆环改造为开口向下的**半圆弧 (Semicircle Arc)** 几何形态；
   - 7 天节点沿上半拱从左至右（周一至周日）均匀排布，中心常驻“我在稳步前进着”。
2. **`GAP-SEMI-002`**:
   - 视觉上明确区分 **已逝日期 (`isPast`)**、**当前今天 (`isToday`)** 与 **未来日期 (`isFuture`)**：
     - 过去已打卡：实心强调色填充；
     - 过去未打卡：浅灰微边框弱化；
     - 今天节点：作为当前节奏焦点醒目标记；
     - 未来节点：半透明淡灰占位。
3. **`GAP-SEMI-003`**:
   - **移除选中后的外部 Outline 描边/光晕**，保持视觉极简与纯净；
   - **当天对应的日期节点禁用 hover 变形/放大效果**，保持视觉锚点的稳定性。

---

## 4. 引用规则与公式
- **`HP-006`**: 半圆拱弧几何坐标计算公式 ($x_i = cx - r \cos(i \cdot \Delta), y_i = cy - r \sin(i \cdot \Delta)$)。
- **`HP-007`**: 天数节点状态分层 (`isPast`, `isToday`, `isFuture`, `hasCheckIn`) 与中心文案派生。

---

## 5. 允许修改的文件范围
- `src/lib/**`
  - `habitProgress.ts` (更新 `calculateDayDotRing` 为半圆几何与状态分层)
  - `habitProgress.test.ts` (更新测试向量 `TV-HP-006` ~ `TV-HP-008`)
- `src/features/dashboard/components/**`
  - `HabitProgressRing.tsx` (半圆 SVG 渲染、样式分层、移除 outline、禁用今天 hover)
  - `HabitPlanCard.tsx` (半圆点阵参数集成)

---

## 6. 验收场景与测试要求
1. **工程检查**:
   - `pnpm typecheck` 通过 (0 errors)。
   - `pnpm lint` 通过 (0 errors, 0 warnings)。
   - `pnpm build` 构建成功 (用时 0.98s)。
2. **测试向量对账**:
   - `TV-HP-006` ~ `TV-HP-008` 逐项验证通过 (3/3)。
   - 全套测试向量 12/12 全部通过。
3. **页面交互验收**:
   - 周期环呈优雅的半圆弧形态，中心展示“我在稳步前进着”；
   - 清晰区分过去已打卡、过去未打卡、今天与未来节点；
   - 点击任何节点无多余的粗 outline 光圈；
   - 鼠标悬停在“今天”节点上时不会产生 hover 放大抖动。

---

## 7. 实现结果记录
- **实现文件**:
  - `src/lib/habitProgress.ts` (HP-006: Semicircle arc 几何算法; HP-007: `isPast`/`isToday`/`isFuture` 状态分层)
  - `src/lib/habitProgress.test.ts` (TV-HP-006 ~ TV-HP-008 半圆几何与状态对账)
  - `src/features/dashboard/components/HabitProgressRing.tsx` (半圆 SVG 画布、分层着色、无 outline、今天节点静态展示)
  - `src/features/dashboard/components/HabitPlanCard.tsx` (半圆半径与中心参数配置)
- **测试与对账**: 12/12 测试向量全部通过
- **工程检查**: 全部通过 (typecheck: 0, lint: 0, build: 0)
