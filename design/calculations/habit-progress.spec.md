# Calculation Spec: 习惯进度与周期半圆天数点阵算法规范 (Habit Progress & Semicircle Day Dot Spec)

## 1. 计算目的
- **[产品规则]** 规范习惯个体与计划在指定天数周期内的完成量与打卡许可判定。
- **[产品规则]** 规范“周期半圆天数点阵 (Semicircle Day Dot Arc)”的半圆弧几何坐标计算、各日期节点状态细分（过去已完成、过去未完成、今日锚点、未来节点）及交互过滤规则。
- **[产品规则]** 半圆中央常驻呈现心理正反馈文案“我在稳步前进着”。

---

## 2. 输入实体与字段

### 2.1 单个习惯输入 (`HabitProgressInput`)
| 字段 | 类型 | 来源 | 说明 |
| :--- | :--- | :--- | :--- |
| `habit.id` | `string` | `Habit` | 习惯唯一标识符 |
| `habit.target` | `{ type: 'completion-days' \| 'check-in-count', count: number }` | `Habit` | 目标类型及目标次数 |
| `habit.allowMultipleCheckInsPerDay` | `boolean` | `Habit` | 是否允许单日多次打卡 |
| `checkIns` | `CheckIn[]` | `state.checkIns` | 属于该习惯的打卡事实列表 |
| `basePeriodProgress` | `number` | `mocks/demoData.ts` | 静态基准周期进度 |
| `baseTodayCount` | `number` | `mocks/demoData.ts` | 静态基准今日打卡次数 |
| `now` | `Date` | 运行时显式传入 | 当前参考时间点 |

### 2.2 周期半圆点阵输入 (`DayDotRingInput`)
| 字段 | 类型 | 来源 | 说明 |
| :--- | :--- | :--- | :--- |
| `cycleDays` | `number` | `HabitPlan.schedule` (默认 7) | 周期总天数跨度 $N$ |
| `checkIns` | `CheckIn[]` | `state.checkIns` | 运行态全部打卡事实集合 |
| `selectedDateKey` | `string` | 视图交互状态 | 当前被选中的日期（`YYYY-MM-DD`） |
| `radius` | `number` | 视图参数 (默认 72) | 半圆拱形半径 $r$ |
| `center` | `{ cx: number, cy: number }` | 视图参数 (默认 80, 85) | 半圆基准圆心坐标 |

---

## 3. 输出结构

### 3.1 单个天数节点数据 (`DayDotItem`)
```typescript
export interface DayDotItem {
  index: number              // 周期内第几天 (0 ~ N-1)
  date: Date                 // 对应日期对象
  dateKey: string            // 'YYYY-MM-DD'
  label: string              // 日期简称（如 "周一"、"1日" 或 "今天"）
  cx: number                 // SVG 坐标 X
  cy: number                 // SVG 坐标 Y
  isPast: boolean            // 是否为已过去日期
  isToday: boolean           // 是否为今天
  isFuture: boolean          // 是否为未来日期
  isSelected: boolean        // 是否被用户点击选中
  checkInCount: number       // 当日该周期内所有习惯打卡总次数
  hasCheckIn: boolean        // 当日是否有任何打卡完成记录
}
```

### 3.2 周期半圆点阵输出 (`DayDotRingResult`)
```typescript
export interface DayDotRingResult {
  cycleDays: number          // 周期总天数
  dots: DayDotItem[]         // 各天数节点的几何与状态集合
  activeDaysCount: number    // 周期内有记录的活跃天数
  selectedDateKey: string    // 当前生效的选中日期
  centerHeadline: string     // "我在稳步前进着"
  summaryText: string        // 周期摘要文案
}
```

---

## 4. 数据来源
- 习惯定义元数据来自 `HabitPlan.habits`。
- 动态打卡事实流来自 `state.checkIns`。
- 当前时间来自显式参数 `now`。

---

## 5. 原始事实与派生数据
- **原始事实**: 习惯定义实体、打卡事实 `CheckIn`。
- **派生数据**: `calculateHabitProgress` 输出结果、`calculateDayDotRing` 半圆坐标与状态列表。

---

## 6. 前置条件
- `cycleDays >= 1`（规则 **HP-001** 防御性保护）。

---

## 7. 过滤条件
- **特定日期过滤 (HP-002)**:
  `getLocalDateKey(item.occurredAt) === targetDateKey`。

---

## 8. 计算公式与规则定义

- **【规则 HP-001】除零与安全周期保护**:
  $$\text{SafeCycleDays}(N) = \begin{cases} N, & \text{if } N > 0 \\ 7, & \text{if } N \le 0 \end{cases}$$

- **【规则 HP-002】单习惯周期进度公式**:
  $$\text{periodProgress} = \text{basePeriodProgress} + \text{count}(\text{habitCheckIns})$$
  $$\text{progressPercent} = \min\left( \frac{\text{periodProgress}}{\text{SafeTarget}(\text{habit.target.count})} \times 100, 100 \right)$$

- **【规则 HP-003】单习惯打卡可用性判定**:
  $$\text{canCheckIn} = \text{habit.allowMultipleCheckInsPerDay} \lor (\text{todayCount} = 0)$$

- **【规则 HP-006】周期半圆拱弧几何坐标公式 (Semicircle Arc Formula)**:
  对于 $N$ 个天数节点（$0 \le i < N$），沿顶部半圆弧从左侧（周一）顺时针跨越至右侧（周日）：
  设步进角 $\Delta = \frac{\pi}{N - 1}$（当 $N=1$ 时取 $\Delta = 0$）：
  $$x_i = cx - r \cdot \cos(i \cdot \Delta)$$
  $$y_i = cy - r \cdot \sin(i \cdot \Delta)$$

- **【规则 HP-007】天数节点状态分层判定**:
  设 $\text{startOfToday}$ 为今日 00:00:00，$\text{endOfToday}$ 为今日 23:59:59：
  $$\text{isToday}_i = (\text{dateKey}_i = \text{todayKey})$$
  $$\text{isPast}_i = (d_i < \text{startOfToday} \land \neg \text{isToday}_i)$$
  $$\text{isFuture}_i = (d_i > \text{endOfToday} \land \neg \text{isToday}_i)$$
  $$\text{hasCheckIn}_i = \left( \sum_{c \in \text{checkIns}} [\text{getLocalDateKey}(c.\text{occurredAt}) = \text{dateKey}_i] \right) > 0$$

---

## 9. 分步伪代码 (Step-by-step Pseudocode)

```typescript
// 纯函数：计算周期半圆天数点阵与几何坐标
export function calculateDayDotRing(
  cycleDays: number = 7,
  checkIns: CheckIn[] = [],
  selectedDateKey: string = '',
  now: Date = new Date(),
  radius: number = 72,
  center: { cx: number; cy: number } = { cx: 80, cy: 85 }
): DayDotRingResult {
  const safeDays = cycleDays > 0 ? cycleDays : 7;
  const dots: DayDotItem[] = [];
  let activeDaysCount = 0;

  // 1. 推导当周周一
  const dayOfWeek = now.getDay() === 0 ? 7 : now.getDay();
  const startOfWeek = new Date(now);
  startOfWeek.setDate(now.getDate() - (dayOfWeek - 1));
  startOfWeek.setHours(0, 0, 0, 0);

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const todayKey = getLocalDateKey(now);
  const effectiveSelectedKey = selectedDateKey || todayKey;

  const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
  const stepAngle = safeDays > 1 ? Math.PI / (safeDays - 1) : 0;

  // 2. 遍历计算半圆各点 (HP-006, HP-007)
  for (let i = 0; i < safeDays; i++) {
    const d = new Date(startOfWeek);
    d.setDate(startOfWeek.getDate() + i);
    const dateKey = getLocalDateKey(d);

    // 半圆坐标计算 (从左至右上拱)
    const angle = i * stepAngle;
    const cx = Number((center.cx - radius * Math.cos(angle)).toFixed(2));
    const cy = Number((center.cy - radius * Math.sin(angle)).toFixed(2));

    const isToday = dateKey === todayKey;
    const isPast = d < startOfToday && !isToday;
    const isFuture = d > endOfToday && !isToday;
    const isSelected = dateKey === effectiveSelectedKey;

    const dayCheckIns = checkIns.filter(c => getLocalDateKey(c.occurredAt) === dateKey);
    const checkInCount = dayCheckIns.length;
    const hasCheckIn = checkInCount > 0;
    if (hasCheckIn) activeDaysCount++;

    const label = isToday ? '今' : weekdays[d.getDay()] ?? `${i + 1}`;

    dots.push({
      index: i,
      date: d,
      dateKey,
      label,
      cx,
      cy,
      isPast,
      isToday,
      isFuture,
      isSelected,
      checkInCount,
      hasCheckIn
    });
  }

  return {
    cycleDays: safeDays,
    dots,
    activeDaysCount,
    selectedDateKey: effectiveSelectedKey,
    centerHeadline: '我在稳步前进着',
    summaryText: `本周已打卡 ${activeDaysCount} / ${safeDays} 天`
  };
}
```

---

## 10. 决策表 (Decision Table)

| 节点类型 | 条件 | 渲染特征 (已确认) | 交互限制 (已确认) |
| :--- | :--- | :--- | :--- |
| **过去已打卡** (`isPast && hasCheckIn`) | 历史日期且完成 | 实心强调色 (`bg-accent-strong text-white`) | 可点击切换时间线，正常 hover |
| **过去未打卡** (`isPast && !hasCheckIn`) | 历史日期且缺卡 | 浅色底微边框 (`bg-subtle text-muted`) | 可点击切换时间线，正常 hover |
| **今日当前节点** (`isToday`) | 当天锚点 | 醒目主色填充/双环标识 (`fill-card stroke-accent-strong`) | **禁止 hover 变形/放大效果** |
| **未来节点** (`isFuture`) | 未来占位 | 半透明淡灰点 (`fill-subtle/40 text-muted/50`) | 可点击查看空时间线，轻微 hover |
| **任何节点被选中** (`isSelected`) | 当前选中 | **无外部 outline 描边**，通过颜色/字重纯净标定 | 保持清爽极简 |

---

## 11. 正常示例
- **场景**: 7 天周期（周一至周日），今天是周三（$i=2$）：
  - 周一 ($i=0$)：$x = 80 - 72 = 8, y = 85$（最左下），`isPast: true`；
  - 周四 ($i=3$)：$x = 80, y = 85 - 72 = 13$（顶部最高点），`isFuture: true`；
  - 周日 ($i=6$)：$x = 80 + 72 = 152, y = 85$（最右下），`isFuture: true`；
  - 周三 ($i=2$)：`isToday: true`，hover 效果被禁用。

---

## 12. 边界示例
- **边界 1（单天周期 $N=1$）**: $x = cx, y = cy - r$ 位于顶部顶点。
- **边界 2（无选中外框）**: 无论选中哪个节点，均不渲染脉冲动画或外层 outline 圆环。

---

## 13. 测试向量 (Test Vectors)

| 向量 ID | 引用规则 | 输入数据 | 预期输出 |
| :--- | :--- | :--- | :--- |
| **TV-HP-006** | HP-006 | $N=3, r=60, cx=60, cy=80$ | 点 0: $(0, 80)$, 点 1: $(60, 20)$, 点 2: $(120, 80)$ |
| **TV-HP-007** | HP-007 | 周一历史打卡，周二历史未打卡，周三今天 | 周一 `isPast=true, hasCheckIn=true`；周二 `isPast=true, hasCheckIn=false`；周三 `isToday=true` |
| **TV-HP-008** | HP-006, HP-007 | 选中周一 (`selectedDateKey = Mon`) | 周一 `isSelected=true`, 周三 `isSelected=false` |

---

## 14. 不变量 (Invariants)
1. **半圆对称性**: $x_i + x_{N-1-i} = 2cx$ 且 $y_i = y_{N-1-i}$。
2. **状态互斥**: $\forall d \in \text{dots}$, 恰好满足 $\text{isPast} + \text{isToday} + \text{isFuture} = 1$。
3. **坐标有界性**: $\forall d \in \text{dots}, cx - r \le d.cx \le cx + r$ 且 $cy - r \le d.cy \le cy$。

---

## 15. 数据血缘 (Data Lineage)
```text
state.checkIns + selectedDateKey
              │
              ▼ (HP-006, HP-007)
calculateDayDotRing() ──► DayDotRingResult (半圆拱弧几何与状态分层)
```

---

## 16. 使用位置
- `src/features/dashboard/components/HabitProgressRing.tsx` (半圆点阵组件)
- `src/features/dashboard/components/TodayTimeline.tsx` (受 `selectedDateKey` 联动过滤)

---

## 17. 待确认问题
*(当前无阻塞待确认项，已由用户全部明确确认)*
