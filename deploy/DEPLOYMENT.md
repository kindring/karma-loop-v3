# Karma Loop 生产容器部署指南（第二阶段）

本文档说明如何在任意支持 Docker 的 Linux 云服务器或本地 NAS 上，独立构建、运行、升级与迁移 Karma Loop 容器，不依赖特定云厂商，也无需重新打包 Android 客户端。

---

## 一、部署前约束检查

1. **本地磁盘存放 SQLite**：`KARMA_DATA_DIR`（SQLite 数据库及日志）和 `KARMA_BACKUP_HOST_DIR`（服务端一致性备份）必须位于运行主机的**本地可靠磁盘**（如 `/srv/karma-loop/data` 与 `/srv/karma-loop/backups`）。
   - **禁止**通过 NFS/SMB 网络文件系统挂载运行中的 SQLite。
   - **禁止**对正在运行的 SQLite 文件配置网盘/NAS 双向同步。
   - 备份目录**不可**位于数据目录内部（服务端启动时会自动校验并拒绝）。
2. **稳定域名 + HTTPS**：对外统一通过稳定 HTTPS 域名提供服务（Web 与 Android 正式版共用），`KARMA_SECURE_COOKIE=1`，不在 Android APK 中硬编码服务器 IP。
3. **密钥隔离**：所有生产密钥仅保存在宿主机 `.env`（权限 `600`），禁止写入 `compose.yaml` 或 Git 仓库。

---

## 二、新云服务器首次部署步骤

### 1. 准备宿主机目录与权限

```bash
sudo mkdir -p /srv/karma-loop/data /srv/karma-loop/backups
# 默认容器以 UID/GID 1000:1000（node 用户）运行；如使用其他宿主机用户，请同步调整 .env 中的 KARMA_UID / KARMA_GID
sudo chown -R 1000:1000 /srv/karma-loop/data /srv/karma-loop/backups
```

### 2. 准备配置文件 `.env`

在部署目录（含 `compose.yaml`）中基于 `.env.example` 创建 `.env`：

```bash
cp .env.example .env
chmod 600 .env
```

按实际环境修改 `.env` 中的关键项：

- `KARMA_IMAGE_VERSION`：锁定本次发布版本号（如 `v1.0.0` 或 `20261208.1`）
- `KARMA_DATA_DIR=/srv/karma-loop/data`
- `KARMA_BACKUP_HOST_DIR=/srv/karma-loop/backups`
- `KARMA_SECURE_COOKIE=1`
- `MAIL_PROVIDER` 与腾讯云 SES 凭据，`MAIL_CODE_SECRET` 使用 `openssl rand -hex 32` 生成（>= 32 字符）

### 3. 构建并标记带版本号的镜像

在项目代码目录执行（将 `VERSION` 替换为本次 Git Tag 或发布号）：

```bash
VERSION=v1.0.0
VCS_REF=$(git rev-parse --short HEAD)

docker build \
  --build-arg KARMA_IMAGE_VERSION="${VERSION}" \
  --build-arg VCS_REF="${VCS_REF}" \
  -t "karma-loop:${VERSION}" \
  .
```

> **无公网仓库 / 离线迁移镜像**：可在构建机或 NAS 上导出并归档镜像包，再在目标云服务器加载：
> ```bash
> docker save "karma-loop:${VERSION}" | gzip > "karma-loop-${VERSION}.tar.gz"
> # 目标服务器：
> gunzip -c "karma-loop-${VERSION}.tar.gz" | docker load
> ```

### 4. 启动并验证健康状态

```bash
docker compose up -d
docker compose ps
```

确认容器状态为 `Up (healthy)`，并验证本机健康检查接口：

```bash
curl -fsS http://127.0.0.1:4173/api/health
```

预期返回 HTTP 200 及包含当前 `imageVersion` 的 JSON：

```json
{"code":0,"msg":"ok","data":{"status":"ok","version":"ses-20261127.3","imageVersion":"v1.0.0"}}
```

### 5. 配置 HTTPS 反向代理

参考以下两个模板之一（只需选一种），将 `karma.example.com` 替换为你的生产域名：

- **Caddy（推荐，自动续期 HTTPS）**：[`deploy/Caddyfile.example`](./Caddyfile.example)
- **Nginx**：[`deploy/nginx.conf.example`](./nginx.conf.example)

配置完成后，用浏览器访问 `https://<你的域名>/api/health` 并完成一次 Web 登录及 Android App 同步验证。

---

## 三、镜像版本管理与安全升级（重建零数据丢失）

### 版本命名约定

- 正式版本统一使用不可变标签：`karma-loop:v<major>.<minor>.<patch>`（或 `karma-loop:<YYYYMMDD.N>`），与 Git Tag 保持一致。
- 生产 `.env` 中显式固定 `KARMA_IMAGE_VERSION`，**禁止**生产长期依赖 `:latest`。
- 至少在宿主机或 NAS 保留最近 2–3 个已验证镜像版本，方便秒级回退。

### 标准升级与容器重建流程

1. **升级前触发一次一致性备份**（复用服务端内置在线备份）：
   ```bash
   docker exec karma-loop node server/backup.mjs create --trigger pre-upgrade
   docker exec karma-loop node server/backup.mjs verify
   ```
2. **加载或构建新版本镜像**（例如 `karma-loop:v1.0.1`）。
3. **更新 `.env` 中的 `KARMA_IMAGE_VERSION=v1.0.1`**。
4. **重建容器**（容器收到 `SIGTERM` 后会等待正在进行的备份/推送扫描完成并干净关闭 SQLite）：
   ```bash
   docker compose up -d --force-recreate
   ```
5. **验证新版本与历史数据完整性**：
   ```bash
   curl -fsS http://127.0.0.1:4173/api/health
   docker compose logs --tail=30 karma-loop
   ```
   确认 `imageVersion` 已切换为 `v1.0.1`、容器健康，并登录核对历史习惯、打卡、账单与 Karma 余额完整无缺。

### 快速回滚到上一镜像版本

若新版本上线验证异常（且无结构破坏），将 `.env` 中 `KARMA_IMAGE_VERSION` 改回上一版本并执行：

```bash
docker compose up -d --force-recreate
```

---

## 四、从旧 NAS 挂载方式平滑迁移注意事项

根据 [`design/deploy/deployment-audit.md`](../design/deploy/deployment-audit.md) 的审计结果，旧 NAS 配置存在运行时联网 `pnpm install`、Compose 内硬编码密钥与备份目录拼写差异（`kamra-loop`）。后续正式切换时请遵循：

1. 先停止旧容器（确保旧 SQLite 句柄释放），对现有 `karma-loop.sqlite` 留存一份离线只读副本。
2. 将密钥从旧 `docker-compose.yaml` 迁入独立 `.env`（`chmod 600`），并按实际 HTTPS 入口设置 `KARMA_SECURE_COOKIE=1`。
3. 在 `.env` 中将 `KARMA_DATA_DIR` 指向包含原 `karma-loop.sqlite` 的本地目录，`KARMA_BACKUP_HOST_DIR` 指向独立的本地备份目录（修正拼写并确认权限匹配 `KARMA_UID:KARMA_GID`）。
4. 使用标准镜像启动后，立即检查 `/api/health` 与历史账号数据，确认无误后再清理旧 Compose 文件。
