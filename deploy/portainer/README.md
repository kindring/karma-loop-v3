# Portainer 阶段 2B 部署与测试节点接入指南

本目录提供独立于现有 Karma Loop 现网容器的 Portainer 控制端（UGREEN NAS）与代理端（云服务器）编排模板。完整架构审计与私网评估见 [`design/deploy/remote-ops-stage2b.spec.md`](../../design/deploy/remote-ops-stage2b.spec.md)。

---

## 一、前提：建立 NAS 与云服务器的私有网络（推荐 Tailscale）

1. 在 UGREEN NAS 部署 Tailscale（优先使用 UGOS 应用中心套件，或独立 Docker 容器挂载 `/dev/net/tun`）。
2. 在测试云服务器首次初始化时（通过云厂商控制台 / Cloud-Init，无需长期依赖 SSH）安装 Docker 与 Tailscale，并标记节点标签（如 `tag:karma-node`）。
3. 在 Tailscale ACL 中限制：仅允许 NAS 节点访问 `tag:karma-node:9001`，禁止云节点反向访问 NAS；同时确保云厂商安全组对公网仅放行 `80/tcp`、`443/tcp`，**绝不开放 `9001/tcp` 与 `2375/2376/tcp`**。
4. 记下测试云服务器的 Tailscale 私网 IP（例如 `100.x.y.z`）。

---

## 二、在 UGREEN NAS 上部署 Portainer Server

1. 在 NAS 新建独立目录（例如 `/volume1/docker/portainer`，**不要放在 `karma-loop` 目录内**）。
2. 复制 `nas-portainer.compose.yaml` 与 `.env.example`（重命名为 `.env`，生成 32 位以上随机 `AGENT_SECRET`）。
3. 在 UGOS Docker -> 项目（Compose）中导入并启动该独立项目。
4. 在局域网浏览器访问 `https://<NAS内网IP>:9443`，5 分钟内设置强密码管理员账号。
5. 点击 **Get Started**，确认 `local` 环境能看到 NAS 容器列表且未触动原 `karma-loop` 容器。

---

## 三、在测试云服务器上部署 Portainer Agent

1. 在云服务器建立 `/opt/karma-ops-agent`，放入 `agent.compose.yaml` 与 `.env`：
   - `AGENT_SECRET`：与 NAS 端完全一致
   - `AGENT_BIND_IP`：本机 Tailscale 私网 IP（例如 `100.x.y.z`）
2. 启动代理容器：
   ```bash
   docker compose -f agent.compose.yaml up -d
   ```
   > **重启顺序提示**：若服务器重启时 Docker 早于 `tailscaled` 就绪，可在 `/etc/systemd/system/docker.service.d/override.conf` 中补充 `After=tailscaled.service` 与 `Wants=tailscaled.service`，避免私网 IP 绑定竞态。
3. 回到 NAS Portainer 网页端：
   - 进入 **Environments -> Add environment -> Docker Standalone -> Start Wizard -> Agent**
   - Name 填写如 `cloud-test-01`
   - Environment address 填写 `<测试节点TailscaleIP>:9001`
   - 点击 **Connect** 即可完成纳管。

---

## 四、按 7 项清单完成测试节点验收

请对照 [`design/deploy/remote-ops-stage2b.spec.md`](../../design/deploy/remote-ops-stage2b.spec.md) 第四节的 **V-01 ~ V-07** 逐项验证（特别确认 V-05“停掉 NAS Portainer 时云测试服务不中断”与 V-06“公网探测 `9001` 被拒绝”）。
