# 任务交接单：KL-S01 多端实时同步与计时器一致性（Stage 1A / 1B / 1C）

- **状态**：已确认，可实现（Stage 1A 已通过验收；当前执行 Stage 1B；本轮不部署生产环境）
- **依据规格**：`design/integrations/multi-device-sync.spec.md`
- **对应规则编号**：`SYNC-FSM-001`、`SYNC-PAUSE-001`、`SYNC-SSE-001`、`SYNC-SF-001`、`SYNC-CUR-001`、`SYNC-SEC-001`

---

## 1. 待确认问题

- 无（已于 2026-12-15 审查确认）。

---

## 2. 允许修改范围

### Stage 1A（计时器状态机、终态保护与冲突收敛）
- `server/db.mjs`：新增 `timer_tombstones` 建表与读写/清理辅助函数。
- `server/activity-domain.mjs`：
  - 新增 `normalizePauseIntervals` 并更新 `computeTimerPauseStats`（区间裁剪 + 重叠合并 + 权威时长）；
  - 新增 `validateTimerTransitions(beforeData, afterData, { deletedTimerIds, nowMs })`；
  - `applyPauseTimer` / `applyResumeTimer` / `applyPostponeTimer` / `applyFinishTimer` / `applyCancelTimer` 在 `409` 时附带 `reason` 与 `currentTimer`。
- `server/activity-service.mjs`：
  - 将 `409` 响应透传 `data: { reason, revision, currentTimer }`；
  - 计时器取消/撤销删除时写入 `timer_tombstones`。
- `server/data-service.mjs`：
  - `applyDiff`（`PATCH /api/data/diff`）与 `write(..., importMode=false)`（`PUT /api/data`）接入 `validateTimerTransitions` 守卫并在删除计时器时记录 `timer_tombstones`；
  - 保持 `importMode=true` 与管理员备份恢复独立。
- `server/backup-service.mjs`：管理员恢复备份时清空并重建安全状态，不触发常规终态守卫阻断。
- `server/sync-timer-fsm.test.mjs`（新增）：覆盖全部 Stage 1A 验收场景。

### Stage 1B（Sync Bus、SSE Adapter 与 Cursor）
- `server/sync-bus.mjs`（新增）：进程内按 `userId` 分桶发布/订阅，异常隔离，预留 `subscribeAll` 供未来 MQTT Adapter 使用。
- `server/sync-cursor.mjs`（新增）：`cursorSummaryCache` + `GET /api/sync/cursor` 轻量计算与多维 ETag 生成。
- `server/sync-sse.mjs`（新增）：SSE 订阅管理、单账号/全局上限、慢客户端背压断连、心跳、Token 吊销/到期断连、`onClose` 优雅退出。
- `server/routes/sync.mjs`（新增）：注册 `GET /api/sync/events` 与 `GET /api/sync/cursor`。
- `server/index.mjs`、`server/data-service.mjs`、`server/action-service.mjs`、`server/device-service.mjs`、`server/auth-service.mjs`、`server/backup-service.mjs`：接入事务提交后发布、Cursor 缓存更新、吊销/登出断连与 `onClose` 钩子。
- `server/sync-bus-sse-cursor.test.mjs`（新增）：覆盖 Stage 1B 全部验收场景。

### Stage 1C（Web/App 同步接入与 Staging 压测工具）
- `src/lib/accountSync.ts`：接入 SSE 订阅、Single Flight、300ms 防抖/1500ms 最大等待、初始订阅竞态保护、指数退避+抖动重连、`visibilitychange` 恢复。
- `src/lib/mergeAccountData.ts`：补齐 `timedActivities` 终态优先与暂停区间规范化合并。
- `src/lib/mergeAccountData.test.ts`（或现有测试文件）：覆盖客户端三方合并场景。
- `scripts/sync-load-test.mjs`（新增）：Staging 独立压测工具（10/50/100/500 客户端梯度与全指标采集）。

---

## 3. 验收场景清单

### Stage 1A 验收场景（12 项）
1. 设备 A 结束计时，设备 B 提交旧运行/暂停状态（Actions / PATCH / PUT 均被拦截，Actions `409` 返回 `reason`、`revision`、`currentTimer`）。
2. 设备 A 删除计时器，设备 B 尝试重新写入旧记录（返回 `409`, `reason: "timer_already_deleted"`）。
3. Actions 与 `PATCH /api/data/diff`、`PUT /api/data` 跨入口并发冲突保护。
4. `account_data_revisions` 历史清理（超过 200 条）后，墓碑记录依然有效阻止复活。
5. 删除事务中途失败时，业务记录、关联记录、墓碑、`revision` 与差量记录完整回滚。
6. 暂停区间规范化：重叠区间、重复区间、非法时间、开放暂停区间、暂停后直接结束、多设备并发暂停/恢复，以及已结束活动的权威时长与积分不被旧状态覆盖。
7. 计时器关联 `CheckIn`、`EventRecord`、`KarmaEntry` 在结束、取消、撤销后保持一致。
8. 主账号与子账号墓碑严格隔离（同一 `timer_id` 互不干扰）。
9. 已结束记录的合法编辑（如修改 `title`、`tagIds`、`visionId`、`note`）正常放行。
10. 管理员备份恢复与普通同步隔离（可恢复历史计时器且同步重置墓碑）。
11. 旧版本数据库无 `timer_tombstones` 表时平滑自动迁移升级，兼容旧数据。
12. 原有完整测试套件回归通过。

### Stage 1B 验收场景
7. **事务提交后发布**：事务回滚时不发布任何事件；订阅者抛出异常不影响已提交的业务请求返回 `200`。
8. **账号隔离与载荷脱敏**：A 账号写入不会推送给 B 账号或子账号；SSE 事件仅含 `revision` 与 `changedDomains`，不含标题/备注/金额/凭据。
9. **连接与慢客户端保护**：单账号超过 10 条淘汰最老连接；全局超限返回 `503 + Retry-After`；慢客户端缓冲超限主动断开；Device Token 吊销或用户登出后对应 SSE 立即断开。
10. **Cursor 轻量与 ETag 正确性**：命中缓存不解析 `account_data.payload`；`revision` 不变但跨日（含自定义 `dayStartHour`）、跨越 `autoEndAt`、或切换 `timezone` 时 ETag 变化返回 `200`；无变化时返回 `304`（无响应正文）。
11. **重启/热更新优雅退出**：存在活跃 SSE 连接时调用 `app.close()` 能在超时内干净退出，不挂起进程。

### Stage 1C & 性能验收场景
12. **Single Flight 与防抖合并**：短时间连续打卡 5 次，客户端只发起 1–2 次 `diff` 请求且最终收敛到最新 `revision`。
13. **竞态与断线恢复**：初始建连期间服务端发生写入不丢更新；断线超过 200 revision 后自动回退快照收敛。
14. **Staging 压测报告**：使用 `scripts/sync-load-test.mjs` 在 Staging 运行 10/50/100/500 客户端及慢客户端/重连风暴/跨端结束计时/热更新场景，输出真实资源与延迟（发送延迟 vs 收敛延迟）数据。
