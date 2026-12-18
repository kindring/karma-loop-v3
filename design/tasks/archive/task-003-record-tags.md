# 任务交接单：记账与记录事件的自定义标签多选

## 1. 任务状态

- [x] 已确认，可实现

## 2. 待确认问题

- 无

## 3. 关联规则与规格

- `design/features/quick-action-fab.intent.md`
- `design/data/record-tags.spec.md`
- `design/calculations/tag-karma.spec.md`
- 规则 `RT-001` 至 `RT-017`、`TK-001` 至 `TK-009`

## 4. 允许修改范围

- `src/components/layout/QuickActionFAB.tsx`
- 允许新建与两个弹窗直接相关的标签下拉 UI 组件，路径限定为 `src/components/**`。
- 可修改 `src/stores/usePrototypeStore.ts`、`src/types/domain.ts` 与对应 `src/**/*.test.ts(x)`，仅用于会话内全局标签库与 Karma 原型反馈，不得新增记账/事件持久化。
- 允许在 `src/lib/**` 中新建独立的标签归一化、模糊匹配、标签过滤和 Karma 计算纯函数及对应测试。
- 如需初始标签数据，可修改 `src/mocks/demoData.ts`。
- 不得修改 Karma 计算逻辑，除非先更新并确认 Karma Spec。

## 5. 验收场景

- [x] `AC-RT-001` 记账弹窗展示标签下拉触发器，点击后在当前弹窗内展开选择窗口。
- [x] `AC-RT-002` 记录事件弹窗提供同样的标签下拉多选。
- [x] `AC-RT-003` 用户可连续选中多个标签，新选择不覆盖旧选择。
- [x] `AC-RT-004` 用户可单独取消任一已选标签，其他选择保持不变。
- [x] `AC-RT-005` 关闭任一记录弹窗后重新打开，上次未提交的标签选择已清空。
- [x] `AC-RT-006` 提交时包含去重后的 `tagIds`；不选标签时为空数组且不阻塞提交。
- [x] `AC-RT-007` 键盘用户可聚焦触发器、打开/关闭下拉窗口、切换选中状态，读屏可识别多选语义。
- [x] `AC-RT-008` 任一弹窗下拉窗口可极速新建标签，成功后立即选中。
- [x] `AC-RT-009` 新建标签在当前会话内可从记账与事件两类弹窗看到。
- [x] `AC-RT-010` 选择标签后显示按已确认算法计算的 Karma 影响，提交后仅 Toast 反馈，Store 不新增记账或事件记录。
- [x] `AC-RT-011` 极速新建时必须输入整数 Karma，负数有效，小数被拒绝。
- [x] `AC-RT-012` 同名标签已存在时复用并选中旧标签，不覆盖旧 Karma 值。
- [x] `AC-RT-013` 下拉窗口可检索标签；检索不会丢失已选项，清空查询后恢复全部候选项。
- [x] `AC-RT-014` 多标签 Karma 由 UI 外的纯函数直接求和；正负值可抵消，`0` 有效。
- [x] `AC-RT-015` Karma 不设产品上下限，但必须为 JavaScript 安全整数。
- [x] `AC-RT-016` 同名判定忽略首尾空白和英文大小写。
- [x] `AC-RT-017` 模糊检索支持不连续但顺序一致的字符匹配，算法必须抽离为独立纯函数。
- [x] `AC-RT-018` 页面、弹窗和 UI 组件中不存在 Karma 求和或标签匹配逻辑。

## 6. 变更内容

- 为两个弹窗增加可复用的标签多选下拉控件。
- 分别管理记账与事件表单的 `selectedTagIds`，提交时随对应记录输出。
- 关闭或成功提交弹窗后重置已选标签。
- 标签库在当前原型运行会话内全局共享，不持久化记账和事件事实。
- 根据确认后的 Tag Karma Spec 展示多标签 Karma 影响反馈。

## 7. 实现前置检查

- [x] 存在对应任务文件。
- [x] 任务状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

当前任务已完成实现与验证。

## 8. 实现记录

- **实现状态**: [x] 已完成
- **GAP-FAB-003 / GAP-FAB-004**: `src/components/TagMultiSelect.tsx`、`src/components/layout/QuickActionFAB.tsx`
- **GAP-FAB-005**: `src/types/domain.ts`、`src/mocks/demoData.ts`、`src/stores/usePrototypeStore.ts`
- **GAP-FAB-006**: `src/lib/recordTags.ts`、`src/components/TagMultiSelect.tsx`
- **RT-003 至 RT-005、RT-013 至 RT-017**: `src/lib/recordTags.ts`；测试见 `src/lib/recordTags.test.ts`
- **TK-001 至 TK-009**: `src/lib/recordTags.ts`；测试见 `src/lib/recordTags.test.ts`
- **测试向量**: `recordTags test vectors: 11/11 passed`
- **工程检查**: `pnpm typecheck`、`pnpm lint`、`pnpm build` 均通过。
- **未实现内容**: 遵循原型边界，未保存真实 `Transaction` / `EventRecord`，未将标签 Karma 写入总分。
