# Karma Loop 外部设备安全与认证规格 (`KL-D01`)

关联主规格：[device-api.spec.md](file:///e:/0Project/item/karma-loop-v3/design/integrations/device-api.spec.md)

---

## 1. 威胁模型与核心红线

ESP32-S3 实体设备长期放置在桌面/客厅等物理可接触环境，可能面临设备丢失、转手、局域网嗅探或固件串口导出风险。因此确立以下**不可逾越的安全红线**：

1. **禁止存储账号密码**：设备端绝不保存用户邮箱或密码，也不调用 `/api/login`。
2. **禁止复用用户主会话**：不复用 7 天有效期的全权 `sessions` 表，必须使用独立的 `device_tokens` 表。
3. **严格最小权限隔离**：Device Token 仅允许访问以下白名单端点：
   - `/api/device/*` 业务端点（受 `device:read` / `device:checkin` / `device:timer` 约束，不含配对与绑定管理端点）
   - `/api/actions/*` 统一动作语义层端点（按白名单严格映射 `device:read → actions:read`、`device:checkin → actions:habit:write`、`device:timer → actions:timer:write`，绝不授予超出设备原 Scope 的权限）

   **绝对禁止**访问：
   - `/api/data`、`/api/data/bootstrap`、`/api/data/page`、`/api/data/diff`、`/api/data/import`
   - `/api/subaccounts*`、`/api/session`、`/api/password-reset*`
   - `/api/backups*`
   - `/api/shop/*`
   - `/api/app-releases*`、`/api/program-releases*`
   - `/api/device/pair/code`、`/api/device/bindings*`（防设备自我提权签发新设备或解除他人绑定）
4. **严格账号隔离**：所有设备查询与写入强制绑定 `device_token.user_id`，即使主账号绑定了子账号，主账号设备也绝不可读写子账号数据。

---

## 2. 数据库表结构设计（`server/db.mjs` 新增 3 张表）

> 注：因修改 `server/db.mjs` 表结构（`dbSchemaHash` 变化），KL-D01 服务端上线必须执行备份 + 新版容器镜像升级，禁止使用热切换补丁绕过。

```sql
CREATE TABLE IF NOT EXISTS device_pair_codes (
  code_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_name TEXT NOT NULL,
  scopes_json TEXT NOT NULL,
  tz_offset_minutes INTEGER NOT NULL DEFAULT 480,
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS device_pair_codes_user_exp
  ON device_pair_codes(user_id, expires_at);

CREATE TABLE IF NOT EXISTS device_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  scopes_json TEXT NOT NULL,
  tz_offset_minutes INTEGER NOT NULL DEFAULT 480,
  hardware_id TEXT,
  firmware_version TEXT,
  last_used_at TEXT,
  expires_at INTEGER,
  revoked_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS device_tokens_user_id
  ON device_tokens(user_id);

CREATE TABLE IF NOT EXISTS device_mutations (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL REFERENCES device_tokens(id) ON DELETE CASCADE,
  client_mutation_id TEXT NOT NULL,
  mutation_type TEXT NOT NULL,
  result_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, client_mutation_id)
);
CREATE INDEX IF NOT EXISTS device_mutations_expires
  ON device_mutations(expires_at);
```

---

## 3. 凭证格式、生命周期与校验规则

| 项目 | 规格 |
| --- | --- |
| **一次性配对码** | 6 位大写字母数字（字符集 `23456789ABCDEFGHJKLMNPQRSTUVWXYZ`，去除 `0/O/1/I`），`HMAC-SHA256(codeSecret, code)` 存储；有效期 **300 秒**；认领时通过 `UPDATE ... WHERE code_hash = ? AND consumed_at IS NULL AND expires_at > ?` 原子一次性消费。 |
| **Device Token 格式** | 前缀 `kl_dev_` + 32 字节 CSPRNG 随机串（64 位小写 hex，总长 71 字符，熵 256 bit）。 |
| **服务端存储** | 仅存 `SHA-256(rawToken)`，永不存明文；比对时查唯一索引并用恒定时间校验。 |
| **有效期与续期** | 默认有效期 **365 天**（可配置，支持用户随时手动吊销）；用户重置密码或账号被禁用（`users.enabled = 0`）时，关联设备自动鉴权失败（`40100`）。 |
| **权限 Scope 白名单** | `device:read`、`device:checkin`、`device:timer`。后续新增能力必须显式声明新 Scope，默认拒绝未知 Scope。 |
| **账号指纹 (`accountFingerprint`)** | 持久化在 `users.account_fingerprint` 列的稳定、随机、无 PII 账户标识（格式 `acc_<16位hex>`，账号创建时生成一次；旧库升级时自动补齐并加唯一索引），**完全不依赖 `MAIL_CODE_SECRET` 或任何环境变量密钥**。`POST /api/device/pair/claim` 返回该指纹供设备在 `401` 重新配对后判断是否仍属原账号：一致才允许继续重放 14 天内离线队列，不一致必须清空/隔离旧队列。 |
| **鉴权与会话隔离** | 在 `server/auth-service.mjs` 中，`sessionUser(request)` 遇到 `kl_dev_` 前缀 Token 时直接返回 `null`（确保设备凭证**天然无法通过任何普通用户接口鉴权**）；设备接口与动作层统一复用 `requireDevice(request, requiredScope)`。 |
| **幂等表隔离约束** | `device_mutations`（KL-D01）与 `action_executions`（KL-A01）为独立幂等表。同一设备离线队列必须统一走单一写入路径（Karma Hub 统一走 Actions API），**严禁混用 `/api/device/sync/batch` 与 `/api/actions/execute`**。 |

---

## 4. 限流策略（防爆破与防死循环刷库）

| 端点类别 | 限流维度 | 阈值 | 超限响应 |
| --- | --- | --- | --- |
| `POST /api/device/pair/code` | `userId` | 10 分钟内最多 10 次 | `429 / 42900` |
| `POST /api/device/pair/claim` | `clientIp` | 1 分钟内最多 5 次失败；10 分钟内累计 10 次失败锁定 15 分钟 | `429 / 42900` |
| `GET /api/device/*` | `deviceId` | 每分钟最多 60 次（平均 1 次/秒，远高于正常 30–60 秒轮询） | `429 / 42900` |
| `POST/DELETE /api/device/*` | `deviceId` | 每分钟最多 30 次写请求（批量同步单次最多 50 条） | `429 / 42900`（附 `Retry-After` 头与 `data.retryAfter` 秒数） |

---

## 5. 日志脱敏与传输安全

1. **服务端日志脱敏**（沿用 [server/rotating-log.mjs](file:///e:/0Project/item/karma-loop-v3/server/rotating-log.mjs)）：
   - 严禁记录 `Authorization` 请求头、`kl_dev_*` Token 明文、`pairCode` 明文。
   - API 请求日志仅记录 `deviceId`（UUID）、`method`、`path`、`status`、`code`、`durationMs`。
2. **传输层安全**：
   - 生产环境强制 HTTPS（`https://karma.kindring.cn`），ESP32-S3 端必须启用证书校验（`esp_crt_bundle_attach`），禁止在正式固件中关闭 TLS 校验。
3. **固件端存储建议**：
   - Device Token 写入 ESP32-S3 NVS 分区（生产固件建议开启 Flash Encryption）；配对完成后立即清空内存中的配对码与串口调试输出。
