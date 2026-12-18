# Feature Intent: 习惯打卡与撤销 (Habit Check-In & Undo)

## 1. 功能意图与业务价值
- **[代码事实]** 允许用户针对计划内的特定习惯记录完成事件，实时派生今日完成次数、周期进度及 Karma 积分变动，并提供即时撤销机制。
- **[AI 推断]** 该功能是 Karma Loop 最核心的微行为驱动引擎，通过即时反馈与无负担撤销，帮助用户建立低摩擦的习惯追踪闭环。
- **[待确认]**
  - 打卡时是否需要支持记录备注 (`note`)、关联标签 (`tagIds` 自定义) 或补卡（指定历史时间 `occurredAt`）？（当前领域模型已预留这些字段，但 UI 交互仅支持一键记录当前时间戳）。
  - 打卡撤销的有效窗口期：当前未设时间限制，只要存在于运行态即可撤销；未来持久化后是否允许撤销跨天打卡？

---

## 2. 核心参与者与领域实体
- **[代码事实]**
  - **Habit (习惯定义)**: 包含 `id`, `name`, `schedule` (周期/间隔), `target` (目标类型及数量), `karmaPoints` (单次增加点数), `allowMultipleCheckInsPerDay` (是否允许多次打卡), `tagIds`。
  - **CheckIn (打卡记录事实)**: 包含 `id`, `habitId`, `occurredAt`, `karmaPoints`, `note` (可选), `tagIds`。
  - **KarmaEntry / Notification (反馈事实)**: 单次打卡触发 Karma 增量计算与 UI Toast 通知。

---

## 3. 业务规则与交互流程

### 3.1 习惯打卡校验流 (Check-In Flow)
1. **触发**: 用户点击 `HabitItem` 上的打卡按钮（【完成打卡】或【＋1】）。
2. **存在性检查 [代码事实]**: 校验 `habitId` 是否存在于当前计划树中，若不存在则忽略请求。
3. **单日频次校验 [代码事实]**:
   - 计算该习惯今日打卡总次数：`todayCount = baseTodayCounts[habitId] + runtimeTodayCount`。
   - 若 `habit.allowMultipleCheckInsPerDay == false` 且 `todayCount > 0`：
     - 拒绝打卡请求；
     - 提示通知：“{habit.name}今日已完成”（Toast tone: `info`）。
4. **记录生成与状态更新 [代码事实]**:
   - 生成唯一打卡记录：`id = runtime-check-in-${Date.now()}-${sequence}`。
   - 记录打卡时间戳 `occurredAt = new Date().toISOString()`。
   - 记录 Karma 奖励：`karmaPoints = habit.karmaPoints`。
   - 记录标签：继承 `habit.tagIds`。
   - 将新记录置入 `state.checkIns` 头部（前插优先）。
   - 触发通知：“{habit.name}记录成功，Karma +{habit.karmaPoints}”（Toast tone: `success`）。

### 3.2 习惯打卡撤销流 (Undo Flow)
1. **触发 [代码事实]**: 用户在 `TodayTimeline` 中点击某一打卡条目下的【撤销本次打卡】。
2. **记录匹配 [代码事实]**: 根据 `checkInId` 在 `state.checkIns` 中查找目标记录。
3. **状态回退 [代码事实]**:
   - 将该记录从 `state.checkIns` 中过滤移除。
   - 关联的 Karma 增量自动从总分与今日分中扣除（通过 Selector 响应式派生）。
   - 触发通知：“{habit.name}打卡已撤销”（Toast tone: `info`）。
4. **[当前风险]**: 撤销操作目前仅针对当前内存中的运行态打卡记录生效；预设 Mock 数据中的打卡记录因缺少 `checkInId` 无法被撤销。

---

## 4. UI 呈现与反馈规范
- **[代码事实]**
  - **单次打卡习惯**:
    - 未打卡状态：显示【完成打卡】，主色高亮；
    - 已打卡状态：显示【今日已完成】，禁用态置灰，不可点击。
  - **多次打卡习惯**:
    - 始终显示【＋1】，常态可点击；
    - 文案展示“今日已记录 N 次”。
  - **进度条**:
    - 计算 `progress = basePeriodProgress + habitCheckIns.length`；
    - 宽度百分比 `min((progress / target.count) * 100, 100)%`。
  - **Toast 提示**:
    - 成功提示带绿色勾选图标，持续 2600ms 后自动清除。

---

## 5. 待确认与设计边界
- **[待确认]**
  - **超额打卡行为**: 当本周打卡次数已达到 `target.count`，是否允许继续打卡？（当前代码事实：允许继续打卡并持续增加 Karma，进度条维持 100%）。
  - **Karma 惩罚/扣减**: 撤销打卡时是纯粹回滚增加的点数，还是记录一条负分日志？（当前代码事实：纯粹过滤移除原打卡记录，无负分流水）。
