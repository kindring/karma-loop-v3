# 任务交接单：数据分页加载、本地缓存与类 Diff 增量同步

- **任务编号**：`task-136-data-sync-diff-and-paging`
- **状态**：已确认，可实现
- **待确认问题**：无
- **规则编号**：`SYNC-P01`、`SYNC-P02`、`SYNC-P03`
- **对应规格**：[data-sync-diff-and-paging.spec.md](file:///e:/0Project/item/karma-loop-v3/design/features/data-sync-diff-and-paging.spec.md)

## 允许修改范围

- 服务端：新增 `server/data-diff.mjs`、`server/data-diff.test.mjs`；修改 `server/db.mjs`、`server/data-service.mjs`、`server/routes/data.mjs`
- 前端：新增 `src/lib/dataDiff.ts`、`src/lib/dataDiff.test.ts`；修改 `src/lib/accountSync.ts`、`src/app/App.tsx`

## 验收场景

- `AC-SYNC-01` ~ `AC-SYNC-04`
