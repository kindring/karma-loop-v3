# Task Handover: TASK-004 今日看板半圆点阵原地缩放与点击焦点 Outline 消除

## 1. 任务状态
- **当前状态**: **已完成 (Implemented & Verified)**
- **任务编号**: `TASK-004`
- **对应 Intent**:
  - [design/pages/today.intent.md](file:///e:/0Project/item/karma-loop-v3/design/pages/today.intent.md)
- **对应 Spec**:
  - [design/calculations/habit-progress.spec.md](file:///e:/0Project/item/karma-loop-v3/design/calculations/habit-progress.spec.md)

---

## 2. 待确认问题
- **无**（原地缩放与消除 outline 规则已完全由用户确认）。

---

## 3. 本次处理的差异编号 (Gaps)
1. **`GAP-DOT-HOVER`**:
   - 半圆天数点悬浮时，放大动画以自身圆心 `transformOrigin: [dot.cx, dot.cy]` 为基准在**原地对称放大**，彻底消除向右下角漂移的位移偏差；
   - 今天节点 (`isToday`) 保持完全静态，不触发 hover 缩放。
2. **`GAP-DOT-FOCUS`**:
   - 全面去除 SVG 元素在用户点击/聚焦时出现的浏览器原生 outline（`outline: none`, `focus:outline-none`, `focus-visible:outline-none`），保持视觉纯净。

---

## 4. 允许修改的文件范围
- `src/features/dashboard/components/HabitProgressRing.tsx`

---

## 5. 验收场景与测试要求
1. **工程检查**:
   - `pnpm typecheck` 通过 (0 errors)。
   - `pnpm lint` 通过 (0 errors, 0 warnings)。
   - `pnpm build` 构建成功 (用时 1.1s)。
2. **页面交互验收**:
   - 鼠标悬浮在非今天的半圆点上时，该点在原地中心放大，坐标绝不产生平移偏移；
   - 鼠标悬浮在“今天”点上时，该点保持静态；
   - 点击任一天数节点后，无任何浏览器默认的矩形或圆形 outline 边框。

---

## 6. 实现结果记录
- **实现文件**:
  - `src/features/dashboard/components/HabitProgressRing.tsx` (`transformOrigin: ${dot.cx}px ${dot.cy}px`, `outline: none`, `focus:outline-none`)
- **工程检查**: 全部通过 (typecheck: 0, lint: 0, build: 0)
