# 任务交接单：服务器与本地程序版本管理

- **任务编号**：`task-135-program-version-manager`
- **状态**：已确认，可实现
- **待确认问题**：无
- **规则编号**：`PVM-001`、`PVM-002`、`PVM-003`、`PVM-004`、`PVM-005`
- **对应规格**：[program-release-manager.spec.md](file:///e:/0Project/item/karma-loop-v3/design/features/program-release-manager.spec.md)

## 允许修改范围

- 服务端：新增 `server/program-release-service.mjs`、`server/routes/program-releases.mjs`、`server/program-release.test.mjs`；修改 `server/staging-supervisor.mjs`、`server/api.mjs`、`server/index.mjs`
- 打包 CLI：新增 `deploy/release-program.mjs`；修改 `package.json`（新增 `"release:program"`）
- NAS Manager：修改 `deploy/nas-manager/src/manager-core.mjs`、`deploy/nas-manager/src/server.mjs`、`deploy/nas-manager/public/index.html`、`deploy/nas-manager/manager.test.mjs`、`deploy/nas-ops/compose.yaml`
- 运维技能：更新 `.agents/skills/karma-loop-deploy-ops/SKILL.md`

## 验收场景

- `AC-PVM-01` ~ `AC-PVM-04`
