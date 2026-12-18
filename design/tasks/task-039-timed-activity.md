# 任务交接单：计时习惯与独立计时事件

## 任务状态

- [x] 已确认，可实现。用户于 2026-11-11 明确确认 Intent／Spec 完整设计，包括其中的现有规则衔接判断。

## 待确认问题

- 无。

## 关联规则

- `design/features/timed-activity.intent.md`：`TA-INT-001` 至 `TA-INT-007`，`AC-TA-INT-001` 至 `AC-TA-INT-005`。
- `design/data/timed-activity.spec.md`：`TA-001` 至 `TA-011`，`AC-TA-001` 至 `AC-TA-009`。
- 现有 `KC-001` 至 `KC-005`、`HP-002`、`HP-003`、`RM-001` 至 `RM-008`、`CIM-001` 至 `CIM-007` 继续适用于普通记录与关联事实；计时的开始奖励按 `TA-002` 分离结算。

## 允许修改范围

- 上述 Intent、Spec、本交接单及直接受影响的今日、习惯、时间线、记录设计文档。
- `src/types/domain.ts`、`src/stores/usePrototypeStore.ts`、`src/lib/storage.ts`、`src/lib/accountSync.ts`、`src/lib/mergeAccountData.ts`、`src/lib/exportData.ts`、`src/lib/recordManagement.ts`、`src/lib/timelineGrouping.ts` 以及计时所需的局部纯函数和直接相关测试。
- `server/db.mjs` 及直接相关的 server 测试，仅用于账号数据归一化保留 `timedActivities`；这是完成已确认 `TA-011` 跨端同步规则所需的范围修正。
- `src/features/habits` 中的习惯创建、编辑和计时入口；`src/features/dashboard` 中的进行中展示、快捷操作和今日时间线；`src/features/timeline` 中的时间段视图；`src/features/records` 中的查看、修改、删除；`src/components/layout/QuickActionFAB.tsx`、`src/components/QuickEventModal.tsx` 中的独立计时入口。
- 上述组件直接使用的局部样式文件。仅在现有模型无法表达计时需求时新增必要字段与组件；不引入图表或计时依赖。

## 验收场景

- 完成 `AC-TA-001` 至 `AC-TA-009`、`AC-TA-INT-001` 至 `AC-TA-INT-005`。
- 特别核对开始奖励与结束计次分离、取消回滚、到期后重开补结算、从点击时刻重设截止、并行项目首页排序、跨天归属、独立事件标签计分，以及持久化／同步／导出。
- TypeScript、相关 ESLint、构建及覆盖上述关键状态变化的必要测试通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现与检查

- `TA-001` 至 `TA-008`：`TimedActivity` 与 Store 操作实现开始、手动／自动结束、开始奖励、取消撤奖、从点击时刻重设截止及并行结算；全局布局定时核对到期项目。
- `TA-009`、`TA-010`：时间表显示、补录、编辑、删除及跨日分段；关联打卡／事件与 Karma 级联同步，开始奖励按开始日计入时间线汇总。
- `TA-011`：本地存储、服务端账号数据、三方合并及 JSON／CSV 导出保留计时事实。
- 相关 TypeScript 测试 22/22、服务端测试 9/9、改动文件 ESLint、TypeScript 构建通过；桌面与 390px 手机宽度走查了习惯开始、延后、手动结束、独立事件、并行切换、取消及时间表展示。
