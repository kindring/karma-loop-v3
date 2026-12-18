# UGREEN NAS Staging 部署与前后端快速更新说明

本目录用于 UGOS Docker 图形化界面独立运行 `karma-loop-staging`（默认端口 `4273`），与现网 `karma-loop` 完全隔离。

## 一、首次启动（固定基础镜像，一次导入长期复用）

1. 在 UGOS **Docker -> 镜像 -> 本地镜像 -> 导入** 中导入 `karma-loop-v0.1.1-staging-linux-amd64.tar.gz`（位于 `docker/karma-loop-images/v0.1.1-staging/`）。
2. 在 UGOS **Docker -> 项目 -> 新增** 中选择 `docker/karma-loop-staging/compose.yaml` 启动。
3. 确认 `http://<NAS-IP>:4273/api/health` 返回 HTTP 200 与 `"status":"ok"`。

## 二、日常开发快速更新（零重镜像、零重容器、零 SSH）

容器启动后，在开发机仓库根目录直接执行（可通过环境变量 `KARMA_STAGING_DIR` 与 `KARMA_STAGING_URL` 指定 NAS 目录与地址）：

```bash
# 自动识别前端 / 后端 / 联合更新；依赖或数据库 Schema 变更时自动拒绝并提示重建镜像
pnpm deploy:staging --url http://<NAS-IP>:4273

# 仅更新前端（免重启 Node 进程，刷新即生效）
pnpm deploy:staging --frontend --url http://<NAS-IP>:4273

# 仅更新后端（同步完毕后写标记触发优雅重启 + 自动健康检查）
pnpm deploy:staging --server --url http://<NAS-IP>:4273

# 前后端联合一致性更新（先启新后端过健康检查，再原子切换前端入口）
pnpm deploy:staging --all --url http://<NAS-IP>:4273

# 一键回滚至上一保留版本（仅回滚代码与静态资源，绝不覆盖数据库）
pnpm deploy:staging --rollback --url http://<NAS-IP>:4273
```

> 安全边界：本快速更新机制**仅限 NAS Staging**，云服务器 Production 继续严格采用带明确版本号的 Docker 镜像发布。
