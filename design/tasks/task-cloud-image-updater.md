# 任务交接单：云端宿主机独立 Docker 镜像托管更新服务（方案 B）

- **状态**：已确认，可实现（用户已确认 Q1 保留 3 个镜像、Q2 `/_updater/` + 鉴权失败限流、Q3 使用 `v0.1.20` 完成端到端推送验收）
- **依据规格**：`design/deploy/cloud-image-updater.spec.md`
- **对应规则编号**：`UPD-SEC-001` ~ `UPD-SEC-003`、`UPD-DEPLOY-001` ~ `UPD-DEPLOY-003`、`UPD-DISK-001` ~ `UPD-DISK-002`、`UPD-MGR-001`

---

## 1. 目标与边界

### 本期目标
1. 实现零依赖、纯 Node 20 的云端宿主机守护服务 `deploy/cloud-updater/`（监听 `127.0.0.1:4290`，通过现有 Nginx HTTPS `/_updater/` + 独立 `KARMA_UPDATER_TOKEN` 访问），解决云端 Docker 镜像升级与容器切换无需手工 SSH 的问题。
2. 实现完整的升级保护闭环：单飞锁 → 磁盘空间检查 → 升级前全量备份 → SHA-256 校验 → `docker load` → 立即清理临时 `.tar.gz` → `.env` 原子更新 + `docker compose up -d karma-loop` → 健康检查 → 失败自动回滚。
3. 实现 Docker 镜像保留与磁盘自动治理：默认保留最近 `3` 个 `karma-loop:*` 镜像（强制保护当前运行与上一回滚版本），升级后自动清理超额旧镜像与悬空层，并在 Manager 展示云端磁盘与镜像占用，支持一键手动清理。
4. 在 NAS Manager（`:4280`）集成「云端 Docker 镜像与磁盘管理」区域，支持一键将 NAS 已归档镜像推送部署到云端、一键切换云端已有镜像版本与清理旧镜像。

### 明确不做
- 绝不向 `karma-loop` 业务容器或 `karma-loop-manager` 挂载 `/var/run/docker.sock`。
- 绝不自动清理非 `karma-loop` 镜像、数据卷或任何数据库备份文件。
- 绝不将任何 SSH 密码或 Token 写入仓库或日志。

---

## 2. 待确认问题（确认后立即开始编码与云端安装）

1. **Q1（云端镜像默认保留数量）**：
   - 推荐默认保留最近 **3 个** `karma-loop:*` 镜像（当前运行 + 上一回滚版本 + 1 个备用，约占 300–450 MB，总盘 50 GB），是否满意？
2. **Q2（Nginx 暴露路径与访问限制）**：
   - 通过现有 `https://karma.kindring.cn/_updater/` + 48 位独立 `KARMA_UPDATER_TOKEN` 鉴权 + 失败限流暴露给 NAS Manager，是否可接受？（如果 NAS 公网出口 IP 不固定，不建议写死 IP 白名单，靠 HTTPS + 强随机 Token + 限流即可）
3. **Q3（云端安装完成后的首次实测）**：
   - 安装好 Updater 后，是否直接顺便用它把最新的 **`v0.1.20`（新版公开官网 + 意见反馈功能）** 推送上线到 `karma.kindring.cn` 完成端到端验收，还是仅先部署 Updater 守护服务、暂不切换生产业务版本？

---

## 3. 允许修改范围（确认后生效）

- `deploy/cloud-updater/updater-core.mjs`（新增）：镜像选择/清理算法、SHA-256 校验、`.env` 原子替换、单飞锁与回滚状态机
- `deploy/cloud-updater/server.mjs`（新增）：HTTP 接口（`/status`、`/deploy`、`/switch`、`/prune`）、Bearer 鉴权与限流
- `deploy/cloud-updater/updater.test.mjs`（新增）：镜像保留/清理算法、版本号校验、鉴权、回滚状态机单测
- `deploy/cloud-updater/karma-loop-updater.service`（新增）：systemd 单元模板
- `deploy/nas-manager/src/manager-core.mjs`、`src/server.mjs`、`public/index.html`：新增 `KARMA_UPDATER_TOKEN` 加密配置、读取本地 `karma-loop-images` 归档列表、云端镜像一键推送/切换/清理 UI 与快速导航入口
- `deploy/nas-ops/compose.yaml`：为 `karma-loop-manager` 增加只读卷 `../karma-loop-images:/app/images:ro`

---

## 4. 验收标准

1. `updater.test.mjs` 与 `manager.test.mjs` 全部通过：覆盖保留策略（永不删当前运行与上一回滚版本、永不碰非 `karma-loop` 镜像）、非法版本号/路径拦截、Token 鉴权与失败回滚。
2. 云端 `systemctl status karma-loop-updater` 正常运行且仅监听 `127.0.0.1:4290`；无正确 Token 访问 `https://karma.kindring.cn/_updater/status` 返回 `401`。
3. NAS Manager 页面可正常看到云端磁盘余量、云端已加载 `karma-loop:*` 镜像列表与 NAS 本地归档镜像列表。
4. 点击「清理旧镜像」可安全回收悬空层与超额旧镜像，当前运行容器与历史数据不受任何影响。
5. 完成后提醒关闭云端临时 SSH 账户/密码登录。
