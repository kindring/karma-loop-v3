# 任务交接单：历史打卡合并

## 任务状态

- [x] 已确认，可实现（用户于 2026-11-06 逐项确认）。

## 待确认问题

- 无。

## 关联规则

- `design/features/check-in-merge.intent.md`：`CIM-INT-001` 至 `CIM-INT-003`、`AC-CIM-INT-001` 至 `AC-CIM-INT-002`。
- `design/data/check-in-merge.spec.md`：`CIM-001` 至 `CIM-007`、`AC-CIM-001` 至 `AC-CIM-004`。
- 现有 `HP-002`、`KC-002` 至 `KC-004`、`RM-008` 的原始打卡计数、计分和撤销语义保持有效。

## 允许修改范围

- 上述 Intent、Spec、本交接单与直接相关的现有打卡、记录、时间线设计文档。
- `src/types/domain.ts`、`src/stores/usePrototypeStore.ts`、`src/lib/recordManagement.ts`、`src/lib/timelineGrouping.ts`、`src/lib/mergeAccountData.ts`、打卡分组所需的局部纯函数及直接相关测试。
- `src/features/records`、`src/features/timeline`、`src/features/dashboard/components/TodayTimeline.tsx` 中的分组入口、列表展示和单条撤销交互。
- `src/lib/exportData.ts` 仅在保留原始导出事实需要时修改。

## 验收场景

- 完成 `AC-CIM-001` 至 `AC-CIM-004`、`AC-CIM-INT-001` 至 `AC-CIM-INT-002`。
- TypeScript、相关 ESLint、构建与必要测试通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现与检查

- `CIM-001`、`CIM-002`、`CIM-004`：原始打卡仅增加可选 `groupId`；Store 合并、拆分和逐条撤销保持原次数与 Karma，组内只剩一条时恢复普通打卡。
- `CIM-003`、`CIM-006`、`CIM-007`：记录页选择合并，记录页、时间线、今日看板折叠展示并展开原始成员；跨日期组归属最新成员日期，日期头净 Karma 按成员实际日期计算。
- `CIM-005`：原始 ID 和分组信息随账号快照及 JSON 保存；CSV 仍逐条导出。现有三方同步对同一打卡的不同分组判为冲突。
- 相关测试 6/6、TypeScript、改动文件 ESLint、Vite 生产构建通过。
