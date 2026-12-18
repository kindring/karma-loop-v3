# Feature Spec: 家庭 / 组队挑战与周期激励体系 (`FCH`)

关联 Intent：[family-challenge.intent.md](file:///e:/0Project/item/karma-loop-v3/design/features/family-challenge.intent.md)

## 1. 核心规则编号

| 编号 | 规则说明 |
| --- | --- |
| `FCH-001` | **小组与角色模型**：每个小组有 1 位 `manager`（创建者）与若干 `participant`。`manager` 可通过 `participating` 标志选择仅监督（`false`）或同时参与打卡（`true`）。支持通过 6 位大写字母数字邀请码加入，也支持主账号一键将名下已启用的子账号加入小组。 |
| `FCH-002` | **最小隐私隔离**：小组 API 仅返回该小组内的成员昵称/邮箱脱敏显示、打卡进度、连胜、假条、冻结状态及挑战结算流水；严禁读取或暴露成员 `account_data` 中的其他习惯、日常记账或时间线。 |
| `FCH-003` | **统一 Karma 结算**：所有挑战奖励均以整数 Karma 点数结算，幂等写入成员在 `account_data` 中的 `karmaEntries`（`source.type = 'challenge'`），同时持久化在服务端 `challenge_settlements` 表防重复发放。 |
| `FCH-004` | **自定义周期定义**：支持 `weekly`（自然周，周一 00:00 至周日 23:59）或 `custom_days`（以小组 `startedAt` 起每 `periodDays` 天为一周期，范围 `3..31` 天）。每周期目标打卡次数 `targetCount`（`1..31`）。 |
| `FCH-005` | **基础基金规则**：`baseReward >= 0`。活跃周期计数 `activeCycleIndex` 从 1 开始递增（冻结周期不计入 `activeCycleIndex`）。当 `activeCycleIndex === 1` 时基础基金为 `0`；当 `activeCycleIndex >= 2` 且本周期非冻结时，发放 `baseReward`。 |
| `FCH-006` | **持续激励金规则**：支持配置递增阶梯 `streakLadder: number[]`（如 `[1, 3, 6, 10, 15, 21, 28, 36, 45, 55]`，若未显式提供完整数组则按最后两项差值线性外推或取最后一项）与封顶值 `streakCap`（`>= 0`）。周期达标（`checkInCount >= targetCount`）时 `streak += 1`，当期发放 `min(ladderValue(streak), streakCap)`；未达标且未使用假条/未冻结时，`streak` 归 `0`，当期持续激励为 `0`。 |
| `FCH-007` | **超额奖励规则**：配置 `overachieveReward >= 0` 与 `overachieveThreshold`（默认 `targetCount + 1`）。当某活跃周期满足 `checkInCount >= overachieveThreshold` 且本周期**不在冷却期**（`cooldownRemaining === 0`）且当前无待发放超额奖时：标记 `pendingOverachieveReward = overachieveReward`、`cooldownRemaining = 1`。**在下一个活跃（非冻结）周期结算时**发放 `pendingOverachieveReward` 并将其清零，同时将 `cooldownRemaining` 减 1（即触发后的紧邻下周期不可再次触发，下下周期起恢复可触发）。 |
| `FCH-008` | **温和兜底（无倒扣）**：未达标且无假条、未冻结时，仅将 `streak` 清零，不倒扣 `baseReward` 及历史 Karma 余额。 |
| `FCH-009` | **自动假条机制**：配置 `leavePassEarnEveryCheckIns`（默认 `8`，`0` 表示关闭）与 `leavePassMax`（默认 `3`）。成员每累计完成 `leavePassEarnEveryCheckIns` 次有效挑战打卡，自动获得 `1` 张假条（不超过 `leavePassMax`）。某周期未达标时，若成员已标记使用假条（或开启 `autoUseLeavePass` 且持有假条 `>= 1`），消耗 `1` 张假条：本周期不发持续激励金，但**保留 `streak` 不清零**，且计入活跃周期（基础基金照常按 `FCH-005` 规则发放）。 |
| `FCH-010` | **周期冻结机制**：成员可对当前未结算周期或下一周期申请冻结（`manager` 可直接批准或配置为无需审批自动生效）。冻结周期结算时：`base = 0`、`streakBonus = 0`、`overachievePayout = 0`、`activeCycleIndex` 不递增、`streak` 保持不变、`pendingOverachieveReward` 与 `cooldownRemaining` 保持不变。 |
| `FCH-011` | **幂等周期结算**：服务端按 `(groupId, userId, cycleKey)` 唯一约束执行周期结算，支持成员查看小组时惰性触发对已结束周期的结算；同一周期绝不重复发放 Karma。 |
| `FCH-012` | **防刷与数据一致性**：所有挑战打卡、假条消耗、冻结与周期结算均以服务端为唯一权威（类似现有商店核销 `shop.mjs` 的服务端保护模式），普通前端 `PUT /api/data` 同步不得伪造或篡改 `source.type = 'challenge'` 的历史流水。 |

---

## 2. 纯函数周期结算算法伪代码

所有核心计算抽离为无副作用纯函数模块 `shared/challenge-engine.mjs`（前后端共用，便于展示“本期预计奖励”与服务端权威结算结果 100% 一致）：

```js
/**
 * 输入：
 * - rule: {
 *     targetCount,
 *     baseReward,
 *     streakLadder,            // 例如 [1, 3, 6, 10, 15, 21, 28, 36, 45, 55]
 *     streakCap,               // 例如 100
 *     overachieveReward,       // 例如 50
 *     overachieveThreshold,    // 默认 targetCount + 1
 *     leavePassEarnEveryCheckIns, // 例如 8
 *     leavePassMax,            // 例如 3
 *     autoUseLeavePass,        // boolean
 *   }
 * - prevState: {
 *     activeCycleIndex,        // 已完成的活跃周期数（初始 0）
 *     streak,                  // 当前连胜周期数（初始 0）
 *     pendingOverachieveReward,// 上期触发、待本期发放的超额奖（初始 0）
 *     cooldownRemaining,       // 剩余冷却周期数（0 或 1）
 *     leavePasses,             // 当前持有假条数（初始 0）
 *     checkInRemainder,        // 距下一张假条的已累计打卡余数（初始 0）
 *   }
 * - cycleInput: {
 *     checkInCount,            // 本周期有效打卡次数
 *     isFrozen,                // 本周期是否冻结
 *     manualUseLeavePass,      // 成员是否主动使用假条
 *   }
 */
function settleCycle(rule, prevState, cycleInput) {
  // 1. 冻结周期：所有计数原样冻结，发放 0
  if (cycleInput.isFrozen) {
    return {
      outcome: 'frozen',
      payout: { base: 0, streak: 0, overachieve: 0, total: 0 },
      earnedLeavePasses: 0,
      usedLeavePass: false,
      triggeredOverachieve: false,
      nextState: { ...prevState },
    }
  }

  // 2. 先累计本周期打卡获得的假条（本周期内攒够的假条可用于后续周期）
  let earnedLeavePasses = 0
  let checkInRemainder = prevState.checkInRemainder + cycleInput.checkInCount
  let leavePasses = prevState.leavePasses
  if (rule.leavePassEarnEveryCheckIns > 0) {
    const rawEarned = Math.floor(checkInRemainder / rule.leavePassEarnEveryCheckIns)
    checkInRemainder = checkInRemainder % rule.leavePassEarnEveryCheckIns
    const canAdd = Math.max(0, rule.leavePassMax - leavePasses)
    earnedLeavePasses = Math.min(rawEarned, canAdd)
    leavePasses += earnedLeavePasses
  }

  const nextActiveIndex = prevState.activeCycleIndex + 1

  // 3. 基础基金：第 1 个活跃周期不生效，第 2 周期起发放
  const basePayout = nextActiveIndex >= 2 ? rule.baseReward : 0

  // 4. 兑现上周期触发的待发放超额奖
  const overachievePayout = prevState.pendingOverachieveReward
  let nextPendingOverachieve = 0
  let nextCooldown = prevState.cooldownRemaining

  // 5. 判定本周期达标 / 请假 / 中断
  const metTarget = cycleInput.checkInCount >= rule.targetCount
  let outcome = 'missed'
  let nextStreak = prevState.streak
  let streakPayout = 0
  let usedLeavePass = false

  if (metTarget) {
    outcome = 'completed'
    nextStreak = prevState.streak + 1
    streakPayout = computeStreakReward(rule.streakLadder, rule.streakCap, nextStreak)
  } else if (
    (cycleInput.manualUseLeavePass || rule.autoUseLeavePass) &&
    leavePasses > 0
  ) {
    outcome = 'leave'
    leavePasses -= 1
    usedLeavePass = true
    // 连胜保留，本期不发持续激励金
  } else {
    outcome = 'missed'
    nextStreak = 0
    // 温和兜底：不倒扣基础基金
  }

  // 6. 判定本周期是否触发新的超额奖励（仅在非冷却期且无待发奖时）
  let triggeredOverachieve = false
  const threshold = rule.overachieveThreshold ?? rule.targetCount + 1
  if (prevState.cooldownRemaining > 0) {
    // 本周期消耗 1 次冷却
    nextCooldown = prevState.cooldownRemaining - 1
  } else if (
    rule.overachieveReward > 0 &&
    cycleInput.checkInCount >= threshold
  ) {
    triggeredOverachieve = true
    nextPendingOverachieve = rule.overachieveReward
    nextCooldown = 1
  }

  return {
    outcome,
    payout: {
      base: basePayout,
      streak: streakPayout,
      overachieve: overachievePayout,
      total: basePayout + streakPayout + overachievePayout,
    },
    earnedLeavePasses,
    usedLeavePass,
    triggeredOverachieve,
    nextState: {
      activeCycleIndex: nextActiveIndex,
      streak: nextStreak,
      pendingOverachieveReward: nextPendingOverachieve,
      cooldownRemaining: nextCooldown,
      leavePasses,
      checkInRemainder,
    },
  }
}
```

### 场景演算验证（用户示例：减肥运动挑战）
配置：`targetCount = 4`，`baseReward = 100`，`streakLadder = [1, 3, 6, 10, 15, 21, 28, 36, 45, 55]`，`streakCap = 100`，`overachieveReward = 50`，`overachieveThreshold = 5`。
- **第 1 周打卡 4 次**：`activeCycleIndex = 1` -> `base = 0`（首周期不生效），`streak = 1` -> `streakBonus = 1`，合计 `+1 Karma`。
- **第 2 周打卡 5 次（超额）**：`activeCycleIndex = 2` -> `base = 100`，`streak = 2` -> `streakBonus = 3`，触发超额奖（下周发放，下周冷却），本周合计 `+103 Karma`。
- **第 3 周打卡 5 次（冷却中）**：`activeCycleIndex = 3` -> `base = 100`，`streak = 3` -> `streakBonus = 6`，兑现上周超额奖 `+50`（本周在冷却期，不再触发新超额奖），本周合计 `+156 Karma`。
- **第 4 周打卡 4 次**：`activeCycleIndex = 4` -> `base = 100`，`streak = 4` -> `streakBonus = 10`，冷却已结束，本周合计 `+110 Karma`。
- **第 5 周生病冻结**：`outcome = 'frozen'`，发放 `0`，`streak` 保持 `4`，`activeCycleIndex` 保持 `4`。
- **第 6 周仅打卡 2 次，消耗 1 张假条**：`outcome = 'leave'`，`activeCycleIndex = 5`，`base = 100`，`streakBonus = 0`，`streak` 保持 `4`，合计 `+100 Karma`。
- **第 7 周未达标且无假条**：`outcome = 'missed'`，`activeCycleIndex = 6`，`base = 100`（不倒扣），`streak` 清零为 `0`，合计 `+100 Karma`。

---

## 3. 数据库表设计（新增 4 张表，需升级容器镜像）

在 `server/db.mjs` 中新增（不破坏任何现有表）：

1. `challenge_groups`
   - `id TEXT PRIMARY KEY`
   - `name TEXT NOT NULL`
   - `description TEXT NOT NULL DEFAULT ''`
   - `habit_name TEXT NOT NULL`（挑战目标习惯名，如“运动 30 分钟”）
   - `invite_code TEXT NOT NULL UNIQUE`（6 位大写邀请码）
   - `owner_user_id TEXT NOT NULL REFERENCES users(id)`
   - `rule_json TEXT NOT NULL`（JSON：周期类型、天数、目标次数、基础/连胜/超额/假条规则）
   - `started_at TEXT NOT NULL`
   - `archived_at TEXT`
   - `created_at TEXT NOT NULL`
2. `challenge_members`
   - `group_id TEXT NOT NULL REFERENCES challenge_groups(id) ON DELETE CASCADE`
   - `user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
   - `role TEXT NOT NULL`（`'manager' | 'participant'`）
   - `participating INTEGER NOT NULL DEFAULT 1`
   - `display_name TEXT NOT NULL`
   - `state_json TEXT NOT NULL`（当前 `activeCycleIndex`, `streak`, `pendingOverachieveReward`, `cooldownRemaining`, `leavePasses`, `checkInRemainder`, `lastSettledCycleKey`）
   - `joined_at TEXT NOT NULL`
   - `PRIMARY KEY (group_id, user_id)`
3. `challenge_checkins`
   - `id TEXT PRIMARY KEY`
   - `group_id TEXT NOT NULL REFERENCES challenge_groups(id) ON DELETE CASCADE`
   - `user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
   - `cycle_key TEXT NOT NULL`（如 `2026-W50` 或 `C001`）
   - `occurred_at TEXT NOT NULL`
   - `note TEXT NOT NULL DEFAULT ''`
   - `created_at TEXT NOT NULL`
4. `challenge_cycle_overrides` / `challenge_settlements`
   - `challenge_cycle_actions`：记录某成员某周期的 `freeze` / `use_leave_pass` 状态，主键 `(group_id, user_id, cycle_key)`。
   - `challenge_settlements`：记录每个已结算周期的完整明细（`outcome`, `base_points`, `streak_points`, `overachieve_points`, `total_points`, `karma_entry_id`, `settled_at`），主键 `(group_id, user_id, cycle_key)`。

---

## 4. API 契约（最小闭环）

| 方法与路径 | 说明 |
| --- | --- |
| `GET /api/challenges` | 列出当前用户所属的所有小组及当前周期摘要（自动惰性结算已结束周期） |
| `POST /api/challenges` | 创建小组与挑战规则 |
| `POST /api/challenges/join` | 通过 6 位邀请码加入小组 |
| `POST /api/challenges/:id/members/subaccount` | 主账号一键将名下子账号拉入小组 |
| `GET /api/challenges/:id` | 获取小组详情、成员进度看板、本人激励预览与历史结算流水 |
| `PATCH /api/challenges/:id` | 仅 `manager` 可修改小组名称/规则/归档 |
| `POST /api/challenges/:id/checkins` | 成员在当前周期打卡（支持撤销当日打卡 `DELETE /api/challenges/:id/checkins/:checkinId`） |
| `POST /api/challenges/:id/cycle-action` | 申请/取消周期冻结（`freeze`）或标记本周期使用假条（`use_leave_pass`） |

---

## 5. 验收场景

- **AC-FCH-01**：发起人创建“减肥运动挑战”并生成 6 位邀请码，另一账号凭邀请码加入；发起人主账号也可直接拉入名下子账号。
- **AC-FCH-02**：成员打卡后，同组成员立即看到彼此当前周期进度与连胜，但看不到对方的私密记账与其他习惯。
- **AC-FCH-03**：严格验证纯函数演算：首周期基础基金为 0、第 2 周期起发放基础基金、连续达标按阶梯递增并受上限封顶。
- **AC-FCH-04**：超额打卡触发超额奖，次周期结算时发放且紧邻周期处于冷却状态不可连续刷取。
- **AC-FCH-05**：打卡达标自动攒假条，未达标时使用假条保连胜且不发持续奖；冻结周期不发奖也不中断连胜。
- **AC-FCH-06**：未达标且无假条/未冻结时仅清零连胜，不倒扣基础基金与历史 Karma 余额。
- **AC-FCH-07**：同一周期重复触发结算仅入账一次 `karmaEntries`，成员总 Karma 余额准确增加并可在心愿商店正常兑现。
