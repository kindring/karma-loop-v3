# 任务交接单：KL-S01 Stage 1C — Web / App 同步通知、Single Flight 与断线恢复

- **状态**：待确认（Stage 1B 验收通过后由用户批准进入编码；本轮未修改任何 Web/App 代码）
- **依据规格**：`design/integrations/multi-device-sync.spec.md`、`design/integrations/sync.openapi.yaml`
- **对应规则编号**：`SYNC-SSE-001`、`SYNC-SF-001`、`SYNC-FSM-001`

---

## 1. 目标与边界

- 为 Web 网页与 Android App（Capacitor 前台）接入 `GET /api/sync/events` 失效通知与单客户端 Single Flight 差量收敛，解决跨设备计时/打卡滞后问题。
- Android App 后台继续依赖现有系统推送与切回前台同步，**不要求**后台常驻 SSE。
- 不修改现有 UI 风格，不提前迁移 Web 计时写操作至 Actions API（留待 Stage 2）。

---

## 2. 允许修改范围

1. `src/lib/accountSync.ts`
   - 接入 `GET /api/sync/events`（Web 使用 Cookie `EventSource`；Capacitor 原生 Bearer 鉴权使用 `fetch` 流式读取器，避免 `EventSource` 无法携带 `Authorization` 头）。
   - **Single Flight + 防抖合并**：同一时刻最多 1 个在途 `GET /api/data/diff`；初始防抖 300ms（最大等待 1500ms）；同步期间若收到更高 `revision`，记录 `pendingTargetRevision` 并在结束后补拉一轮。
   - **初始订阅竞态消除**：先建连收 `connected(revision)` 与缓冲 `sync`，再比对 `localRevision` 拉取 `diff`。
   - **断线恢复与退避**：指数退避 `1s -> 2s -> 4s -> 8s -> 16s -> 30s` + `±25%` 随机抖动；`visibilitychange` / `online` 恢复前台立即重连并核对 `revision`；遇到 `full-sync-required`（如管理员恢复备份或超过 200 revision）自动回退全量/Bootstrap 快照。
   - 不得仅根据最近一条 `changedDomains` 推断所有遗漏 revision 的变更域，一律以 `GET /api/data/diff` 真实补丁为准。
2. `src/lib/mergeAccountData.ts`
   - 对 `timedActivities` 补齐客户端辅助合并规则：终态优先（任一侧已有 `endedAt` 则不可回退）、调用与服务端一致的重叠暂停区间规范化逻辑；最终权威仍以服务端 `validateTimerTransitions` 为准。
3. `src/lib/mergeAccountData.test.ts`（或新增单测）
   - 覆盖计时器终态优先合并、暂停区间重叠合并、Single Flight 防抖合并与断线回退快照测试。

---

## 3. 验收场景

1. Web A 结束/暂停计时或打卡后，Web B 收到 SSE 通知并自动静默拉取 `diff` 收敛，无需刷新页面。
2. 连续打卡 5 次触发 5 条 SSE 通知，客户端经 Single Flight + 防抖合并后仅发起 1–2 次 `diff` 查询并收敛到最新 `revision`。
3. 初始订阅建连期间发生服务端写入，不丢更新。
4. 断网恢复、切回前台、或服务端 Staging 热更新重启后，客户端按指数退避+抖动自动重连并收敛；管理员恢复备份后收到 `full-sync-required` 自动回退快照。
5. 登出或切换账号时干净关闭旧 SSE 连接，无跨账号串流或内存泄漏。
6. `pnpm typecheck`、`pnpm build` 及前端/服务端测试全部通过。
