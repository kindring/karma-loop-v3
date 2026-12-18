# 任务交接单: task-140 全局标签体系与管理界面优化 (`Tag System v2`)

- **状态**：已确认，可实现（已追加确认：标签管理支持完整编辑/排序/增删领域分组；记账一级类目支持自定义及系统自带类目编辑与调整）
- **关联文档**：
  - [tag-system-v2.intent.md](file:///e:/0Project/item/karma-loop-v3/design/features/tag-system-v2.intent.md)
  - [tag-system-v2.spec.md](file:///e:/0Project/item/karma-loop-v3/design/features/tag-system-v2.spec.md)
- **规则编号**：`TAG2-001` ~ `TAG2-009`
- **验收标准**：`AC-TAG2-01` ~ `AC-TAG2-08`

## 分阶段实施清单（全部纯前端 + 可选标量字段扩展，零 SQLite Schema 变更，支持直接热更新）

### 第二阶段：标签分组、管理窗口与设置页优化
- **允许修改范围**：
  - `src/types/domain.ts`、`src/lib/storage.ts`、`src/lib/dataDiff.ts`、`server/data-diff.mjs`、`server/db.mjs`（仅在 `normalizeData` 中透传 `tagGroups`，**不动 SQLite DDL**）
  - `src/lib/tagManagement.ts` & `src/lib/tagManagement.test.ts`（分组预设、筛选/排序纯函数、零激励默认校验）
  - `src/stores/usePrototypeStore.ts`（`tagGroups` 增删改、`updateTag` / `addTag` 支持 `groupId` / `pinned` / `archivedAt`、`archiveTag` / `restoreTag` / `togglePinTag`）
  - `src/features/settings/components/SettingsTagCard.tsx` & `src/features/settings/SettingsPage.tsx`（「我的标签」卡片、统计条与按分组展示）
  - `src/components/TagManagementModal.tsx`（紧凑分组列表、搜索/分组/激励筛选、4 种排序、抽屉内联编辑区区分普通分类与可选激励、桌面/移动自适应）

### 第三阶段：统一日常标签选择器（`TagMultiSelect`）
- **允许修改范围**：
  - `src/lib/recordTags.ts`（扩展常用/最近使用统计涵盖习惯与打卡、场景亲和推荐、过滤已归档标签）
  - `src/components/TagMultiSelect.tsx`（置顶+最近常用、一键按分组浏览、零门槛默认 0 分快建、非 0 时展示预计 Karma 提示、隐藏 `+0`）
  - 6 处调用点（`QuickExpenseModal` / `QuickEventModal` / `QuickTimerModal` / `HabitFormModal` / `RecordEditModal` / `VisionFormModal`）传入轻量 `scene` 属性

### 第四阶段：归档视图、关联记录查看与安全标签合并
- **允许修改范围**：
  - `src/lib/tagManagement.ts`（`getTagRelatedItems` 关联习惯与记录查询、`mergeTagIntoTarget` 原子去重合并纯函数 + 单元测试）
  - `src/stores/usePrototypeStore.ts`（`mergeTag` action）
  - `src/components/TagManagementModal.tsx`（标签详情关联面板、已归档视图切换与复原、安全合并二次确认流）

## 待确认问题

1. **四组初始预设名称**：`生活领域` / `行动与实践` / `体验与觉察` / `自我约定`（加兼容的「未分组」）是否完全符合你的预期？
2. **是否直接启动第二阶段**：确认无误后，我将把本交接单状态改为「已确认，可实现」，依次推进第二阶段 -> 第三阶段 -> 第四阶段（或一次性连续完成第二、三阶段供你体验）。
