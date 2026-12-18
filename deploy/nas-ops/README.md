# Karma Loop — UGREEN NAS 单项目整合部署（Manager + Staging + 按需 Restore）

本目录将 **备份与运维中心 (`karma-loop-manager`, `:4280`)**、**最新测试环境 (`karma-loop-staging`, `:4273`)** 及 **按需恢复演练 (`karma-loop-restore`, `:4373`)** 整合为 **UGOS Docker 中的单个项目**，减少项目数量与维护成本，同时保持各服务数据、配置、日志与归档完全隔离。

## 一、UGOS Docker 图形化导入步骤

1. 在 UGOS **Docker -> 镜像 -> 导入** 确认已导入两份镜像包（位于 `docker/karma-loop-images/`）：
   - `v0.1.2/karma-loop-v0.1.2-linux-amd64.tar.gz`（`karma-loop:v0.1.2`）
   - `manager-v1.0.0/karma-loop-manager-v1.0.0-linux-amd64.tar.gz`（`karma-loop-manager:v1.0.0`）
2. 在 UGOS **Docker -> 项目 -> 新增**：
   - 项目名称：`karma-loop-ops`
   - 路径选择：`docker/karma-loop-ops`（自动识别其中的 `compose.yaml` 与 `.env`）
   - 点击 **立即部署**，一次启动 Staging（`http://<NAS-IP>:4273`）与 Manager（`http://<NAS-IP>:4280`）。
3. **日常开发快速更新 Staging**（免重镜像、免 SSH）：
   ```bash
   pnpm deploy:staging --url http://192.168.2.5:4273
   ```
   （脚本已自动优先识别 `X:\docker\karma-loop-ops\staging` 目录。）

## 二、目录结构（全隔离、重建零丢失）

- `staging/data` & `staging/backups` & `staging/runtime`：测试库、测试备份、前后端热更新只读槽位
- `manager/config` & `manager/logs` & `manager/archives`：加密配置与密码、运行日志、SHA-256 + SQLite 校验归档
- `restore/data` & `restore/backups`：恢复演练专用目录（默认不启，需演练时将归档 `.sqlite.gz` 解压为 `restore/data/karma-loop.sqlite` 后启动 `karma-loop-restore`）
