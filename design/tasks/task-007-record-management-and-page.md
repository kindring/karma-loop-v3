# 任务交接单：完善记录功能（记录管理页、CRUD 级联、时间线融合与持久化）

## 1. 任务状态

- [x] 已确认，可实现

## 2. 待确认问题

- 无

## 3. 关联规则与规格

- `design/pages/records.intent.md`
- `design/data/record-management.spec.md`
- `design/data/record-facts.spec.md`
- `design/features/quick-action-fab.intent.md`
- 规则编号：`RM-001` 至 `RM-007`，`AC-RP-001` 至 `AC-RP-007`，`AC-RM-001` 至 `AC-RM-006`

## 4. 允许修改范围

- `src/features/records/RecordsPage.tsx` 与其相关子组件（`src/features/records/components/*`）
- `src/features/dashboard/components/TodayTimeline.tsx`（融合 Transaction 与 EventRecord 展示与删除）
- `src/stores/usePrototypeStore.ts`（增补 delete/update actions、持久化同步与数据初始化）
- `src/lib/recordManagement.ts`（纯函数：时间线融合、汇总统计计算、更新计算）
- `src/lib/storage.ts`（可选，LocalStorage 安全存取与降级纯函数）
- `src/components/icons/index.tsx`（如有缺失图标，如筛选、搜索或空状态图标）
- 对应单元测试文件：`src/stores/usePrototypeStore.test.ts`, `src/lib/recordManagement.test.ts`

不得修改核心路由结构，不得引入未经批准的重型 UI 库，严禁跳过规则直接编码。

## 5. 验收场景

- [x] `AC-REC-001` 在 Records 页面完整展示所有交易与事件记录列表，按发生时间倒序排列。
- [x] `AC-REC-002` Records 页面顶部展示汇总统计卡片（总支出、总记录数、关联 Karma 累计、今日记录数）。
- [x] `AC-REC-003` 支持类型筛选（全部/支出/事件）、标签筛选及关键词搜索。
- [x] `AC-REC-004` 点击编辑可修改记录内容并保存，关联的 Karma 积分根据标签自动重算并联动总分。
- [x] `AC-REC-005` 点击删除并二次确认后移除记录，关联的 Karma 积分同步回退，列表与统计即时刷新。
- [x] `AC-REC-006` 看板今日时间线（`TodayTimeline`）融合展示习惯打卡、消费与事件记录，支持撤销/删除。
- [x] `AC-REC-007` LocalStorage 本地持久化：在新增、编辑、删除记录或打卡后刷新浏览器，数据保持不丢失。

## 6. 实现前置检查

- [x] 存在对应任务文件。
- [x] 任务状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

结论：实现前置条件已全部满足，准予编码实现。
