# Calculation Spec: Karma 积分结算规则规范 (Karma Calculation Spec)

## 1. 计算目的
- **[产品规则]** 规范 Karma 积分系统的核心结算算法，包括账户当前余额 (`KarmaTotal`) 与当日净变动 (`TodayKarma`) 的派生逻辑。
- **[产品规则]** 确保打卡、撤销及未来多维事件产生的积分变动具备确定性与可追溯性。

---

## 2. 输入实体与字段

### 2.1 输入参数定义
| 字段 | 类型 | 来源 | 说明 |
| :--- | :--- | :--- | :--- |
| `checkIns` | `CheckIn[]` | `state.checkIns` | 包含 `id`, `habitId`, `occurredAt`, `karmaPoints` 的打卡事实 |
| `karmaEntries` | `KarmaEntry[]` | `state.karmaEntries` | 记账、事件和商城兑换生成的 Karma 快照事实 |
| `baseKarmaTotal` | `number` | `mocks/todayData.ts` (126) | **[代码事实/原型Mock]** 初始基准总分 |
| `baseTodayKarma` | `number` | `mocks/todayData.ts` (8) | **[代码事实/原型Mock]** 初始基准今日分 |
| `now` | `Date` | 运行时显式传入 | 判定“今日”的参考时间基准 |

---

## 3. 输出结构

```typescript
export interface KarmaCalculationResult {
  karmaTotal: number     // 账户当前可用余额
  todayKarma: number     // 今日净变动
  todayRecordsCount: number // 今日打卡与记账/事件 Karma 条目的合计条数（含零分条目；不含商城兑换）
}
```

---

## 4. 数据来源
- 基础静态值来自 `mocks/todayData.ts`。
- 动态事实流来自 Store 中的 `checkIns: CheckIn[]` 与 `karmaEntries: KarmaEntry[]`。

---

## 5. 原始事实与派生数据
- **原始事实 (Raw Facts)**:
  - 每次习惯打卡记录 `CheckIn`（包含单次奖励积分 `karmaPoints`）。
  - 每次记账/事件提交对应的 `KarmaEntry`（包含提交时标签合计快照），以及每次商城兑换的负值 `KarmaEntry`。
- **派生数据 (Derived Data)**:
  - `selectKarmaTotal` 与 `selectTodayKarma` 计算结果。

---

## 6. 前置条件
- `CheckIn.karmaPoints` 默认为非负整数；`KarmaEntry.points` 可为正整数、负整数或 `0`；字段若为 `undefined`，防御性视为 0。

---

## 7. 过滤条件
- **今日范围过滤 (KC-001)**:
  对两类事实均使用 `getLocalDateKey(fact.occurredAt) === getLocalDateKey(now)`。

---

## 8. 计算公式与规则定义

- **【规则 KC-001】今日日期判定规则**:
  $$\text{IsToday}(t, \text{now}) = (\text{formatLocalYMD}(t) = \text{formatLocalYMD}(\text{now}))$$

- **【规则 KC-002】总 Karma 积分派生公式**:
  $$\text{KarmaTotal} = \text{baseKarmaTotal} + \sum_{c \in \text{checkIns}} c.\text{karmaPoints} + \sum_{e \in \text{karmaEntries}} e.\text{points}$$

- **【规则 KC-003】今日 Karma 积分派生公式**:
  $$\text{TodayKarma} = \text{baseTodayKarma} + \sum_{c \in \text{checkIns} \land \text{IsToday}(c.\text{occurredAt}, \text{now})} c.\text{karmaPoints} + \sum_{e \in \text{karmaEntries} \land \text{IsToday}(e.\text{occurredAt}, \text{now})} e.\text{points}$$

- **【规则 KC-004】撤销等额冲销规则**:
  当移除打卡记录 $c_{\text{undo}}$ 时：
  $$\Delta \text{KarmaTotal} = - c_{\text{undo}}.\text{karmaPoints}$$
  $$\Delta \text{TodayKarma} = \begin{cases} - c_{\text{undo}}.\text{karmaPoints}, & \text{if } \text{IsToday}(c_{\text{undo}}.\text{occurredAt}, \text{now}) \\ 0, & \text{otherwise} \end{cases}$$

- **【规则 KC-005】记录 Karma 快照规则**:
  记账与事件的标签 Karma 只从关联 `KarmaEntry.points` 参与汇总，不得按当前 `Tag` 配置动态重算。

- **【规则 KC-006】商城兑换口径**:
  商城兑换的负值 `KarmaEntry` 参与 `KC-002` 和 `KC-003`，使余额和兑换当天的 `TodayKarma` 减少；它不属于打卡、记账或事件，`todayRecordsCount` 不计入该条目。

---

## 9. 分步伪代码 (Step-by-step Pseudocode)

```typescript
// 纯函数：计算 Karma 统计状态
export function calculateKarmaSummary(
  checkIns: CheckIn[],
  karmaEntries: KarmaEntry[],
  baseKarmaTotal: number = 0,
  baseTodayKarma: number = 0,
  now: Date = new Date()
): KarmaCalculationResult {
  // 1. 分别累加打卡、记账/事件与商城兑换的 Karma 快照
  const checkInTotal = checkIns.reduce((acc, c) => acc + (c.karmaPoints ?? 0), 0);
  const entryTotal = karmaEntries.reduce((acc, e) => acc + (e.points ?? 0), 0);

  // 2. 分别过滤今日事实并累加
  const todayCheckIns = checkIns.filter(c => isToday(c.occurredAt, now));
  const todayEntries = karmaEntries.filter(e => isToday(e.occurredAt, now));
  const todayCheckInPoints = todayCheckIns.reduce((acc, c) => acc + (c.karmaPoints ?? 0), 0);
  const todayEntryPoints = todayEntries.reduce((acc, e) => acc + (e.points ?? 0), 0);

  return {
    karmaTotal: baseKarmaTotal + checkInTotal + entryTotal,
    todayKarma: baseTodayKarma + todayCheckInPoints + todayEntryPoints,
    todayRecordsCount: todayCheckIns.length + todayEntries.filter(e => e.source.type !== 'shop').length
  };
}
```

---

## 10. 决策表 (Decision Table)

| 规则编号 | 动作类型 | 是否今日发生 | `karmaPoints` | $\Delta \text{TodayKarma}$ | $\Delta \text{KarmaTotal}$ |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **KC-DT-01** | 新增打卡 (`addCheckIn`) | 是 | $P$ | $+P$ | $+P$ |
| **KC-DT-02** | 新增打卡 (`addCheckIn`) | 否 (补卡) | $P$ | $0$ | $+P$ |
| **KC-DT-03** | 撤销打卡 (`undoCheckIn`) | 是 | $P$ | $-P$ | $-P$ |
| **KC-DT-04** | 撤销打卡 (`undoCheckIn`) | 否 | $P$ | $0$ | $-P$ |
| **KC-DT-05** | 新增记账/事件 `KarmaEntry` | 是 | $P$（可为负数或 0） | $+P$ | $+P$ |
| **KC-DT-06** | 新增记账/事件 `KarmaEntry` | 否 | $P$（可为负数或 0） | $0$ | $+P$ |
| **KC-DT-07** | 新增商城兑换 `KarmaEntry` | 是 | $-P$（$P>0$） | $-P$ | $-P$ |

---

## 11. 正常示例
- **初始**: `baseTotal = 126`, `baseToday = 8`。
- **打卡**: 用户打卡早睡（`karmaPoints = 5`）。
  - `KarmaTotal = 126 + 5 = 131`
  - `TodayKarma = 8 + 5 = 13`
- **撤销**: 用户撤销早睡打卡。
  - `KarmaTotal = 131 - 5 = 126`
  - `TodayKarma = 13 - 5 = 8`

---

## 12. 边界示例
- **边界 1（空数据初值）**: 若无 Mock，基准为 0，初始积分为 0，不发生异常。
- **边界 2（积分缺失容错）**: 若 `karmaPoints` 为 `null/undefined`，防御按 0 分处理，避免计算得到 `NaN`。

---

## 13. 测试向量 (Test Vectors)

| 向量 ID | 引用规则 | 输入数据 | 预期输出 |
| :--- | :--- | :--- | :--- |
| **TV-KC-001** | KC-002, KC-003 | `baseTotal=100, baseToday=0`, 今日打卡 +5 | `karmaTotal=105, todayKarma=5` |
| **TV-KC-002** | KC-004 | 撤销上述 +5 打卡 | `karmaTotal=100, todayKarma=0` |
| **TV-KC-003** | KC-003 | 跨天打卡（`occurredAt` 为昨天）+5 | `karmaTotal=105, todayKarma=0` |
| **TV-KC-004** | KC-002 | 打卡项中 `karmaPoints: undefined` | `karmaTotal=100` (安全降级) |
| **TV-KC-005** | KC-002, KC-003, KC-005 | `baseTotal=100, baseToday=0`，今日打卡 `+5`、今日记录条目 `-2` | `karmaTotal=103, todayKarma=3, todayRecordsCount=2` |
| **TV-KC-006** | KC-002, KC-003, KC-005 | `baseTotal=100, baseToday=0`，今日零分条目、昨日条目 `+3` | `karmaTotal=103, todayKarma=0, todayRecordsCount=1` |
| **TV-KC-007** | KC-002, KC-003, KC-006 | `baseTotal=100, baseToday=0`，今日商城兑换条目 `-8` | `karmaTotal=92, todayKarma=-8, todayRecordsCount=0` |

---

## 14. 不变量 (Invariants)
1. **增量守恒**: 撤销任何打卡必然等值回退新增时赋予的 Karma。
2. **来源守恒**: 汇总只累加 `checkIns.karmaPoints` 与 `karmaEntries.points`，同一记录不得再按当前标签配置重复计分。

---

## 15. 数据血缘 (Data Lineage)
```text
state.checkIns ─────┐
                    ├──► calculateKarmaSummary(KC-002, KC-003, KC-005)
state.karmaEntries ─┘                    │
                                         ├──► selectKarmaTotal / selectTodayKarma
                                         └──► todayRecordsCount
                                                      │
                                                      ▼
                                             TodaySummary 视觉呈现
```

---

## 16. 使用位置
- `src/stores/usePrototypeStore.ts` (`selectKarmaTotal`, `selectTodayKarma`)
- `src/features/dashboard/components/TodaySummary.tsx`

---

## 17. 当前未处理情况
- 基于消费金额或事件类型自动计分；本任务只按标签计分。
- `KarmaEntry`、记账和事件事实的跨刷新持久化。

---

## 18. 待确认问题
- **[待确认-KC-01]** 未来是否支持手动调整积分（如管理员修正或初始积分设定）？
- **[待确认-KC-02]** 积分是否有过期机制（如年度清零）？
