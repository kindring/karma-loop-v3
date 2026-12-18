# 任务交接单：持久化数据版本与升级

## 任务状态

- [x] 已确认，可实现（用户于 2026-11-04 确认）。

## 待确认问题

- 无。

## 关联规则

- `design/data/data-version.spec.md`：`DV-001` 至 `DV-005`；`AC-DV-001` 至 `AC-DV-003`。
- `design/data/export-data.spec.md`：`EX-002`。

## 允许修改范围

- `design/data/data-version.spec.md`、`design/data/export-data.spec.md` 与本交接单。
- `src/lib/storage.ts`、`src/lib/exportData.ts` 及直接相关测试。
- 仅在数据版本需要传递到备份时修改直接调用点。

## 验收场景

- 完成 `AC-DV-001` 至 `AC-DV-003`。
- TypeScript、相关 ESLint、构建与必要测试通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现与检查

- `DV-001` 至 `DV-003`：本地存储使用整数 `schemaVersion`；读取现有无版本数据时执行 `0 → 1` 升级，保留原记录并补齐当前缺省字段。
- `DV-004`：不支持的版本或不完整结构不会被加载、迁移或覆盖。
- `DV-005`：全量备份保留 `version: "1.0"`，新增同源的 `schemaVersion`；CSV 不变。
- 相关测试 12/12、TypeScript、ESLint、Prettier 与 Vite 构建通过。
