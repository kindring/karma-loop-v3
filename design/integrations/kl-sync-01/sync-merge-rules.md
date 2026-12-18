# KL-SYNC-01 业务合并规则

**状态**　候选，待人工审核。比较语义和输入覆盖范围见[同步规格](sync.spec.md)。

## KL-SYNC-01.6 三方差异（A）

按集合键和业务字段投影比较。同一实体的独立字段可以各取一边，耦合字段用原子组比较。规则从上到下匹配。行中「缺失」指范围已确认且实体不存在。

| Base / Local / Remote | 输出 |
| --- | --- |
| Local 等价 Remote | 收敛为一个规范值，删除结果亦适用。 |
| Local 等价 Base | 采用 Remote。 |
| Remote 等价 Base | 采用 Local。 |
| Base 缺失，两边新增不同 ID | 合并两个实体，迁移后的业务另校验唯一性。 |
| Base 缺失，同 ID 异值新增 | 保留双方，标记同 ID 新增冲突。 |
| 原实体存在，一边删除，另一边编辑 | 保留编辑内容和删除意图，进入核对。计时器先执行现有删除终态守卫。 |
| 双边修改不同独立字段 | 合并，校验整个实体。 |
| 同一字段或原子组各改为不同值，或合并结果未通过业务约束 | 返回冲突路径与原值。 |

第一阶段字段范围如下。集合级行为可沿用现有按 ID 或现有专用合并器。

| 数据 | 可独立处理 | 保留的边界 |
| --- | --- | --- |
| 普通消费 | 已有记录的 `note` 与其余快照独立。 | 金额、币种、分类路径、分摊、计分输入及同源流水为一组。整组并发修改仍需核对。 |
| 普通事件 | 已有记录的 `title`、`note` 可独立合并，其他业务字段作为一组。 | 时间关系、计时关联、积分流水留给原有域规则。对明确关联的流水，标题相关展示字段随合并后的事件标题更新，分值和发生时间随计分组。若关联不明且流水也分歧，保留核对。 |
| 标签、计划、习惯、愿景、设置及其他 | 对象键序等价；不同实体沿用已有按键合并。 | 同一实体或字段组沿用现有业务规则；纯 UI 偏好保留已确认的本机选择规则。 |
| 计时、商城、积分流水 | 调用既有权威状态机及守卫。 | 终态保护、商城写权限和已结算分值继续生效。受守卫拒绝的本地意图可查看。 |

## 比较范围清单（A2/A3）

输入边界为 `PersistentData`、`src/types/domain.ts` 和规范化输出。路径以实际 schema 为准。表中的「整组」决定自动合并粒度，组内仍可逐字段展示差异。对象键序无业务意义。新增字段或旧格式残留字段须先确定归属，已落盘但未登记的字段保留原值并作为所属实体的保守比较组。无法无损透传时暂停该实体自动提交。

| 路径与身份 | 比较语义与原子边界 |
| --- | --- |
| `habitPlans[id]`、`habitPlans[id].habits[id]`、`independentHabits[id]` | 每个实体按 ID 定位，同时比较实际顺序语义。计划的 `name`、`description`、`schedule` 可独立比较，`schedule.period/interval` 成组。习惯的 `schedule`、`target`、`targetHistory`、`dayStartHour`、`allowMultipleCheckInsPerDay`、`timed`、`expectedDurationMinutes`、`rewardTiming`、`karmaPoints`、两项 Streak 配置和其它习惯字段阶段 A 保守按整实体比较。习惯移动使用旧/新计划与习惯的同一依赖组。保留 `sortOrder`；缺省、重复序号或比较器同序时按现有排序的原始顺序比较，旧数组顺序具有回退语义。 |
| `checkIns[id]` | `habitId/groupId/occurredAt/karmaPoints/note/tagIds` 为事实，A 整实体。计时派生的打卡、计时器和关联流水同组。 |
| `transactions[id]` | `note` 可独立。其余 `type/amount/currency/category/subcategory/categoryPaths/categoryAllocation/quickOptionId/occurredAt/tagIds` 与同源结算成组。路径序列有序，第一项给出主分类。分摊 `mode/values` 成组，对象键序无意义。 |
| `eventRecords[id]` | 普通事件 `title/note` 各自独立，`occurredAt/startedAt/tagIds/visionId` 与计分组按上表处理。计时事件使用计时守卫，关联记录及流水纳入依赖范围。 |
| `timedActivities[id]` | `habitId/startedAt/autoEndAt/endedAt/endReason/pausedAt/pauses/rewardTiming/rewardPoints/checkInId/eventRecordId` 按计时状态机及关联事实处理。生命周期成组，已准许的 `title/tagIds/visionId` 编辑按既有守卫。暂停序列只可用现有明确的区间规范化规则比较。 |
| `karmaEntries[id]` | `points/source/detail/occurredAt` 是流水事实，`source.type/recordId/label` 与业务关联。只有已明确关联的事件标题展示字段允许按上表更新。手工、商城流水使用既有权威校验。 |
| `tags[id]`、`tagGroups[id]` | 标签字段 `name/color/karmaPoints/note/searchTerms/groupId/pinned/archivedAt` 整实体，分组 `name/order/isPreset` 整实体。分组 `order` 参与比较且保留同序时的顺序。合并、删除标签或分组关联其引用。记录中的 `tagIds` 与标签 `searchTerms` 暂保留有序表示。 |
| `wishes[id]`、`floristryUnlocks[assetId]`、`bouquet` | 心愿标题、花费、备注、图标及创建时间是业务事实，兑换和完成时间由权威入口管理。解锁的 `cost/unlockedAt` 与对应扣分成组。花束 `flowerIds/ribbonId/paperId/wrapId` 作为整体比较，`flowerIds` 按槽位保留顺序。 |
| `visions[id]` | `title/note/horizon/status/tagIds/createdAt/updatedAt/completedAt/progressCount/lastProgressedAt` 整实体。进展次数是现有持久化事实，时间字段参与内容比较，均无独立覆盖优先权。 |
| 配置 | `themeId/activePlanId` 沿用本机偏好冲突规则，仍参与内容比较。`customCategories/expenseCategories` 有序，`customSubcategories` 按分类键、值按原序。`shortcutRules` 按快捷键，`categoryPaths/tagIds/note` 整组。`categoryAllocationDefaults` 按分摊键，`mode/weights` 整组。`weeklyReflections` 按周键，文本整体比较。`transactionBaseKarma` 是计分配置。分类改名或删除与受影响的记录和快捷规则属于同一依赖组。 |
| 元数据、派生 | `schemaVersion` 决定解析语义。`accountId/epoch/revision/etag/digest/coverage/sync-time/opId/source-device` 作为传输或因果上下文。余额、当日积分、周期进度、Streak、分页条数和视图状态从事实生成，均排除出业务内容比较。 |

确定无容器顺序语义的快照集合为 `checkIns/timedActivities/transactions/eventRecords/karmaEntries`，按 ID 作内容对账，展示可继续按原查询排序。其它数组采用上表的保守语义，未证明顺序无意义前不把重排判等。若既有 PATCH 无法表示有意义的纯重排，A2 须显式验证能力；仅完整、已确认且无未决组的快照可走 PUT，其他情况保留待提交变更。

仅登记已确认默认值。计划缺省 `schedule` 等价周周期 1，缺省 `transactionBaseKarma` 等价 0；`independentHabits/timedActivities/wishes/visions/floristryUnlocks/customCategories` 缺省等价空数组；`customSubcategories/shortcutRules/categoryAllocationDefaults/weeklyReflections` 缺省等价空对象；花束缺省采用存储层基础花束。缺省 `activePlanId` 按现行规范化取原首计划 ID 或空串，须在处理序列前求值。`tagGroups/expenseCategories` 保留显式空和缺省的区别，UI 默认值不参与补写。其它缺省、空串与 `null` 保留区别，已登记迁移规则对合法旧值的转换除外。

## KL-SYNC-01.7 业务唯一性与疑似重复（B）

| 动作 | 候选判定与处理 |
| --- | --- |
| 同一操作重试 | 确认凭证仍有效时，同账户、同 `opId`、同参数即返回原结果，无需比较动作间隔。 |
| 单次打卡 | 服务端按 `accountId + habitId + businessDateKey` 保证一个有效打卡。业务日按批准的账户 IANA 时区与发生时生效的习惯日切计算，跨日两次可并存。UTC 时间与业务日键分开保留。迁移前只对日期语义确定的新动作执行新规则。 |
| 两台设备提交同日单次打卡 | 事务内查同键的有效打卡。若候选与已确认记录只在操作 ID、来源、发生时刻有差异且用户输入一致，返回已有记录及「已完成」，追加新操作对该结果的确认，积分结算一次。已确认记录的时间保持原值。备注等用户输入不同则返回原打卡并保存候选内容供核对。 |
| 计数 | 每个不同操作记 `delta`，可沿用 Actions 将一次增量展开为多条稳定关联的打卡，全部一起提交；同 `opId` 重试零增量。当前有效计数为未撤销增量单元之和。两端各 `+1` 得 `+2`，即使同秒同来源类型。 |
| 消费、事件及计时 | 独立 ID 或独立操作保留。跨来源、同动作形式、核心内容一致、发生时间差 ≤60 秒，列为疑似重复候选。消费可匹配类型、金额、币种和分类路径，事件可匹配标题与时长，计时身份仍以计时 ID 和状态机为准。用户通过明确记录 ID 处理。 |

疑似重复是一类独立提示。对同账户不同记录确定动作形式和业务对象，例如支出对支出、关联同一收支分类及同币种金额，或同类事件对同类事件、核对标题与时长。来源须能区分设备或渠道，再用可比较的发生时间验证 ≤60 秒。候选按记录对去重，保留匹配证据，用户可标为各自独立或明确撤销某条。候选不新增冲突、待确认操作或同步阻塞，不变更记录与积分。缺少可靠时间、来源或业务对象信息时跳过提示。单次打卡唯一性依业务键执行，独立计数可并存。

## KL-SYNC-01.8 因果撤销与恢复（B）

- 删除标记记录实体 ID、被删除的版本和删除 opId。撤销引用目标 opId 或实际记录 ID。计数按目标动作展开的记录精确撤销，重放撤销不重复扣减。
- 按同一实体/业务键记录前序操作。旧写入重复时返回原处理结果，当前投影仍保持删除。旧快照没有新因果时保留草稿待核对；并发编辑不会隐式恢复实体。
- 审核后恢复引用看到的删除标记并验证最新版本。带唯一约束的打卡若已有生效记录，保留恢复意图并返回该约束。用户看到撤销完成后主动再次打卡使用新 `opId`、新记录 ID 并携带撤销后的版本。同日唯一键可再次占用。未观察到撤销的旧并发创建保持待核对。

## KL-SYNC-01.9 积分与 Streak（A 比较边界，B 结算）

- 确认事实包括有效打卡、消费、事件、计时、商城和人工流水，以及已结算的 `CheckIn.karmaPoints` 与计时结算快照。Karma 总额以现有模型汇总有效打卡结算分和有效流水分。余额、当日分、计数进度、Streak 及分页汇总是派生值，合并后从权威事实重算。部分缓存显示权威汇总。
- 新打卡沿用已确认的计分和 Streak 规则，并由权威业务事务结算。计算显式传入时间、时区、有效计划和历史目标，保持原有已结算历史分。撤销按原值回退一次，恢复沿用经确认的原结算归属。疑似重复提示本身没有结算效果。计时开始与结束按既有结算条件关联对应记录。
- 新写入的关联积分按业务来源事实 ID 加结算类型定位，每个来源结算一次。旧记录有明确链接才关联去重；无法识别来源的历史流水保留。商城和手动积分使用既有授权路径。

实现依据见 [Streak 规格](../../calculations/habit-streak.spec.md)、[共享习惯域](../../../shared/habit-domain.mjs)及[计时状态机规格](../multi-device-sync.spec.md)。
