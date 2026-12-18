# Karma Loop 云服务器正式部署操作清单

> 适用对象：任意 Linux 云服务器（Ubuntu 24.04 / Debian 12 推荐，x86_64 或 arm64）。
> 原则：原生 Docker Compose 优先；如服务器已有管理面板（如 1Panel、宝塔等）可直接复用，不强制安装 Portainer、Tailscale 或其他额外平台；日常备份走 HTTPS Backup API，不依赖 SSH/SFTP/SCP。

---

## 一、部署前环境与安全检查

- [ ] **防火墙 / 安全组**：公网**仅**放行 `80/tcp` 与 `443/tcp`；确认未对公网开放 `4173`、`2375`、`2376` 或任何 Docker API 端口。
- [ ] **本地磁盘目录**：数据目录与备份目录必须位于云服务器本地磁盘且互不嵌套：
  ```bash
  sudo mkdir -p /srv/karma-loop/data /srv/karma-loop/backups
  # 默认容器以非 root 用户 node (1000:1000) 运行
  sudo chown -R 1000:1000 /srv/karma-loop/data /srv/karma-loop/backups
  ```
- [ ] **端口冲突检查**（确认本机 `127.0.0.1:4173` 未被占用）：
  ```bash
  ss -tlnp | grep 4173 || echo "4173 可用"
  ```
- [ ] **域名解析**：稳定生产域名（例如 `karma.example.com`）的 A/AAAA 记录已指向当前云服务器公网 IP。

---

## 二、准备配置文件与独立密钥

1. 在云服务器建立部署目录 `/srv/karma-loop`，放入仓库中的：
   - [`compose.yaml`](../compose.yaml)
   - [`.env.example`](../.env.example)（复制为 `.env` 并限制权限 `chmod 600 .env`）
2. 核对 `.env` 中以下必填项：
   - `KARMA_IMAGE=karma-loop`
   - `KARMA_IMAGE_VERSION=<本次正式版本号>`（例如 `v1.0.0`，**禁止长期依赖 latest**）
   - `KARMA_BIND_HOST=127.0.0.1`、`KARMA_HOST_PORT=4173`
   - `KARMA_DATA_DIR=/srv/karma-loop/data`
   - `KARMA_BACKUP_HOST_DIR=/srv/karma-loop/backups`
   - `KARMA_UID=1000`、`KARMA_GID=1000`
   - `KARMA_SECURE_COOKIE=1`（HTTPS 生产必须为 `1`）
   - 若启用邮件验证码：`MAIL_PROVIDER=tencent-ses`、腾讯云 SES 凭据及 >= 32 字符随机 `MAIL_CODE_SECRET`（`openssl rand -hex 32`）

---

## 三、获取正式镜像（两种方式任选其一）

### 方式 A：离线镜像归档（`docker save / load`，不依赖镜像仓库）

1. 将构建好的镜像包 `karma-loop-<ver>-linux-amd64.tar.gz` 与 `.sha256` 上传至云服务器临时目录。
2. **先校验 SHA-256 再导入**：
   ```bash
   sha256sum -c karma-loop-<ver>-linux-amd64.tar.gz.sha256
   gunzip -c karma-loop-<ver>-linux-amd64.tar.gz | docker load
   docker images karma-loop
   ```

### 方式 B：Docker Registry（正式发布阶段可选）

1. 在 `.env` 中将 `KARMA_IMAGE` 设为完整仓库地址（例如 `ghcr.io/<user>/karma-loop` 或阿里云 ACR 地址），锁定 `KARMA_IMAGE_VERSION=<ver>`。
2. 执行拉取：
   ```bash
   docker compose pull
   ```

---

## 四、启动服务（原生 Compose 或已有面板二选一）

### 选项 1：原生 Docker Compose（推荐）

```bash
cd /srv/karma-loop
docker compose up -d
docker compose ps
```

### 选项 2：复用已有服务器管理面板（1Panel / 宝塔等）

- 在面板的 **容器 -> 编排（Compose）** 中创建项目 `karma-loop`，粘贴 `compose.yaml` 与 `.env`，确认：
  - 数据卷 `/srv/karma-loop/data:/app/data` 与 `/srv/karma-loop/backups:/app/backups` 权限归属 `1000:1000`；
  - 容器端口仅映射 `127.0.0.1:4173:4173`；
  - 不挂载 `/var/run/docker.sock`。

---

## 五、配置 HTTPS 反向代理

选择服务器已使用的反向代理（Caddy / Nginx 或面板内置反代）：

- Caddy 参考：[`deploy/Caddyfile.example`](./Caddyfile.example)
- Nginx 参考：[`deploy/nginx.conf.example`](./nginx.conf.example)

反向代理必备 3 项：
1. 开启 TLS（HTTPS 自动续期）并强制 HTTP -> HTTPS 跳转；
2. 请求体上限 `>= 12MB`（匹配 Fastify 10MB `bodyLimit`）；
3. **关闭反代侧二次 gzip**（上游 Fastify 已内置分档 `Cache-Control` 与 Brotli/Gzip 压缩，并透传 `ETag` 与 `Authorization` 头）。

---

## 六、上线验收（逐项勾选）

- [ ] **健康与版本检查**：
  ```bash
  curl -fsS https://<你的域名>/api/health
  ```
  返回 HTTP 200，`data.status === "ok"` 且 `data.imageVersion` 与 `.env` 一致。
- [ ] **非 root 运行确认**：
  ```bash
  docker exec karma-loop id
  # 预期：uid=1000(node) gid=1000(node)
  ```
- [ ] **Web 端回归**：打开 `https://<你的域名>`，验证登录、记一笔/打卡、刷新后数据持久、设置页服务端备份状态正常。
- [ ] **Android 端回归**：在 Android 正式版中配置 `https://<你的域名>`，验证登录、同步与离线重连正常。
- [ ] **容器重建数据留存**：
  ```bash
  docker compose up -d --force-recreate
  ```
  重建后再次访问 `/api/health` 并核对历史记录完整无丢。

---

## 七、后续升级与服务器迁移要点

1. **升级前先备份**：在升级镜像前，通过 NAS `karma-loop-manager`（阶段 B）或设置页触发一次全量基线备份并确认校验通过。
2. **标准版本升级**：导入/拉取新版本镜像 -> 修改 `.env` 中 `KARMA_IMAGE_VERSION` -> `docker compose up -d --force-recreate` -> 验证 `/api/health`。
3. **换云服务器零重装 APK**：在新服务器完成步骤一至五，并将最新验证通过的 `karma-loop.sqlite` 放入新服务器 `/srv/karma-loop/data/` -> 切换稳定域名 DNS -> Android 正式版无需重装即可无缝连入新节点。
