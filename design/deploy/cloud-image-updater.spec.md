# Deploy Spec: 云端宿主机独立 Docker 镜像托管更新服务（Cloud Image Updater · 方案 B）

> **阶段状态**：待确认（确认后进入编码与云端部署）  
> **安全铁律**：严禁向 `karma-loop` 业务容器或 `karma-loop-manager` 挂载 `/var/run/docker.sock`；严禁在仓库或日志写入任何密码、SSH 凭据或 Token。

---

## 1. 背景与宿主机实测基线

经只读审计云服务器（`karma.kindring.cn`，Ubuntu Linux）：
- **宿主机运行时**：已安装 Node.js `v20.18.0`，反代为 `/usr/sbin/nginx`，编排目录 `/srv/karma-loop/`（含 `compose.yaml`、`.env`、`data/`、`backups/`）。
- **磁盘现状**：系统盘 `/dev/vda2` 总容量 **50 GB**（已用 13 GB / 可用 35 GB，28%）；当前 Docker 已有 7 个镜像占用 `476.5 MB`（其中 `282.1 MB / 59%` 可回收）。若不建立镜像保留与自动清理机制，持续发版会导致磁盘膨胀。

---

## 2. 规则编号总览

| 规则编号 | 类别 | 核心约束 |
| --- | --- | --- |
| `UPD-SEC-001` | 隔离边界 | Updater 作为独立 `systemd` 服务（`karma-loop-updater.service`）运行于云端宿主机，仅监听 `127.0.0.1:4290`，不暴露公网端口；业务容器与 NAS Manager 均不挂载 `docker.sock` |
| `UPD-SEC-002` | 鉴权与反代 | 经现有 Nginx HTTPS 仅转发 `/_updater/` 至 `127.0.0.1:4290/`；所有写/读接口强制校验独立 `KARMA_UPDATER_TOKEN`（`>= 48` 字符，恒定时间比对，与备份/发版凭据彻底隔离），并启用失败限流 |
| `UPD-SEC-003` | 输入白名单 | 版本号严格匹配 `/^v[0-9A-Za-z._-]{1,40}$/`；仅允许操作仓库名为 `karma-loop` 的镜像与 `karma-loop` 服务，禁止拼接任意 Shell 命令（统一 `execFile` 参数数组） |
| `UPD-DEPLOY-001` | 升级前保护 | 每次镜像部署或切换前必须持有单飞锁（并发返回 409）、校验剩余磁盘 `>= 3 GB`，并先执行 `docker exec karma-loop node server/backup.mjs create --full --note "pre-upgrade-<version>"`；备份失败则中止升级 |
| `UPD-DEPLOY-002` | 流式导入与即时清理 | 流式接收 `.tar.gz`（上限 `160 MB`）至临时目录，校验 `X-Image-Sha256` 一致后 `gunzip` 管道导入 `docker load`，核验 `karma-loop:<version>` 存在后**立即删除临时 `.tar.gz`** |
| `UPD-DEPLOY-003` | 原子切换与失败自动回滚 | 备份 `.env` 后原子改写 `KARMA_IMAGE_VERSION=<version>` 并执行 `docker compose up -d karma-loop`，轮询 `http://127.0.0.1:4173/api/health`（最长 35s）确认 `status=ok` 且 `imageVersion=<version>`；失败则自动恢复旧 `.env` 版本并重建回滚 |
| `UPD-DISK-001` | 镜像保留策略 | 默认保留最近 `3` 个 `karma-loop:*` 镜像（可配置 `UPDATER_KEEP_IMAGES`，最小为 `2`）；强制保护「当前运行版本」与「上一回滚版本」，永不删除正在运行或非 `karma-loop` 镜像 |
| `UPD-DISK-002` | 自动与手动清理 | 每次升级/切换成功后自动执行一次安全清理（删除超额旧 `karma-loop:*` 镜像 + `docker image prune -f` 清理悬空层，严禁执行 `docker volume prune`）；同时提供手动清理接口 `/_updater/prune` |
| `UPD-MGR-001` | NAS Manager 集成 | NAS Manager 以只读方式挂载 `X:\docker\karma-loop-images`（`/app/images:ro`），支持在网页端一键上传镜像到云端、一键切换云端已加载镜像、查看云端磁盘与镜像占用并一键清理旧镜像 |

---

## 3. 云端 Updater HTTP API 契约（Nginx `/_updater/*` -> `127.0.0.1:4290/*`）

| 方法与路径 | 说明 |
| --- | --- |
| `GET /status` | 返回当前运行容器版本、上一回滚版本、已加载 `karma-loop:*` 镜像列表（标签、ID、大小、创建时间、保护状态）、宿主机磁盘可用空间与 Docker 空间占用（`docker system df`）、当前是否正在部署 |
| `POST /deploy` | 流式上传 `karma-loop-<version>-linux-amd64.tar.gz`（请求头 `X-Image-Version`、`X-Image-Sha256`）；执行「磁盘检查 → 升级前全量备份 → SHA-256 校验 → `docker load` → 删除临时包 → 改 `.env` + `docker compose up -d` → 健康检查（失败自动回滚）→ 自动清理旧镜像」 |
| `POST /switch` | Body `{ "version": "v0.1.18-kl-s01" }`；对云端已存在的 `karma-loop:<version>` 镜像执行「升级前全量备份 → 改 `.env` + `docker compose up -d` → 健康检查（失败自动回滚）」 |
| `POST /prune` | Body `{ "keepCount": 3 }`；按 `UPD-DISK-001` 清理未受保护的旧 `karma-loop:*` 镜像与悬空层，返回释放镜像列表与最新磁盘占用 |

---

## 4. 自动清理算法伪代码（`UPD-DISK-001`）

```js
function selectImagesToPrune({ images, activeVersion, previousVersion, keepCount = 3 }) {
  const safeKeep = Math.max(2, Number(keepCount) || 3)
  const protectedTags = new Set([activeVersion, previousVersion].filter(Boolean))
  // Only consider repository === 'karma-loop' with non-empty tag
  const sorted = images
    .filter((img) => img.repository === 'karma-loop' && img.tag && img.tag !== '<none>')
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))

  const kept = new Set(protectedTags)
  for (const img of sorted) {
    if (kept.size >= safeKeep) break
    kept.add(img.tag)
  }

  return sorted.filter((img) => !kept.has(img.tag))
}
```

---

## 5. 最小安全部署结构

```text
云服务器宿主机：
├── /opt/karma-loop-updater/
│   ├── server.mjs           # 纯 Node 20 零依赖守护服务（127.0.0.1:4290）
│   ├── updater-core.mjs     # 镜像导入、.env 原子切换、健康检查、回滚与磁盘清理核心
│   └── updater.env          # chmod 600，仅存 KARMA_UPDATER_TOKEN / KEEP_IMAGES
├── /etc/systemd/system/karma-loop-updater.service
└── /etc/nginx/sites-enabled/...  # 增加 location /_updater/ -> http://127.0.0.1:4290/

NAS 端（karma-loop-ops）：
├── compose.yaml             # karma-loop-manager 增加只读挂载 ../karma-loop-images:/app/images:ro
└── deploy/nas-manager/      # 新增「云端 Docker 镜像管理与磁盘清理」卡片 + 快速导航入口
```
