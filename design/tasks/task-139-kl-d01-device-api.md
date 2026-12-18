# 任务交接单: task-139 Karma Hub 设备接入实施 (`KL-D01`)

- **状态**：已确认，可实现（已合并人工确认结果：48/64/96 PNG、IANA 时区、request_hash 幂等冲突拒绝、ETag 与可选分页、定时写入留 KL-D02）
- **关联文档**：
  - [karma-hub-integration-audit.md](file:///e:/0Project/item/karma-loop-v3/design/integrations/karma-hub-integration-audit.md)
  - [device-api.spec.md](file:///e:/0Project/item/karma-loop-v3/design/integrations/device-api.spec.md)
  - [device-security.spec.md](file:///e:/0Project/item/karma-loop-v3/design/integrations/device-security.spec.md)
  - [device-api.openapi.yaml](file:///e:/0Project/item/karma-loop-v3/design/integrations/device-api.openapi.yaml)
  - [device-api-fixtures.json](file:///e:/0Project/item/karma-loop-v3/design/integrations/device-api-fixtures.json)
- **规则编号**：`DEV-DOM-001`、设备认证与最小权限、6 个核心 Device API + 绑定管理、事务幂等与 LVGL 素材生成

## 允许修改范围（契约确认后方可开始编码）

1. **共享领域纯函数**：
   - 新增 `shared/habit-domain.mjs`
   - 新增 `server/habit-domain-parity.test.mjs`（验证与 `src/lib/habitProgress.ts`、`src/lib/habitStreak.ts` 一致性）
2. **数据库与安全鉴权**：
   - 修改 `server/db.mjs`（新增 `device_pair_codes`、`device_tokens`、`device_mutations` 表与原子事务辅助函数）
   - 修改 `server/auth-service.mjs`（`sessionUser` 显式拒绝 `kl_dev_` 前缀，隔离普通会话与设备凭证）
3. **设备服务与路由**：
   - 新增 `server/device-service.mjs`、`server/routes/device.mjs`
   - 修改 `server/index.mjs`（注册 `registerDeviceRoutes`）
   - 新增 `server/device.test.mjs`（覆盖全部验收场景）
4. **轻量设置页设备绑定入口（可选最小 UI）**：
   - 在设置页账号/设备区增加「生成 6 位配对码 / 查看已绑定设备 / 一键吊销」极简卡片（不改动主导航与其他业务页面）
5. **LVGL 轻量素材脚本**：
   - 新增 `scripts/build-device-icons.mjs`（复用 `c2-minimal-doodle`、`c2-soft-pencil` 生成 `device-png-64/` 与 `device-manifest.json`，保持 `iconId` 不变）

## 验收标准（`AC-D01-01` ~ `AC-D01-09`）

- **AC-D01-01（领域一致性）**：`shared/habit-domain.mjs` 在普通打卡、多次计数、日/周/月周期进度、连胜加分与上限、`targetHistory`、`undoCheckIn`（含联动计时器与 `groupId`）上的输出与原前端实现 100% 一致，且东八区 00:00–08:00 跨日边界在 UTC 服务端下计算准确。
- **AC-D01-02（配对与吊销）**：登录用户生成 6 位配对码（5 分钟有效）-> 设备调用 `/api/device/pair/claim` 一次性换取 `kl_dev_*` 凭证 -> 重复认领同配对码被拒（400/404）-> 用户吊销该设备后后续调用立即返回 `40100`。
- **AC-D01-03（最小权限隔离）**：持 `kl_dev_*` 凭证调用 `/api/data`、`/api/data/diff`、`/api/subaccounts`、`/api/backups`、`/api/shop/actions`、`/api/program-releases`、`/api/device/pair/code` 全部返回 `401 / 403`；主账号设备不可读取或修改子账号数据。
- **AC-D01-04（今日接口完整性）**：`GET /api/device/today?tzOffsetMinutes=480` 准确返回 `dateKey`、`revision`、`karma`、`activePlanId`、`habits[]`（含 `iconId`、`habitType`、`todayCount`、`periodProgress`、`periodTarget`、`canCheckIn`、`streak`、`activeTimer`）与 `activeTimers[]`。
- **AC-D01-05（幂等打卡与权威积分）**：`POST /api/device/checkins` 忽略客户端伪造积分字段，由服务端计算权威分；同 `clientMutationId` 重放返回 `200` + `idempotentReplay: true`，`revision` 与 `karma.total` 不重复增加；`allowMultipleCheckInsPerDay=false` 同日二次新请求返回 `40900`。
- **AC-D01-06（撤销打卡）**：`DELETE /api/device/checkins/:id` 正确扣减积分、清理关联计时器与单成员 `groupId`，重复同 `clientMutationId` 撤销幂等返回 `200`。
- **AC-D01-07（断网批量补传）**：`POST /api/device/sync/batch` 按序处理混合合法/重复/超期（>14 天）/冲突操作，合法项原子入账并写入 `account_data_revisions`，非法项标记 `rejected` 不阻断其余项。
- **AC-D01-08（Web/App 同步互通）**：设备打卡后，普通用户端调用 `GET /api/data/diff?sinceRevision=<旧版本>` 可直接拿到增量 `diff` 补丁，无需全量同步且不触发 409。
- **AC-D01-09（安全与素材）**：配对认领与设备接口触发限流返回 `42900`；服务端日志不含 `kl_dev_*` 与 `pairCode` 明文；`scripts/build-device-icons.mjs` 成功生成 `64×64` PNG 与 `device-manifest.json`，`iconId` 与原清单 100% 一致。

## 待确认问题（请同步给 Karma Hub 团队审阅）

1. **图标尺寸与格式**：`64×64` 透明 PNG（配 `device-manifest.json`）是否满足 Karma Hub 当前屏幕与 LVGL 方案，还是需要额外同步输出 `48×48` 或 `96×96`？
2. **离线事件有效期**：当前规格定为 **`14 天`**（`now - 14d .. now + 5m`），幂等记录保留 **`30 天`**，是否符合 ESP32-S3 预期断网场景？
3. **本阶段计时接口范围**：KL-D01 已在 `GET /api/device/today` 中透出当前运行中的 `activeTimer` 状态；计时写接口（`/api/device/timers/start|finish|cancel`）与统计接口（`/api/device/stats`）按你的优先级放在下一阶段 `KL-D02`，还是希望现在一并纳入契约？
