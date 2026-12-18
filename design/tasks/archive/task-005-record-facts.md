# 任务交接单：FAB 记录事实落地

## 1. 任务状态

- [x] 已确认，可实现

## 2. 待确认问题

- 无

## 3. 关联规则与规格

- `design/features/quick-action-fab.intent.md`
- `design/data/record-tags.spec.md`
- `design/data/record-facts.spec.md`
- `design/calculations/tag-karma.spec.md`
- `design/calculations/karma-calculation.spec.md`
- 规则 `RF-001` 至 `RF-016`、`RT-006`、`RT-010`、`TK-003` 至 `TK-005`、`TK-009`、`KC-001` 至 `KC-003`、`KC-005`

## 4. 允许修改范围

- `src/components/layout/QuickActionFAB.tsx`
- `src/stores/usePrototypeStore.ts`
- `src/types/domain.ts`（仅在输入类型或现有记录类型确需收窄时）
- `src/lib/recordTags.ts`
- `src/lib/karmaCalculation.ts`
- 与上述逻辑直接对应的 `src/**/*.test.ts(x)`

不得修改 Records、Timeline、Settings 页面，不得新增持久化、编辑、删除、撤销、收入或币种选择功能，不得引入新依赖或架构层。允许在两个现有 FAB 弹窗中各增加一个原生 `datetime-local` 发生时间控件。

## 5. 验收场景

- [x] `AC-RF-001` 合法记账提交新增完整 `Transaction`，固定为支出与 CNY。
- [x] `AC-RF-002` 合法事件提交新增完整 `EventRecord`。
- [x] `AC-RF-003` 两类记录均保存去重且有效的标签 ID；记录与 Karma 条目共用同一发生时间。
- [x] `AC-RF-004` 同次原子新增关联 `KarmaEntry`，分值等于提交时标签 Karma 合计。
- [x] `AC-RF-005` 总 Karma与今日 Karma包含新条目分值，且不按标签当前配置重算历史值。
- [x] `AC-RF-006` 无标签或合计零分不阻塞提交，并生成零分 Karma 条目。
- [x] `AC-RF-007` 非法金额与空白事件标题均不写入记录或 Karma 事实。
- [x] `AC-RF-008` 成功 Toast 展示真实入账值，弹窗关闭且表单重置。
- [x] `AC-RF-009` 不改变占位页面，不实现跨刷新持久化。
- [x] `AC-RF-010` 发生时间留空表示提交瞬间；选择有效过去本地时间时正确转换并保存 ISO 时间。
- [x] `AC-RF-011` 无效或未来时间不写入事实；关闭或成功后重开，时间字段恢复为空。

## 6. 实现前置检查

- [x] 存在对应任务文件。
- [x] 任务状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

结论：实现前置条件已满足。

## 7. 实现记录

- **实现状态**：[x] 已完成
- **记录事实与 Karma 快照**：`src/stores/usePrototypeStore.ts`
- **FAB 表单与发生时间控件**：`src/components/layout/QuickActionFAB.tsx`
- **时间解析与校验**：`src/lib/recordTags.ts`
- **Karma 汇总**：`src/lib/karmaCalculation.ts`、Store selectors
- **验收测试**：`src/stores/usePrototypeStore.test.ts`，5/5 通过；既有 `recordTags` 11/11 通过
- **工程检查**：TypeScript、ESLint、Vite production build 均通过
- **边界保持**：未修改 Records、Timeline、Settings 页面，未实现持久化、编辑、删除、收入或币种选择
