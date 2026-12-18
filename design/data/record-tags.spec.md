# Data Spec: 记账与事件的标签选择

> 拼音检索修订已于 2026-11-04 经用户确认，可实现；既有标签选择与 Karma 规则继续有效。

## 1. 处理目的

- **[产品规则]** 记账与记录事件时，均可通过下拉窗口选择自定义标签。
- **[产品规则]** 单条记录支持多标签，提交结果使用 `tagIds: string[]`。

## 2. 输入实体与字段

| 字段             | 类型                                    | 来源                   | 说明                                               |
| :--------------- | :-------------------------------------- | :--------------------- | :------------------------------------------------- |
| `availableTags`  | `Tag[]`                                 | 会话内全局标签库       | 记账与事件共享的可选标签                           |
| `selectedTagIds` | `string[]`                              | 弹窗表单状态           | 已选标签 ID                                        |
| `toggledTagId`   | `string`                                | 用户本次点击           | 要切换的标签 ID                                    |
| `recordType`     | `'transaction' \| 'event'`              | 当前弹窗               | 标识目标记录类型                                   |
| `newTagDraft`    | `{ name: string, karmaPoints: number }` | 下拉窗口内极速新建表单 | 新标签名称与无上下限的整数 Karma（允许负数和 `0`） |
| `query`          | `string`                                | 下拉窗口检索框         | 用于按标签名筛选候选项                             |

`Tag` 当前代码结构为 `{ id, name, color, karmaPoints }`；`Transaction` 与 `EventRecord` 均已定义 `tagIds: string[]`。

## 3. 输出结构

```typescript
interface RecordTagSelectionResult {
  selectedTagIds: string[]
}
```

## 4. 数据来源

- **[代码事实]** `src/mocks/demoData.ts` 已有 `demoTags`，Store 已通过 `tags` 暴露会话内全局标签集合。
- **[代码事实]** 记账与事件弹窗当前仅触发 `notifyComingSoon`，没有生成对应记录。
- **[产品规则]** 目标使用全局标签库，记账与记录事件共享。
- **[产品规则]** 本轮将标签选择写入新增的 `Transaction` / `EventRecord` 事实；标签库与记录仍仅在当前运行会话内保存。

## 5. 原始事实与派生数据

- **原始事实**: `Tag`、已提交的 `Transaction.tagIds`、已提交的 `EventRecord.tagIds`。
- **表单临时状态**: 提交前的 `selectedTagIds`，不是已保存事实。
- **派生数据**: 已选数量、触发器展示文本、由 `tagIds` 解析的标签名称与颜色。

## 6. 前置条件

- `availableTags` 中每个 `Tag.id` 在当前标签作用域内唯一。
- 新标签名称在去除首尾空白后不得为空。
- 新建时必须输入 Karma 值，值必须为整数且允许为负数。
- 表单初始 `selectedTagIds = []`。
- 标签为可选字段，空选择不阻塞记录提交。

## 7. 过滤条件

- 两类记录均展示全局标签库，不按 `recordType` 或记账分类过滤。
- 用户输入检索词时，通过 UI 外的独立模糊匹配函数按标签 `name` 筛选。
- 已选 ID 若在 `availableTags` 中找不到，显示时不得伪造标签名称。

## 8. 处理规则

- **RT-001 双入口规则**: 记账和记录事件弹窗均必须提供标签选择。
- **RT-002 候选展示规则**: 标签候选项随输入在标签面板内展示；少量最近使用标签可直接选择，见 `RT-018`。
- **RT-003 多选追加规则**: 选中一个未选标签时，将其 ID 追加到 `selectedTagIds`，不覆盖其他 ID。
- **RT-004 取消单项规则**: 再次选择已选标签时，仅移除该 ID。
- **RT-005 唯一性规则**: 同一标签 ID 在提交数组中最多出现一次。
- **RT-006 提交规则**: 提交记录时，将当前去重后的 `selectedTagIds` 作为该记录的 `tagIds`。
- **RT-007 重置规则**: 弹窗被取消、关闭或成功提交后，对应表单的 `selectedTagIds` 重置为空数组。
- **RT-008 极速新建规则**: 用户可在下拉窗口内输入名称创建标签；成功后立即加入全局标签库并选中。
- **RT-009 全局共享规则**: 任一弹窗新建的标签必须能在另一类弹窗的标签下拉窗口中看到。
- **RT-010 事实落地规则**: 提交时将有效、去重后的 `tagIds` 写入新增的 `Transaction` / `EventRecord`；详细规则见 `record-facts.spec.md`。
- **RT-011 Karma 配置规则**: 每个全局标签具有可自定义的 Karma 影响值；值域与多标签合并规则由 `tag-karma.spec.md` 定义。
- **RT-012 新建校验规则**: 极速新建时必须同时输入整数 Karma 值；小数不得通过校验，负数可通过。
- **RT-013 同名复用规则**: 若新建名称命中已有标签，不新建 ID，选中旧标签，并保留旧标签的名称、颜色和 Karma 值。
- **RT-014 检索规则**: 下拉窗口必须支持按标签名检索；检索仅改变候选项展示，不改变已选 `tagIds`。
- **RT-015 名称归一化规则**: 判定同名前，对名称执行 `trim` 并转为统一小写；归一化结果相同即为同名。
- **RT-016 模糊匹配规则**: 查询和标签名先按 RT-015 归一化；查询的所有字符若能按原顺序在标签名中找到（允许不连续），则匹配。空查询匹配全部标签。
- **RT-017 算法抽离规则**: 同名归一化、模糊匹配和候选列表过滤必须由 UI 外的独立纯函数完成；UI 只传入 `tags/query` 并展示返回列表。
- **RT-018 单面板直接选择**：标签只有一个面板，内含已选项、最多五个未选的最近标签和始终可输入的检索框；不显示“选标签”按钮。输入后在同一面板展示模糊匹配项，点选即切换选中状态，无额外“添加”步骤。输入新名称并按 `RT-012` 输入整数 Karma 后创建并选中。已选项可逐项移除，合计 Karma 预览保留。记账、事件和习惯表单共用此交互。最近使用按消费和事件记录的发生时间排序；无历史时不显示推荐。
- **RT-019 拼音检索**：标签检索继续按 `RT-016` 匹配原文字，同时支持中文名称的无声调全拼和拼音首字母。检索只影响候选项，不修改标签名称、已选标签或 Karma；旧标签无需迁移。拼音匹配使用现成库，不手写少量词语映射。
- **RT-020 检索词字段**：`Tag` 可选 `searchTerms: string[]` 保存英文名、别名、特殊拼音或其他语言检索词。检索同时匹配名称与这些检索词；新增／更新标签的 Store 接口可传该字段，更新时省略该字段保留原值；本轮不增加录入界面。已有标签无此字段仍可按名称和自动拼音检索。LocalStorage 与完整 JSON 备份保留该字段。
- **RT-021 最近候选数量（2026-11-26）**：空检索时按 `RT-018` 的最近使用顺序，先排除 `selectedTagIds`，再截取最多 5 个候选；因此有至少 3 个未选使用历史时展示 3–5 个，少于 3 个则展示实际数量，不以未使用的标签补位。已选项仍独立显示。输入检索词后隐藏最近候选并展示全部未选匹配项，不受 5 个上限限制。本轮不增加移动端／桌面端不同数量规则。

## 9. 分步伪代码

```typescript
function toggleTag(selectedTagIds: string[], toggledTagId: string): string[] {
  if (selectedTagIds.includes(toggledTagId)) {
    return selectedTagIds.filter((id) => id !== toggledTagId)
  }
  return [...selectedTagIds, toggledTagId]
}

function submitRecord(form, selectedTagIds) {
  return {
    ...form,
    tagIds: [...new Set(selectedTagIds)],
    // Karma 按 Tag Karma Spec 计算，并按 Record Facts Spec 同次入账
  }
}

function resetRecordForm() {
  return { selectedTagIds: [] }
}

function createOrReuseTag(tags, draft) {
  const existing = findSameNameTag(tags, draft.name)
  if (existing) return { tags, selectedTagId: existing.id }
  if (!Number.isInteger(draft.karmaPoints)) return { error: 'Karma 必须为整数' }
  const created = createTag(draft)
  return { tags: [...tags, created], selectedTagId: created.id }
}

function normalizeTagName(value: string): string {
  return value.trim().toLocaleLowerCase()
}

function fuzzyMatchTagName(name: string, query: string): boolean {
  const source = normalizeTagName(name)
  const target = normalizeTagName(query)
  if (target === '') return true

  let queryIndex = 0
  for (const character of source) {
    if (character === target[queryIndex]) queryIndex += 1
    if (queryIndex === target.length) return true
  }
  return false
}

function filterTagsByFuzzyQuery(tags: Tag[], query: string): Tag[] {
  return tags.filter((tag) => fuzzyMatchTagName(tag.name, query))
}
```

## 10. 决策表

| 场景             | 目标 ID 已选 | 操作                               | 结果                           |
| :--------------- | :----------: | :--------------------------------- | :----------------------------- |
| 选择新标签       |      否      | 点击候选项                         | 追加 ID                        |
| 取消标签         |      是      | 点击候选项                         | 仅移除该 ID                    |
| 空选择提交       |    不适用    | 提交                               | `tagIds: []`                   |
| 关闭弹窗         |    不适用    | 关闭/取消                          | 清空临时选择                   |
| 极速新建         |    不适用    | 输入合法名称并创建                 | 加入全局标签库且立即选中       |
| 创建同名标签     |    不适用    | 提交名称和新 Karma                 | 复用并选中旧标签，忽略新 Karma |
| 输入小数 Karma   |    不适用    | 创建                               | 校验失败                       |
| 输入负整数 Karma |    不适用    | 创建                               | 通过整数校验                   |
| 输入检索词       |    不适用    | 检索                               | 只筛选候选列表，已选项不变     |
| 非连续模糊匹配   |    不适用    | 名称=`每日坚持运动`，查询=`每运动` | 匹配                           |
| 顺序不一致       |    不适用    | 名称=`每日运动`，查询=`运每`       | 不匹配                         |

## 11. 正常示例

- 初始为 `[]`；依次选择 `tag-health`、`tag-focus`，结果为 `['tag-health', 'tag-focus']`。
- 提交记账记录时，两个 ID 一并写入 `Transaction.tagIds`。

## 12. 边界示例

- 已选 `['tag-health', 'tag-focus']`，再点击 `tag-health`，结果为 `['tag-focus']`。
- 未选任何标签时提交，结果为 `tagIds: []`。
- 用户选择后取消弹窗，重新打开后不保留未提交选择。

## 13. 测试向量

| 向量 ID   | 引用规则       | 输入                               | 预期输出                     |
| :-------- | :------------- | :--------------------------------- | :--------------------------- |
| TV-RT-001 | RT-003         | `[]` + 选择 `a`                    | `['a']`                      |
| TV-RT-002 | RT-003, RT-005 | `['a']` + 选择 `b`                 | `['a', 'b']`                 |
| TV-RT-003 | RT-004         | `['a', 'b']` + 选择 `a`            | `['b']`                      |
| TV-RT-004 | RT-006         | 空选择提交                         | `tagIds: []`                 |
| TV-RT-005 | RT-007         | `['a']` + 关闭弹窗                 | `[]`                         |
| TV-RT-006 | RT-008, RT-009 | 在记账弹窗新建 `c`                 | `c` 立即选中，事件弹窗也可见 |
| TV-RT-007 | RT-010         | 提交任意选择                       | Store 新记录保存有效、去重的 `tagIds` |
| TV-RT-008 | RT-012         | 名称=`运动`，Karma=`-2`            | 创建校验通过                 |
| TV-RT-009 | RT-012         | 名称=`运动`，Karma=`1.5`           | 创建校验失败                 |
| TV-RT-010 | RT-013         | 已有 `运动:+2`，尝试新建 `运动:-2` | 选中旧标签，仍为 `+2`        |
| TV-RT-011 | RT-014         | 已选 `a`，输入不匹配 `a` 的查询    | 候选列表过滤，`a` 仍保持选中 |
| TV-RT-012 | RT-015         | 已有 `Focus`，新建 `focus`         | 复用旧标签                   |
| TV-RT-013 | RT-016         | 名称=`每日坚持运动`，查询=`每运动` | `true`                       |
| TV-RT-014 | RT-016         | 名称=`每日运动`，查询=`运每`       | `false`                      |
| TV-RT-015 | RT-016         | 任意标签名，查询为空               | `true`                       |
| TV-RT-016 | RT-019         | 标签“午餐”，查询 `wucan` / `wc`    | 均命中                       |
| TV-RT-017 | RT-019         | 标签“午餐”，查询 `午餐` / `午`      | 沿用原文字匹配               |
| TV-RT-018 | RT-020         | 标签“咖啡”带检索词 `coffee`，查询 `cof` | 命中；更新标签未传检索词时原值仍在 |
| TV-RT-019 | RT-020         | 带检索词标签保存并完整 JSON 备份   | 检索词原样保留               |
| TV-RT-020 | RT-021         | 最近使用 7 个不同标签，前 2 个已选 | 候选为剩余最近 5 个，已选项单独显示 |
| TV-RT-021 | RT-021         | 仅 2 个未选历史标签；或无使用历史 | 分别显示 2 个、0 个候选，不补位 |
| TV-RT-022 | RT-021         | 检索词匹配 7 个未选标签           | 显示全部 7 个匹配项，已选项不变 |

## 14. 不变量

1. 一条记录的 `tagIds` 中不存在重复 ID。
2. 选择或取消一个标签不改变其他标签的选中状态。
3. 记账表单与事件表单的未提交选择互不污染。
4. 任一弹窗新建的标签在当前运行会话内对两类弹窗可见。
5. 成功提交后，记录事实中的 `tagIds` 与提交时有效、去重后的选择一致。
6. 同名复用不得覆盖旧标签的 Karma 配置。
7. 检索结果变化不得清除已选标签。
8. UI 组件不实现标签归一化或模糊匹配算法。

## 15. 数据血缘

```text
Tag[] ──► 标签多选下拉窗口 ──► selectedTagIds（表单临时状态）
                                         │
                                         └──提交──► Transaction.tagIds / EventRecord.tagIds
```

## 16. 使用位置

- `src/components/layout/QuickActionFAB.tsx`
- 未来可能拆分的记账/事件弹窗或可复用标签选择组件。
- `src/stores/usePrototypeStore.ts`。

## 17. 当前未处理情况

- 标签的重命名、删除和颜色编辑。
- 标签排序和最大选择数。
- 标签数据跨刷新、跨会话持久化。
- 孤立或已删除标签 ID 的历史显示策略。

## 18. 待确认问题

_(无)_
