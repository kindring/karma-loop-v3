# Data Spec: 标签管理核心逻辑与计算

## 1. 处理目的

- **[产品规则]** 提供全局标签的增、删、改、查管理能力，支持维护标签名称、代表色、Karma 分值。
- **[产品规则]** 准确计算标签在习惯与记录（消费、事件、打卡）中的引用统计。
- **[产品规则]** 确保标签删除时的安全级联解绑，同时坚守“历史 Karma 事实不可篡改”的核心不变量。

---

## 2. 输入实体与字段

| 字段 | 类型 | 来源 | 说明 |
| :--- | :--- | :--- | :--- |
| `tagDraft` | `{ name: string, color: string, karmaPoints: number }` | 标签编辑表单 | 新建或待更新的标签草稿 |
| `targetTagId` | `string` | 用户操作选中项 | 待编辑或待删除的标签 ID |
| `query` | `string` | 搜索输入框 | 用于列表模糊检索 |
| `habitPlans` | `HabitPlan[]` | 全局状态库 | 用于统计标签在习惯中的引用，并在删除时解绑 |
| `transactions` | `Transaction[]` | 全局状态库 | 用于统计标签在记账中的引用，并在删除时解绑 |
| `eventRecords` | `EventRecord[]` | 全局状态库 | 用于统计标签在事件中的引用，并在删除时解绑 |
| `checkIns` | `CheckIn[]` | 全局状态库 | 用于统计标签在打卡中的引用，并在删除时解绑 |

`Tag` 实体结构：
```typescript
export interface Tag {
  id: string
  name: string
  color: string
  karmaPoints: number
}
```

---

## 3. 输出结构

### 3.1 引用统计结果
```typescript
export interface TagUsageSummary {
  tagId: string
  habitCount: number
  recordCount: number // transactions + eventRecords + checkIns
  totalCount: number
  referencedHabitNames: string[]
}
```

### 3.2 校验结果
```typescript
export type TagValidationResult =
  | { ok: true; normalizedDraft: { name: string; color: string; karmaPoints: number } }
  | { ok: false; error: string }
```

---

## 4. 预设调色板与规范

提供 8 种与 Karma Loop 禅意调性一致的标准色彩：

```typescript
export const TAG_COLOR_PALETTE = [
  '#5e7d68', // 鼠尾绿 (健康/自然)
  '#59758f', // 钢灰蓝 (专注/工作)
  '#b65d54', // 赭石红 (冲动/警醒)
  '#7b6f91', // 烟熏紫 (冥想/灵感)
  '#d97706', // 琥珀橙 (能量/运动)
  '#2563eb', // 宝石蓝 (学习/理智)
  '#059669', // 翠绿 (生长/突破)
  '#e11d48', // 玫瑰粉 (人际/生活)
] as const

export const DEFAULT_TAG_COLOR = TAG_COLOR_PALETTE[0]
```

---

## 5. 原始事实与派生数据

- **原始事实**:
  - `tags: Tag[]`（全局标签库实体）
  - `Habit.tagIds`、`Transaction.tagIds`、`EventRecord.tagIds`、`CheckIn.tagIds`（引用关系）
  - `KarmaEntry`（已记录入账的积分事实，属于历史不可逆记录）
- **派生数据**:
  - 标签引用统计 `TagUsageSummary`（由上述实体动态纯函数派生）
  - 搜索过滤后的标签子集（由 `tags` 和 `query` 模糊匹配纯函数派生）

---

## 6. 前置条件

1. `tags` 中所有 `id` 唯一。
2. 标签名称去除首尾空白（`trim()`）后长度必须在 `1` 到 `20` 个字符之间。
3. Karma 分值必须为合法安全整数（`Number.isSafeInteger`），允许负数与 `0`。
4. 标签颜色必须为有效 Hex 颜色格式（如 `#RRGGBB`）。

---

## 7. 处理规则

- **TM-001 唤出规则**: 在 `/habits` 页面顶部操作栏与 `/settings` 页面数据概览/管理卡片，均可一键呼出标签管理弹窗。
- **TM-002 名称唯一性规则**: 新建或编辑标签时，其名称归一化（`trim().toLowerCase()`）后，不得与除自身外的任何现有标签同名。
- **TM-003 Karma 整数约束**: 分值必须为整数，浮点数不予通过校验，阻止保存。
- **TM-004 历史事实不变原则**: 更新已有标签的 `karmaPoints`，只影响后续使用该标签生成的新记录，历史已入账的 `KarmaEntry.points` 保持绝对不变。
- **TM-005 级联安全删除规则**:
  - 从 `state.tags` 中移除该标签。
  - 遍历所有 `habitPlans` 下的 `habits`，过滤掉该 `tagId`。
  - 遍历所有 `transactions`、`eventRecords`、`checkIns`，过滤掉该 `tagId`。
  - 历史 `karmaEntries` 完全保留不变，不追溯扣减或篡改。
- **TM-006 引用防误触确认规则**:
  - 若 `TagUsageSummary.totalCount > 0`，点击删除时必须弹出确认弹窗，明确列出关联习惯与记录数，经用户二次确认后方可执行。
  - 若 `totalCount === 0`，执行轻量确认或直接删除。
- **TM-007 纯函数计算规则**:
  - 引用统计计算、草稿校验、同名查重、搜索过滤必须置于独立的纯函数模块（如 `src/lib/tagManagement.ts` 或扩充 `recordTags.ts`），禁止在 UI 组件内部耦合数据运算。
- **TM-008 持久化同频规则**:
  - 任何标签的新建、更新、删除操作均即刻同步持久化至 LocalStorage。

---

## 8. 分步伪代码

```typescript
// 1. 引用统计计算
function calculateTagUsage(
  tagId: string,
  habitPlans: HabitPlan[],
  transactions: Transaction[],
  eventRecords: EventRecord[],
  checkIns: CheckIn[]
): TagUsageSummary {
  const referencedHabitNames: string[] = []
  let habitCount = 0

  for (const plan of habitPlans) {
    for (const habit of plan.habits) {
      if (habit.tagIds.includes(tagId)) {
        habitCount += 1
        referencedHabitNames.push(habit.name)
      }
    }
  }

  const txCount = transactions.filter(t => t.tagIds.includes(tagId)).length
  const evCount = eventRecords.filter(e => e.tagIds.includes(tagId)).length
  const ciCount = checkIns.filter(c => c.tagIds.includes(tagId)).length
  const recordCount = txCount + evCount + ciCount

  return {
    tagId,
    habitCount,
    recordCount,
    totalCount: habitCount + recordCount,
    referencedHabitNames,
  }
}

// 2. 标签草稿校验
function validateTagDraft(
  draft: { name: string; color: string; karmaPoints: number },
  existingTags: Tag[],
  editingTagId?: string
): TagValidationResult {
  const trimmedName = draft.name.trim()
  if (!trimmedName) {
    return { ok: false, error: '标签名称不能为空' }
  }
  if (trimmedName.length > 20) {
    return { ok: false, error: '标签名称长度不能超过 20 个字符' }
  }

  const normalized = trimmedName.toLowerCase()
  const duplicate = existingTags.find(
    t => t.name.trim().toLowerCase() === normalized && t.id !== editingTagId
  )
  if (duplicate) {
    return { ok: false, error: '已存在同名标签' }
  }

  if (!Number.isInteger(draft.karmaPoints) || !Number.isSafeInteger(draft.karmaPoints)) {
    return { ok: false, error: 'Karma 分值必须为合法安全整数' }
  }

  const color = draft.color.trim() || DEFAULT_TAG_COLOR

  return {
    ok: true,
    normalizedDraft: {
      name: trimmedName,
      color,
      karmaPoints: draft.karmaPoints,
    },
  }
}

// 3. 级联删除数据转换
function cascadeDeleteTag(
  tagId: string,
  tags: Tag[],
  habitPlans: HabitPlan[],
  transactions: Transaction[],
  eventRecords: EventRecord[],
  checkIns: CheckIn[]
) {
  const nextTags = tags.filter(t => t.id !== tagId)

  const nextHabitPlans = habitPlans.map(plan => ({
    ...plan,
    habits: plan.habits.map(habit => ({
      ...habit,
      tagIds: habit.tagIds.filter(id => id !== tagId),
    })),
  }))

  const nextTransactions = transactions.map(tx => ({
    ...tx,
    tagIds: tx.tagIds.filter(id => id !== tagId),
  }))

  const nextEventRecords = eventRecords.map(ev => ({
    ...ev,
    tagIds: ev.tagIds.filter(id => id !== tagId),
  }))

  const nextCheckIns = checkIns.map(ci => ({
    ...ci,
    tagIds: ci.tagIds.filter(id => id !== tagId),
  }))

  return {
    tags: nextTags,
    habitPlans: nextHabitPlans,
    transactions: nextTransactions,
    eventRecords: nextEventRecords,
    checkIns: nextCheckIns,
  }
}
```

---

## 9. 决策表

| 场景 | 条件 | 操作 | 结果 |
| :--- | :--- | :--- | :--- |
| 新建标签 | 名称合法且唯一，Karma 为整数 | 点击创建 | 生成新 ID 并写入全局标签库 |
| 新建同名标签 | 归一化后命中已有标签 | 点击创建 | 阻止提交，提示“已存在同名标签” |
| 新建小数 Karma | 输入 `1.5` | 点击创建 | 阻止提交，提示“Karma 分值必须为整数” |
| 编辑标签名称 | 修改为唯一新名称 | 点击保存 | 更新全局标签库，各界面引用即时生效 |
| 编辑标签分值 | 修改为新整数 | 点击保存 | 更新标签分值，不影响历史记录 Karma |
| 删除无引用标签 | `totalCount === 0` | 点击删除 | 直接从标签库移除 |
| 删除有引用标签 | `totalCount > 0` | 点击删除 | 弹出二次确认对话框，列出引用量，确认后级联解绑 |

---

## 10. 测试向量

| 向量 ID | 引用规则 | 输入 | 预期输出 |
| :--- | :--- | :--- | :--- |
| `TV-TM-001` | TM-002 | 已有 `健康`，新建 `  健康  ` | 校验失败，提示“已存在同名标签” |
| `TV-TM-002` | TM-002 | 编辑标签 `id=1, name='健康'` 为 `健康` | 校验通过（排除了自身对比） |
| `TV-TM-003` | TM-003 | 新建标签名称 `跑步`，Karma `+5` | 校验通过 |
| `TV-TM-004` | TM-003 | 新建标签名称 `减脂`，Karma `3.14` | 校验失败，提示“Karma 分值必须为合法安全整数” |
| `TV-TM-005` | TM-005 | 删除 `tag-health` (关联 3 个习惯与 2 条记录) | 标签从 `tags` 移除，对应习惯与记录的 `tagIds` 中均不再包含 `tag-health` |
| `TV-TM-006` | TM-004 | 修改 `tag-health` 分值从 `+2` 到 `+5` | 历史 `karmaEntries` 分值不变，`tag.karmaPoints` 变为 `5` |
| `TV-TM-007` | TM-007 | 检索词 `健` | 匹配包含 `健` 的标签，如 `健康` |

---

## 11. 不变量

1. `tags` 集合中不存在重复 `id`，不存在同名（归一化后）标签。
2. 标签删除后，任何现存 `Habit`、`Transaction`、`EventRecord`、`CheckIn` 的 `tagIds` 不应包含已删除的 `tagId`。
3. 历史入账的 `KarmaEntry` 属于永久不可逆事实，任何标签的属性编辑或删除不得篡改已有 `KarmaEntry`。
4. 检索、统计与校验算法必须全部抽离为无副作用纯函数，易于单元测试。
