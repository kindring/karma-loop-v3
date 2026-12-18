# Feature Spec: 全局标签体系与管理界面优化 (`TAG2`)

关联 Intent：[tag-system-v2.intent.md](file:///e:/0Project/item/karma-loop-v3/design/features/tag-system-v2.intent.md)

---

## 1. 第一阶段：现有源码与计分行为完整审计

### 1.1 现有标签选择器使用点审计（100% 统一复用基础）
全库共 6 处日常标签选择入口，经源码核查**已全部使用同一个 [TagMultiSelect.tsx](file:///e:/0Project/item/karma-loop-v3/src/components/TagMultiSelect.tsx)**：
1. [QuickExpenseModal.tsx](file:///e:/0Project/item/karma-loop-v3/src/components/QuickExpenseModal.tsx#L284)（快捷记账）
2. [QuickEventModal.tsx](file:///e:/0Project/item/karma-loop-v3/src/components/QuickEventModal.tsx#L180)（快捷事件）
3. [QuickTimerModal.tsx](file:///e:/0Project/item/karma-loop-v3/src/components/QuickTimerModal.tsx#L280)（快捷计时）
4. [HabitFormModal.tsx](file:///e:/0Project/item/karma-loop-v3/src/features/habits/components/HabitFormModal.tsx#L686)（新建/编辑习惯）
5. [RecordEditModal.tsx](file:///e:/0Project/item/karma-loop-v3/src/features/records/components/RecordEditModal.tsx#L527)（编辑记账/事件）
6. [VisionFormModal.tsx](file:///e:/0Project/item/karma-loop-v3/src/features/visions/VisionFormModal.tsx#L191)（新建/编辑长期愿景）

**审计结论**：无需重写多个选择器，只需在 `TagMultiSelect` 上增加可选 `scene?: 'expense' | 'event' | 'habit' | 'timer' | 'vision'` 属性即可实现全站统一升级。

### 1.2 既有计分、重复选择、撤销与多设备同步行为审计（本轮严禁擅自改动）
| 行为场景 | 当前真实代码逻辑 | 源码依据 |
| --- | --- | --- |
| **多标签同时计分** | `calculateTagKarmaPreview` 对选中标签列表直接求 `sum(tag.karmaPoints)`（正负抵消）。 | [recordTags.ts](file:///e:/0Project/item/karma-loop-v3/src/lib/recordTags.ts#L133-L149) |
| **重复选择去重** | `toggleTagSelection` / `selectTag` / `buildRecordTagPrototypeResult` 均调用 `dedupeTagIds`（`Set` 去重），同一标签不会重复计分。 | [recordTags.ts](file:///e:/0Project/item/karma-loop-v3/src/lib/recordTags.ts#L90-L109) |
| **记账与基础分叠加** | `KarmaEntry.points = sum(selectedTags.karmaPoints) + transactionBaseKarma`。 | [usePrototypeStore.ts](file:///e:/0Project/item/karma-loop-v3/src/stores/usePrototypeStore.ts#L1465-L1471) |
| **习惯奖励与标签奖励关系** | 习惯打卡 `CheckIn.karmaPoints` 仅等于 `habit.karmaPoints + streakBonus`；**`habit.tagIds` 仅作分类关联，不叠加到打卡积分**。 | [usePrototypeStore.ts](file:///e:/0Project/item/karma-loop-v3/src/stores/usePrototypeStore.ts#L630-L654) |
| **撤销记录** | 删除/撤销记账或事件时同步删除 `source.recordId === id` 的 `KarmaEntry`；修改标签配置（名称/分值/分组/归档）**不回溯修改**历史 `KarmaEntry`。 | [usePrototypeStore.ts](file:///e:/0Project/item/karma-loop-v3/src/stores/usePrototypeStore.ts#L1620-L1690) |
| **多设备同步** | `tags` 属于 `ID_COLLECTIONS`（按 `tag.id` 做 upsert/delete 增量补丁）。新增 `Tag` 可选字段（`groupId?`, `pinned?`, `archivedAt?`）与新字段 `tagGroups?`（加入 `SCALAR_FIELDS`）对老客户端 100% 向后兼容。 | [dataDiff.ts](file:///e:/0Project/item/karma-loop-v3/src/lib/dataDiff.ts#L13-L34)、[server/data-diff.mjs](file:///e:/0Project/item/karma-loop-v3/server/data-diff.mjs#L9-L30) |

---

## 2. 数据模型扩展与零破坏迁移方案

### 2.1 类型扩展（[src/types/domain.ts](file:///e:/0Project/item/karma-loop-v3/src/types/domain.ts)）

```ts
export interface TagGroup {
  id: string
  name: string
  order: number
  isPreset?: boolean
}

export interface Tag {
  id: string
  name: string
  color: string
  karmaPoints: number       // 0 表示普通分类标签（不启用激励）；非 0 表示启用正向/负向激励
  searchTerms?: string[]
  groupId?: string          // 未设置或指向不存在的分组时，视为「未分组」
  pinned?: boolean          // 置顶常用标签
  archivedAt?: string       // ISO 时间戳；存在表示已归档（不出现在默认选择器，保留历史显示）
}
```

在 `PersistentData`（[src/lib/storage.ts](file:///e:/0Project/item/karma-loop-v3/src/lib/storage.ts)）新增可选字段：`tagGroups?: TagGroup[]`。

### 2.2 四种初始分组预设（`DEFAULT_TAG_GROUPS`）
```ts
export const DEFAULT_TAG_GROUPS: TagGroup[] = [
  { id: 'life-domain', name: '生活领域', order: 0, isPreset: true },
  { id: 'action-practice', name: '行动与实践', order: 1, isPreset: true },
  { id: 'feeling-awareness', name: '体验与觉察', order: 2, isPreset: true },
  { id: 'self-agreement', name: '自我约定', order: 3, isPreset: true },
]
```

### 2.3 向后兼容迁移策略（规则 `TAG2-001` ~ `TAG2-003`）
- **零侵入迁移**：`migratePersistentData` 与服务端 `normalizeData` 仅在 `tagGroups === undefined` 时自动填充 `DEFAULT_TAG_GROUPS`；**绝不修改** `tags` 数组中任何已有标签的 `id`、`name`、`color`、`karmaPoints` 或 `groupId`。
- **现有 14 个标签保护**：老数据中 `groupId` 为 `undefined` 的全部标签自动归入「未分组」展示，用户可按自己意愿随时整理归组，历史记录与历史 `KarmaEntry` 零变化。
- **删除分组保护**：用户删除自定义分组时，该分组下的标签自动清空 `groupId` 退回「未分组」，绝不级联删除标签。

---

## 3. 核心业务规则编号

| 编号 | 规则说明 |
| --- | --- |
| `TAG2-001` | **默认零激励**：新建普通标签默认 `karmaPoints = 0`；仅当用户主动开启「启用 Karma 激励」并输入非 0 整数时才产生积分影响。 |
| `TAG2-002` | **激励视觉隔离**：所有界面中，仅 `tag.karmaPoints !== 0` 时展示 Karma 数值徽标；`karmaPoints === 0` 的标签不展示 `+0 Karma`。 |
| `TAG2-003` | **分组与业务解耦**：分组仅用于组织、筛选与场景推荐排序，不限制任意标签关联到习惯、记账、事件、计时或愿景。 |
| `TAG2-004` | **无损归档与恢复**：归档标签设置 `archivedAt`；归档后不再出现在默认 `TagMultiSelect` 候选区与搜索默认结果中，但在历史记录卡片、详情卡与标签管理「显示已归档」中正常显示名称与颜色，并支持一键取消归档。 |
| `TAG2-005` | **管理窗口筛选与排序**：支持按名称/拼音搜索、按分组筛选、开关「只看启用激励」、开关「显示已归档」，以及按「使用频率（默认）/ 名称 / 分组 / Karma 数值」排序。 |
| `TAG2-006` | **关联记录查看**：在标签管理中点击任意标签「详情」，展示引用它的习惯列表及关联的记账/事件/打卡/愿景数量与最近记录列表（只读，不产生额外网络请求）。 |
| `TAG2-007` | **日常选择器场景推荐与预览**：`TagMultiSelect` 过滤已归档标签（已选中的归档标签仍允许移除）；未输入搜索词时依次展示「已选 -> 置顶/最近常用（融合记账、事件、打卡、习惯使用频次 + 场景亲和加权）-> 按分组展开按钮」；仅当所选标签合计 `karmaPoints !== 0` 时展示预计 Karma 变化提示。 |
| `TAG2-008` | **历史积分不可变性**：标签重命名、改色、换分组、置顶、归档、修改 `karmaPoints` 均不得修改已落地的 `KarmaEntry.points` 与 `CheckIn.karmaPoints`。 |
| `TAG2-009` | **标签合并专项安全约束（第四阶段）**：禁止通过简单“删除旧标签”实现合并。合并 `sourceTagId -> targetTagId` 必须：1) 在单次原子状态更新中将 `habitPlans[].habits`、`independentHabits`、`transactions`、`eventRecords`、`checkIns`、`timedActivities`、`visions` 中的 `sourceTagId` 替换为 `targetTagId` 并执行 `dedupeTagIds` 去重；2) **不修改任何历史 `KarmaEntry`**；3) 将 `sourceTag` 标记为已归档（或由用户显式确认后移除），避免多设备离线同步时旧设备引用悬空 `tagId`；4) 合并前在弹窗中明确告知受影响记录数与“历史 Karma 保持不变”。 |

---

## 4. 验收标准 (`AC-TAG2-01` ~ `AC-TAG2-08`)

- **AC-TAG2-01**：老账号升级后，原有 14 个标签的 `id` / `name` / `karmaPoints` 及所有历史关联与 `KarmaEntry` 100% 不变，并自动出现 4 个默认分组预设。
- **AC-TAG2-02**：在管理窗口或日常选择器新建普通标签时默认 `0` 分、无需填写分值即可一键创建，界面不出现 `+0 Karma`。
- **AC-TAG2-03**：设置页卡片标题为「我的标签」，正确显示总标签数、分组数、启用激励数，并按分组呈现常用标签（仅启用激励项带分值）。
- **AC-TAG2-04**：标签管理窗口支持搜索、分组筛选、只看激励、4 种排序、置顶、归档/恢复、新建/编辑分组，且在 375px 移动端下无横向溢出、无超长双层弹窗。
- **AC-TAG2-05**：日常选择器（记账/事件/习惯/计时/愿景 6 处）统一支持最近常用、置顶、分组浏览、搜索、零门槛快建与预计 Karma 提示（合计为 0 时隐藏提示）。
- **AC-TAG2-06**：归档标签不再出现在默认选择器中，但历史记录卡片仍正确显示其名称；取消归档后恢复可选。
- **AC-TAG2-07**：修改标签分值/名称/分组/归档后，总 Karma 余额与历史 `KarmaEntry` 保持绝对不变。
- **AC-TAG2-08**：第四阶段标签合并正确去重所有业务集合中的 `tagIds`，不改变历史积分，且跨设备 `dataDiff` 同步无冲突。
