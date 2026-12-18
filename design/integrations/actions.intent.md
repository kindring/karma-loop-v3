# Karma Actions 统一动作语义层设计意图 (`KL-A01`)

- **阶段**：Phase 1（设计审计与最小闭环验证）
- **状态**：待确认
- **关联文档**：
  - 动作协议与执行规格：[actions.spec.md](file:///e:/0Project/item/karma-loop-v3/design/integrations/actions.spec.md)
  - 安全与权限隔离规格：[actions-security.spec.md](file:///e:/0Project/item/karma-loop-v3/design/integrations/actions-security.spec.md)
  - OpenAPI 3.1 契约：[actions.openapi.yaml](file:///e:/0Project/item/karma-loop-v3/design/integrations/actions.openapi.yaml)
  - 测试夹具：[actions-fixtures.json](file:///e:/0Project/item/karma-loop-v3/design/integrations/actions-fixtures.json)
  - 任务交接单：[task-kl-a01-actions.md](file:///e:/0Project/item/karma-loop-v3/design/tasks/task-kl-a01-actions.md)
  - 关联设备契约：[device-api.spec.md](file:///e:/0Project/item/karma-loop-v3/design/integrations/device-api.spec.md)

---

## 1. 背景与要解决的问题

Karma Loop 后续将接入手机桌面快捷方式、Android App Shortcuts、iOS 快捷指令（Shortcuts）、第三方自动化工具以及 Karma Hub 实体设备。

若每个终端各自拼接 `account_data` 补丁或重复实现打卡、计数、连胜积分、进度计算与撤销规则，会导致：

1. **规则分叉**：不同终端在跨日时区、`dayStartHour`、连胜封顶、单日去重等细节上产生不一致的 Karma 与进度结果。
2. **安全与并发风险**：外部入口若直接接触整包 `account_data` 写入接口，容易破坏账号隔离、商城防篡改约束，或在并发重试时产生重复打卡与积分漂移。
3. **重复建设**：每个外部集成都要重复实现参数校验、幂等重放、撤销定位与用户可读反馈。

## 2. 目标与定位

建立 **Karma Actions（统一动作语义层）**：

- **动作层职责**：表达用户意图（`actionId` + `version`）、输入 Schema 校验、可信身份与权限校验、幂等控制、执行记录与精准撤销、结构化用户反馈。
- **业务服务职责**：封装领域规则与 SQLite 原子写入，统一复用 `shared/habit-domain.mjs` 与 `account_data` / `account_data_revisions` 同步体系。
- **零重复业务实现**：禁止为 Actions 另写一套独立的打卡、计数、连胜、积分或进度计算逻辑。
- **向后兼容**：完整保持现有 Web `/api/data*` 接口与 `KL-D01` `/api/device/*` 契约兼容，不另建第二套设备认证系统。

## 3. 第一阶段范围（最小充分闭环）

### 3.1 纳入第一阶段的 5 个核心动作

| actionId | 类型 | 适用对象 | 核心意图 |
| --- | --- | --- | --- |
| `habit.listToday` | `query` | 全部未归档习惯 | 获取当日习惯列表、周期进度、计划总进度、连胜与活跃计时只读状态 |
| `habit.getProgress` | `query` | 指定单个习惯 | 获取单个习惯的当日状态、周期进度、连胜加成及所属计划进度摘要 |
| `habit.checkIn` | `mutation` | 仅普通习惯（`single`） | 完成一次普通习惯打卡（不可重复打卡、不可用于计数/计时习惯） |
| `habit.increment` | `mutation` | 仅计数习惯（`counter`） | 按 `delta`（默认 `1`）递增计数习惯（严禁 toggle 语义、不可用于普通/计时习惯） |
| `habit.undoCheckIn` | `mutation` | 明确指定的 `checkInId` | 精确撤销指定打卡记录（不影响同习惯其他记录） |

### 3.2 计时动作的审计结论与分期决策

- **现状审计**：`TimedActivity` 数据已持久化在 `account_data.payload.timedActivities`，服务端已具备超时推送扫描（`server/push-service.mjs`）和只读透出（`GET /api/device/today` 返回 `activeTimer` / `activeTimers`）。但计时状态机（`startHabitTimer`、`finishTimedActivity`、`cancelTimedActivity`、`postponeTimedActivity`、自动结束结算及 `rewardTiming === 'start'` 的 `KarmaEntry` 联动）目前**仅在前端 `src/stores/usePrototypeStore.ts` 中实现**，服务端尚无统一的状态机纯函数与超时自动结算逻辑。
- **分期结论**：**Phase 1 仅在查询动作中只读暴露 `activeTimer` / `activeTimers`，并明确拒绝 `habit.checkIn` / `habit.increment` 直接操作计时习惯**；待 Phase 2 将计时状态机抽离至 `shared/habit-domain.mjs` 并补齐服务端自动结束结算后，再上线 `habit.startTimer`、`habit.finishTimer`、`habit.cancelTimer`。

### 3.3 明确不在本阶段范围内

- 不开发完整 Android App、iOS App Intents、荣耀 YOYO 接入。
- 不实现可视化自动化编排、快捷方式配置表（`user_shortcuts` 等）。
- 不改造现有 Web UI 风格，不进行无关重构。
- 不实现消费记账、生活事件、心愿商店、计划管理或积分调整类动作。

## 4. 前置代码审计摘要（发现的真实问题）

在阅读现有代码后，发现 4 项必须在实施 KL-A01 时一并修正的真实偏差，以确保 Web、Device API 与 Actions 产生完全等价的业务结果：

1. **`streakBonusCap` 口径不一致（高优先级 Bug）**：
   - 规格 [habit-streak.spec.md](file:///e:/0Project/item/karma-loop-v3/design/calculations/habit-streak.spec.md)（`HS-004`）与前端 [habitStreak.ts](file:///e:/0Project/item/karma-loop-v3/src/lib/habitStreak.ts#L174-L175) 均定义为**封顶阶数**（`effectiveSteps = min(completedStreak, cap)`，`bonusPoints = effectiveSteps * perPeriod`）。
   - [shared/habit-domain.mjs](file:///e:/0Project/item/karma-loop-v3/shared/habit-domain.mjs#L287-L289) 当前误实现为**封顶点数**（`min(completedStreak * perPeriod, cap)`），导致 `perPeriod > 1` 时服务端与前端计分不一致。
2. **`habit.dayStartHour` 未同步至共享领域层**：
   - 前端 [date.ts](file:///e:/0Project/item/karma-loop-v3/src/lib/date.ts#L8-L75)、[habitProgress.ts](file:///e:/0Project/item/karma-loop-v3/src/lib/habitProgress.ts#L73-L91)、[habitStreak.ts](file:///e:/0Project/item/karma-loop-v3/src/lib/habitStreak.ts#L124-L166) 与 [usePrototypeStore.ts](file:///e:/0Project/item/karma-loop-v3/src/stores/usePrototypeStore.ts#L707) 均支持自定义日切点 `dayStartHour`。
   - `shared/habit-domain.mjs` 尚未纳入 `dayStartHour` 偏移，跨零点后习惯日归属会与 Web 端出现偏差。
3. **`applyUndoCheckIn` 缺少 `rewardTiming: 'start'` 关联 `KarmaEntry` 清理**：
   - 前端 `undoCheckIn` 调用 `removeTimerInState`（[usePrototypeStore.ts](file:///e:/0Project/item/karma-loop-v3/src/stores/usePrototypeStore.ts#L550-L570)）同时清理 `source.type === 'check-in' && source.recordId === timer.id` 的 `KarmaEntry`。
   - [shared/habit-domain.mjs](file:///e:/0Project/item/karma-loop-v3/shared/habit-domain.mjs#L466-L505) 的 `applyUndoCheckIn` 仅删除 `timedActivities` 中的关联计时器，未清理对应 `KarmaEntry`。
4. **`applyCreateCheckIn` 未区分习惯类型**：
   - 当前 [shared/habit-domain.mjs](file:///e:/0Project/item/karma-loop-v3/shared/habit-domain.mjs#L395-L460) 未校验 `habit.timed` 及动作类型匹配，KL-A01 需在不破坏 KL-D01 兼容性的前提下，为 Actions 层提供严格的习惯类型约束校验。
