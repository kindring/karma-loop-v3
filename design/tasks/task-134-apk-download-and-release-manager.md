# 任务交接单：网页下载 APK 与 App 发版管理工具

- **任务编号**：`task-134-apk-download-and-release-manager`
- **状态**：已确认，可实现（用户确认：1. 公开只读下载 + 网页端提示新版 App；2. 生成固定 Release 签名；3. 图形管理界面放在 NAS Manager `:4280`，增加 `pnpm app:push` 推送命令）
- **待确认问题**：无
- **规则编号**：`REL-001`、`REL-002`、`REL-003`、`REL-004`、`REL-005`
- **对应规格**：[app-release-manager.spec.md](file:///e:/0Project/item/karma-loop-v3/design/features/app-release-manager.spec.md)

## 允许修改范围（已确认）

- 服务端：`server/app-release-service.mjs`、`server/routes/releases.mjs`、`server/app-release.test.mjs`、`server/api.mjs`、`server/index.mjs`、`.env.example`、`deploy/nginx.conf.example`、`deploy/Caddyfile.example`
- Web 端：`src/lib/appReleases.ts`、`src/features/settings/components/SettingsAppReleaseCard.tsx`（纯只读下载）、`src/features/account/AppUpdateNotice.tsx`（Web 新版 App 轻量提示）、`src/components/layout/AppLayout.tsx`、`src/features/account/AuthPage.tsx`、`src/features/settings/SettingsPage.tsx`
- NAS Manager 图形管理：`deploy/nas-manager/src/manager-core.mjs`、`deploy/nas-manager/src/server.mjs`、`deploy/nas-manager/public/index.html`、`deploy/nas-manager/manager.test.mjs`、`deploy/nas-ops/compose.yaml`、`deploy/nas-ops/.env.example`
- 签名与推送 CLI：`android/app/build.gradle`、`.gitignore`、`deploy/release-apk.mjs`、`deploy/release-apk.test.mjs`、`package.json`（`app:release` + `app:push`）、`.agents/skills/karma-loop-deploy-ops/SKILL.md`

## 验收场景

- `AC-REL-01` ~ `AC-REL-05`
