# 任务交接单: task-138 同行成长体系 (Companion Growth System v1)

- **状态**：待用户确认
- **关联文档**：
  - [companion-growth.intent.md](file:///e:/0Project/item/karma-loop-v3/design/features/companion-growth.intent.md)
  - [companion-growth.spec.md](file:///e:/0Project/item/karma-loop-v3/design/features/companion-growth.spec.md)
- **规则编号**：`CG-001` ~ `CG-012`
- **验收场景**：`AC-CG-01` ~ `AC-CG-06`

## 三阶段渐进交付计划（最小充分、每阶段可独立验收）

### 阶段 A：现有计划关联已有习惯 + 第 4 层「可选周期激励引擎」（纯前端/共享纯函数，无 DB Schema 变更，可热更新上线）
- **允许修改范围**：
  - 新增 `src/lib/cycleIncentive.ts`（纯函数周期结算引擎 + 单元测试，覆盖 `CG-006` ~ `CG-012` & `AC-CG-01` / `AC-CG-06`）
  - 修改 `src/types/domain.ts`、`src/lib/accountData.ts`、`src/stores/usePrototypeStore.ts`（在 `HabitPlan` 上增加可选 `linkedHabitIds`、`companionSpaceId`、`cycleIncentive`、`cycleIncentiveState`，并保证今日页按 `habit.id` 去重渲染、惰性幂等结算写入 `karmaEntries`）
  - 修改习惯计划弹窗/卡片（支持关联已有习惯、可选开启周期激励配置、展示本周期基础/连胜/超额/假条/冻结卡片与一键冻结/用假条）

### 阶段 B：第 3 层「同行空间」后端能力（新增 3 张 `companion_*` 表，需升级容器镜像）
- **允许修改范围**：
  - 修改 `server/db.mjs`（新增 `companion_spaces`、`companion_members`、`companion_habit_projections` 表及原子查询）
  - 新增 `server/companion-service.mjs` 与 `server/routes/companion.mjs`
  - 修改 `server/index.mjs`（注册路由）
  - 新增 `server/companion.test.mjs`（覆盖邀请码、主子账号拉入、投影更新、退出保留原数据、隐私隔离）

### 阶段 C：习惯页融合 + 「同行空间详情」视图
- **允许修改范围**：
  - 新增 `src/lib/companionApi.ts` 与 `src/features/habits/components/CompanionSpaceDrawer.tsx`（或详情页：展示「我的成长课题」「成员成长进度」「共同约定」，无排行榜）
  - 修改 `src/features/habits/HabitsPage.tsx`（个人计划与同行计划并列展示 + 轻量成员标识 + 选中同行计划后的详情入口 + 打卡/关联变化时静默上报投影）
  - 严格保持现有 5 项底部导航与今日页单次渲染不变

## 唯一确认项（确认后即可直接按阶段 A -> B -> C 推进）

- 当前设计已完全按你的修订落地（四层解耦、复用现有习惯/打卡/日历、平等陪伴无排行、5 项底部导航不变、个人与同行计划均可选配周期激励）。
- 请确认是否直接将 `task-138` 标记为「已确认，可实现」，并**先启动阶段 A**（关联已有习惯 + 可选周期激励引擎，无数据库结构变更、完成后即可热更新体验），再推进阶段 B & C（同行空间后端与页面融合）？
