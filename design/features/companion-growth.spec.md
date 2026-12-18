# Feature Spec: 同行成长体系 (`CG`)

关联 Intent：[companion-growth.intent.md](file:///e:/0Project/item/karma-loop-v3/design/features/companion-growth.intent.md)

---

## 1. 核心规则编号

| 编号 | 层次 | 规则说明 |
| --- | --- | --- |
| `CG-001` | Layer 1/2 融合 | **单一事实源**：同行计划复用现有 `Habit`、`HabitPlan`、`CheckIn`、`HabitCalendar`、`HabitVisualIconId`。禁止新建独立打卡表作为主事实；任何一次打卡只产生一条真实 `CheckIn`。 |
| `CG-002` | Layer 2 关联 | **已有习惯关联与去重**：`HabitPlan` 支持 `linkedHabitIds?: string[]`（引用用户已有的独立习惯或其他计划内的习惯 ID），也支持直接在计划内新建习惯。今日页按 `habit.id` 去重渲染，确保同一习惯无论归属或关联几个计划都只显示一次。移除关联或退出同行空间时，原 `Habit` 与其所有历史 `CheckIn` 完整保留不受损。 |
| `CG-003` | Layer 3 空间 | **同行空间模型**：`CompanionSpace` 包含 `id`、`name`、`agreement`（共同约定）、`inviteCode`（6 位邀请码）、`hostUserId` 及成员列表。成员角色仅分 `host`（召集人，可编辑空间名称/共同约定/邀请码/移出成员）与 `member`（同行伙伴）。所有成员（含 `host`）均以平等方式挂载自己的习惯，可 0 个或多个。支持邀请码加入与主账号一键拉入名下子账号。 |
| `CG-004` | Layer 3 隐私 | **只读投影与最小隐私**：客户端仅将成员**显式挂载到该空间**的习惯摘要（`habitName`、`iconId`、`schedule`、`target`、当前周期 `currentCount`、当前 `streak`、`isFrozen`、最近打卡日期）同步至服务端 `companion_habit_projections` 表。严禁同步或读取成员未挂载的习惯、任何记账记录或时间线明细。 |
| `CG-005` | Layer 3 展示 | **无排行温和视图**：同行空间详情按「我的成长课题」「成员成长进度」「共同约定」三块组织，默认按加入顺序或自定义顺序展示成员卡片，不提供积分排行榜或排名对比。 |
| `CG-006` | Layer 4 激励 | **可选解耦与统一 Karma 结算**：周期激励规则 `CycleIncentiveConfig` 作为可选字段挂在 `HabitPlan.cycleIncentive` 上（个人计划与同行计划均可选配，也可留空关闭）。所有激励均结算为整数 **Karma 点数**，幂等写入 `karmaEntries`（`source.type = 'cycle-incentive'`），直接计入现有总 Karma 余额并可用于心愿商店兑现。 |
| `CG-007` | Layer 4 基础基金 | **基础基金**：配置 `baseReward >= 0`。活跃周期计数 `activeCycleIndex` 从 `1` 起计（冻结周期不计入）。`activeCycleIndex === 1` 时基础基金为 `0`；`activeCycleIndex >= 2` 且本周期非冻结时，无条件发放 `baseReward`。 |
| `CG-008` | Layer 4 持续激励 | **持续激励金**：配置阶梯数组 `streakLadder: number[]`（如 `[1, 3, 6, 10, 15, 21, 28, 36, 45, 55]`）与单期上限 `streakCap >= 0`。当周期内目标达成（计划下所有纳入激励的习惯均达标，或按计划总次数达标）时 `streak += 1`，发放 `min(ladderAt(streak), streakCap)`；未达标且未请假/未冻结时 `streak` 归 `0`，发放 `0`（**温和兜底：绝不倒扣基础基金或历史余额**）。 |
| `CG-009` | Layer 4 超额奖励 | **超额奖励与冷却**：配置 `overachieveReward >= 0` 与 `overachieveExtraCount`（默认 `1`，即超过目标至少 1 次）。在非冷却期（`cooldownRemaining === 0`）达成超额条件时，记录 `pendingOverachieveReward = overachieveReward`、`cooldownRemaining = 1`；在**下一个活跃（非冻结）周期结算时**发放该奖励并清零，且紧邻下周期处于冷却期不可再次触发。 |
| `CG-010` | Layer 4 假条 | **自动假条机制**：配置 `leavePassEarnEveryCheckIns`（默认 `8`，`0` 关闭）与 `leavePassMax`（默认 `3`）。累计每完成对应次数有效打卡自动获 1 张假条（不超过上限）。周期未达标时，若成员主动使用或开启 `autoUseLeavePass` 且持有假条 `>= 1`，消耗 1 张假条：保留 `streak` 不清零，当期不发持续激励金，基础基金照常按 `CG-007` 发放。 |
| `CG-011` | Layer 4 冻结 | **周期冻结机制**：成员可对当前未结算周期或下一周期标记冻结。冻结周期不计入 `activeCycleIndex`，`streak`、`pendingOverachieveReward` 与 `cooldownRemaining` 原样保持，本周期发放 `0` Karma；解除冻结后无缝接续原连胜。 |
| `CG-012` | Layer 4 幂等 | **幂等结算**：每个 `(planId, cycleKey)` 仅结算一次，结算记录持久化于 `HabitPlan.cycleIncentiveState.settlements`（与 `karmaEntries` 的 `source.recordId = "${planId}:${cycleKey}"` 一一对应），避免重复发放。 |

---

## 2. 数据结构扩展（向后兼容现有 `PersistentData`）

### 2.1 现有 `HabitPlan` 轻量扩展（Layer 2 & Layer 4，零破坏）

```ts
export interface CycleIncentiveConfig {
  enabled: boolean
  period: 'weekly' | 'custom-days'
  periodDays?: number                 // custom-days 时生效，3..31
  startedAt: string                   // ISO 日期键 YYYY-MM-DD
  baseReward: number                  // 基础基金（Karma），第 1 活跃周期不生效
  streakLadder: number[]              // 如 [1, 3, 6, 10, 15, 21, 28, 36, 45, 55]
  streakCap: number                   // 持续激励单期封顶
  overachieveReward: number           // 超额奖励（Karma），次周期生效+冷却1周期
  overachieveExtraCount: number       // 默认 1
  leavePassEarnEveryCheckIns: number  // 每累计 N 次打卡获 1 张假条，0=关闭
  leavePassMax: number                // 假条上限，默认 3
  autoUseLeavePass: boolean           // 未达标时是否自动使用假条保连胜
}

export interface CycleIncentiveSettlement {
  cycleKey: string                    // 如 "2026-W50" 或 "C001"
  outcome: 'completed' | 'leave' | 'missed' | 'frozen'
  basePoints: number
  streakPoints: number
  overachievePoints: number
  totalPoints: number
  earnedLeavePasses: number
  usedLeavePass: boolean
  triggeredOverachieve: boolean
  settledAt: string
}

export interface CycleIncentiveState {
  activeCycleIndex: number
  streak: number
  pendingOverachieveReward: number
  cooldownRemaining: number
  leavePasses: number
  checkInRemainder: number
  frozenCycleKeys: string[]
  manualLeaveCycleKeys: string[]
  settlements: CycleIncentiveSettlement[]
}

// 扩展现有 HabitPlan（全部为可选字段，老数据零迁移成本）：
export interface HabitPlan {
  id: string
  name: string
  description?: string
  schedule?: HabitSchedule
  habits: Habit[]
  linkedHabitIds?: string[]           // 关联已有个人习惯 ID（单一事实源）
  companionSpaceId?: string           // 若绑定了同行空间，则存储空间 ID
  cycleIncentive?: CycleIncentiveConfig
  cycleIncentiveState?: CycleIncentiveState
}
```

### 2.2 服务端同行空间表（Layer 3，新增 3 张轻量表）

仅用于**多人同行空间与只读进度投影**（不存真实打卡流水）：

1. `companion_spaces`
   - `id TEXT PRIMARY KEY`
   - `name TEXT NOT NULL`
   - `agreement TEXT NOT NULL DEFAULT ''`（共同约定）
   - `invite_code TEXT NOT NULL UNIQUE`（6 位大写邀请码）
   - `host_user_id TEXT NOT NULL REFERENCES users(id)`
   - `archived_at TEXT`
   - `created_at TEXT NOT NULL`
   - `updated_at TEXT NOT NULL`
2. `companion_members`
   - `space_id TEXT NOT NULL REFERENCES companion_spaces(id) ON DELETE CASCADE`
   - `user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
   - `role TEXT NOT NULL`（`'host' | 'member'`）
   - `display_name TEXT NOT NULL`
   - `joined_at TEXT NOT NULL`
   - `PRIMARY KEY (space_id, user_id)`
3. `companion_habit_projections`
   - `space_id TEXT NOT NULL REFERENCES companion_spaces(id) ON DELETE CASCADE`
   - `user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
   - `habit_id TEXT NOT NULL`（成员自己 `account_data` 里的真实 `Habit.id`）
   - `habit_name TEXT NOT NULL`
   - `icon_id TEXT`
   - `period TEXT NOT NULL`（`daily` / `weekly` / `monthly` / `custom`）
   - `target_count INTEGER NOT NULL`
   - `current_count INTEGER NOT NULL`（当前周期已完成次数）
   - `streak INTEGER NOT NULL DEFAULT 0`
   - `is_frozen INTEGER NOT NULL DEFAULT 0`
   - `last_checkin_at TEXT`
   - `updated_at TEXT NOT NULL`
   - `PRIMARY KEY (space_id, user_id, habit_id)`

---

## 3. 核心算法：纯函数周期结算 (`shared/cycle-incentive-engine.mjs`)

1. **计划内习惯集合解析**：`resolvePlanHabits(plan, allHabits)` 返回 `plan.habits` 与 `plan.linkedHabitIds` 解析后的去重习惯列表（不复制 `CheckIn`）。
2. **周期达标判定**：
   - 计算每个习惯在该 `cycleKey` 时间窗内的真实 `CheckIn` 次数 `count_i` 与目标 `target_i`。
   - **达标 (`completed`)**：计划内至少有 1 个习惯，且每个习惯均满足 `count_i >= target_i`。
   - **超额 (`overachieved`)**：在达标前提下，至少有 1 个习惯（或总打卡次数）超过目标至少 `overachieveExtraCount` 次。
   - **总有效打卡数**：`sum(count_i)` 用于累计自动假条（`leavePassEarnEveryCheckIns`）。
3. **周期结算 (`settleIncentiveCycle(config, prevState, cycleInput)`)**：
   - 冻结 -> `payout = 0`，状态不变。
   - 活跃周期 -> `nextActiveIndex = activeCycleIndex + 1`；`base = nextActiveIndex >= 2 ? baseReward : 0`；先兑现 `pendingOverachieveReward`；再按达标 / 假条 / 未达标更新 `streak` 与 `streakPoints`；最后按冷却状态判定是否触发新超额奖（次周期生效 + 冷却 1 周期）。
4. **惰性幂等结算**：用户打开应用或习惯页时，对所有 `cycleIncentive.enabled === true` 的计划检查已结束但未结算的周期，按顺序结算并一次性写入 `karmaEntries` 与 `cycleIncentiveState.settlements`。

---

## 4. 服务端 API 契约（Layer 3 同行空间）

| 方法与路径 | 说明 |
| --- | --- |
| `GET /api/companion-spaces` | 获取当前用户加入的所有同行空间摘要（含成员数、共同约定） |
| `POST /api/companion-spaces` | 创建同行空间（自动成为 `host` 并生成 6 位邀请码） |
| `POST /api/companion-spaces/join` | 通过 6 位邀请码加入同行空间 |
| `POST /api/companion-spaces/:id/members/subaccount` | 主账号将名下子账号拉入同行空间 |
| `GET /api/companion-spaces/:id` | 获取同行空间详情：共同约定、成员列表与各成员挂载习惯的只读进度投影 |
| `PATCH /api/companion-spaces/:id` | 仅 `host` 可更新空间名称、共同约定、重置邀请码或归档 |
| `PUT /api/companion-spaces/:id/my-projections` | 成员同步自己挂载到该空间的习惯摘要投影（打卡/关联变更时由前端静默上报） |
| `DELETE /api/companion-spaces/:id/members/me` | 退出同行空间（同时清理本人投影，**不删除**本地原习惯与历史打卡） |

---

## 5. 验收场景

- **AC-CG-01（单人可选激励）**：用户给一个普通个人 `HabitPlan` 开启周期激励（如减肥示例：基础 100 / 连胜 1,3,6,10 上限 100 / 超额 50 / 自动假条 / 冻结），无需创建同行空间即可正常预览并结算 Karma 点数。
- **AC-CG-02（已有习惯关联与单一事实）**：用户将已有的“跑步”习惯关联到同行计划；在「今日」页只看到 1 条“跑步”卡片；打卡 1 次只产生 1 条 `CheckIn`；取消关联或退出同行空间后，原习惯与所有历史记录毫发无损。
- **AC-CG-03（同行空间无激励纯陪伴）**：家长与孩子加入同一同行空间（不开启周期激励），各自挂载不同习惯和不同目标；空间详情页清晰展示「我的成长课题」「成员成长进度」「共同约定」，无排行榜，且互不可见对方记账与未挂载习惯。
- **AC-CG-04（同行空间 + 可选激励组合）**：同行空间成员各自为该计划开启周期激励，按各自周期目标独立结算 Karma，不强迫同目标。
- **AC-CG-05（导航与页面融合）**：保持现有 5 项底部导航；习惯页中个人计划与同行计划并列展示（同行计划带轻量成员标识），选中后可进入同行空间详情；记录页与时间线完全沿用现有逻辑。
- **AC-CG-06（算法边界）**：首活跃周期基础基金为 0、第 2 周期起发放基础基金、超额奖次周期发放且冷却 1 周期、假条保连胜不发持续奖、冻结不发奖不中断连胜、未达标温和清零连胜不倒扣基础基金、同一周期幂等只入账一次。
