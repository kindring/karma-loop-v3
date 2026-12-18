# Karma Loop 多端实时数据同步与冲突收敛规格（`KL-S01`）

- **状态**：已确认（修订版 v3，Stage 1A 已批准实施，Stage 1B/1C 待 Stage 1A 验收后推进）
- **适用终端**：Web 网页、Android App（Capacitor）、Karma Hub / 86 盒子（ESP32-S3 单活跃 TLS 调度受限设备）、第三方自动化客户端
- **部署边界**：本轮仅面向开发与 Staging 联调验收，**不直接发布生产环境**；不引入 MQTT Broker 或其他重型中间件。

---

## 1. 分层架构与扩展边界

严格分离三层职责，避免业务逻辑耦合具体传输通道：

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  1. 业务执行层（HTTP Actions API / Data API）                               │
│     权限校验、幂等控制、计时器单调状态机、SQLite BEGIN IMMEDIATE 原子提交   │
└────────────────────────────────────┬───────────────────────────────────────┘
                                     │ 仅在 COMMIT 成功后异步触发（失败不影响业务事务）
                                     ▼
┌────────────────────────────────────────────────────────────────────────────┐
│  2. 变更通知层（进程内 Sync Bus + 独立通知 Adapter）                         │
│     • server/sync-bus.mjs：按 userId 分桶的纯内存发布/订阅                  │
│     • SSE Adapter（Stage 1B）：订阅 Sync Bus，向 Web/App 推送失效通知       │
│     • MQTT Adapter（未来预留）：仅订阅 Sync Bus 发布 revision/changedDomains│
└────────────────────────────────────┬───────────────────────────────────────┘
                                     │ 客户端收到失效通知 / Cursor 变化后按需拉取
                                     ▼
┌────────────────────────────────────────────────────────────────────────────┐
│  3. 业务数据同步层（按终端能力选择）                                        │
│     • Web / App：GET /api/data/diff（历史缺失时回退快照）                   │
│     • Karma Hub / 受限 IoT：GET /api/sync/cursor + Actions API 按需查询     │
└────────────────────────────────────────────────────────────────────────────┘
```

- **单进程边界**：当前 NAS 与云端均为单进程 Node + SQLite 部署，进程内 `Sync Bus` 满足现状；若未来演进为多进程部署，仅需替换 `Sync Bus` 底层分发实现，业务层与 Adapter 接口不变。
- **未来 MQTT 扩展约定**：不提前引入 MQTT 依赖或复杂抽象。未来若接入 MQTT Broker，只需新增独立 Adapter 订阅 `Sync Bus`，仅发布 `revision` 与 `changedDomains` 失效通知；业务查询、写入、幂等、权限与事务仍全部由 HTTP Actions API 承担。

---

## 2. 现有代码审计：`timedActivities` 全写入入口与风险

对 `server/` 全部 `account_data` / `timedActivities` 写入路径的审计结果如下：

| 入口 | 实际代码位置 | 现状问题 | 修订要求 |
| --- | --- | --- | --- |
| **Actions API** | `server/activity-service.mjs`, `server/activity-domain.mjs` | 仅在 `apply*Timer` 内判断 `target.endedAt`；`409` 未返回 `currentTimer` 与 `revision`；`removeTimerInData` 物理删除，无 Tombstone | 统一走状态机校验；`409` 附带权威终态快照；删除写入 Tombstone |
| **`PATCH /api/data/diff`** | `server/routes/data.mjs:52`, `server/data-service.mjs:133` | 仅校验 `baseRevision` 与 `shopFactsUnchanged`，**无任何计时器终态保护** | 接入统一的 `validateTimerTransitions` 服务端守卫 |
| **`PUT /api/data`** | `server/routes/data.mjs:55`, `server/data-service.mjs:191` | 同上，**无计时器终态保护** | 同上，接入统一的 `validateTimerTransitions` 服务端守卫 |
| **`POST /api/data/import`** | `server/routes/data.mjs:58`, `server/data-service.mjs:191` | `importMode=true` 仅在 `revision=0` 初始化导入时生效，属用户显式导入 | 与常规写入区分，记录为显式导入边界 |
| **管理员备份恢复** | `server/backup-service.mjs:297` | 直接整表替换 `account_data`（需管理员身份或 `backupApiToken`） | 明确为管理员显式恢复操作，不受常规终态守卫阻断，恢复后同步清空/重置 Tombstone 与 Cursor 缓存并通知重连客户端 |
| **自动结束机制** | `server/activity-domain.mjs:230`（懒结算）, `server/push-service.mjs:66`（仅发推送不落库） | 到期后 `endedAt` 未必已落库，但逻辑上已处于终态 | 服务端守卫允许将已过 `autoEndAt`（且未暂停）的计时器收敛为 `ended(auto)`；Cursor 与 ETag 必须感知 `autoEndAt` 跨越 |
| **客户端三方合并** | `src/lib/mergeAccountData.ts:137` | `timedActivities` 走默认 `mergeByKey`，冲突直接返回 `null` 触发冲突弹窗 | 客户端合并仅作为体验辅助（终态优先），**不作为一致性唯一保障**，最终权威始终在服务端 |

---

## 3. 计时器状态机、Tombstone 与暂停时长权威规则（`SYNC-FSM-001`）

### 3.1 单调状态机与全入口服务端守卫

状态偏序不可逆：

```text
running  <──>  paused  ───▶  ended (终态)  ───▶  deleted (终态 + Tombstone)
```

在 `server/activity-domain.mjs` 中提供统一的纯函数守卫 `validateTimerTransitions(beforeData, afterData, { deletedTimerIds, nowMs })`，供 **Actions API、`PATCH /api/data/diff`、`PUT /api/data`** 共同调用：

1. **禁止已结束复活（保留合法编辑）**：
   - 若 `before` 中某计时器已有 `endedAt`，`after` 中不得清除 `endedAt`、不得设置 `pausedAt`，且不得篡改已结算的权威生命周期/时长/积分字段（`startedAt`、`endedAt`、`endReason`、`pauses` 规范化区间、`rewardTiming`、`rewardPoints`、`checkInId`、`eventRecordId`）。
   - **允许合法编辑**：对已结束计时器修改 `title`、`tagIds`、`visionId`、`note` 等非生命周期元数据完全放行，不影响历史记录正常编辑。
2. **禁止已删除复活（Tombstone 保护）**：
   - 新增轻量表 `timer_tombstones (user_id TEXT NOT NULL, timer_id TEXT NOT NULL, deleted_at TEXT NOT NULL, deleted_revision INTEGER NOT NULL, reason TEXT NOT NULL DEFAULT 'delete', expires_at INTEGER, PRIMARY KEY (user_id, timer_id))`；**绝不保存完整计时器业务数据**。
   - **保留策略与长期保留评估**：默认保留 **90 天**，通过 `KARMA_TIMER_TOMBSTONE_RETENTION_DAYS` 可配置；当设为 `0` 时表示**长期保留**（`expires_at = NULL`）。单条墓碑约 100 字节，10,000 条仅约 1 MB；在旧版 Web/App 无法可靠阻止超期旧快照回写时，生产可配置为 `0`（长期保留），而不宣称有限保留期能够永久防复活。
   - **单事务原子性**：删除计时器、清理关联记录（`checkIns` / `eventRecords` / `karmaEntries`）、写入 `timer_tombstones`、`account_data.revision` 更新及 `account_data_revisions` 差量记录，必须在**同一个 SQLite `BEGIN IMMEDIATE` 事务**中完成；任一步骤失败全部回滚。
   - **操作区分**：明确区分正常业务删除（`reason = 'delete'`）、取消/撤销计时（`reason = 'cancel'` / `'undo'`）、历史记录合法编辑（不写墓碑）及管理员备份恢复（`backup-service` 显式恢复，独立清空并重建墓碑表，不触发常规守卫拦截）。
   - 任何常规业务写入尝试重新插入当前账户 `timer_tombstones` 中有效墓碑对应的 `timer_id`，服务端一律拒绝（`409 / 40900`，`reason: "timer_already_deleted"`）。
3. **冲突即收敛响应（Actions API）**：
   - 当 `timer.pause` / `timer.resume` / `timer.postpone` / `timer.finish` / `timer.cancel` 触发 `409 / 40900`（如已结束、已暂停、未暂停、已被删除），`ApiError.data` 必须包含：
     ```json
     {
       "reason": "timer_already_ended",
       "revision": 45,
       "currentTimer": { "...最新权威 TimerView 或 null（已删除时）..." }
     }
     ```
   - 设备 B 收到后直接用 `currentTimer` 收敛本地状态；若来自离线队列，标记该条为已终结并出队，**不重复重试**。

### 3.2 `pauses[]` 规范化与权威时长计算规则（`SYNC-PAUSE-001`）

现有 `computeTimerPauseStats` 直接遍历累加 `pEnd - pStart`，在并发/重叠/越界区间下会重复扣减暂停时长。修订为统一规范化算法 `normalizePauseIntervals(pauses, startedAtMs, effectiveEndMs)`：

1. **单开区间不变量**：服务端在 `BEGIN IMMEDIATE` 事务内保证任意运行中计时器至多存在 1 个未关闭暂停区间（`resumedAt` 为空）；并发 `pause` 返回 `409 + currentTimer`，并发 `resume` 返回 `409 + currentTimer`。
2. **区间裁剪与重叠合并**：
   - 将每个暂停区间裁剪到 `[startedAtMs, effectiveEndMs]`，丢弃无效或 `end <= start` 区间；
   - 按 `pausedAt` 升序排序，合并所有重叠或首尾相连区间（`next.start <= cur.end` → `cur.end = max(cur.end, next.end)`）。
3. **终态结算规则**：
   - 计时器进入 `ended` 时，若处于暂停态，将未关闭的暂停区间以 `endedAt` 封口并清除 `pausedAt`。
   - **权威时长公式**：
     - `totalElapsedSeconds = max(0, round((effectiveEndMs - startedAtMs) / 1000))`
     - `pausedSeconds = max(0, round(sum(mergedInterval.end - mergedInterval.start) / 1000))`
     - `activeSeconds = max(0, totalElapsedSeconds - pausedSeconds)`
   - 前后端（`server/activity-domain.mjs` 与前端计时统计/合并逻辑）复用完全一致的重叠合并规则。

---

## 4. 变更通知与断线恢复规格（`SYNC-SSE-001`）

### 4.1 事件定位与最小载荷

- **定位**：SSE 仅承担**数据失效通知**，不承担可靠业务数据交付，不额外建设持久化 SSE 消息日志。
- **最小载荷**（严禁包含习惯名、事件标题、备注、金额、凭据）：
  ```text
  id: 45
  event: sync
  data: {"revision":45,"changedDomains":["timer","habit"]}
  ```
  - `changedDomains` 为开放字符串数组（不硬绑定计时器与习惯），支持 `habit`、`timer`、`event`、`transaction`、`vision`、`karma`、`tag`、`shop`、`settings`、`all` 等业务域扩展。
  - **批量导入事务语义**：未来 Excel/CSV 批量账单导入等原子事务只产生**一次** `revision` 递增与**一次**变更通知，不得按单条记录逐条广播。
  - **客户端收敛边界**：客户端**不得**仅根据最近一条 SSE 事件的 `changedDomains` 推断所有遗漏 `revision` 的变更范围；跨多个 revision 恢复时必须依赖 `GET /api/data/diff`（或全量快照）按真实增量收敛。
- **事务提交后发布**：仅在 SQLite 事务 `COMMIT` 成功后调用 `syncBus.publish(userId, { revision, changedDomains })`。`publish` 内部对每个订阅者做异常隔离，**通知失败绝不导致已提交的业务请求报错或回滚**。

### 4.2 连接初始化、断线恢复与竞态消除

1. **消除“初始订阅 vs 首次拉取”竞态**：
   - 客户端先建立 `GET /api/sync/events` 连接（建连即收到服务端下发的一条 `event: connected`，携带当前 `{"revision": N}`），并将后续收到的 `sync` 事件写入 `latestNotifiedRevision`；
   - 随后将 `N` 与本地 `localRevision` 对比，若 `N > localRevision` 则发起差量拉取；
   - 拉取完成后再次检查 `latestNotifiedRevision > localRevision`，若期间有新更新则自动补拉一轮。
2. **断线重连 / 恢复前台**：
   - Web/App 使用现有 `GET /api/data/diff?sinceRevision=<localRevision>` 收敛；
   - 当差量历史不可用（如超出 `MAX_REVISION_DIFF_HISTORY = 200` 返回 `full-sync-required`）时，自动回退全量/Bootstrap 快照同步；
   - `Last-Event-ID` 仅作为辅助游标供服务端决定建连后是否立即补发一次失效提示，**不宣称其本身能恢复全部历史消息**。
3. **重连退避与抖动**：断线重连采用指数退避 `1s -> 2s -> 4s -> 8s -> 16s -> 最大 30s`，叠加 `±25%` 随机抖动，防止服务端重启或热更新时触发重连风暴。

### 4.3 客户端 Single Flight 与通知合并（`SYNC-SF-001`）

Web / App 端拉取器必须满足：

- **Single Flight**：同一客户端同一时刻至多 1 个进行中的 `diff` 拉取请求。
- **防抖合并**：初始防抖窗口 **300ms**（可配置区间 `200–500ms`），设置 **最大等待时间 1500ms**（连续打卡时不饿死同步，同时合并高频通知）。
- **在途更新追踪**：同步请求进行中若收到新通知，记录 `pendingTargetRevision = max(pendingTargetRevision, event.revision)`；当前请求结束后若 `pendingTargetRevision > localRevision`，再触发一次拉取。
- 参数须按第 8 节 Staging 压测结果校准，不把默认值当作最终定值。

---

## 5. 资源受限设备 Cursor 接口（`GET /api/sync/cursor`，规则 `SYNC-CUR-001`）

### 5.1 零全量 JSON 解析设计

避免每次轮询解析完整 `account_data.payload`：

- 在服务端维护按 `userId` 索引的内存摘要缓存 `cursorSummaryCache`：
  `{ revision, activeTimers: [{ id, pausedAt, autoEndAt, digest }], lastAccessedAt }`
- **容量与淘汰**：具备可配置**最大容量**（默认 2000 账户）与 **LRU / 空闲过期策略**（默认 30 分钟空闲淘汰）。
- **一致性与回源**：
  - 每次业务事务提交后更新或失效对应用户的缓存；管理员备份恢复时清空全量缓存；
  - 服务重启后按需重建；缓存未命中时必须回源读取 `account_data.payload` 重建摘要，**严禁将缓存未命中误判为“无活跃计时器”**。
- **只读与状态区分**：`GET /api/sync/cursor` 仅执行只读查询，**不承担任何业务写入或计时结算职责**；明确区分 `autoEndAt` 到期（`pendingAutoSettleCount > 0`）与服务端正式完成计时结算（`endedAt` 已落库且 `revision` 递增）。
- **读时轻量查询**：命中缓存时仅执行主键查询 `SELECT revision FROM account_data WHERE user_id = ?`（不读 `payload` 大字段），再在内存中按当前 `nowMs` 计算 `activeTimersCount`、`pendingAutoSettleCount`、`nextAutoEndAt` 与 `timersStateHash`。

### 5.2 查询上下文、业务日期与 ETag 覆盖

- **支持查询参数**：`timezone`（默认取 Device Token 绑定时区或 `Asia/Shanghai`）、`dayStartHour`（0–23，默认 `0`）。
- **自动结束时间感知**：若某未暂停活跃计时器 `autoEndAt <= nowMs`，即便 `account_data.revision` 未变，Cursor 响应中的 `activeTimersCount`、`pendingAutoSettleCount` 与 `timersStateHash` 也必须立即变化。
- **ETag 构成**：弱 ETag 必须完整覆盖所有影响响应输出的维度：
  `W/"c-<userId>-r<revision>-d<dateKey>-tz<tzHash>-h<dayStartHour>-t<timersStateHash>"`
  确保以下任一变化都会使 ETag 失效并返回 `200`：
  1. `revision` 变化；
  2. `revision` 不变但跨日（含自定义 `dayStartHour` 边界）导致 `dateKey` 变化；
  3. 计时器跨越 `autoEndAt` 自动结束边界；
  4. 客户端传入不同的 `timezone` 或 `dayStartHour` 查询上下文。
- **响应体（约 90–130 字节）**：
  ```json
  {
    "code": 0,
    "msg": "ok",
    "data": {
      "revision": 45,
      "dateKey": "2026-12-15",
      "timezone": "Asia/Shanghai",
      "dayStartHour": 0,
      "activeTimersCount": 1,
      "nextAutoEndAt": "2026-12-15T12:30:00.000Z",
      "timersStateHash": "a1b2c3d4"
    }
  }
  ```
- **语义说明**：命中 `If-None-Match` 返回 `304 Not Modified` 表示**无响应正文（0 字节 body）**，不代表网络传输零字节（仍包含 HTTP 状态行、响应头与 TLS 记录开销）。

---

## 6. 各类型客户端同步策略

| 客户端类型 | 通知 / 拉取机制 | 约束与策略 |
| --- | --- | --- |
| **Web 网页** | 前台 `GET /api/sync/events` (SSE) + `GET /api/data/diff` | Single Flight + 300ms 防抖（最大 1500ms）；页面切回前台（`visibilitychange`）与重连立即核对 `revision` |
| **Android App（Capacitor）** | 前台 SSE + 差量同步；后台依赖现有系统推送 + 回前台同步 | **不要求** App 在后台维持 SSE 长连接 |
| **Karma Hub / 86 盒子** | `GET /api/sync/cursor` 自适应轮询 + Actions API | 遵守当前**单活跃 TLS 网络调度限制**；未经实机内存与网络稳定性验证，**不新增常驻 SSE 或 MQTTS 连接** |
| **Karma Hub 初始自适应周期** | 运行中计时器页面：**3–5s**；习惯页面：**10–30s**；素问阅读页面：**60–180s**；待机：**120–300s** | 恢复联网、进入页面、用户主动操作时**立即同步** |

---

## 7. 服务端工程保护与部署要求（`SYNC-SEC-001`）

1. **账号隔离**：`Sync Bus` 严格按 `userId` 分桶，主账号、子账号、其他账号绝不跨桶广播。
2. **连接与缓冲上限**：
   - 单账号 SSE 连接上限：**10 条**（超出时按 FIFO 优雅关闭最老连接）；
   - 全局 SSE 连接上限：**可配置**（`KARMA_SSE_MAX_CONNECTIONS`，Staging 初期建议 **100–200**，后续根据 500/1000 连接压测结果调整；超出返回 `503` + `Retry-After`；**不将配置上限视为已验证容量**）；
   - 25 秒心跳保活；慢客户端保护：写入前检查 `reply.raw.writableLength`，超过 **64 KiB** 或持续背压超时则主动断开并清理资源。
3. **生命周期与认证失效**：
   - 监听 `request.raw` `close` / `error` / `aborted` 立即释放订阅与心跳定时器；
   - Fastify `onClose` 钩子主动关闭所有活跃 SSE 连接，确保服务重启与 Staging 热更新不阻塞；
   - Device Token 吊销（`revokeBinding`）、用户登出（`logout`）或会话/Token 到期（心跳周期检查）时，服务端主动关闭对应 SSE 连接。
4. **Nginx 反代配置（未来云端上线用）**：
   ```nginx
   location = /api/sync/events {
       proxy_pass http://karma_loop_backend;
       proxy_http_version 1.1;
       proxy_set_header Connection "";
       proxy_buffering off;
       proxy_cache off;
       proxy_read_timeout 3600s;
       add_header X-Accel-Buffering no;
   }
   ```

---

## 8. 分阶段实施路线与性能验收

### 8.1 分阶段计划

- **Stage 1A（计时器状态机与一致性地基）**：
  - 统一 `validateTimerTransitions` 与 `normalizePauseIntervals`，覆盖 Actions API、`PATCH /api/data/diff`、`PUT /api/data`；
  - 新增 `timer_tombstones` 表（30 天保留）与管理员恢复隔离；
  - Actions 计时器 `409` 返回 `reason`、`revision`、`currentTimer`；
  - 完善单测与集成测试。
- **Stage 1B（Sync Bus + SSE Adapter + Cursor）**：
  - 新增 `server/sync-bus.mjs`、`server/sync-sse.mjs`、`server/sync-cursor.mjs`、`server/routes/sync.mjs`；
  - 全部 `updateData` 写入路径在事务提交后发布 `{ revision, changedDomains }`；
  - 实现单账号/全局上限、慢客户端断开、Token 吊销断开、`onClose` 优雅退出。
- **Stage 1C（Web/App 接入）**：
  - `src/lib/accountSync.ts` 接入 SSE 订阅、Single Flight、300ms 防抖/1500ms 最大等待、竞态保护、指数退避重连、`visibilitychange` 恢复；
  - `src/lib/mergeAccountData.ts` 补齐计时器终态优先与暂停区间合并规则。
- **Stage 1D（Karma Hub 联调）**：
  - Karma Hub 接入 `GET /api/sync/cursor` 自适应轮询，验证单活跃 TLS 调度器及跨设备计时收敛。
- **Stage 2（长期收敛）**：
  - 逐步将 Web/App 在线计时写操作迁移至 Actions API，消除旧路径规则重复。

### 8.2 Staging 性能验收（独立压测工具）

在 Staging 新增独立压测脚本 `scripts/sync-load-test.mjs`：

- **并发梯度**：模拟 **10 / 50 / 100 / 500** 个在线客户端（混合 SSE 与 Cursor 轮询）。
- **采集指标**：服务端 CPU、RSS、Heap、Event Loop Delay、文件描述符（FD）、SQLite 写入耗时、API P95/P99、通知发送次数、差量查询次数。
- **专项场景**：慢客户端背压断连、重连风暴（带/不带抖动对比）、连续打卡防抖合并效果、跨端结束计时收敛、服务端热更新/重启后自动恢复。
- **延迟口径**：严格区分 **服务端通知发送延迟** 与 **客户端最终收敛延迟**，所有性能结论以 Staging 实测数据为准，不预写未经验证的延迟保证。
