# 任务交接单：第一阶段部署审计与第二阶段标准化容器部署

- **任务编号**：`task-deploy-stage1-2-container`
- **状态**：已确认，可实现
- **待确认问题**：无（仅实施用户明确批准的第一阶段与第二阶段）
- **规则编号**：`DEPLOY-2-001`、`DEPLOY-2-002`、`DEPLOY-2-003`、`DEPLOY-2-004`、`DEPLOY-2-005`
- **对应规格**：
  - [deployment-audit.md](file:///e:/0Project/item/karma-loop-v3/design/deploy/deployment-audit.md)
  - [container-deploy.spec.md](file:///e:/0Project/item/karma-loop-v3/design/deploy/container-deploy.spec.md)

## 允许修改范围

- 新增：`Dockerfile`、`.dockerignore`、`compose.yaml`
- 更新：`.env.example`
- 新增：`deploy/Caddyfile.example`、`deploy/nginx.conf.example`、`deploy/DEPLOYMENT.md`
- 最小修改：`server/index.mjs`（`/api/health` 轻量 DB 探活 + `imageVersion`；CLI `SIGTERM`/`SIGINT` 优雅停机调用 `app.close()`）
- 补充测试：`server/health-shutdown.test.mjs`（验证 `/api/health` 响应与异常探活、版本注入与优雅停机导出逻辑）

## 严格禁止范围

- 禁止修改 `X:\docker\karma-loop` 或任何生产 SQLite 数据库文件。
- 禁止修改业务数据模型、计算规则、前端页面逻辑或 Android 工程配置。
- 禁止提前实现第三/四/五阶段脚本（`backup.sh`、`restore.sh`、`release.sh`、`deploy.sh`、`rollback.sh` 等）。

## 验收场景

- `AC-DEP-01` ~ `AC-DEP-05`
