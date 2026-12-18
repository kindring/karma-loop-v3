# 任务交接单：计时开始同步与秒级已耗时

## 任务状态

- [x] 已确认，可实现。用户于 2026-11-11 明确要求计时点击开始即进入服务端账号同步，刷新恢复进行中计时，首页已耗时逐秒更新；不逐秒写服务端。

## 待确认问题

- 无。

## 关联规则

- `design/features/timed-activity.intent.md`：`TA-INT-008`、`AC-TA-INT-006`。
- `design/data/timed-activity.spec.md`：`TA-012`、`TA-013`、`AC-TA-010` 至 `AC-TA-012`。
- 原有 `TA-001`、`TA-011` 的持久化与账号同步语义继续有效。

## 当前实现审计

- `startHabitTimer` 和 `startEventTimer` 已通过 `syncStorage` → `saveAccountData` 保存计时；登录状态下正常路径异步发送账号数据 PUT。`startAccount` 可从账号待同步缓存恢复草稿。
- `ActiveTimers` 已每秒更新当前时刻，但已耗时仅取整分钟，页面看不到秒级变化。
- `saveAccountData` 在此前同步状态为 `error` 时只更新待同步缓存，不主动重新发送；新的计时操作无法自行恢复同步。

## 允许修改范围

- 本交接单及上述 Intent、Spec 中与本任务直接相关的规则。
- `src/lib/accountSync.ts` 与直接相关测试，仅修正新业务操作在此前同步失败后的重试入口，并保持冲突处理与待同步草稿机制。
- `src/features/dashboard/components/ActiveTimers.tsx` 及已耗时格式化所需的局部纯函数、直接相关测试，仅调整显示计算与格式。
- 如当前开始入口无法满足 `TA-012`，可局部修改 `src/stores/usePrototypeStore.ts` 中计时开始的同步调用及直接相关测试；不扩大到其他业务流程。

## 验收场景

- 完成 `AC-TA-010` 至 `AC-TA-012` 与 `AC-TA-INT-006`。
- 登录状态下正常开始即触发账号 PUT；失败时保留本地待同步状态，新计时操作重新尝试，成功前不声称已同步。刷新及服务端重载均保持原开始时刻。
- 首页已耗时每秒变化，跨小时正确格式化；秒级显示本身不触发 Store 写入、本地保存或账号 PUT。
- TypeScript、相关 ESLint、必要测试和构建通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现与检查

- `TA-012`：`saveAccountData` 在先前同步失败后的新业务保存上重新执行 `flush`；冲突状态仍停止自动写入。现有计时开始动作继续通过 `syncStorage` 提交运行中记录。
- `TA-013`：首页每秒仅更新组件时钟，从持久化 `startedAt` 计算 `mm:ss`／`h:mm:ss`，不触发 Store 或账号保存。
- 针对性测试 12/12、TypeScript、改动文件 ESLint、Vite 构建通过。
