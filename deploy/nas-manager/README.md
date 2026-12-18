# Karma Loop Manager V1（NAS 备份与运维中心）

轻量、零第三方依赖、不挂载 `docker.sock`、不依赖 SSH 的 NAS 本地备份与健康运维 Web 服务。

## 一、生产服务器前置配置（仅一次）

在云服务器的 `/srv/karma-loop/.env` 中添加一个 32 位以上随机令牌（可运行 `openssl rand -hex 32`）：

```env
KARMA_BACKUP_API_TOKEN=<你的32位以上随机令牌>
```

然后更新/重启云端 `karma-loop` 容器使令牌生效。该令牌**仅允许** `GET /api/backups`、`POST /api/backups` 与 `GET /api/backups/:id/download`，无法恢复、删除或读写普通用户业务数据。

## 二、UGREEN NAS 启动步骤

1. 在 UGOS **Docker -> 镜像 -> 导入** 导入 `karma-loop-manager-v1.0.0-linux-amd64.tar.gz`。
2. 在独立目录（如 `/volume1/存储库1/docker/karma-loop-manager`）放入 `compose.yaml` 与 `.env`，确保 `config/`、`logs/`、`archives/` 目录对 `1000:1000` 可写。
3. 在 UGOS **Docker -> 项目 -> 新增** 导入 `compose.yaml` 启动。
4. 局域网访问 `http://<NAS-IP>:4280`：
   - 首次打开设置管理密码并登录；
   - 填写生产地址（`https://karma.kindring.cn`）与 `KARMA_BACKUP_API_TOKEN` 并点击保存（后台使用 AES-256-GCM 加密落盘，绝不明文回显）；
   - 点击 **立即检测健康** 与 **立即备份** 验证端到端下载、SHA-256 与 SQLite `PRAGMA integrity_check` 校验通过。

## 三、搭配 `karma-loop-restore` 执行离线恢复演练

1. 在 Manager 网页端点击任意历史归档右侧的 **下载**（或直接从 NAS `karma-loop-manager/archives/<id>.sqlite.gz` 复制）。
2. 将该 `.sqlite.gz` 解压为 `karma-loop-restore/data/karma-loop.sqlite`（**绝不覆盖生产或 staging 目录**）。
3. 在 UGOS Docker 启动独立的 `karma-loop-restore` 项目（默认端口 `4373`），浏览器访问 `http://<NAS-IP>:4373` 登录核对全部历史记录完整无缺；演练完毕后停止容器即可。
