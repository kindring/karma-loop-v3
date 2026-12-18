# Karma Loop — 数据分页加载、本地缓存与类 Diff 增量同步 Spec

- **状态**：已确认，可实现
- **核心原则**：最小充分、不破坏现有 `account_data` 真相源与既有备份/商城防篡改不变量、向后兼容现有 `GET/PUT /api/data` 接口、零新增第三方依赖。

---

## 一、目标与核心规则

1. **简单分页拉取（SYNC-P01）**：
   - `GET /api/data/bootstrap?limit=50`：首屏仅下发小体量配置/基础对象（主题、习惯计划、独立习惯、标签、分类配置、心愿、愿景、花束、周报反思）+ **最近 `limit` 条（默认 50，上限 200）历史记录**（`transactions`、`eventRecords`、`checkIns`、`timedActivities`、`karmaEntries` 按时间倒序分页）+ 精确汇总 `summary`（含 `karmaBalance` 与各历史集合总条数）+ `paging` 分页状态 + `digests` 摘要。
   - `GET /api/data/page?collection=all|transactions|eventRecords|checkIns|timedActivities|karmaEntries&offset=50&limit=100`：按页拉取更早历史记录，返回 `{ revision, items / collections, offset, limit, total, hasMore, nextOffset }`。

2. **双端完整本地缓存（SYNC-P02）**：
   - 原生 Android App（`@capacitor/filesystem`）与网页端（`localStorage`）均持久化缓存已同步的完整数据，并额外记录 `revision`、`digest`（整库摘要）与 `pagingComplete`（是否已拉完所有历史页）。
   - 冷启动（无本地缓存）时先通过 `/api/data/bootstrap` 秒开界面，再在后台按页拉取剩余历史并按 `id` 去重合并落盘，全部拉完后标记 `pagingComplete = true`。
   - 热启动（命中本地缓存）时直接用本地缓存渲染，不再全量下载历史记录，仅发起极轻量的 `/api/data/diff` 对账。

3. **类 Diff 差异比对与增量同步（SYNC-P03）**：
   - 服务端新增轻量变更日志表 `account_data_revisions(user_id, revision, diff_json, digest, created_at)`，每次成功写入在同一事务内记录结构化 Diff（各数组集合的 `upserts` + `deletes` 以及标量/对象字段变更），每用户保留最近 200 个版本。
   - **集合摘要校验**：`computeDataDigests(data)` 计算 `overall` 整库摘要与各集合分片摘要，客户端与服务端通过摘要快速确定是否存在差异。
   - **增量拉取 `GET /api/data/diff?sinceRevision=<rev>&digest=<overall>`**：
     - 版本与摘要均一致 -> 返回 `status: "up-to-date"`（仅 ~200 B）；
     - 存在连续 revision diff 链路 -> 合并区间 diff 返回 `status: "diff"` + 紧凑 `patch`；
     - 跨度超出窗口或摘要不一致 -> 返回 `status: "full-sync-required"`，客户端自动兜底对账。
   - **增量提交 `PATCH /api/data/diff`**：
     - 客户端对比 `base` 与 `pending` 仅提交变动条目（`{ baseRevision, patch, clientDigest }`）；
     - 服务端在应用 `patch` 后同样执行 `normalizeData` 与 `shopFactsUnchanged` 商城防篡改校验，若 `baseRevision` 落后或 `clientDigest` 不匹配返回 `409` 触发增量合并；
     - 若目标服务端为老版本不支持 `PATCH /api/data/diff`（404），客户端自动降级为 `PUT /api/data`。

4. **点数与历史事件条目解耦（SYNC-P04）**：
   - 服务端在 `/api/data/bootstrap`、`/api/data/diff` 中下发权威 `summary.karmaBalance`（全量总点数）。
   - 前端 `usePrototypeStore` 通过 `baseKarmaTotal = serverSummary.karmaBalance - loadedKarmaSum` 将总点数与当前已加载的历史记录条数解耦：仅加载最近 1 页（默认 50 条）时，首页/商城/设置页显示的 Karma 总点数依然 100% 精确；继续翻页加载更早记录时动态重算 `baseKarmaTotal`，避免重复累加。
   - 网页端刷新时若本地缓存命中且版本一致，仅走 `GET /api/data/diff`（~200 B）；若需重新初始化则走分页 `GET /api/data/bootstrap?limit=50`，不再在刷新时全量下载 `/api/data`；更早历史按需在记录页翻页加载。

5. **数据冲突 Diff 选择器（SYNC-P05）**：
   - 当本地草稿与服务端数据发生冲突（`status === 'conflict'`）时，提供可视化 **Diff 冲突选择器（`ConflictDiffModal`）**，按模块逐条展示本地与服务端的具体差异（仅本地、仅服务端、双方修改）。
   - 支持用户自由选择 3 种解决策略：
     1. **保留服务端**：采用云端最新版本并舍弃冲突本地草稿；
     2. **保留本地端**：以本地数据为准，基于服务端最新 `revision` 覆盖提交；
     3. **自定义逐项选择生成新版本覆盖**：对每项差异单独选择“用本地”或“用服务端”，合并生成新版本后覆盖保存到服务端。

---

## 二、验收场景

- **AC-SYNC-01（分页与汇总准确）**：拥有超过 50 条历史记录时，`/api/data/bootstrap?limit=20` 仅返回 20 条记录但 `summary.karmaBalance` 与全量计算完全一致；连续请求 `/api/data/page` 可完整还原全部记录且无重复遗漏。
- **AC-SYNC-02（Diff 增量拉取与提交）**：新增/修改/删除单条消费记录后，`PATCH /api/data/diff` 仅传输该条 diff 并推进 `revision`；另一设备调用 `GET /api/data/diff?sinceRevision=prev` 仅收到该条变更，应用后本地 `digest` 与服务端完全一致。
- **AC-SYNC-03（摘要不一致与跨度兜底）**：若本地 `digest` 被篡改或 `sinceRevision` 跨度超出 200 版，`/api/data/diff` 返回 `full-sync-required` 触发安全兜底对账。
- **AC-SYNC-04（商城不变量与兼容性）**：尝试通过 `PATCH /api/data/diff` 篡改已兑换商城记录被 `409` 拒绝；现有 `GET/PUT /api/data` 与全部既有测试 100% 通过。
