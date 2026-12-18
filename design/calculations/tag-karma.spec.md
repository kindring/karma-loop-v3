# Calculation Spec: 标签 Karma 影响与入账

## 1. 计算目的

- **[产品规则]** 每个全局标签可自定义配置 Karma 影响值。
- **[产品规则]** 记账或事件选中标签后展示 Karma 影响，并在成功提交时将结果作为快照入账。

## 2. 输入实体与字段

| 字段              | 类型       | 说明                                   |
| :---------------- | :--------- | :------------------------------------- |
| `tags`            | `Tag[]`    | 全局标签库                             |
| `Tag.karmaPoints` | `number`   | **[目标字段]** 标签的可配置 Karma 影响 |
| `selectedTagIds`  | `string[]` | 去重后的已选标签 ID                    |

## 3. 输出结构

```typescript
interface TagKarmaPreview {
  points: number
  contributions: Array<{ tagId: string; tagName: string; points: number }>
}
```

## 4. 数据来源

- 全局标签库的原型初始数据与会话内极速新建数据。
- **[代码事实]** 当前 `Tag` 已包含 `id/name/color/karmaPoints`。

## 5. 原始事实与派生数据

- 原始配置：每个标签的 `karmaPoints`。
- 派生结果：当前标签组合的 `points` 与逐标签 `contributions`。
- 提交前结果为预览；成功提交时同一结果写入关联 `KarmaEntry`，成为已入账事实。

## 6. 前置条件

- `selectedTagIds` 中没有重复 ID。
- 每个有效已选 ID 能解析到唯一标签。
- Karma 值必须为整数，允许负数和 `0`，不设产品规则上的数值上下限。

## 7. 过滤条件

- 仅计算 `selectedTagIds` 引用的标签。
- 无法解析的 ID 不得产生隐式分值，并应在调试状态可识别。

## 8. 计算公式与规则

- **TK-001 配置归属规则**: Karma 影响值属于标签配置，不由弹窗临时赋值。
- **TK-002 解释明细规则**: 输出必须包含每个已选标签的分值明细。
- **TK-003 空选择规则**: 无标签时输出 `points = 0`、`contributions = []`。
- **TK-004 合并规则**: 多标签 Karma 影响为所有有效已选标签 `karmaPoints` 的算术和：$points = \sum_{t \in selectedTags} t.karmaPoints$。
- **TK-005 提交入账规则**: 成功提交记录时创建一条 `KarmaEntry`，其 `points` 等于提交时预览值；总 Karma 与今日 Karma由该条目派生更新。
- **TK-006 整数值规则**: 用户手动新建标签必须当场输入 Karma 值；只允许整数，允许负数，不允许小数。系统首次应用“咖啡”快捷项时可自动创建初始 `0` 分标签，见 `minimal-expense-record.intent.md` 的 `ME-008`。
- **TK-007 旧配置优先规则**: 同名标签已存在时，本次输入的 Karma 值不覆盖旧标签配置。
- **TK-008 无界整数规则**: 产品规则不限制 Karma 整数的上下限，并允许 `0`；实现仍必须拒绝非有限数和非安全整数，避免 JavaScript 数值失真。
- **TK-009 UI 计算禁止规则**: `points` 及 `contributions` 必须由 UI 外的独立纯函数一次性返回；UI 不得求和、重算或修改该结果。

## 9. 分步伪代码

```typescript
function previewTagKarma(tags, selectedTagIds): TagKarmaPreview {
  const contributions = selectedTagIds
    .map((id) => tags.find((tag) => tag.id === id))
    .filter(Boolean)
    .map((tag) => ({
      tagId: tag.id,
      tagName: tag.name,
      points: tag.karmaPoints,
    }))

  return {
    points: contributions.reduce((total, item) => total + item.points, 0),
    contributions,
  }
}
```

## 10. 决策表

| 已选状态 | 输出                                   | 是否入账 |
| :------- | :------------------------------------- | :------: |
| 无标签   | `0`，无明细                            |    否    |
| 单标签   | 该标签配置值与明细                     |    否    |
| 多标签   | 所有有效标签分值直接求和，保留全部明细 |    否    |

## 11. 正常示例

- 标签 A 配置 `+2`，单选 A 时预览 `+2`，明细为 `A: +2`。
- 标签 A 为 `+2`、B 为 `-1`、C 为 `0`，同时选中时预览为 `+1`，并保留三条贡献明细。

## 12. 边界示例

- 空选择输出 `0`。
- 同时存在正值与负值时直接求和，可互相抵消为 `0`。
- 已选 ID 不存在时，不伪造贡献明细。

## 13. 测试向量

| 向量 ID   | 引用规则       | 输入                             | 预期输出                          |
| :-------- | :------------- | :------------------------------- | :-------------------------------- |
| TV-TK-001 | TK-003         | `selectedTagIds=[]`              | `points=0`, `contributions=[]`    |
| TV-TK-002 | TK-001, TK-002 | A=`+2`，选中 A                   | `points=+2`，明细 A=`+2`          |
| TV-TK-003 | TK-005         | 提交任意标签组合                 | 新增一条等于预览值的 `KarmaEntry` |
| TV-TK-004 | TK-004         | A=`+2`、B=`-1`，同时选中         | `points=+1`，包含 A/B 两条明细    |
| TV-TK-005 | TK-006         | 新建标签，Karma=`-3`             | 通过                              |
| TV-TK-006 | TK-006         | 新建标签，Karma=`0.5`            | 拒绝创建                          |
| TV-TK-007 | TK-007         | 旧标签 A=`+2`，同名新建输入 `-3` | 仍复用 A=`+2`                     |
| TV-TK-008 | TK-004, TK-008 | A=`+2`、B=`-2`、C=`0`            | `points=0`，包含三条明细          |

## 14. 不变量

1. 每个贡献明细都能追溯到一个已选标签。
2. 预览不改变 Karma；仅成功提交记录时生成一次对应 Karma 事实。
3. 同一标签 ID 不重复计算。
4. UI 层不执行 Karma 算术或聚合。

## 15. 数据血缘

```text
Global Tag[].karmaPoints + selectedTagIds
                  │
                  └──► previewTagKarma ──► UI 预览
                               └─────────► 提交时 KarmaEntry ──► Karma 汇总
```

## 16. 使用位置

- 记账弹窗的标签选择反馈。
- 记录事件弹窗的标签选择反馈。

## 17. 当前未处理情况

- 记录编辑/删除时的 Karma 冲销，以及跨刷新持久化。
- 与记账金额、分类或事件类型的组合计分。
- 超出 JavaScript 安全整数的值（工程数值边界，不是产品分值上下限）。

## 18. 待确认问题

_(当前无阻塞待确认项，已由用户全部明确确认)_
