# Data Spec: 记录管理、Karma 级联与持久化规范

## 1. 处理目的与边界

- 支持消费记录 (`Transaction`) 与生活事件 (`EventRecord`) 的删除、更新。
- 确保记录变动时，关联的 `KarmaEntry` 保持强一致性级联（删除记录同步清除积分条目；更新记录同步按标签重算并更新积分条目）。
- 统一 `TodayTimeline` 的展示模型，将打卡 (`CheckIn`)、记账 (`Transaction`) 与事件 (`EventRecord`) 合并为按时间倒序的时间线轨迹，并支持直接删除/撤销。
- 实现浏览器本地持久化 (`LocalStorage`)，使用户记录、打卡、标签与习惯计划在刷新页面后保留，且在数据异常时能安全降级回退。

---

## 2. 领域模型与输入输出

### 2.1 关联标识契约
`KarmaEntry.source` 结构契约：
- 支出记账：`source: { type: 'transaction', recordId: string, label: string }`
- 生活事件：`source: { type: 'event', recordId: string, label: string }`
- 习惯打卡：`source: { type: 'check-in', recordId?: string, label: string }`

### 2.2 更新输入定义
- `UpdateTransactionInput`: `{ id: string, amount: number, category: string, note?: string, tagIds: string[], occurredAt: string }`
- `UpdateEventRecordInput`: `{ id: string, title: string, note?: string, tagIds: string[], occurredAt: string }`

---

## 3. 处理规则

### 3.1 记录删除规则
- **RM-001 交易级联删除**：
  - 调用 `deleteTransaction(id)` 从 `transactions` 中移除对应条目。
  - 同步从 `karmaEntries` 中移除满足 `entry.source.type === 'transaction' && entry.source.recordId === id` 的条目。
  - `baseKarmaTotal` 与 `baseTodayKarma` 不变，由 `selectKarmaTotal` 与 `selectTodayKarma` 自动重新派生，保证积分差值完全等于被删条目的 `points`。
- **RM-002 事件级联删除**：
  - 调用 `deleteEventRecord(id)` 从 `eventRecords` 中移除对应条目。
  - 同步从 `karmaEntries` 中移除满足 `entry.source.type === 'event' && entry.source.recordId === id` 的条目。
  - 自动重新派生总 Karma 与今日 Karma。

### 3.2 记录更新规则
- **RM-003 交易更新与 Karma 重算**：
  - 校验 `amount > 0` 且为有限数，`occurredAt` 为有效 ISO 时间且不晚于当前时间。
  - 过滤去重 `tagIds`，按当前有效标签计算新的 `karmaPoints`。
  - 更新 `transactions` 中对应记录的 `amount, category, note, tagIds, occurredAt`。
  - 更新对应 `KarmaEntry`：`points = newKarmaPoints`, `occurredAt = input.occurredAt`, `detail = '快捷记账：' + input.category`, `source.label = input.category`。
  - 若历史条目因异常未找到对应 `KarmaEntry`，补建一条符合规范的 `KarmaEntry`。
- **RM-004 事件更新与 Karma 重算**：
  - 校验 `title.trim()` 非空，`occurredAt` 为有效 ISO 时间且不晚于当前时间。
  - 过滤去重 `tagIds`，按当前有效标签计算新的 `karmaPoints`。
  - 更新 `eventRecords` 中对应记录的 `title, note, tagIds, occurredAt`。
  - 更新对应 `KarmaEntry`：`points = newKarmaPoints`, `occurredAt = input.occurredAt`, `detail = '生活事件：' + input.title`, `source.label = input.title`。

### 3.3 时间线融合规则
- **RM-005 多源时间线统一映射 (Unified Timeline)**：
  - 给定日期 `dateKey`（如 `2026-10-20`），合并以下 3 类数据源：
    1. `checkIns`：映射为 `{ id, type: 'check-in', title, occurredAt, karmaPoints, checkInId }`
    2. `transactions`：映射为 `{ id, type: 'transaction', title: category, occurredAt, amount, karmaPoints, transactionId }`，其中 `karmaPoints` 读自关联 KarmaEntry
    3. `eventRecords`：映射为 `{ id, type: 'event', title, occurredAt, karmaPoints, note, eventRecordId }`，其中 `karmaPoints` 读自关联 KarmaEntry
  - 按 `occurredAt` 降序排列。
  - 支持分别触发撤销打卡、删除交易与删除事件。

### 3.4 LocalStorage 本地持久化规则
- **RM-006 存储键与范围**：
  - Storage Key: `karma_loop_storage_v1`。
  - 持久化状态字段：
    - `checkIns`: `CheckIn[]`
    - `transactions`: `Transaction[]`
    - `eventRecords`: `EventRecord[]`
    - `karmaEntries`: `KarmaEntry[]`
    - `tags`: `Tag[]`
    - `habitPlans`: `HabitPlan[]`
    - `activePlanId`: `string`
- **RM-007 首次加载与数据降级**：
  - 若 LocalStorage 中不存在数据，以 `demoData`（含 `demoCheckIns`、`demoTransactions`、`demoEventRecords`、`demoKarmaEntries`）与 `demoHabitPlans` 作为初始状态。
  - 若 LocalStorage 数据存在但反序列化失败或缺少关键字段，捕获异常，回退至 demo 数据并输出 console.warn，禁止中断应用渲染。
  - 状态发生任何修改时，节流或即时将关键字段序列化写入 LocalStorage。
- **RM-008 打卡记录在记录中心的统一映射与撤销**：
  - 记录中心统一包含习惯打卡条目 (`CheckIn`)。
  - 每个打卡条目映射为统一展示项：类型 `打卡`、标题为对应习惯名称（例如“喝水”）、发生时间、Karma（`+X Karma`）。
  - 在 Records 页面支持删除/撤销打卡，调用 `undoCheckIn(checkInId)`，同步回退打卡计数与今日/总 Karma。
  - 默认初始 demo 数据中注入 3 条今日喝水打卡事实，对应 `demoTodayCounts['habit-drink-water'] = 3`。

---

## 4. 纯函数设计

```typescript
// 纯函数：根据记录集合与关联 Karma 条目构建统一时间线
export function buildUnifiedTimeline(
  checkIns: CheckIn[],
  transactions: Transaction[],
  eventRecords: EventRecord[],
  karmaEntries: KarmaEntry[],
  habits: Habit[],
  dateKey?: string,
): ExtendedTimelineItem[]

// 纯函数：计算记录页面的统计指标（涵盖支出、生活事件与习惯打卡）
export interface RecordsSummaryData {
  totalExpense: number
  totalRecordCount: number
  totalKarmaFromRecords: number
  todayRecordCount: number
}

export function calculateRecordsSummary(
  transactions: Transaction[],
  eventRecords: EventRecord[],
  karmaEntries: KarmaEntry[],
  checkIns?: CheckIn[],
  now?: Date,
): RecordsSummaryData
```

---

## 5. 不变量

1. 任意存在关联 `KarmaEntry` 的交易或事件被删除后，对应 `KarmaEntry` 必不存在。
2. 交易或事件更新后，其 `occurredAt` 与对应 `KarmaEntry.occurredAt` 保持完全一致。
3. `selectKarmaTotal` 与 `selectTodayKarma` 纯粹由基础值与当前条目集合实时派生，无任何中间冗余缓存。
4. LocalStorage 读取失败时不阻塞页面，优雅降级为 demo 种子。
5. 撤销打卡记录后，对应打卡次数减少 1，获得的 Karma 同步扣减。

---

## 6. 验收场景

- **AC-RM-001**：调用 `deleteTransaction`，交易及关联的 `KarmaEntry` 同步移除，总 Karma 准确回退对应积分。
- **AC-RM-002**：调用 `deleteEventRecord`，事件及关联的 `KarmaEntry` 同步移除，总 Karma 准确回退对应积分。
- **AC-RM-003**：调用 `updateTransaction` 修改标签或金额，对应 `KarmaEntry` 积分按新标签重算，总 Karma 自动变动。
- **AC-RM-004**：调用 `updateEventRecord` 修改标题或标签，对应 `KarmaEntry` 分值与文本同步更新。
- **AC-RM-005**：在今日时间线（`TodayTimeline`）中，不仅展示打卡，还按时间顺序展示记账与事件；可在时间线上一键删除记账或事件。
- **AC-RM-006**：新增或修改任意记录后刷新浏览器，数据完整保留。
- **AC-RM-007**：记录管理页中包含今日“喝水”等打卡记录；点击撤销打卡，打卡条目被移除且总 Karma 正确回退。
- **AC-RM-008**：统计概览卡片中总记录数与今日记录数正确计入习惯打卡次数。

## 编辑弹窗展示投影（2026-11-26）

本节约束 `RecordEditModal` 的编辑模式界面，覆盖原全字段常显布局；`RM-003`、`RM-004` 的更新规则和 `QR11-001` 至 `QR11-005` 的新建界面规则各自继续适用。

- **RM-EDIT-001 预填**：每次打开编辑消费或事件，按当前 `record` 初始化全部可编辑字段；消费金额、分类路径及金额拆分采用原事实，事件名称采用原事实，备注、`tagIds`、本地发生时间均采用原事实。辅助入口收起只是隐藏编辑控件，不清空值；切换待编辑记录时重新预填。
- **RM-EDIT-002 布局**：复用新增弹窗的视觉结构与主题 token：顶部左关闭与居中“编辑消费／编辑事件”，主体先主输入和消费分类／拆分，再用备注、标签、时间辅助入口按需编辑，底部滚动区外的整行“保存”。备注和标签有值时入口显示简短摘要，完整值展开可见；时间入口显示原记录本地时间，点击直接打开原生 `datetime-local` 选择器，选定后更新摘要。编辑时间不得以当前时刻作为默认或因辅助区收起而改变。
- **RM-EDIT-003 提交与关闭**：金额仍需正有限数，事件名称仍需非空；消费分类在编辑时允许 `categoryPaths=[]`，沿用原“未分类”回退。分类多路径、拆分和默认拆分的原校验、更新参数与副作用保留。保存仍调用 `updateTransaction`／`updateEventRecord`，成功后关闭；取消、关闭、Escape、点击消费遮罩均不提交，其中消费遮罩沿用现有防误关规则。
- **RM-EDIT-004 响应与范围**：320px 下三个辅助入口仍可触达，摘要可截短但展开值完整；长备注、多个标签在主体滚动区内可操作，底部保存可达。沿用四主题与深浅模式。只调整编辑模式，不修改新建窗、Store、记录字段、时间校验或 Karma 计算。
- **RM-EDIT-005 时间选择可操作（2026-11-27 修复）**：编辑消费与事件点击时间入口后展开可见的 `datetime-local` 输入和“选择时间”按钮，输入预填原记录本地时间。按钮从可见输入调用原生 `showPicker()`；不可用时聚焦输入以便手动编辑。仅输入发生 `onChange` 时更新草稿；展开、收起及取消原生选择器不改原时间。此规则覆盖 `RM-EDIT-002` 中只依赖隐藏输入直接打开选择器的方式，不修改保存校验与历史事实。

### 验收场景

- **AC-RM-EDIT-001** 打开已填备注、标签、历史时间的消费／事件，主值及辅助摘要来自原事实；切换辅助入口、关闭再打开、切换记录均不泄漏上一次未保存改动。
- **AC-RM-EDIT-002** 旧未分类消费只改金额可保存且仍未分类；仅大类、多路径、金额拆分可继续保存，标签更新重算 Karma；事件名称、备注、标签及历史时间保存后列表和详情同步。
- **AC-RM-EDIT-003** 消费遮罩不误关，关闭或 Escape 不写入；320px、长备注、多标签、四主题及深浅模式下无横向溢出且保存按钮可达；新建消费／事件行为不变。
- **AC-RM-EDIT-005** 消费与事件编辑点击时间后可见预填原时间的输入及“选择时间”按钮；选择后保存更新发生时间，取消原生选择或收起时间区后保存仍保持原时间，关闭不写入。

