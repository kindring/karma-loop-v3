# Data Spec: FAB 记录事实落地

## 1. 处理目的与边界

- FAB 提交记账或事件时，真正创建对应的 `Transaction` / `EventRecord` 事实。
- 保存当前表单提供的业务字段、所选标签和发生时间。
- 同次提交按标签配置生成 Karma 事实，使总 Karma 与今日 Karma 可派生更新。
- 本任务只打通内存 Store；不实现 Records、Timeline 页面、编辑、删除、撤销或跨刷新持久化。

## 2. 输入与输出

记账输入为 `{ amount, category, note?, tagIds, occurredAtLocal }`，输出写入现有 `Transaction`；事件输入为 `{ title, note?, tagIds, occurredAtLocal }`，输出写入现有 `EventRecord`。`occurredAtLocal` 是 `datetime-local` 的字符串值，允许为空。同次提交写入一条现有结构的 `KarmaEntry`，其 `source.type` 分别为 `transaction` 或 `event`，`source.recordId` 指向新记录。

## 3. 当前代码事实

- `QuickActionFAB` 已持有金额、分类、标题、备注与两类表单各自的 `tagIds`。
- `Tag.karmaPoints`、标签去重及标签 Karma 求和纯函数已经存在。
- `Transaction`、`EventRecord`、`KarmaEntry` 领域类型已经存在。
- Store 当前只有 `checkIns` 与 `tags`，尚无交易、事件和 Karma 条目集合。
- 现有弹窗没有收入/支出、币种或发生时间控件；界面文案明确为消费/支出。本任务只新增发生时间控件。

## 4. 处理规则

- **RF-001 记账事实规则**：合法提交时创建一条 `Transaction`，写入 `transactions`。
- **RF-002 事件事实规则**：合法提交时创建一条 `EventRecord`，写入 `eventRecords`。
- **RF-003 默认发生时间规则**：`occurredAtLocal` 留空时，一次提交只读取一次当前时间，并将该时刻作为 `occurredAt`。
- **RF-004 记账固定字段规则**：快捷记账均为支出，写入 `type='expense'`、`currency='CNY'`；不新增收入或币种控件，也不为未来收入入口预留架构。
- **RF-005 文本归一规则**：分类使用当前选项值，未选分类时保存未分类事实；标题与备注写入前 `trim`；空备注写为 `undefined`。
- **RF-006 标签规则**：提交时去重 `tagIds`；只保存全局标签库中可解析的 ID，未知 ID 不写入记录且不产生 Karma。
- **RF-007 Karma 快照规则**：按提交时有效标签的 `karmaPoints` 求和并生成关联 `KarmaEntry`；标签配置后续变化不得追溯改变已提交积分。
- **RF-008 零分条目规则**：未选标签或合计为 `0` 时仍生成一条 `points=0` 的 `KarmaEntry`，保持一条记录对应一条积分事实。
- **RF-009 原子提交规则**：记录与对应 Karma 条目必须在同一次 Store 更新中写入。
- **RF-010 成功反馈规则**：Toast 展示记录摘要和实际入账 Karma；随后关闭弹窗并重置表单。
- **RF-011 非法提交规则**：金额必须为有限且大于 `0` 的数；事件标题 `trim` 后不得为空。非法输入不写入事实，弹窗保持打开。
- **RF-012 顺序规则**：新事实插入各自数组首部。
- **RF-013 本地时间解析规则**：非空 `datetime-local` 值按用户设备本地时区解析为 `Date`，再使用 `toISOString()` 写入领域事实；不得把无时区字符串直接拼接 `Z` 当作 UTC。
- **RF-014 时间校验规则**：解析结果必须为有效日期且不得晚于本次提交读取的 `now`；无效或未来时间不写入任何事实，弹窗保持打开并提示错误。过去时间与等于 `now` 的时间允许提交。
- **RF-015 时间一致性规则**：记录和关联 `KarmaEntry` 必须复用同一个已解析 ISO 字符串，不得分别读取或转换时间。
- **RF-016 时间表单重置规则**：时间字段初始与重开值均为空，空值在 UI 中表示“现在”；取消、ESC 关闭或成功提交后重置为空。记账弹窗点击遮罩不关闭。校验失败时保留输入。

## 5. 伪代码

```typescript
function submitRecord(kind, input, now = new Date()) {
  validate(kind, input)
  const occurredAt = resolveOccurredAt(input.occurredAtLocal, now)
  const tags = resolveExistingUniqueTags(state.tags, input.tagIds)
  const record = buildRecord(kind, input, tags, occurredAt)
  const entry = buildKarmaEntry(record, sum(tags.karmaPoints), occurredAt)

  set((state) => ({
    [recordCollection(kind)]: [record, ...state[recordCollection(kind)]],
    karmaEntries: [entry, ...state.karmaEntries],
    notification: successNotification(record, entry.points),
  }))
}

function resolveOccurredAt(localValue, now) {
  if (localValue === '') return now.toISOString()
  const selected = new Date(localValue) // datetime-local 按设备本地时区解析
  if (Number.isNaN(selected.getTime()) || selected.getTime() > now.getTime()) {
    throw new ValidationError('发生时间无效或晚于当前时间')
  }
  return selected.toISOString()
}
```

## 6. 不变量

1. 每条本任务创建的交易或事件恰有一条 Karma 条目指向它。
2. 关联记录与 Karma 条目的 `occurredAt` 完全相同。
3. 已保存 `tagIds` 无重复，且均能在提交时的标签库解析。
4. 成功提交导致的 Karma 差值等于对应 `KarmaEntry.points`。
5. 失败提交不改变三个事实集合。
6. 时间字段为空时，记录时间等于本次提交的 `now`；非空时，记录时间等于所选本地时间对应的 ISO 时刻。

## 7. 验收场景

- **AC-RF-001**：提交金额、分类、备注和两个标签后，新增字段完整的支出交易。
- **AC-RF-002**：提交标题、备注和标签后，新增字段完整的事件记录。
- **AC-RF-003**：标签为 `+2` 与 `-1` 时生成 `points=+1` 的关联条目，总 Karma 和今日 Karma均增加 `1`。
- **AC-RF-004**：无标签或标签合计 `0` 时记录仍成功，并生成零分条目。
- **AC-RF-005**：重复与未知标签 ID 被清理，既不进入记录也不计分。
- **AC-RF-006**：金额为 `0`、负数或非有限数时不创建交易；空白标题不创建事件。
- **AC-RF-007**：成功 Toast 使用真实入账值，弹窗关闭且表单恢复初始状态。
- **AC-RF-008**：提交只改变内存 Store；持久化及 Records/Timeline 展示不属于本任务。
- **AC-RF-009**：时间留空提交时，记录与 Karma 条目使用同一个提交瞬间。
- **AC-RF-010**：选择有效过去本地时间时，两条事实保存同一个正确换算的 ISO 时间。
- **AC-RF-011**：无效或未来时间拒绝提交且保留表单；取消或成功后重开，时间字段恢复为空并表示“现在”。

## 8. 待确认问题

_(当前无阻塞待确认项)_
