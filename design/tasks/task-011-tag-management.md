# 任务交接单：设计与实现标签管理界面（设置页与习惯页双入口）

## 1. 任务状态

- [x] 已确认，可实现

---

## 2. 待确认问题

- 无（用户已确认本期方案与规则）

---

## 3. 关联规则与规格

- `design/features/tag-management.intent.md`（AC-TM-001 ~ AC-TM-008）
- `design/data/tag-management.spec.md`（TM-001 ~ TM-008, TV-TM-001 ~ TV-TM-007）
- `design/pages/settings.intent.md`（AC-SET-006）
- `design/pages/habits.intent.md`（AC-HB-008）
- `design/project.intent.md`

---

## 4. 允许修改范围

- `src/components/icons/index.tsx`（补充 `TagIcon` 图标组件）
- `src/lib/tagManagement.ts`（标签引用计算、校验、过滤与级联纯函数）
- `src/lib/tagManagement.test.ts`（标签逻辑完整单元测试）
- `src/stores/usePrototypeStore.ts`（扩充 `updateTag`、`deleteTag` Action 及 LocalStorage 持久化同步）
- `src/components/TagManagementModal.tsx`（标签管理主模态弹窗）
- `src/features/settings/SettingsPage.tsx` 与 `src/features/settings/components/*`（接入设置页入口与标签卡片）
- `src/features/habits/HabitsPage.tsx`（接入习惯页顶部操作栏入口）

不得修改未经许可的外部架构与全局路由，严禁跳过规格直接编码。

---

## 5. 验收场景

- [x] `AC-TM-001` 在习惯管理页面 (`/habits`) 顶部操作栏提供【管理标签】按钮，点击可弹出标签管理弹窗。
- [x] `AC-TM-002` 在系统设置页面 (`/settings`) 点击“分类标签”资产项或“管理全局标签”按钮，可弹出标签管理弹窗。
- [x] `AC-TM-003` 弹窗内展示现有全部标签，准确显示各标签的代表色、名称、Karma 分值及引用统计（关联习惯数与记录数）。
- [x] `AC-TM-004` 输入名称、选择 Karma 分值与预设颜色，点击提交可成功新建标签；重复名称在归一化后阻止创建并给出友好提示。
- [x] `AC-TM-005` 点击已有标签的“编辑”，可修改其名称、Karma 分值与颜色，保存后全应用即时生效。
- [x] `AC-TM-006` 点击已有标签的“删除”，若存在引用则弹出包含受影响统计的警告确认，确认后标签被移除，习惯与记录中的该标签 ID 同步安全解绑，历史已入账 Karma 积分不受影响。
- [x] `AC-TM-007` 支持按标签名进行模糊检索过滤，输入查询词即时过滤列表，清空后恢复全量。
- [x] `AC-TM-008` 所有增删改操作即时同步至 LocalStorage，刷新页面后保留修改。
- [x] `AC-TM-009` 编写单元测试覆盖核心校验、引用统计与级联解绑算法，测试全部通过且 `pnpm typecheck` 无类型错误。

---

## 6. 实现前置检查

- [x] 存在对应任务文件。
- [x] 任务状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

结论：实现前置条件已全部满足，准予编码实现。

