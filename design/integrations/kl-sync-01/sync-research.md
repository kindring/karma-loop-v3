# KL-SYNC-01 外部同步机制研究

查阅日期 2026-12-17。Joplin 源码链接指向核查时的 `dev` 分支。Obsidian Sync 的结论限于官方帮助说明的行为。

## 外部项目的机制

### Joplin

- **同步单位与状态**。笔记、文件夹、资源等独立同步项由 `BaseItem` 体系表示。`sync_items` 按同步目标保存各项的同步状态，包括 `sync_time` 和禁用状态。`Synchronizer.start()` 拦截同实例中已运行的同步，默认依次上传、向远端传播本地删除、拉取远端增量。Joplin Server 的增量接口用游标分页，文档明确要求重复删除按空操作处理，失效游标则重新同步。[同步技术规范](https://joplinapp.org/help/dev/spec/sync/) · [Synchronizer.ts](https://github.com/laurent22/joplin/blob/dev/packages/lib/Synchronizer.ts) · [Server delta sync](https://joplinapp.org/help/dev/spec/server_delta_sync/)
- **候选冲突与处理**。上传分支从 `BaseItem.itemsThatNeedSync` 取本地待同步项，读取远端项实际内容。若远端项的 `updated_time` 晚于该项的 `sync_time`，候选动作按笔记、资源或其他项分型。对笔记，`handleConflictAction` 检查 `Note.mustHandleConflict`，符合条件时按目标和笔记 ID 取 `Note.syncBaseContent`，将标题和正文交给按行三方合并。单边变化和两边一致的变化可合并，仍有冲突时创建冲突副本，两份笔记可同时包含已合并的片段。缺少 Base、密文无法解开等情况下回退到冲突副本。源码中完全合并会推进时间以触发上传，普通 `ItemConflict` 分支在远端项存在时用远端覆盖本地。[Synchronizer.ts](https://github.com/laurent22/joplin/blob/dev/packages/lib/Synchronizer.ts) · [handleConflictAction.ts](https://github.com/laurent22/joplin/blob/dev/packages/lib/services/synchronizer/utils/handleConflictAction.ts) · [Conflict auto-merge](https://joplinapp.org/help/dev/spec/conflict_auto_merge/)

### Obsidian Sync

- **面向用户的处理**。Markdown 笔记支持自动合并和保留冲突文件，偏好按设备配置。保留冲突文件时原文件保留远端内容，冲突副本保留检测设备的内容。官方还记载了设置 JSON 的键覆盖、其他文件的修改时间优先，以及某些短时间同名新建笔记保留远端的行为。[冲突处理与同名新建](https://obsidian.md/help/sync/troubleshoot)
- **可诊断与可恢复**。状态图标显示已同步、同步中、暂停或断开。活动日志列出上传、下载、删除和错误，可按合并冲突筛选，关闭应用后不保留。版本历史允许检查和恢复旧版本以及已删除文件，保留期随计划和文件类型变化。[状态和活动日志](https://obsidian.md/help/Obsidian%2BSync/Status%2Bicon%2Band%2Bmessages) · [版本历史](https://obsidian.md/help/Obsidian%2BSync/Version%2Bhistory)

### Automerge

- **操作语义随类型变化**。Map 中不同属性的并发修改可并存。List 的有序序列与 Text 的字符级操作可合并并发插入和删除，同位置插入的顺序在各端一致。Counter 合并并发增减操作，其语义区别于对普通数字属性赋值。[数据模型](https://automerge.org/docs/reference/documents/) · [冲突语义](https://automerge.org/docs/reference/documents/conflicts/)
- **同属性分歧**。并发赋予同属性不同值时，默认读出按内部操作 ID 排序选出的确定值。排序使用计数器与 actor ID。应用仍可用 `getConflicts()` 读到所有并发赋值，后续赋值可解决冲突。[冲突语义](https://automerge.org/docs/reference/documents/conflicts/)

### CouchDB

- **写入前置条件与复制分支**。单节点写入需要提供当前文档的 `_rev`，其已被替代时返回 409。跨副本复制可产生同一文档的多个叶版本，默认读取确定性选出的可见版本，其余分支仍可查出并由应用归并或呈现。[Conflict avoidance / Revision tree](https://docs.couchdb.org/en/stable/replication/conflicts.html#conflict-avoidance) · [Working with conflicting documents](https://docs.couchdb.org/en/stable/replication/conflicts.html)
- **共同祖先与可用快照**。通过比较分支的历史 revision ID 可寻找共同祖先。压缩会清除非叶版本的正文，已知某个祖先 ID 时仍可能缺少其正文。分支解析可将其他叶标为删除。[Replication and conflict model](https://docs.couchdb.org/en/stable/replication/conflicts.html)

### Git

- **三方合并与差异展示**。Git 通过提交拓扑寻找合并基点。非重叠更改及两边相同的文本变化可归并，重叠分歧保留两边的文本，`diff3` 还展示祖先文本。`git diff --merge-base A B` 可查看从共同基点到 B 的改动。[merge-base](https://git-scm.com/docs/git-merge-base) · [冲突呈现](https://git-scm.com/docs/git-merge#_how_conflicts_are_presented) · [diff](https://git-scm.com/docs/git-diff)

## 对 Karma Loop 的设计推导

| 来源 | 候选设计 |
| --- | --- |
| Joplin、CouchDB | 让 revision 检测提交基点是否过期。客户端保存与服务端确认版本配对的规范化 Base；待提交的合并结果保留在本地待同步状态。长期可按实体同步，并让拉取进度独立于实体是否冲突。 |
| Git、Joplin | 用实体 ID 和业务字段比较 Base、Local、Remote。同值和互不重叠的改动自动归并，分歧保留原始内容。详情展示两端相对 Base 真正改过的字段。缺少共同基点时，只自动确认可独立证明的等价或幂等结果。 |
| Automerge | 用稳定操作 ID 识别传输重试和同一操作的重复投递，用增量表达每次计数。集合按业务 ID 和字段语义合并；整段备注采用保守的字段级处理。单次打卡的业务唯一性和消费疑似重复仍依赖 Karma Loop 自己的业务规则。 |
| Obsidian Sync | 分别呈现同步活动、待解决分歧和值的恢复入口。日志记录来源、版本、操作 ID 和处理结果，原始值保存在可恢复的冲突记录中。接近的时间用于筛选疑似重复，用户是否发生了两次独立行为仍由业务证据和规则决定。 |

接入方案可沿用现有客户端和服务端数据通道；具体适用条件见 [同步规格](sync.spec.md) 和 [合并规则](sync-merge-rules.md)。
