# 任务交接单：记录管理页纳入习惯打卡（喝水等 CheckIn）展示与撤销

## 1. 任务状态

- [x] 已确认，可实现

## 2. 待确认问题

- 无

## 3. 关联规则与规格

- `design/pages/records.intent.md`
- `design/data/record-management.spec.md`
- 规则编号：`RM-008`, `AC-RP-001` 至 `AC-RP-008`, `AC-RM-007` 至 `AC-RM-008`

## 4. 允许修改范围

- `src/mocks/demoData.ts`（增补 `demoCheckIns`，包含今日 3 条喝水打卡数据）
- `src/stores/usePrototypeStore.ts`（Store 初始状态回退支持 `demoCheckIns`）
- `src/lib/recordManagement.ts`（纯函数：`calculateRecordsSummary` 计入 `checkIns`）
- `src/features/records/RecordsPage.tsx` 与其相关子组件：
  - `src/features/records/components/RecordsFilterBar.tsx`（新增“打卡”Tab 选项）
  - `src/features/records/components/RecordCard.tsx`（支持打卡项样式展示与撤销打卡动作）
  - `src/features/records/components/RecordsList.tsx`（打卡条目多源汇聚与关键词/标签检索）
  - `src/features/records/components/RecordDeleteDialog.tsx`（支持打卡项撤销二次确认提示）
- 单元测试：`src/lib/recordManagement.test.ts`

不得修改核心路由结构，严禁跳过规格直接编码。

## 5. 验收场景

- [x] `AC-REC-008` 在 Records 页面完整展示习惯打卡记录（如今日多次喝水），与消费和事件统一按发生时间倒序排列。
- [x] `AC-REC-009` Records 页面顶部汇总统计卡片（记录总数、今日记录数、关联 Karma 累计）正确计入习惯打卡。
- [x] `AC-REC-010` FilterBar 支持“打卡”Tab 筛选，点击后仅展示习惯打卡记录。
- [x] `AC-REC-011` 搜索“喝水”或选择“健康”标签，能即时匹配并筛选出喝水打卡记录。
- [x] `AC-REC-012` 在 Records 页面点击打卡记录的删除按钮并确认后，成功撤销打卡，总 Karma 与打卡次数同步回退。
- [x] `AC-REC-013` 首次加载或无本地缓存时，记录页默认展示预置的 3 条今日喝水记录。

## 6. 实现前置检查

- [x] 存在对应任务文件。
- [x] 任务状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

结论：实现前置条件已全部满足，准予编码实现。
