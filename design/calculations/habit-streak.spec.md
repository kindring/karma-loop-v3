# Calculation Spec：习惯周期连胜与 Karma 加成算法

## 状态与范围

- 已确认，可实现。用户于 2026-11-30 确认本 Spec 与 `design/features/habit-streak.intent.md`；规则编号为 `HS-001` 至 `HS-007`。
- 本 Spec 定义习惯连胜配置字段、纯函数连胜计算、打卡／计时分值结算快照与展示口径；沿用 `CR-001`～`CR-006`、`KC-002`～`KC-004`、`TA-002`～`TA-003`。

## 数据契约

`Habit`（`src/types/domain.ts`）新增两个可选字段：

```typescript
export interface Habit {
  // ...既有字段不变
  streakBonusPerPeriod?: number // 每连续达标 1 个完整周期的额外 Karma 加成（正整数；缺省表示关闭）
  streakBonusCap?: number       // 封顶阶数（正整数，如 5 或 10；缺省表示关闭）
}
```

- 仅当 `streakBonusPerPeriod >= 1 && streakBonusCap >= 1`（均为正整数）时视为已开启连胜加成；其余情况（含旧数据缺省字段）视为关闭，额外加成恒为 `0`，无需数据迁移。
- 随 `Habit` 自动参与既有 LocalStorage 持久化、账号同步、三方合并与 JSON 备份恢复。

## 规则

- **HS-001 有效周期与窗口步进**：沿用 `CR-001`、`CR-002`，计划内习惯的有效周期取所属 `plan.schedule`（缺省按 `week`），独立习惯取 `habit.schedule`。使用设备本地日历构造半开周期窗口 `[start, end)`，向前步进上一完整周期时按本地日历递减：
  - `day`：前一日 00:00 至当日 00:00
  - `week`：上周一 00:00 至本周一 00:00
  - `month`：上月 1 日 00:00 至本月 1 日 00:00
  禁止使用固定毫秒减法（避免夏令时与大小月误差）。
- **HS-002 连续达标周期数 (`completedStreak`)**：对目标习惯筛选 `c.habitId === habit.id` 的全部 `CheckIn`。若 `habit.target.count <= 0` 或无任何早于当前周期起点 `currentStart` 的打卡，返回 `0`。否则从当前周期的前一个完整周期开始逐期回溯：按 `CR-003` 计算该窗口进度（`completion-days` 取不同本地日期键数，`check-in-count` 取条数）；若 `progress >= habit.target.count` 则 `completedStreak += 1` 并继续回溯更早一期，一旦某期未达标或窗口已早于该习惯最早打卡时刻即停止。
- **HS-003 生效时机与中断归零**：`completedStreak` 仅统计**已结束的完整前置周期**，因此：
  - 当前周期内是否刚刚达标，不改变当前周期内剩余打卡的连胜加成（于下个周期生效）；
  - 只要上一个已结束完整周期未达标，`completedStreak = 0`，当前周期连胜加成恢复为 `0`；
  - 撤销上一完整周期的打卡使该期跌回未达标时，后续在当前周期产生的新打卡立即按重算后的 `completedStreak = 0` 计分，不追溯修改已落盘的历史 `CheckIn.karmaPoints`。
- **HS-004 阶梯加成与封顶公式**：
  - 设 `enabled = isPositiveInt(streakBonusPerPeriod) && isPositiveInt(streakBonusCap)`；
  - 若 `!enabled`，`effectiveSteps = 0`，`bonusPoints = 0`；
  - 若 `enabled`，`effectiveSteps = min(completedStreak, streakBonusCap)`，`bonusPoints = effectiveSteps * streakBonusPerPeriod`；
  - `effectiveKarmaPoints = habit.karmaPoints + bonusPoints`。
  - 即使 `habit.karmaPoints <= 0`，若用户显式开启连胜加成，仍按同一公式叠加非负 `bonusPoints`；默认关闭时不产生任何影响。
- **HS-005 结算快照与撤销守恒**：
  - 普通／计数打卡 `addCheckIn`：按打卡时刻 `now` 派生的 `effectiveKarmaPoints` 写入 `CheckIn.karmaPoints`；Toast 在 `bonusPoints > 0` 时展示实际获得总分与连胜来源（如 `Karma +6（含连胜 +1）`）。
  - 计时习惯 `startHabitTimer`：按启动时刻 `now` 派生的 `effectiveKarmaPoints` 写入 `TimedActivity.rewardPoints` 快照，沿用 `TA-002`（开始奖励写 `KarmaEntry`）、`TA-003`（结束奖励写 `CheckIn.karmaPoints`）及 `TA-005`（取消回退）。
  - 补录计时习惯 `backfillTimedActivity`：按其结算归属时刻（`rewardTiming === 'start' ? start : end`）派生 `effectiveKarmaPoints` 写入 `rewardPoints`。
  - 撤销打卡（`undoCheckIn`）或删除计时（`deleteTimedActivity`）继续按既有快照值等额冲销（`KC-004`），不需额外补偿逻辑。
- **HS-006 表单配置与校验**：在 `HabitFormModal` 的「更多设置」→「单次打卡 Karma 奖励」下方增加「开启连胜加成」勾选框（默认关闭）。开启后显示「每周期加成」（正整数，默认 `1`）与「封顶阶数」（正整数，默认 `5`，可自由填写如 `5`、`10` 等正整数）两个输入，以及一行实时上限说明（如 `连续达标后下周期起每次额外 +1，封顶 +5`）。关闭时提交 `streakBonusPerPeriod: undefined, streakBonusCap: undefined`。非法值（空、0、负数、小数）阻止提交并展开「更多设置」提示。编辑已开启连胜的习惯时自动展开「更多设置」并回显原值。
- **HS-007 列表与卡片展示**：
  - 首页 `HabitItem` 与习惯页 `HabitCard` 的单次 Karma 展示改为 `effectiveKarmaPoints`；
  - 仅当 `bonusPoints > 0` 时，紧邻 Karma 展示紧凑连胜标识（如 `连胜 2 周 +2` / `连胜 3 天 +3` / `连胜 1 月 +1`）；
  - 未开启连胜或当前 `bonusPoints === 0` 时不增加额外标签，保持首页与习惯页简洁及 320px 手机无横向溢出。

## 纯函数伪代码

```typescript
export interface HabitStreakResult {
  enabled: boolean
  completedStreak: number
  effectiveSteps: number
  bonusPoints: number
  effectiveKarmaPoints: number
  period: HabitPeriod
}

function previousWindowStart(period: HabitPeriod, currentStart: Date): Date {
  if (period === 'day') return new Date(currentStart.getFullYear(), currentStart.getMonth(), currentStart.getDate() - 1)
  if (period === 'week') return new Date(currentStart.getFullYear(), currentStart.getMonth(), currentStart.getDate() - 7)
  return new Date(currentStart.getFullYear(), currentStart.getMonth() - 1, 1)
}

export function calculateHabitStreak(
  habit: Habit,
  checkIns: CheckIn[],
  now: Date = new Date(),
  effectiveSchedule: HabitSchedule = habit.schedule,
): HabitStreakResult {
  const period = effectiveSchedule.period
  const perPeriod = Number.isSafeInteger(habit.streakBonusPerPeriod) && (habit.streakBonusPerPeriod ?? 0) >= 1
    ? habit.streakBonusPerPeriod! : 0
  const cap = Number.isSafeInteger(habit.streakBonusCap) && (habit.streakBonusCap ?? 0) >= 1
    ? habit.streakBonusCap! : 0
  const enabled = perPeriod > 0 && cap > 0

  const habitCheckIns = checkIns.filter((item) => item.habitId === habit.id)
  const { start: currentStart } = periodWindow(period, now)
  const priorCheckIns = habitCheckIns
    .map((item) => ({ item, ms: new Date(item.occurredAt).getTime() }))
    .filter((entry) => Number.isFinite(entry.ms) && entry.ms < currentStart.getTime())

  let completedStreak = 0
  if (habit.target.count > 0 && priorCheckIns.length > 0) {
    const earliestMs = Math.min(...priorCheckIns.map((entry) => entry.ms))
    let windowEnd = currentStart
    while (windowEnd.getTime() > earliestMs) {
      const windowStart = previousWindowStart(period, windowEnd)
      const inWindow = priorCheckIns.filter(
        (entry) => entry.ms >= windowStart.getTime() && entry.ms < windowEnd.getTime(),
      )
      const progress = habit.target.type === 'completion-days'
        ? new Set(inWindow.map((entry) => getLocalDateKey(entry.item.occurredAt))).size
        : inWindow.length
      if (progress < habit.target.count) break
      completedStreak += 1
      windowEnd = windowStart
    }
  }

  const effectiveSteps = enabled ? Math.min(completedStreak, cap) : 0
  const bonusPoints = effectiveSteps * perPeriod
  return {
    enabled,
    completedStreak,
    effectiveSteps,
    bonusPoints,
    effectiveKarmaPoints: habit.karmaPoints + bonusPoints,
    period,
  }
}
```

## 测试向量

| 向量 ID | 规则 | 场景与输入 | 预期输出 |
| :--- | :--- | :--- | :--- |
| **TV-HS-001** | HS-002, HS-004 | 周目标 3 天，基础 `+5`，加成 `+1`，封顶 `5`；仅上周达标 3 天，本周打卡 | `completedStreak=1, bonusPoints=1, effectiveKarmaPoints=6` |
| **TV-HS-002** | HS-004 | 同上配置，连续 7 周达标后在第 8 周打卡 | `completedStreak=7, effectiveSteps=5, bonusPoints=5, effectiveKarmaPoints=10` |
| **TV-HS-003** | HS-003 | 第 1、2 周达标，第 3 周仅完成 2/3 天，第 4 周打卡 | `completedStreak=0, bonusPoints=0, effectiveKarmaPoints=5` |
| **TV-HS-004** | HS-001, HS-002 | 每日习惯目标 1 次（连续 3 天）与每月习惯目标 10 次（跨闰年 2 月与 3 月连续 2 月） | 日习惯 `completedStreak=3`；月习惯 `completedStreak=2` |
| **TV-HS-005** | HS-003, HS-005 | 本周尚无前置连胜但在周三达到周目标，周四再打卡；以及打卡后撤销 | 周四仍为 `bonusPoints=0`（下周起生效）；含连胜的打卡撤销后总 Karma 精准等额扣减 |
| **TV-HS-006** | HS-004, HS-006 | 旧习惯未配置连胜字段，或关闭开关后保存 | `enabled=false, bonusPoints=0, effectiveKarmaPoints=habit.karmaPoints` |

## 不变量

1. 未开启连胜加成的习惯（含所有旧数据），单次打卡 Karma 与现有行为完全一致。
2. 任意打卡撤销后，总 Karma 变化精确等于该条 `CheckIn.karmaPoints` 的相反数（包含当时的连胜加成）。
3. 连胜计算是纯函数，不修改 `CheckIn`、`KarmaEntry` 或历史积分快照。

## 已确认补充：历史目标快照与不追溯旧周期（2026-12-01）

本节扩展 `HS-002`，解决习惯中途变更目标时按当前目标重算历史周期导致连胜失真的问题；不修改当前周期进度展示（`CR-003`）、历史 `CheckIn` 或既有 Karma 快照。

### 复杂度升级门（`Habit` 新增可选字段）

1. **当前具体问题**：`Habit` 目前仅保存最新 `target`，当用户将目标从「每周 2 次」改为「每周 3 次」（或反之）时，纯函数用最新 `target` 回算旧周期，会把原本达标的旧周期判为未完成，或把原本未达标的旧周期误判为完成。
2. **对应需求**：用户明确要求旧习惯开启连胜时纳入旧打卡历史，且中途修改周次数等目标后，旧周期仍按当时目标判定连胜，互不影响。
3. **最简单方案为什么不足**：不存储任何历史目标信息时，系统无法从最新 `Habit.target` 还原此前各周期生效的目标；若仅存一个布尔连胜缓存，撤销旧打卡或中途补录时会产生脏状态。
4. **不升级的现实后果**：用户每次循序渐进调高目标（如 2 次→3 次）都会瞬间清零历史连胜，或调低目标凭空刷出连胜，违背温和激励与事实一致原则。

### 数据契约补充

`Habit`（`src/types/domain.ts`）新增可选字段：

```typescript
export interface HabitTargetHistoryEntry {
  untilDateKey: string // 本地 YYYY-MM-DD；表示该目标适用于所有结束边界 <= untilDateKey 的历史完整周期
  target: HabitTarget  // 变更前生效的目标快照
}

export interface Habit {
  // ...既有字段不变
  targetHistory?: HabitTargetHistoryEntry[]
}
```

- 仅当习惯目标发生变更时才按需写入；从未改过目标的新旧习惯该字段为 `undefined`，零迁移成本。
- 随 `Habit` 自动走既有 LocalStorage、账号同步、三方合并与 JSON 导出恢复。

### 规则

- **HS-008 目标变更记录**：在 `updateHabit` 中，若更新后的 `target.type !== original.target.type || target.count !== original.target.count`（无论当前是否已开启连胜加成，含“开启连胜并同步改目标”的同一次保存）：
  - 取变更前习惯有效周期的当前周期起点本地日期键 `cutoffKey = getLocalDateKey(periodWindow(originalEffectivePeriod, now).start)`；
  - 若 `original.targetHistory` 中尚无 `untilDateKey === cutoffKey` 的记录，则追加 `{ untilDateKey: cutoffKey, target: { ...original.target } }` 并按 `untilDateKey` 升序保持；
  - 若同一周期内再次修改目标（已存在 `untilDateKey === cutoffKey`），保留已有记录不覆盖，确保上一个已结束周期仍锁定在该周期结束时原本的目标；
  - 仅修改名称、图标、备注、标签或连胜开关／参数而不改 `target` 时，不写入 `targetHistory`。
- **HS-009 历史周期目标解析与旧历史纳入**：
  - 旧习惯开启连胜加成后，`calculateHabitStreak` 仍从其全部既有历史 `CheckIn` 回溯计算 `completedStreak`；
  - 回溯每个已结束历史窗口 `[windowStart, windowEnd)` 时，令 `windowEndKey = getLocalDateKey(windowEnd)`；
  - 在 `habit.targetHistory`（按 `untilDateKey` 升序）中查找**第一条**满足 `windowEndKey <= entry.untilDateKey` 的记录：
    - 命中时，以 `entry.target`（同时包含当时的 `type` 与 `count`）按 `CR-003` 判定该历史窗口是否达标；
    - 未命中（或 `targetHistory` 为空）时，以当前 `habit.target` 判定。
  - **事实边界**：本功能上线前就已经发生过的历史目标修改无原始日志可追溯，旧习惯首次启用时按其当前目标回溯既有打卡；此后所有目标改动均按 `HS-008` 完整保留。若习惯所属周期类型本身（`day`／`week`／`month`）被切换，沿用 `CR-001` 按新有效周期划分窗口。

### 验收向量补充

| 向量 ID | 规则 | 场景与输入 | 预期输出 |
| :--- | :--- | :--- | :--- |
| **TV-HS-007** | HS-009 | 旧习惯无 `targetHistory`，此前连续 2 周各打卡 2 次（目标每周 2 次），本周开启连胜加成 | 立即继承旧历史：`completedStreak=2, bonusPoints=2` |
| **TV-HS-008** | HS-008, HS-009 | 接上例，本周将目标从每周 2 次改为每周 3 次（含与开启连胜同次提交） | 记录 `untilDateKey=本周一, target=2次`；前 2 周仍按 2 次达标，`completedStreak=2`；下周起对本周按 3 次判定 |
| **TV-HS-009** | HS-008, HS-009 | 上周目标每周 3 次仅打卡 2 次（未达标），本周将目标下调为每周 2 次 | 记录 `untilDateKey=本周一, target=3次`；上周仍按 3 次判为未达标，`completedStreak=0` |
| **TV-HS-010** | HS-008, HS-009 | 同一周内先将目标从 2 次改为 3 次，次日又改为 4 次；以及跨两周连续改目标（2→3→4） | 同周二次修改不覆盖旧周快照（旧周仍按 2 次）；跨周多段历史分别按各自对应周的目标判定 |

## 待确认问题

- 无。用户于 2026-12-01 回复“符合预期”，已确认可实现。
