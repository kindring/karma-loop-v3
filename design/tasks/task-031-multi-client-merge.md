# 任务交接单：同账号多客户端非覆盖合并

## 任务状态

- [x] 已确认，可实现（用户于 2026-11-06 确认）。

## 待确认问题

- 无。

## 关联规则

- `design/features/account-management.intent.md`：`AM-009`、`AC-AM-009` 至 `AC-AM-010`。
- `design/data/account-merge.spec.md`：`MG-001` 至 `MG-005`、`AC-MG-001` 至 `AC-MG-005`。
- `design/data/account-server-storage.spec.md`：`AS-001`、`AS-002`、`AS-003` 的版本校验、`AS-012`。

## 允许修改范围

- 上述 Intent、Spec、本交接单及 `design/data/account-server-storage.spec.md` 的冲突描述。
- `src/lib/accountSync.ts`、直接相关同步与合并测试。
- `src/features/account/SyncBanner.tsx`、`src/app/App.tsx`、`src/stores/usePrototypeStore.ts`，仅限合并结果显示及状态反馈。
- 服务端文件仅在现有快照接口无法完成合并时修改。

## 验收场景

- 完成 `AC-MG-001` 至 `AC-MG-005`、`AC-AM-009` 至 `AC-AM-010`。
- TypeScript、相关 ESLint、构建与必要测试通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现与检查

- `MG-001` 至 `MG-004`：按账号缓存未同步草稿及共同基线；版本冲突时读取服务端并执行三方合并，成功后以最新版本重试并更新当前 Store。
- `MG-002`、`MG-003`、`MG-005`：记录、习惯和配置按稳定 ID／键合并；矛盾删改保留草稿并显示冲突，不覆盖服务端。旧缓存缺少基线时保守保留草稿。
- 相关测试 9/9、TypeScript、改动文件 ESLint、Vite 生产构建通过。
