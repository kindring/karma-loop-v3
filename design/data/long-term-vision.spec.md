# Data & Interaction Spec：长期愿景与推进清单

## 状态与范围

- 已确认，可实现。用户于 2026-12-01 确认本 Spec 与 `design/features/long-term-vision.intent.md`；规则编号为 `LTV-001` 至 `LTV-008`。
- 本 Spec 定义 `Vision` 领域模型、Store 状态流转与推进联动、持久化／服务端／三方合并兼容及三处界面交互；不修改既有 `Habit`、`Wish`、`EventRecord`、`TimedActivity` 的既有算法与 Karma 汇总公式。

## 复杂度升级门（新增核心集合 `visions`）

1. **当前具体问题**：现有模型中 `Habit` 是周期重复打卡、`EventRecord` 是已发生事实、`Wish` 是 Karma 消费奖励，均无法表达“尚未开始或需持续推进的阶段性想法／任务”。
2. **对应需求**：用户明确需要长期愿景／待办池（待安排 → 推进中 → 已完成），能跨刷新与跨设备保留，并能把推进动作转化为真实事件／计时进入生活时间线。
3. **最简单方案为什么不足**：复用 `Wish` 会混淆“想推进的任务”和“花 Karma 兑换的奖励”；复用 `EventRecord` 会把尚未做的待办污染进时间线和周报／月报统计；仅存单端 `localStorage` 则无法随登录账号跨设备同步和备份恢复。
4. **不升级的现实后果**：待办数据与现有账号体系割裂、换设备丢失，或污染时间线与周报统计事实。在 `PersistentData` 与 `server/db.mjs normalizeData` 中新增可选 `visions?: Vision[]`（缺省 `[]`，保持 `schemaVersion = 1` 向后兼容）是满足需求的最小持久化改动。

## 数据契约

`src/types/domain.ts` 新增：

```typescript
export type VisionHorizon = 'week' | 'month' | 'long-term'
export type VisionStatus = 'backlog' | 'active' | 'done'

export interface Vision {
  id: string
  title: string
  note?: string
  horizon: VisionHorizon
  status: VisionStatus
  tagIds: string[]
  createdAt: string
  updatedAt: string
  completedAt?: string
  progressCount?: number
  lastProgressedAt?: string
}
```

- `PersistentData`（`src/lib/storage.ts`）与 `server/db.mjs` 新增可选字段 `visions?: Vision[]`，旧快照缺省按 `[]` 规范化，不升级 `DATA_SCHEMA_VERSION`。
- `mergeAccountData`（`src/lib/mergeAccountData.ts`）对 `visions` 按 `id` 执行既有 `mergeByKey` 三方合并。

## 规则

- **LTV-001 创建与编辑**：
  - `addVision({ title, note?, horizon?, status?, tagIds? })`：校验 `title.trim()` 非空；`horizon` 默认 `'week'`，`status` 默认 `'backlog'`；`tagIds` 通过 `buildRecordTagPrototypeResult` 去重过滤有效标签；写入 `createdAt = updatedAt = now.toISOString()`，若初始状态为 `'done'` 则写入 `completedAt`。
  - `updateVision(id, updates)`：校验目标存在且若更新 `title` 须非空；更新对应字段与 `updatedAt`；若状态切至 `'done'` 且原无 `completedAt` 则写入 `completedAt`，若从 `'done'` 切回非 `'done'` 则清除 `completedAt`。
- **LTV-002 状态流转与完成可选事件**：
  - `setVisionStatus(id, status, options?: { recordCompletionEvent?: boolean; completionNote?: string })`：
    - 更新 `status`、`updatedAt` 及 `completedAt`（`'done'` 写入，其余清除）；
    - 当 `status === 'done' && options?.recordCompletionEvent === true` 时，在同一次状态更新中复用事件生成口径创建一条 `EventRecord`（`title: vision.title`、`note: options.completionNote?.trim() || vision.note`、`tagIds: vision.tagIds`、`occurredAt: now`）及按标签计算的 `KarmaEntry`，使其进入时间线、记录与周报／月报；
    - 取消完成（重新开启为 `'active'` 或 `'backlog'`）只变更愿景状态，**不自动删除**已生成的历史事件或 Karma（如需删除，由用户在时间线／记录页按既有流程处理，避免隐式篡改历史事实）。
- **LTV-003 记录一次推进（`recordVisionProgress`）**：
  - 调用 `recordVisionProgress(id, progressNote?)`：
    - 目标愿景存在时，在同一次状态更新中创建一条 `EventRecord`（`title: vision.title`、`note: progressNote?.trim() || undefined`、`tagIds: vision.tagIds`、`occurredAt: now`）及对应的标签 `KarmaEntry`；
    - 同步更新该愿景：`progressCount = (vision.progressCount ?? 0) + 1`、`lastProgressedAt = now`、`updatedAt = now`；若原状态为 `'backlog'`，自动流转为 `'active'`（若为 `'done'` 则保持 `'done'`）。
- **LTV-004 一键开始计时（`startVisionTimer`）**：
  - 调用 `startVisionTimer(id, autoEndAt?: string | null, now?: Date)`：
    - 复用现有 `startEventTimer` 规则创建独立事件 `TimedActivity`（`title: vision.title`、`tagIds: vision.tagIds`，默认 30 分钟自动结束或按所选时长／手动结束），立即进入首页「正在进行」区块并触发既有账号同步；
    - 同步更新该愿景 `lastProgressedAt = now`、`updatedAt = now`，若原状态为 `'backlog'` 则自动流转为 `'active'`。计时结束后的结算、编辑备注与删除完全沿用既有计时规则。
- **LTV-005 删除与标签级联**：
  - `deleteVision(id)` 仅从 `visions` 中移除该条目，不删除此前已创建的 `EventRecord`、`TimedActivity` 或 `KarmaEntry`。
  - 删除标签时（`cascadeDeleteTag`）同步从各 `Vision.tagIds` 中移除被删标签 ID，保持引用一致。
- **LTV-006 排序与筛选纯函数（`src/lib/visions.ts`）**：
  - 状态排序优先级：`active`（推进中）→ `backlog`（待安排）→ `done`（已完成）；同状态下按 `updatedAt` 降序，其次 `createdAt` 降序、`id` 升序稳定排序。
  - 支持按 `status`（`all | active | backlog | done`）与 `horizon`（`all | week | month | long-term`）过滤。
- **LTV-007 三处入口界面约束**：
  - **FAB（`QuickActionFAB`）**：展开菜单新增「记个愿景」项，打开 `VisionFormModal` 新建模式（默认 `horizon='week'`、`status='backlog'`）。
  - **习惯页（`HabitsPage`）**：顶部提供「习惯 | 长期愿景」分段切换，支持查询参数 `?tab=visions` 直达；愿景视图包含状态／时段筛选、「新建愿景」与完整卡片操作（推进、计时、放到今日推进／移回待安排／标记完成／重新开启、编辑、删除）。在「全部」状态视图下按「推进中 → 待安排 → 已完成」分区展示，并配一句简短状态说明明确是否出现在今日首页；表单弹窗在状态选项下给出同口径的一行实时提示。标记完成时弹出轻量确认（含「同时记为生活事件进入时间线」复选框与可选补充说明）；「记录推进」弹出轻量输入框（可空直接提交）；「开始计时」提供 30 分钟／60 分钟／手动结束快速启动。
  - **今日页（`DashboardPage`）**：在左栏 `HabitPlanCard` 下方放置 `ActiveVisionsCard`，仅当存在 `status === 'active'` 的愿景时渲染，展示推进中列表（标题、时段标签、已推进次数、快速「推进」「计时」「完成」按钮及「管理全部 →」链接至 `/habits?tab=visions`）。
- **LTV-008 持久化与旧数据兼容**：
  - `syncStorage`、`hydrateAccount`、`clearAccount`、JSON 完整导出与导入、`server/db.mjs`、`mergeAccountData` 均完整读写 `visions`。旧 JSON 备份无 `visions` 字段时顺利导入为 `[]`。
- **LTV-009 推进命名与 `visionId` 事实关联（2026-12-02）**：
  - `EventRecord` 与 `TimedActivity` 新增可选字段 `visionId?: string`（缺省为普通事件／计时，无需数据迁移）。
  - `recordVisionProgress` 生成的 `EventRecord` 与 `startVisionTimer` 启动的 `TimedActivity` 统一写入 `visionId: target.id`，标题按 `formatVisionProgressTitle(target.title)` 生成为 `推进 ${title}`（若原标题已以「推进」开头则不重复前缀）；计时在 `finishTimerInState` 结束生成关联 `EventRecord` 时同步继承 `timer.visionId` 与 `timer.title`，使首页今日时间线、时间线页、记录列表与详情均一致显示为「推进 xxx」。
  - `setVisionStatus(id, 'done', { recordCompletionEvent: true })` 生成的完成事件同样写入 `visionId: target.id`，标题为 `完成 ${title}`（若原标题已以「完成」开头则不重复前缀），作为该愿景推进轨迹的收尾节点。
- **LTV-010 愿景多段推进派生与展示（2026-12-02）**：
  - `src/lib/visions.ts` 提供纯函数 `buildVisionProgressLog(visionId, eventRecords, timedActivities)`，从当前 Store 实时派生该愿景的所有关联推进段（按 `occurredAt` 降序、同时间按 `id` 升序），每段包含发生时刻、标题、备注、关联已完成计时或事件时间段的起止／时长以及累计总分钟数，并识别当前仍在运行的关联计时。
  - `VisionsPanel` 在对应愿景卡片内直接渲染多段推进轨迹（默认展示最近 3 段，超过 3 段可展开全部），显示每段日期时间、时长摘要与备注；若有运行中计时显示「计时进行中」标识；点击任意一段可打开 `RecordDetailDialog` 并支持编辑时间段／编辑记录，修改备注或删除记录后愿景卡片自动同步更新。

## 测试向量

| 向量 ID | 规则 | 输入与场景 | 预期输出 |
| :--- | :--- | :--- | :--- |
| **TV-LTV-001** | LTV-001, LTV-006 | 新建 3 条愿景（`backlog`、`active`、`done`），校验空白标题拒绝与排序筛选 | 空白标题返回 `false`；默认排序 `active → backlog → done`，按状态与时段筛选准确 |
| **TV-LTV-002** | LTV-003 | 对 `backlog` 愿景（含 +3 Karma 标签）调用 `recordVisionProgress(id, '完成提纲')` | 状态自动变 `active`，`progressCount=1`，新增 1 条 `EventRecord` 与 +3 `KarmaEntry` |
| **TV-LTV-003** | LTV-004 | 对 `backlog` 愿景调用 `startVisionTimer` | 启动独立运行中 `TimedActivity`（同名同标签），愿景变 `active` 并记录 `lastProgressedAt` |
| **TV-LTV-004** | LTV-002 | 标记完成：勾选 `recordCompletionEvent: true` vs `false`；随后重新开启 | 勾选时生成事件与标签 Karma；不勾选不生成；重新开启清空 `completedAt` 且保留既有历史事件 |
| **TV-LTV-005** | LTV-005 | 删除已推进过的愿景；以及删除被愿景引用的标签 | 愿景移除但历史事件与 Karma 保留；删标签同步清理 `Vision.tagIds` |
| **TV-LTV-006** | LTV-008 | 旧数据无 `visions` 经 `migratePersistentData` / `server/db.mjs normalizeData`；两端三方合并 `visions` | 旧数据归一化为 `visions: []`；三方合并保留双方新增与无冲突修改 |
| **TV-LTV-007** | LTV-009 | 愿景「写文章」分别触发 `recordVisionProgress`、`startVisionTimer` 并结束计时、以及勾选事件的完成 | 推进事件与计时事件标题均为「推进 写文章」且带 `visionId`；完成事件标题为「完成 写文章」且带 `visionId` |
| **TV-LTV-008** | LTV-010 | 同一愿景有 2 次文字推进 + 1 次 45 分钟已完成计时 + 1 次运行中计时，随后编辑计时备注并删除 1 条推进 | `buildVisionProgressLog` 按时间倒序返回全部关联段、累计 45 分钟与运行中计时；改备注和删除后派生结果实时同步 |

## 不变量

1. 愿景自身不直接产生无来源的 Karma；所有由愿景触发的 Karma 均严格归属于生成的 `EventRecord` 或 `TimedActivity` 及其关联 `KarmaEntry`。
2. 无推进中愿景时，首页布局与视觉与改动前完全一致。
3. 底部导航保持 5 栏，320px 手机端所有新增入口、卡片与弹窗无横向溢出。

## 待确认问题

- 无。
