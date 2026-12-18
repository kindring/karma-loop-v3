# 任务交接单：NAS Staging 前后端快速更新

- **任务编号**：`task-deploy-staging-fast-update`
- **状态**：已确认，可实现
- **待确认问题**：无
- **规则编号**：`STG-FAST-001` ~ `STG-FAST-006`
- **对应规格**：[staging-fast-update.spec.md](file:///e:/0Project/item/karma-loop-v3/design/deploy/staging-fast-update.spec.md)

## 允许修改范围

- 最小修改：`server/index.mjs`（可选 `KARMA_DIST_DIR`、`KARMA_STAGING_RELEASE_ID`）
- 新增：`server/staging-supervisor.mjs`、`server/staging-supervisor.test.mjs`
- 新增：`deploy/deploy-staging.mjs`、`deploy/deploy-staging.test.mjs`
- 修改：`package.json`（新增 `"deploy:staging"` 脚本）
- 修改：`deploy/nas-staging/compose.yaml`、`deploy/nas-staging/.env.example`、`deploy/nas-staging/README.md`
- 实机重建 Staging 基础镜像（`v0.1.1-staging`）并同步至隔离目录 `X:\docker\karma-loop-staging\` 与 `X:\docker\karma-loop-images\v0.1.1-staging\`

## 严格禁止范围

- 禁止修改 Production `Dockerfile` 默认 `CMD` 与根目录 `compose.yaml` 生产行为。
- 禁止修改 `X:\docker\karma-loop` 现网容器、数据库、密钥或配置。
- 禁止新增任何 npm 第三方依赖，禁止挂载 `docker.sock`。

## 验收场景（8 项实测）

1. 仅修改前端页面（`--frontend`），无需重启后端进程即刻生效。
2. 仅修改后端路由（`--server`），标记触发进程重启后新接口生效。
3. 同时修改前后端（`--all`），联合更新一致生效。
4. 故意引入后端启动错误，Supervisor 自动恢复上一健康版本且 CLI 准确报错不切前端。
5. 更新及回滚全过程历史 SQLite 数据库完整保留。
6. 依赖或数据库 Schema 变更时，自动拒绝快速更新并给出明确提示。
7. 现有 NAS 现网服务不受任何影响。
8. 通过本机/局域网 HTTP 客户端（模拟手机浏览器/Android 客户端请求头 `X-Karma-Client: native-app`）可访问更新后的页面与新接口。
