# KL-SYNC-01 同步源码审计

## H01–H06 隔离集成回归

回归基准为 `codex/kl-sync-hotfixes` 的 `df62f89`。在独立目录复制运行所需源码，覆盖并核对该提交的 8 个热修复文件，再用独立 SQLite、测试账号、伪本地存储和动态回环端口运行。使用已安装依赖，无线上配置、线上数据库与外部邮件。应用代码与仓库中的测试保持原样。

| 验收 | 回环 HTTP 链路实测 |
| --- | --- |
| 单窗口连续保存 | r1 上第一笔 PATCH 已提交到 r2，扣住 HTTP 回执，让真实 Sync Bus 通知先到。回执前继续编辑，只有一笔写入在途。释放回执后第二笔以 r2 为基础提交到 r3，两笔内容和迁移设置都保留。 |
| 离线草稿重启 | r3 断网保存后停止并重新启动客户端模块会话。草稿可见且仍待提交，已确认 Base 无该笔事件。恢复联网后先 GET 对账，再发一笔 PATCH 至 r4，记录恰好存在一次。 |
| 迟到分页 | 扣住包含旧记录的 r4 页，同时通过 HTTP 写入删除并差量同步至 r5。释放旧页后未应用，随后从 offset 0 重试，r5 的完整记录中仍无已删除项。 |
| 等价 PUT/PATCH | r5 的同内容 PUT 和空 PATCH 均返回 r5。直接用只读 SQLite 连接比较，payload、更新时间及历史 diff 原样保留；Sync Bus 未增加通知。 |

回环 HTTP 用例连续运行 3 次均通过；前端相关测试原样运行 45 项通过。服务端 46 项原样完整复跑通过，隔离稳定化复跑也为 46 项通过。应用与工具配置的 TypeScript 检查通过。

扩展服务器用例曾暴露 Device 既有夹具的偶发失败。两个本应完全一致的批量重试分别读取 `Date.now()`，一旦相差 1 ms，`occurredAt` 改变，第二个请求会被判为同操作 ID、不同请求参数。将差值固定为 1 ms，在 H01 前的基线数据服务和当前版本复现同一断言失败。让隔离测试复用同一个时间后整组通过。原仓库测试维持当前版本。隔离目录遗漏的 OpenAPI 文件已补齐后复跑。

剩余覆盖边界：

- Web 重启使用真实账户同步模块和伪本地存储。真实浏览器进程重启、Android 原生持久化和 Hub 硬件均未在这次回环运行中使用。
- 旧服务端省略分页 `accountId/syncEpoch` 时，客户端只能依据本地账户世代和 revision 做校验。恢复后版本重用、旧端写入及旧草稿跨 epoch 隔离仍依赖 A4。
- 真冲突的局部阻塞和持久化属 A3。跨入口离线动作的执行确认、业务唯一性和去重属 B。本次结果不覆盖这些阶段。

## A0 实测与复跑

运行 `node --experimental-transform-types --test src/lib/klSyncA0.test.mjs`。也可在 `--test` 后用 `--test-name-pattern=A0-04` 等单独选择用例。测试使用真实迁移、协调器、差量模块与内存 SQLite 服务，fetch 转接器直接调用 data service。Web 启动用例复刻 Shell 的入参，不启动浏览器；通知用服务端提交回调和直接触发客户端 hint 验证，不建立 SSE 连接。用例用伪时钟驱动 250 ms 保存防抖，用手动释放的响应控制顺序。日志输出序号、请求 ID、revision、状态和测试记录 ID，可和断言互相核对。

| 用例 | 实际事件序列或结果 | 已证实的根因或行为边界 |
| --- | --- | --- |
| 01 字段迁移 | 服务端规范化含 `expenseCategories/tagGroups/transactionBaseKarma` 的合法数据 → 客户端迁移 → 三个字段均缺失。 | `storage.ts:migratePersistentData` 的返回投影遗漏字段；`db.mjs:normalizeData` 保留它们。 |
| 02 键序 | Base 没有事件 E → Local、Remote 分别加入同名同 ID 同内容 E，仅对象键序不同 → 合并返回 `null`，摘要相同、补丁为空、面板 0 条。 | `mergeAccountData.ts:same/mergeByKey` 使用普通 JSON 序列化，`dataDiff.ts:computeDataPatch` 和 `conflictDiff.ts:buildConflictDiffEntries` 使用稳定比较。 |
| 03 空写 | 读取 r0 → 等价 PUT 提交到 r1 → 空 PATCH 提交到 r2。两条历史 diff 为空且摘要一致，提交通知回调触发两次。 | `data-service.mjs:write/applyDiff` 在校验后调用 `db.mjs:updateData`，后者先写 revision，再计算历史 diff。 |
| 04 Web 脏缓存 | 缓存 r3、确认 Base 为空、草稿含一笔事件 → 读缓存 → 按 Web 启动参数调用 `startAccount` → `syncing → saved`，缓存变干净。事件仍可见，fetch 0 次。 | `AuthenticatedAppShell.tsx` 将缓存草稿作为 `serverData` 传入。`accountSync.ts:startAccount` 用它覆盖同版本 Base，`flush` 见空补丁后清除待提交标记。 |
| 05 单窗口假冲突 | r1 载入缺失分类的本地投影 → 新增一笔事件 → 四轮 `PATCH(base=1) → 40901 + serverDigest → GET r1` → 客户端进入 `conflict`。r1 未推进。 | `applyDiff` 比较应用到完整快照后的摘要与客户端遗漏配置的摘要。`flush` 将摘要拒绝视为版本竞争，三次合并重试耗尽后提示冲突。 |
| 06 正常串行对照 | 草稿 1 → PATCH 1 冻结发送 → 服务端提交 r2，扣住响应 → 草稿 2 → r2 通知 → 释放回执并推进本地 r2 → PATCH 2 只携带新备注 → r3，已同步。 | 普通保存串行闸门在该序列生效。自身 r2 通知被 r2 回执消化，未额外拉取或回写。配对 Base 的推进通过缓存写入和下一次请求的版本观测。 |
| 07 旧分页 | r1 分页读取并扣住响应 → 服务端删除该页旧记录并写 r2 → GET diff 应用 r2 → 释放 r1 页 → r2 缓存重新出现已删除 ID。 | `accountSync.ts:loadNextAccountPage` 只校验账户世代，未检查 `page.revision` 就合入缓存和 Base。已复现本地回灌，未观察到自动上传。 |
| 08 一致性 | 服务器 normalize、客户端 migrate 各重复两次 → 各自稳定。在同一规范化快照上，前后端生成相同摘要和补丁，应用后与目标等价、再算为空、重复应用保持结果。 | 同输入的一致性成立。当前迁移投影虽幂等，却与服务端规范化的投影摘要不同；键序比较的例外由 02 单独覆盖。 |
| 09 错误分流 | 用 PUT/PATCH 快照语义修改心愿兑换事实 → 真正的商城守卫拒绝 PATCH（40900、无 serverDigest） → 客户端仍执行四轮 PATCH/GET 并报冲突，商城事实与版本未改。 | `accountSync.ts:flush` 的 `cause.status === 409` 将业务拒绝和版本/摘要错误一起送进重试。 |
| 10 因果对照 | 对测试输入单独补回服务端三项配置后的摘要相同 → 相同单窗口新增事件成功保存 → 一次 PATCH，r1 → r2，三个设置保留。 | 补齐此次迁移丢失的字段足以消除这个实测路径的摘要拒绝。测试仅改变输入，正式迁移函数仍保持原样。 |

当前时序证据限于上述请求轨迹。商城响应迟到、范围分页多请求及真实设备重连仍为待核对风险。用例 03 的通知验证位于提交回调层，实际 SSE 传输沿用原审计的调用链证据。

### 当前工作树测试基线

| 验证 | 结果 |
| --- | --- |
| `klSyncA0.test.mjs` | 全套连续运行 5 次，每次 10 通过。01–04 各单独运行也通过。明确标注为 current defect 的断言用于锁定当前错误表现，修复获批后应在对应补丁中改为目标断言。 |
| `mergeAccountData.test.ts`、`storage.test.ts`、`partialSnapshot.test.mjs`、`syncCoordinator.test.ts` | 22 通过，1 失败。协调器综合用例第 328 行等 30 ms 就期待 `offline`，实际为 `syncing`，早于 250 ms 写入防抖。 |
| `server/data-diff.test.mjs` | 1 通过，1 失败。第 110 行直接比较原始 seed 与服务器规范化后的摘要，`transactionBaseKarma` 的缺省和 0 造成漂移。 |

### 可单独审核的最小后续补丁

| 补丁 | 候选修改与验收 |
| --- | --- |
| 字段迁移 | `src/lib/storage.ts:migratePersistentData` 按既有合法值和默认值规则保留三项设置，区分显式空数组与缺省。加读写往返与 UI 未编辑时保留检查。翻转 01、05、08 的相关断言，保留 10 作为对照。 |
| 草稿误确认 | `src/app/AuthenticatedAppShell.tsx` 的 cache-first 调用和 `src/lib/accountSync.ts:startAccount`。缓存中的已确认 Base 与可展示草稿分别传递；没有可信 Base 时保持待核对，收到服务端证据后才清标记。用 04 验证离线重启和后续重连，复查缓存旧格式。 |
| 键序误判 | `src/lib/mergeAccountData.ts:same` 复用既有稳定对象比较。保留数组顺序和现有业务守卫。翻转 02，补充不同内容仍冲突的断言。 |
| 错误分类 | `server/data-service.mjs:applyDiff/write` 提供可识别的版本、摘要和业务拒绝原因，`src/lib/accountSync.ts:flush` 分流；兼容旧响应已有的 `serverDigest` 与业务 code。有据的版本过期才走合并重试。摘要失败做有限对账，业务拒绝保留草稿并呈现原因。使用 05、09 与真实过期版本回归分别审核。 |

以上四项没有重构依赖。字段迁移和错误分类共享 05 的观察点，可分别审核。空写抑制和分页 revision 校验分别对应 03 和 07，留作后续独立改动。

## 第二轮优先证据（2026-12-18）

- **已复现，单窗口、零并发写入。** A1 的实际顺序为 `GET r1 → 新增事件 → PATCH r1 摘要拒绝 → GET r1`，PATCH 与 GET 轮转四次后弹出冲突。坏摘要来自客户端迁移遗漏配置，首先核查 `migratePersistentData`、`flush`、`applyDiff`。原复现入口仍见本文末尾。这里的审计编号 A1–A5 与下文实施阶段编号分属两套编号。
- **源码证实。** 普通保存与拉取互斥。分页应用、手动解决和商城有独立入口。应用层 restore 会抬高 revision 并增加 epoch，Staging 整库文件切换直接使用传入文件。
- **已复现，恢复写入边界。** 两个独立内存 SQLite 快照使用相同账户，各自写到 `(epoch=1, revision=1)`，内容分别为 `old-client-base` 与 `restored-different-content`。用前一个快照派生的旧客户端 PUT 写到后一个快照，当前 `createDataService.write` 接受并推进至 revision 2，覆盖后者内容。验证的是版本号重用时的服务端 CAS 行为，鉴权已由测试调用者模拟。
- **待 A0/A4 验证。** 分页是否在实际时序下混合版本、商城迟到响应是否改变 Base，以及整库替换后旧浏览器、Android、Hub 凭证真实可达性。内存实验未执行实际整库部署切换或设备重连。

## revision、草稿与 Base 写入入口清单

| 路径 | 源码入口 / 写入 | 交叉边界 |
| --- | --- | --- |
| Web／Android 常规本地操作 | `src/stores/usePrototypeStore.ts` 中 `syncStorage → saveAccountData`。覆盖打卡新增、编辑、撤销、分组；计时开始、暂停、继续、延长、手动或自动结算、取消、删除、编辑、补录；消费、事件 CRUD；计划、习惯、标签、分类、主题、周报、愿景及商城配置。 | 动作先写草稿。自动计时结算 `reconcileTimedActivities` 也能触发写入。同域 Actions 可能已在云端提交。 |
| 快照写与导入 | `src/lib/accountSync.ts` 的 `flush`、`resolveConflictWithCustom/Local`，Web/Native 首次迁移调用 import；`server/routes/data.mjs → data-service.mjs:applyDiff/write → db.mjs:updateData`。 | 全局 revision、商城事实校验、计时终态与墓碑共用。导入走 revision 0，手工解决目前可独立 PUT。 |
| 动作、撤销 | `server/routes/actions.mjs → action-service.mjs:execute/undoExecution`。`habit-service.mjs:checkInInTx/incrementInTx/undoCheckInInTx/undoCheckInsInTx`，`activity-service.mjs:createEventInTx/deleteEventInTx/createTransactionInTx/undoTransactionsInTx/undoEventsInTx` 都可写 revision。 | Actions 键只证明该入口的操作结果；撤销可改记录和积分。查看、列表等只读动作不写 revision。 |
| Actions 计时器 | `activity-service.mjs:startHabitTimerInTx/startEventTimerInTx/finishTimerInTx/pauseTimerInTx/resumeTimerInTx/postponeTimerInTx/cancelTimerInTx/undoTimerInTx → commitTimerTransition → updateData`。 | 和快照共享计时记录及关联流水；推送到期提醒与 Cursor 只读提示本身不提交。 |
| 旧设备写入 | `server/routes/device.mjs → device-service.mjs:createCheckIn/deleteCheckIn/syncBatch`。写入共用 revision，重试使用独立的 `clientMutationId` 日志。 | Actions 与 Device 对同笔请求目前没有共享确认记录。 |
| 商城事实 | `usePrototypeStore.ts:redeemWish/fulfillWish/unlockFloristryAsset → accountSync.ts:runShopAction`；`data-service.mjs:shopAction/fulfillWish → db.mjs:applyShopAction/fulfillWish → updateData`。 | 既有 `/api/shop/redeem` 也是写入口。成功响应和部分错误后的权威读取可用商城快照替换 Base。普通快照不具备兑换写权限。 |
| 拉取、分页、冲突选择 | `accountSync.ts:reconcileCloudAccount/loadAccountRange/loadNextAccountPage/loadRemainingAccountPages/resolveConflictWithServer` 改 Base 或草稿；`checkSyncCursorConsistency/notifyRemoteSyncHint` 只触发调度。 | 页并发返回需复验覆盖与版本，远端 hydrate 本身没有全局回灌订阅。 |
| 启动、退出、重读和缓存 | `accountSync.ts:startAccount/startCloudAccountFromRepository/startLocalAccount/stopAccount/loadServerAccount/writeCache`；`AuthenticatedAppShell.tsx` 和 `NativeApp.tsx` 的启动、导入及主题补写；`persistence/accountRepository.ts` 的本地 envelope。 | Web cache-first 启动和 Native 持久化字段不同；重登应保留隔离的未决草稿。设置备份页恢复后显式调用 `loadServerAccount`。 |
| 数据生命周期 | `db.mjs:createUser` 初始化 r0；`backup-service.mjs:restoreVersion → applyStateToDatabase` 重写数据和版本，清历史及计时墓碑；`staging-supervisor.mjs:processIncomingDbRestore` 停服务、换文件、启动。 | 应用层恢复对保留账户给出 `max(当前, 归档)+1` 和 epoch+1。文件切换可带回旧 revision、旧 epoch 和旧执行凭证；在线恢复的抬高版本仍挡不住旧客户端对账后使用新 revision 重提。 |

盘点以 `updateData`、`account_data` 的 SQL 变更以及客户端 `base/pending/revision/syncEpoch` 赋值点交叉核对。账户管理、配对与通知类入口只影响身份、授权或调度的部分纳入世代校验。

审计对象为当前工作树（HEAD `af562b5`，含已有未提交改动）。以源码和隔离复现为依据，未读取线上数据，未修改业务代码。

## 已复现问题

| 编号 | 条件与证据 | 观察结果 |
| --- | --- | --- |
| A1 | 单个云账号客户端完整加载。服务端保存了 `expenseCategories`，GET 响应含该字段，`migratePersistentData` 构造 Base 时遗漏该字段。新增一条普通事件后，PATCH 只提交已发现的本地增量，却携带遗漏此字段的全量摘要。服务端把补丁应用于含该字段的真实快照，摘要不一致，返回与旧版本共用的 40901。客户端再拉取时仍经过同一迁移，从而重复。见 `src/lib/storage.ts:91–155`、`src/lib/accountSync.ts:491–512, 560–633`、`server/data-service.mjs:159–224`。 | 用真实客户端模块、真实服务端 data service、内存 SQLite 和 fetch 转接器复现。服务端 revision 始终为 1，四次 PATCH 均因摘要被拒，每次伴随 GET 1，客户端最终显示“同步冲突，请打开差异选择器决定保留版本”。整段无其他写入。 |
| A2 | 同一个实体 ID 在两端的对象属性插入顺序不同。补丁和差异窗递归排序对象键，三方合并 `same` 使用普通 `JSON.stringify`，按实体比较。见 `src/lib/mergeAccountData.ts:6–58`、`src/lib/dataDiff.ts:58–72, 132–179`、`src/lib/conflictDiff.ts:129`。 | 用实际模块复现 Base 无该实体、两端分别加入属性值相同的 `eventRecords[e]`。仅交换 `id/title/note` 的键序，合并返回 `null`，Local→Remote 补丁为空，差异窗条目数为 0。 |
| A3 | `updateData` 先加 revision，再生成历史补丁。当前 revision 上提交规范化后相同的 PUT 或空 PATCH，两条服务端入口均调用它。见 `server/db.mjs:376–411`、`server/data-service.mjs:224–253, 299–322`。 | 内存 SQLite 实测同内容 PUT 令 revision 0→1，空 PATCH 令其 1→2。历史两条补丁均为空，摘要一致，提交回调两次。正常客户端 `flush` 会在检测到空补丁时本地短路。 |
| A4 | 客户端迁移遗漏 `tagGroups`、`expenseCategories`、`transactionBaseKarma` 三项，Store 会保存它们，服务器会保留或补默认值，并参与摘要。客户端还规范化标签分组，Base 与界面可见状态有不同形状。见 `src/lib/storage.ts:91–155`、`src/stores/usePrototypeStore.ts:343–367, 589–623`、`server/db.mjs:51–130`。 | 真实迁移函数读入包含三项的快照后，三项均缺失。另验证服务端规范化可使当前 revision 的请求失败：直接提交 `transactionBaseKarma=101` 及规范化前摘要，服务器会按规则归零并返回 40901，revision 不变。该输入用于隔离比较机制，日常 UI 入口有范围限制。 |
| A5 | Web cache-first 把脏缓存的 `data` 和原 revision 一起传给 `startAccount`。同 revision 分支将这份草稿同时当成已确认 Base，`flush` 算出空补丁并清除 `pending`。见 `src/app/AuthenticatedAppShell.tsx:105–118`、`src/lib/accountSync.ts:473–500, 807–825`。 | 用真实客户端模块和内存缓存复现。缓存为 revision 3，有一笔离线事件，启动未发任何请求，离线事件仍在本地显示，但缓存 `pending` 变为 `false`，状态进入 `saved`。 |

A1 和 A2 分别给出单窗口反复冲突、面板无差异的可重现机制。A3 能放大版本跳变，但无证据表明它是现场弹窗的必要条件。

## 当前调用链

```mermaid
flowchart TD
  A["习惯项打卡 / 快速消费"] --> B["Zustand action 计算新状态并调用 syncStorage"]
  B --> C["saveAccountData 写草稿并设 pending"]
  C --> D["250 ms 防抖 / 1.2 s 最长等待 → flush"]
  D --> E["PATCH /api/data/diff 或满足条件的 PUT /api/data"]
  E --> F["data service 事务内检查 revision、业务约束和摘要"]
  F --> G["updateData 写快照，递增账号 revision，记录 diff"]
  G --> H["响应确认 → 客户端更新 base/revision、草稿缓存"]
  G --> I["提交回调 → SSE 失效提示"]
  I --> J["远程提示或 cursor 兜底 → reconcileCloudAccount"]
  J --> K["GET diff / bootstrap / 完整快照"]
  K --> L["hydrateAccount；还有未提交修改时合并后继续 flush"]
```

1. **普通客户端写入**。例如 `HabitItem` 在 `src/features/dashboard/components/HabitItem.tsx:36,204` 调用 Store 的 `addCheckIn`。快速消费从 `src/components/QuickExpenseModal.tsx:180` 调用 `addTransaction`。两者在 Store action 内生成记录及关联结果，通过 `syncStorage` 提交下一状态，同时让 Zustand 显示本地结果。Web 和移动端云模式共用 `accountSync.ts`。本机模式只保存本地。见 `src/stores/usePrototypeStore.ts:343–367, 711–762, 1844`、`src/app/AuthenticatedAppShell.tsx:50–91`、`src/app/NativeApp.tsx:116–149, 357–372`。
2. **上传与确认**。`saveAccountData` 不等待网络，更新 `pending` 并写缓存；`flush` 取走这一版草稿，把在途期间的新编辑留在 `pending`。有 Base 时计算按 ID 的补丁，已完整加载才附全量摘要；完整快照且老服务器 PATCH 404 时回退 PUT。缺少 Base 只在快照完整时允许 PUT。`registerDataRoutes` 把请求交给 `applyDiff/write`。事务通过全局 revision CAS、商城不可伪造事实和计时器约束后写 SQLite；提交后推送失效提示。确认后当前实现只读取响应的 revision，直接将发送前的 `data` 当成已确认 Base。见 `src/lib/accountSync.ts:376–396, 473–552, 879–912`、`server/routes/data.mjs:41–60`、`server/data-service.mjs:159–322`、`server/db.mjs:376–411`、`server/index.mjs:98–105`。
3. **后台拉取**。SSE 只传 revision/变更域等通知，客户端把 SSE 和定时 cursor 校验转成同一目标 revision。没有预先收到更新提示时，有草稿会先 flush；否则请求 diff，遇历史缺口、epoch 变化、对账失败或兼容条件时进入 bootstrap／完整读取。前台恢复与 online 事件可启动恢复流程。应用已拉取数据时由注册的 `hydrateAccount` 更新 Store，存在未提交修改才继续合并与上传。见 `server/sync-sse.mjs:5,132,270`、`src/lib/syncStream.ts:134–188`、`src/lib/accountSync.ts:409–472, 917–1203, 1757–1825`、`src/app/AuthenticatedAppShell.tsx:212–232`、`src/app/NativeApp.tsx:226–253`。

## 并发、写入与数据边界

| 检查项 | 源码判断与触发条件 |
| --- | --- |
| 同窗口自动保存、防抖与轮询 | 普通 `flush` 与 `reconcileCloudAccount` 用 `sending/reconciling` 互斥；双计时器共用清理，SSE/cursor 合并为待处理目标。正常单窗口突发编辑没有两条普通 PATCH 同时在途。上传结束时若有草稿，`finally` 可先继续 flush，再处理已知远程目标，导致可避免的 409。商城写入等待已同步并用 `shopActionRunning` 阻断普通操作。见 `src/lib/accountSync.ts:348–472, 473–489, 680–693, 917–944, 1553–1650`。 |
| 乱序与旁路写状态 | 标准请求用账号 generation，避免旧账号响应生效。页/范围请求未共用发送互斥，返回后直接合入 `base/pending`；`loadNextAccountPage` 不核对 `page.revision`，`loadAccountRange` 的序号用于进度更新，旧请求仍能应用；`loadRemainingAccountPages` 到尾页应用后才比 revision。分页合并保留已有 ID，仍可能把旧页中当前已删除的 ID 加回，或者让 Base 混入多个 revision。冲突解决 PUT 有独立入口，返回后无 generation 检查即覆盖全局状态。属于源码可达风险，尚未隔离重现。见 `src/lib/accountSync.ts:1227–1395, 1464–1495, 1503–1541`、`src/lib/dataDiff.ts:241–273`。 |
| 全局 revision 与合并粒度 | 所有入口共用 `account_data.revision`，不相干的写入也可令正常 CAS 失败。合并支持不同 ID，并能对计划部分字段作三方比较；多数实体内两个不同字段分别改动也会冲突。三方代码和差异窗对集合顺序的处理亦不同：摘要以实体键排序，整快照相等仍保留数组顺序。见 `server/db.mjs:376–408`、`src/lib/mergeAccountData.ts:8–93, 229–337`、`src/lib/accountSync.ts:216–233`、`src/lib/dataDiff.ts:104–129`。 |
| 合并与错误分流 | `flush` 把任何 HTTP 409 都引入版本重试，包括摘要不一致、商城保护或计时状态拒绝。可合并但连续失败到上限，会写冲突状态；此时 `base/revision` 已提前设成最新 Remote，冲突对象中的 Base 和本地 revision 因此失去原始祖先，重试上限分支也没有专门的业务字段冲突证据。见 `src/lib/accountSync.ts:560–657`、`server/data-service.mjs:192–224`。 |
| 远端回灌 | Shell 注册的 hydrate 只改变 Store；不存在 Store 级自动订阅导致回灌直接上传。启动阶段可以因应用主题的本地默认值差异显式保存；`hydrateAccount` 的标签分组和默认分值会进入之后任意业务操作的全快照。见 `src/stores/usePrototypeStore.ts:343–367,589–627`、`src/app/AuthenticatedAppShell.tsx:62–90`、`src/app/NativeApp.tsx:357–372`。 |
| 已确认 Base 和离线恢复 | 脏缓存记 `revision + data + base`，但 PATCH 成功以提交快照作 Base，PUT 成功也没有接收规范化快照；后续读取又丢设置。Web cache-first 会在没有发送的情况下标掉草稿（A5）；Web 启动没传缓存 epoch。移动端版本字段 `syncedRevision/syncBase` 会保留，但仓库 envelope 无 epoch；缓存缺 `syncBase` 时直接回退脏数据。恢复导致的 epoch 变化会把旧草稿隔离到内存 `conflictState`，干净远端快照写入缓存后，重启缺少旧草稿载体。以上为源码路径推导。见 `src/lib/accountSync.ts:248–339, 543–550, 726–751, 756–856, 1078–1102`、`src/app/AuthenticatedAppShell.tsx:105–118`、`src/lib/persistence/accountRepository.ts:13–27, 164–219`。 |
| 网络超时与重试 | `apiRequest` 直接 fetch。旧 PUT/PATCH 没有操作 ID；同一个旧 revision 的重试会被 CAS 拒绝，客户端再次读取并尝试内容去重；对于服务端已成功且迁移/合并后确实等价可短路。若本地基底错、规范化不同或期间存在后续远程编辑，内容对账不能证明该操作是否执行。见 `src/lib/api.ts:42`、`src/lib/accountSync.ts:556–615, 1693–1704`。 |
| Actions、Device 与旧快照交叉写入 | Actions `execute/undo` 使用账号内操作幂等键与请求哈希；Karma Hub 可用既有 Device mutation 入口，使用自身 `clientMutationId`；两套日志分别保存约 30 天。两者与 Web/Mobile 的 PATCH/PUT 共写同一快照，幂等日志隔离。Actions/Device 共享领域打卡单日约束，旧快照的通用 ID 合并和服务器摘要写入没有等价业务唯一性验证。同一单次习惯同日、不同设备生成不同 ID，可在快照合并时双计。现有删除保护的计时器 tombstone 为特例。见 `server/routes/actions.mjs:14`、`server/routes/device.mjs:41–70`、`server/action-service.mjs:1692–1774, 1845–2007`、`server/device-service.mjs:49, 516–618, 626–710, 730–948`、`shared/habit-domain.mjs:478–585`、`server/data-service.mjs:184–224`。 |
| Karma、Streak 与摘要 | `computeDataSummary` 算余额/计数，单独用于同步响应和分页，没有把余额字段纳入实体差异。Streak 通过历史打卡计算，也没有独立的同步字段。但打卡 `karmaPoints` 和 `karmaEntries` 参与实体比较，包括按行为结算出的值与商城等应受保护事实；同源业务记录与结算若独立合并，无法检验重复或补算规则，不能简单排除整份账本。见 `src/lib/storage.ts:25–48`、`src/lib/dataDiff.ts:3–34`、`src/lib/habitStreak.ts:105–183`、`server/data-diff.mjs:98–139`、`src/lib/mergeAccountData.ts:288–299,386–417`。 |

## 最小诊断复现实验

- **A1**：用 `openDatabase(':memory:')`、`createUser` 与 `createDataService` 建隔离账号，通过 `write` 保存含 `expenseCategories:['Food']` 的空快照至 revision 1。把 `read(...).payload` 走 `migratePersistentData` 后交给 `startAccount`，调用 `saveAccountData` 仅新增事件。测试 fetch 把 GET 和 PATCH 分别送往 `read` 与 `applyDiff`，记录客户端状态与最终服务器 revision。事件新增是唯一用户操作。
- **A2**：用 `emptyPersistentData()` 作 Base，两边各新增 ID 为 `e` 的同一事件，一边对象键为 `id/title/note`，另一边为 `note/title/id`。分别调用 `mergeAccountData`、`computeDataPatch(Local,Remote)` 和 `buildConflictDiffEntries`。
- **A3**：新建内存账号，调用 `write(uid,{revision:0,payload:initial})`，再调用 `applyDiff(uid,{baseRevision:1,patch:{collections:{},fields:{}}})`，检查回调、`getRevisionDiffs(db,uid,0,2)` 和摘要。
- **A5**：给账号缓存写 revision 3 的空 Base 和有一笔事件的脏草稿，执行 Web 缓存启动同款调用 `readCachedAccountForBoot` → `startAccount(id,cached.revision,cached.data)`。检查网络请求数、缓存 pending 和状态。
- **版本重用**：两次 `openDatabase(':memory:')`，分别用 `createUser` 建同 ID 的测试账户，`createDataService.write` 写不同事件内容到 revision 1。把第一份的 revision 与旧草稿交给第二份的 `write`，检查前后 `read` 的 epoch、revision 与事件内容。实际恢复路由的鉴权和切换生命周期由 A4 验证。
- **现有协调器测试**：单独运行 `src/lib/syncCoordinator.test.ts` 得到 2 通过、1 失败。综合场景在第 328 行等待 30 ms 后要求 `offline`，实际仍为 `syncing`。普通写入防抖是 250 ms，测试配置只调整远程提示的防抖。该断言的时序不足以验证网络失败后的状态。
- **现有服务端差量测试**：`node --test server/data-diff.test.mjs` 得到 1 通过、1 失败。第 110 行的原始 seed 摘要与 bootstrap 返回的规范化摘要不符。独立比较 `emptyData()` 与 `normalizeData(emptyData())`，发现 `transactionBaseKarma` 从缺省变为 0，稳定摘要随之变化。
