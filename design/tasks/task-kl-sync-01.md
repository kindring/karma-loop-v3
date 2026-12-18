# 任务交接单 KL-SYNC-01 多端同步误判与收敛

**状态**　A0、H01–H06 和 A3.1 已通过人工审核。A3.2 已实现，待代码审核。A4 与 B 保持待审。

[源码审计](../integrations/kl-sync-01/sync-audit.md) · [外部研究](../integrations/kl-sync-01/sync-research.md) · [Intent](../integrations/kl-sync-01/sync.intent.md) · [Spec](../integrations/kl-sync-01/sync.spec.md) · [合并规则](../integrations/kl-sync-01/sync-merge-rules.md) · [验收向量](../integrations/kl-sync-01/sync-fixtures.json)

A0 交付见[实测与复跑](../integrations/kl-sync-01/sync-audit.md#a0-实测与复跑)及[独立实验测试](../../src/lib/klSyncA0.test.mjs)。旧分页覆盖较新缓存已复现。单窗口的自身通知与在途编辑在受控序列中保持串行。

集成回归的实际版本、请求顺序、测试基线与剩余风险见[隔离集成回归](../integrations/kl-sync-01/sync-audit.md#h01h06-隔离集成回归)。

## 最小补丁审核

| 编号 | 修改范围与行为 | 回归 |
| --- | --- | --- |
| H01 · `.1` | `src/lib/storage.ts` 保留 `expenseCategories/tagGroups/transactionBaseKarma`，区分缺省和显式空数组。修正 `server/data-diff.test.mjs` 的客户端摘要输入为规范化快照，原摘要及往返断言保留。 | A0-01、05、08、10，服务端差量测试。 |
| H02 · `.2` | `src/app/AuthenticatedAppShell.tsx` 显式传递 Web 缓存，`src/lib/accountSync.ts` 区分缓存 Base 与草稿，启动先对账。无法验证 Base 的旧草稿保留在本地，由用户显式核对或导出。 | A0-04、H02 旧缓存用例，`src/lib/syncCoordinator.test.ts` 用可控时钟驱动真实写入防抖。 |
| H03 · `.1/.6` | `src/lib/mergeAccountData.ts` 改用已有稳定序列化做对象比较，继续保留数组顺序和现有守卫。 | A0-02 及既有合并、计时守卫用例。 |
| H04 · `.3` | `src/lib/accountSync.ts:flush/retryAccountSync` 用现有 HTTP 错误码及 `serverDigest` 分流。摘要异常对账一轮并保留草稿，业务拒绝不进入版本重试，耗尽为可重试错误，真正三方分歧仍为冲突。 | A0-09 及 H04 独立摘要、版本耗尽、真实分歧用例。摘要测试单独修改请求的传输摘要。 |

以上四项的测试改动集中在 `src/lib/klSyncA0.test.mjs` 与表内两个既有测试。当前 review 分支包含一个受影响文件的修改前基线，H01–H04 各自只含相对于该基线的任务改动。

### H05 分页返回校验 · 已审核 · `.2`

`src/lib/accountSync.ts:loadNextAccountPage/loadAccountRange/loadRemainingAccountPages` 在应用前核对请求账户和本地世代、响应 revision、页集合、offset、limit 与请求时的缓存覆盖。服务端分页新增可选的 `accountId/syncEpoch` 响应元数据，新客户端在有这些字段时一并核对。旧接口缺少元数据时沿用本地世代与 revision 校验。版本推进后，失去原始版本的顺序游标从零重新扫描。日期范围只补充覆盖，完整性由全量顺序游标确认。

A0-07 已翻转。回归覆盖切换账号后迟到页及新账号加载状态、版本相同但账户／epoch／offset 不匹配、分段范围版本混合、老服务端响应、正常分页走完，以及重叠页保留待提交的本地删除。

### H06 常规等价写入抑制 · 已审核 · `.1/.3`

已审计 `server/db.mjs:updateData` 的共用调用。常规快照、商城兑换和达成、Actions 的打卡／计数／撤销、计时终态与墓碑、事件／消费，以及 Device 单条与批量都使用返回的 revision。业务入口还记录执行凭证并按结果发布通知。全局把等价内容变成无写入会改变这些调用者可观察的提交语义。

改动限于 `server/data-service.mjs:applyDiff/write` 的常规快照事务。现有 CAS、PATCH 摘要和业务守卫通过后，稳定比较两份规范化快照。对象键序不影响等价，数组顺序保留其业务语义。等价时返回当前 revision 和原有响应字段，跳过 payload、更新时间、历史 diff 和提交通知。共享 `updateData` 以及导入、商城、计时、Actions、Device 的业务写入沿用原路径。

A0-03 已翻转。新增回归核对过期 PUT/PATCH、错误 PATCH 摘要、冗余 upsert、真实写入和有序数组变更、商城／计时守卫，以及等价的初始化导入仍递增 revision 并发通知。

## 优先修复的原因

1. **已复现单窗口假冲突。** 服务端保留有效 `expenseCategories`，客户端迁移丢失该字段。一次普通事件新增触发四次 PATCH 摘要拒绝，客户端最终呈现冲突，服务端 revision 一直为 1。迁移同样会丢失有效 `tagGroups` 和 `transactionBaseKarma`。
2. **已复现等价内容被判冲突。** 同一事件仅对象字段顺序不同，三方函数判失败，稳定补丁与差异面板却均无差异。
3. **已复现无内容变化的版本推进。** 等价 PUT、空 PATCH 均递增 revision 并触发通知。版本、摘要与业务 409 落入同一冲突路径，重试计数耗尽也会触发冲突提示。
4. **已复现离线草稿误确认。** Web 从有配对 Base 的脏缓存重启时，把草稿自身用作已确认快照。重启后草稿仍可见，但状态变为已同步、待提交标记清除，期间未发出网络请求。
5. **独立的正确性风险。** 普通写与拉已有单飞。分页、范围读取和手动解决会跨越基础版本边界，需要应用侧校验。Actions 与快照接口仍可针对同一业务事实写入。

## 阶段 A 最小修复

实施规则 `KL-SYNC-01.1`、`.2`、`.3`、`.5` 的基础事件、`.6`，以及 `.9` 的派生比较边界。

| 阶段与规则 | 涉及文件和函数 | 现有行为 → 预期改变 | 最小验收 |
| --- | --- | --- | --- |
| **A0 复现与定位** · `.5` | 只读 `src/lib/storage.ts:migratePersistentData`、`src/lib/accountSync.ts:flush/reconcileCloudAccount`、`server/data-service.mjs:applyDiff`。允许在对应测试或隔离脚手架采集输出，更新审计与交接。 | 现有复现分散，缺少完整因果轨迹 → 固化单窗口基线，记录冻结、发送、确认/拒绝、通知、对账和 Base 的顺序，注明实测、源码事实、假设。 | TV-15 修复前的四次摘要拒绝与 r1 不变；另跑一次成功回写并注入回执前通知与在途编辑（TV-23）。测试使用内存 DB、可控 I/O，验证现有诊断缺口。 |
| **A1 写入协调与 Base** · `.2/.3/.5` | `src/lib/accountSync.ts:flush/reconcileCloudAccount/loadAccountRange/loadNextAccountPage/loadRemainingAccountPages/runShopAction/resolveConflictWith*/startAccount/startCloudAccountFromRepository`，`src/lib/partialSnapshot.ts:fillUnloadedRecordsFromRemote`、`src/lib/persistence/accountRepository.ts`、Web/Native Shell 启动。 | 确认使用提交快照，分页和人工解决旁路，启动可清掉脏标记 → 共用应用校验，落盘配对 Base 与草稿，记录最小追踪，区分摘要/版本/业务错误与操作未知。 | TV-01、09–11、23–24；回归商城成功与迟到响应、分页/账号切换不回退。 |
| **A2 内容等价与空写抑制** · `.1/.3/.9` | `src/lib/storage.ts:migratePersistentData`、前后端 `dataDiff.ts/data-diff.mjs:computeDataDigests/computeDataPatch`、`server/db.mjs:normalizeData/updateData`、`server/data-service.mjs:applyDiff/write`、`server/routes/data.mjs` 的摘要协商。 | 迁移丢设置、键序比较不统一、空写发通知 → 用字段清单收敛读写口径，对空写在事务内短路并保留业务守卫。 | TV-02、03、15、16、28；校验有序主分类、旧设置、兼容摘要及现有商城/计时约束。 |
| **A3 三方合并与局部隔离** · `.3/.6/.10` | `src/lib/mergeAccountData.ts:mergeAccountData`、`src/lib/conflictDiff.ts:buildConflictDiffEntries`、`src/lib/accountSync.ts` 的对账与局部提交、`persistence/accountRepository.ts`、`SyncBanner.tsx/ConflictDiffModal.tsx`。 | 单个分歧可冻结整个账号或触发全量覆盖 → 持久化路径/原子组冲突，只挂起依赖并允许无关补丁继续上传。 | TV-04–06、12、14、25；真实冲突后重启，本机及远端原值保留，无关新增成功，冲突可随新远端版本重算。 |
| **A4 恢复与兼容** · `.2/.10/.11` | `server/backup-service.mjs:restoreVersion/applyStateToDatabase`、`server/staging-supervisor.mjs:processIncomingDbRestore`、`server/db.mjs:updateData`、`server/routes/{data,actions,device}.mjs` 及各写服务、`src/lib/accountSync.ts` 的 epoch 核对、`SettingsServerBackupCard.tsx` 的恢复后重读。 | 应用恢复增大版本，文件替换可复用版本，旧请求缺世代约束 → 恢复边界启用服务端写入门槛，隔离旧草稿、凭证和缓存，保留读取。 | TV-20、26–27；测试两种恢复、旧端已重新拉取并仍拒绝写入、重复恢复及新版新操作。以受控快照或隔离环境为验收对象。 |

表中 TV 编号对应 `KL-SYNC-TV-*`。实现测试就近放在现有账户协调器、存储、合并、服务端 diff 和恢复 HTTP 用例。A0 保存可重放的观察步骤和实际事件序列。每个实现阶段独立对账并运行受影响测试与 typecheck。

**A3.1 状态**　已实现，提交 `2e38836`。规则 `KL-SYNC-01.6` 与比较范围清单；修改限 `src/lib/mergeAccountData.ts` 及对应测试。普通事件拆分标题、备注、其余字段及关联流水原子组；普通消费拆分备注及其余字段和关联流水原子组。TV-04–06、12、14 的合并行为经单元及受控账户同步测试验证，另覆盖关联积分显示和计时守卫。待确认问题为空。

**A3.2 状态**　已实现，提交 `4d96b78`，待代码审核。规则 `KL-SYNC-01.3/.10`；修改限客户端对账、账户缓存、局部差异 UI、PATCH 条件校验与对应测试。普通事件、消费及明确关联的积分流水可隔离为记录组。Web 和 Native 保留祖先、本机与初始远端证据；无关记录继续走现有差量提交。快照覆盖不完整或关联数据无法安全拆分时，沿用现有的保守冲突路径。局部解决只提交冲突组，服务器在同一事务内检查 epoch 和 revision；旧服务端无法校验 epoch 时保留草稿。验收覆盖 TV-25、跨重启、无关记录提交、远端并发写入、同 revision 的 epoch 变化，以及较新远端字段的保留。

**实施风险**　A2 的旧摘要口径需共存。A3 保留无法表达安全分区的旧 PUT 草稿。A4 的代价是受恢复影响且无法携带 epoch 的客户端只读，须先确认再实施。测试继续覆盖账本与计时保护、旧缓存迁移和部分历史。

## 阶段 B 长期演进

实施规则 `KL-SYNC-01.4`、`.5` 的操作追踪、`.7`、`.8`、`.9`。先以单次打卡和计数为两个可独立验收的动作，验证 Web/手机队列与 Hub 经 Actions 或 Device 接口提交时共用操作身份及业务规则。服务端以 `server/action-service.mjs`、`server/device-service.mjs`、`server/habit-service.mjs`、`shared/habit-domain.mjs`、`server/db.mjs`、`server/data-service.mjs` 为候选落点。客户端沿用 `src/lib/accountSync.ts` 和现有持久化。再按已确认的删除/恢复和来源规则迁移消费、事件等动作。B 的向量含双设备同日、边界、计数、超时重放、删除恢复及重算。Hub 固件和真实设备的持久队列能力需在安排对应实施任务时核验。

**实施风险**　Actions 凭证会过期，跨期重放需要凭证覆盖边界。旧写入口若仍可绕过唯一性或因果检查，会破坏服务端保证；迁移应先验证兼容路径。回滚须保留操作凭证和未确认草稿。历史打卡日切与历史计分取值沿用已确认规则。

| 子阶段 | 文件与函数、现有行为及预期 | 最小验收 |
| --- | --- | --- |
| B1 打卡与计数 | `action-service.mjs:execute`、`device-service.mjs:createCheckIn/syncBatch`、`habit-service.mjs:checkInInTx/incrementInTx`、`accountSync.ts` 与账户仓库。分离的确认日志及快照 ID → 共享操作确认与业务日唯一性，计数按增量。 | TV-07、08、17、19、22、24。 |
| B2 撤销、恢复与疑似重复 | `action-service.mjs:undoExecution`、`device-service.mjs:deleteCheckIn`、习惯服务撤销入口及 `activity-service.mjs` 的事件/消费创建、删除和撤销。独立记录和现有撤销日志 → 目标动作因果、原结算回退及独立的疑似重复提示。 | TV-13、18、21；疑似重复保留两笔，撤销目标明确。 |

## 待确认

- **当前**　审核 A3.2 的独立提交和回归结果。
- **A4 前**　是否接受恢复后无 epoch 能力的旧 Web、Android、Hub 只读，以及哪些旧端须先升级再启用恢复写门槛。
- **B 前**　确认统一业务日时区与日切配置变更的生效边界、旧打卡历史配置未知时的处理，以及支持的最长离线重放期。
