# Karma Loop 长期部署架构 Spec（简化修订版）

- **状态**：待用户确认（设计产物，尚未修改业务代码或现网服务）
- **取代/收敛说明**：收敛前期 [remote-ops-stage2b.spec.md](file:///e:/0Project/item/karma-loop-v3/design/deploy/remote-ops-stage2b.spec.md) 的架构范围——当前阶段**不强制引入** Portainer、Tailscale、WireGuard 或多服务器基础设施平台（原有 `deploy/portainer/` 降级为 V2 可选参考）。
- **已复用前提**：
  - 第一阶段部署审计：[deployment-audit.md](file:///e:/0Project/item/karma-loop-v3/design/deploy/deployment-audit.md)
  - 第二阶段容器化产物：[Dockerfile](file:///e:/0Project/item/karma-loop-v3/Dockerfile)、[compose.yaml](file:///e:/0Project/item/karma-loop-v3/compose.yaml)、[.env.example](file:///e:/0Project/item/karma-loop-v3/.env.example)、[DEPLOYMENT.md](file:///e:/0Project/item/karma-loop-v3/deploy/DEPLOYMENT.md)
  - 备份 API 能力审计：[backup-api-audit.md](file:///e:/0Project/item/karma-loop-v3/design/deploy/backup-api-audit.md)（已完成）

---

## 一、总体架构与不变量

```mermaid
flowchart LR
  subgraph Cloud["云服务器（独立生产节点）"]
    RP["HTTPS 反向代理 (Caddy / Nginx)"]
    Prod["karma-loop 容器 (Node 24 + Fastify)"]
    ProdDB[("本地磁盘 SQLite + 增量备份卷")]
    RP --> Prod
    Prod --> ProdDB
  end

  subgraph NAS["UGREEN NAS（UGOS Docker 图形化管理）"]
    Live["karma-loop（现网，暂不动）"]
    Staging["karma-loop-staging（新版本测试）"]
    Manager["karma-loop-manager（V1 运维与定时备份）"]
    Restore["karma-loop-restore（按需恢复演练）"]
    Archive[("NAS 备份归档卷 + 执行日志")]
    Manager --> Archive
    Archive -. "解压快照副本" .-> Restore
  end

  Users["Web / Android 正式版 (稳定 HTTPS 域名)"] --> RP
  Manager -- "HTTPS + 最小权限 Backup Token" --> RP
```

### 核心不变量（SDEPLOY-001）

1. **生产独立可用**：云服务器独立运行业务与本地磁盘 SQLite；NAS 关机、重启或断网对云端正式业务零影响。
2. **零公网 Docker API & 零任意命令执行**：公网绝不开放 Docker API，不向 Karma Loop 业务容器或 `karma-loop-manager` 授予 Docker Socket / 管理权限，不为远程升级自建任意远程命令执行接口。
3. **零 SSH 日常备份**：NAS 通过 HTTPS 调用云端 Backup API 拉取一致性快照，禁止直接拷贝或双向同步运行中的 SQLite 文件。
4. **现网与生产数据零破坏**：本阶段不修改 NAS 现网 `karma-loop` 目录及容器，不迁移或覆盖真实生产数据库，不改动现有业务数据结构与计算规则。

---

## 二、NAS 侧 4 个独立 Docker 项目规划（SDEPLOY-002）

所有项目均提供标准 `compose.yaml` 与 `.env.example`，可直接在 **UGOS Docker -> 项目（Compose）** 图形界面导入、启停、查看日志与重建，目录、数据卷、端口完全隔离：

| 项目名 | 运行方式 | 推荐宿主机目录 | 默认局域网端口 | 用途与边界 |
| :--- | :--- | :--- | :---: | :--- |
| `karma-loop` | 长期运行（**暂不动**） | 现有 `X:\docker\karma-loop` | 现有 `6173` | 现网服务，保持原状不触碰 |
| `karma-loop-staging` | 按需 / 长期测试 | `/volume1/docker/karma-loop-staging` | `4273` | 验证标准镜像构建、新版本功能与容器重建数据留存 |
| `karma-loop-manager` | 长期运行（V1） | `/volume1/docker/karma-loop-manager` | `4280` | 轻量应用运维与 HTTPS 定时备份/校验/归档（**不挂 `docker.sock`**） |
| `karma-loop-restore` | 按需启动 | `/volume1/docker/karma-loop-restore` | `4373` | 挂载从备份归档解压出的独立 `.sqlite` 副本进行恢复演练，绝不接触生产库 |

> 说明：`karma-loop-staging` 与 `karma-loop-restore` 直接复用同一份正式构建的 `karma-loop:<version>` 应用镜像，仅通过各自独立 `.env` 与独立数据卷隔离。

---

## 三、云服务器正式部署方案（SDEPLOY-003）

- **直接复用既有容器产物**：使用仓库根目录的 `Dockerfile`、`compose.yaml`、`.env.example` 及 `deploy/Caddyfile.example` / `deploy/nginx.conf.example`。
- **云端管理方式不锁定特定平台**：
  - 支持直接沿用云主机现有管理方式（如 1Panel / 宝塔 / 原生 Docker Compose / 云厂商控制台等）；
  - 首次部署手动完成，确保本地 SSD 挂载 `/srv/karma-loop/data` 与 `/srv/karma-loop/backups`（两目录互不嵌套）、`.env` 权限 `600`、`KARMA_SECURE_COOKIE=1`；
  - 对外仅开放 `80/tcp` 与 `443/tcp`，容器仅绑定 `127.0.0.1:4173`。
- **镜像分发**：支持以下任一方式（按你最省心的方式选定）：
  - 方式 A：私有/公有 Docker Registry（如 GHCR / 阿里云个人版 ACR）推送带版本标签镜像，云服务器 `docker compose pull && up -d`；
  - 方式 B：NAS 或本地构建后 `docker save | gzip` 离线传输镜像包到云服务器 `docker load`。

---

## 四、服务端备份 API 最小扩展（SDEPLOY-004，复用已有审计）

依据已完成的 [backup-api-audit.md](file:///e:/0Project/item/karma-loop-v3/design/deploy/backup-api-audit.md)，**不重写任何数据库备份核心**，仅在现有 `server/backup-service.mjs` 与 `server/routes/backups.mjs` 上做 3 处最小补充：

1. **最小权限自动备份凭据 `KARMA_BACKUP_API_TOKEN`**：
   - 可选环境变量（启用时 >= 32 字符，使用 `crypto.timingSafeEqual` 比对 `Authorization: Bearer <token>`）。
   - **仅授权**：`GET /api/backups`、`POST /api/backups`、`GET /api/backups/:id/download`。
   - **显式拒绝（401/403）**：`POST /api/backups/:id/restore`、`DELETE /api/backups/:id`、`POST /api/backups/prune` 以及所有普通账号数据接口。
2. **元数据补齐校验摘要**：
   - `publicVersionEntry` 追加已落盘的只读字段 `sha256` 与 `stateDigest`（对现有设置页前端 100% 向后兼容）。
3. **新增只读下载接口 `GET /api/backups/:id/download`**：
   - 全量版本直接流式返回 `versions/<id>.base.sqlite.gz`；增量版本在 `runExclusive` 队列内复用 `materializeState` + `writeStateToSqliteGz` 临时物化为独立 `.sqlite.gz` 后流式返回并清理临时文件。
   - 响应头包含 `Content-Type: application/gzip`、`Cache-Control: no-store`、`X-Backup-Id`、`X-Backup-Sha256`、`X-Backup-State-Digest`。

---

## 五、NAS 运维容器 V1 最小规格（`karma-loop-manager`，SDEPLOY-005）

定位：**轻量、单容器、零外部数据库、纯 Node 24（复用标准库 `node:sqlite` / `node:crypto` / `node:zlib` / `fetch` + Fastify）**，直接在 UGOS Docker 中以一个独立 Compose 项目启动，通过局域网 Web UI（`http://<NAS-IP>:4280`）管理。

### V1 功能清单（严格最小充分）

| 模块 | 能力定义 | 实现约束 |
| :--- | :--- | :--- |
| **1. 生产目标与凭据管理** | 在 Web UI 配置生产服务 HTTPS 地址（如 `https://karma.example.com`）及独立的 `KARMA_BACKUP_API_TOKEN`（也支持从 `.env` 预置） | 凭据使用服务端加密密钥（`MANAGER_SECRET`）加密保存于本地 `/app/config/settings.json`（权限 `600`），前端与日志永不回显明文；配置页本身由简单管理员口令/登录会话保护（仅局域网访问） |
| **2. 健康与版本监控** | 定时与手动请求 `GET <target>/api/health` | 展示在线状态、延迟、服务端 `version` 与 `imageVersion` |
| **3. 立即备份与定时备份** | 点击“立即备份”或按配置周期（默认每小时）自动执行 | 调用 `POST /api/backups` (`{ mode: 'full', force: false }`)；若 `stateDigest` 与最近已归档版本一致则跳过重复下载并记录 `skipped` |
| **4. HTTPS 下载与双重校验** | 调用 `GET /api/backups/:id/download` 下载 `.sqlite.gz` 至临时目录 | 校验 **1）SHA-256** 与 `X-Backup-Sha256` 一致；**2）解压至临时 `.sqlite` 执行 `PRAGMA integrity_check` = `ok` 且校验核心表（`users`、`account_data`）可读**；任一失败则丢弃临时文件并标红告警 |
| **5. 原子归档与历史保留** | 校验通过后写入 `.tmp` 再 `rename` 原子落盘至 `/app/archives/` | 按 `hourly / daily / weekly / monthly` 策略保留（默认 `24 / 14 / 8 / 12`，可配置），保留对应 `.meta.json` 记录 `backupId`、`sha256`、`stateDigest`、`imageVersion`、归档时间 |
| **6. 执行日志与失败提示** | 记录每次执行时间、耗时、结果（`archived` / `skipped` / `failed`）与失败原因 | 持久化最近 N 条运行记录至 `/app/config/runs.json`（原子写），Web UI 顶部高亮展示最近失败告警 |
| **7. 恢复演练辅助（只读导出）** | 在 Web UI 查看归档列表，并支持“准备恢复演练副本”或一键说明 | 将选定归档解压校验后复制到独立的演练数据目录（由 `karma-loop-restore` 挂载），**不直接覆盖任何生产或 staging 库** |

> **刻意不包含（留到 V2）**：不连接 Docker Socket、不执行远程容器重启/升级/回滚、不管理多台服务器、不内置用户体系。

---

## 六、V2 演进边界（当前仅留口，不设计不实现）

V1 稳定运行并完成一次真实恢复演练后，再评估：
- 正式镜像版本台账（版本、digest、Git commit、部署时间）
- 远程升级、升级前强制备份、升级后健康检查与兼容回滚（优先评估结合成熟工具如 Portainer / 云面板 API / Watchtower-手动触发，不造轮子）
- 多服务器及多项目（Karma Art Studio、InkTree Reader）接入

---

## 七、分步执行顺序（严格 1 → 8）

| 阶段 | 步骤 | 交付物与验证点 |
| :---: | :--- | :--- |
| **A（容器实测）** | 1. 实际 Docker 镜像构建<br>2. NAS 独立部署 `karma-loop-staging`<br>3. 验证容器重建与数据库持久化<br>4. 确定云服务器正式部署方案 | 本地/NAS 实构 `karma-loop:<ver>`；提供 `deploy/nas-staging/compose.yaml`；实测写入数据 -> `force-recreate` -> 数据完整保留；确认云端部署方式 |
| **B（备份闭环）** | 5. 现有备份 API 审计（**已完成**）<br>6. 服务端 3 处最小 Backup API 扩展 + `karma-loop-manager` V1<br>7. API 备份及 `karma-loop-restore` 恢复演练 | 服务端新增单测覆盖最小权限令牌与下载校验；NAS 实跑 `karma-loop-manager` 拉取 staging/云端备份 -> 双重校验 -> 归档 -> 用 `karma-loop-restore` 启动验数 |
| **C（后续 V2）** | 8. 远程升级、回滚与多节点评估 | V1 验收后再立项 |
