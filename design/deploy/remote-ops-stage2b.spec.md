# Karma Loop 阶段 2B：NAS 中心化远程运维架构规格与环境审计

- **状态**：待确认 / 待实机联调验证（仅涵盖当前批准的 1–4 项范围，不修改 NAS 现网 Karma Loop 容器，不迁移生产数据库）
- **配套审计**：[backup-api-audit.md](file:///e:/0Project/item/karma-loop-v3/design/deploy/backup-api-audit.md)（现有备份 API 能力审计）
- **独立部署模板**：`deploy/portainer/`

---

## 一、NAS 与云服务器环境审计

### 1.1 UGREEN NAS 本地环境审计（只读实测）

基于已挂载目录 `X:\docker`（只读检查，未触碰任何运行中容器或数据）：

- **Docker 运行形态**：UGOS 内置 Docker 与 Docker Compose 完整可用，当前已稳定托管约 20 个自建项目目录（包括 `karma-loop`、`immich`、`jellyfin`、`gitlab`、`gogs`、`frp`、`ddns-go`、`mysql`、`CouchDB`、`code-server` 等），说明 NAS 宿主机具备成熟的长期容器编排、本地卷持久化与内网穿透经验。
- **现有管理与网络现状**：
  - `X:\docker` 中**尚未部署** `portainer`、`tailscale` 或 `wireguard` 目录，属于空白起步，可直接采用规范命名（如 `portainer`、`tailscale`），无历史冲突。
  - `X:\docker\karma-loop` 当前仍为原挂载模式运行中，**本阶段严禁修改或重启该目录**；Portainer 仅以只读发现或独立 Stack 方式运行，与 `karma-loop` 目录完全隔离。
  - 现有 `frp` 与 `ddns-go` 表明 NAS 位于家庭/办公 NAT 后方，无固定公网 IP（或仅动态公网），这直接决定了私有组网方案必须具备强 NAT 穿透能力。
- **待在 UGOS Docker 界面核对的 3 项前提**（本机无 NAS 管理 API 权限，需部署前 1 分钟确认）：
  1. UGOS Docker 面板是否允许为独立容器挂载 `/var/run/docker.sock`（UGOS Pro 支持；若是旧版 UGOS，需在项目/Compose 高级权限中勾选或使用特权映射）。
  2. UGOS 系统防火墙/安全策略是否放行局域网访问端口 `9443/tcp`（仅局域网或私有网访问，**不映射到公网**）。
  3. 若在 NAS 上以容器运行 Tailscale，确认内核支持 `/dev/net/tun` 与 `NET_ADMIN` 能力（若 UGOS 应用中心提供原生 Tailscale 套件，优先用套件版，升级更省心）。

### 1.2 云服务器测试节点准入清单（待接入前核对）

因日常运维去 SSH 化，新购或现有云服务器仅在**首次初始化节点**时通过云厂商 Web 控制台 / Cloud-Init（User Data）执行一次引导配置，之后完全由 NAS 上的 Portainer 接管。接入测试节点需满足：

| 检查项 | 最低要求 | 说明 |
| :--- | :--- | :--- |
| 操作系统与架构 | Linux x86_64 或 arm64（Ubuntu 24.04 / Debian 12 推荐） | 与多阶段 `node:24-bookworm-slim` 及 Portainer Agent 兼容 |
| Docker 引擎 | Docker Engine >= 24.x + Compose v2 插件 | 独立运行容器，不依赖 NAS 在线 |
| 安全组 / 防火墙 | 公网**仅**开放 `80/tcp`、`443/tcp`（供反向代理 HTTPS）；**严禁**公网开放 `2375/2376/9001` | Docker 管理流量仅允许走私有网络接口（`tailscale0` / `wg0`） |
| 本地磁盘 | 本地 SSD 挂载业务与备份目录（如 `/srv/karma-loop/data`） | 遵守“生产 SQLite 必须位于运行主机本地可靠磁盘”约束 |
| 私有网络 | 已加入与 NAS 相同的 Tailscale Tailnet（或 WireGuard 网段），且具备固定私网 IP | 用于 Portainer Server -> Agent 加密管理链路 |

---

## 二、私有网络连接方案评估（Tailscale vs WireGuard vs Edge Agent）

针对“UGREEN NAS 处于 NAT 后方 + 未来接入多厂商云服务器 + 拒绝公网暴露 Docker API + 拒绝日常 SSH 运维”的场景，对比三种方案：

| 维度 | 方案 A：Tailscale（推荐） | 方案 B：自建 WireGuard | 方案 C：Portainer Edge Agent（无私网直连） |
| :--- | :--- | :--- | :--- |
| **NAT 穿透能力** | **极强**（自动 STUN/DERP 打洞，NAS 无需公网 IP 或端口映射） | 弱（至少需一台固定公网云主机作为 Hub 中转，换云主机需重配 Hub） | 强（由 Agent 主动出站连向 NAS，但要求 NAS 有公网 HTTPS 入口） |
| **新增云服务器成本** | **极低**（云主机初始化填一条 Auth Key 即可自动入网并获固定 `100.x` IP） | 中（每加一台需生成密钥对、手改 Hub 与所有 Peer 配置并重载） | 低（在 Portainer UI 复制一条 Edge Stack 命令即可） |
| **安全隔离** | WireGuard 端到端加密 + Tailscale ACL 精细限制“仅 NAS 可访问云节点的 `9001/tcp`” | WireGuard 端到端加密，需手写 iptables/nftables 规则防横向访问 | 需将 NAS 的 Portainer `9443`/`8000` 暴露到公网或穿透出口，攻击面较大 |
| **NAS 离线时生产可用性** | **100% 不受影响**（云节点生产流量走公网 HTTPS，管理链路静默断开） | 100% 不受影响 | 100% 不受影响（仅 Agent 定期重试心跳） |
| **云厂商无关性** | **高**（任何云主机更换/增删均独立入网，零中心单点依赖） | 中（若 Hub 云主机迁移，需重建全网隧道） | 中（依赖 NAS 公网穿透域名稳定） |

### 推荐结论

- **首选方案：Tailscale + Portainer Standard Agent（绑定私网 IP + `AGENT_SECRET`）**
  - **原因**：最符合“多云可替换 + 最小运维 + 不暴露任何管理端口到公网”的目标。NAS 端与云端均无需开放公网管理端口；使用 Tailscale ACL 锁定仅允许 NAS 节点访问标签为 `tag:karma-node` 的 `9001/tcp`，即使某台云主机密钥泄露也无法反向访问 NAS。
  - **备选路径**：若未来希望完全脱离第三方协调控制面，可将同拓扑无缝切换为**自建 Headscale** 或 **WireGuard**，Portainer 与业务容器配置仅需替换 `AGENT_BIND_IP`，无需重构架构。

---

## 三、Portainer 部署规格（阶段 2B）

### 3.1 版本与镜像策略

- 锁定 Portainer 2.45 LTS 同版本配对（避免 Server 与 Agent 协议漂移）：
  - NAS 控制端：`portainer/portainer-ce:2.45.4-alpine`
  - 云服务器代理端：`portainer/agent:2.45.4-alpine`
- 所有镜像版本通过 `deploy/portainer/.env` 显式管理，支持随时统一升级。

### 3.2 安全边界设计（OPS-2B-001 ~ OPS-2B-004）

1. **OPS-2B-001（零公网 Docker API 暴露）**：
   - 云服务器 `agent.compose.yaml` 强制要求通过 `${AGENT_BIND_IP:?...}:9001:9001` 绑定到私有网络网卡 IP（如 Tailscale `100.x.y.z`），**拒绝**默认绑定 `0.0.0.0`。
   - 云厂商安全组与宿主机防火墙（UFW）双层拦截公网网卡上的 `9001/tcp`。
2. **OPS-2B-002（Agent 共享密钥认证）**：
   - Server 与 Agent 之间强制配置高强度 `AGENT_SECRET`（>= 32 字符随机串，通过环境变量注入），并在 Portainer 中首次握手后自动绑定 TLS 证书指纹。
3. **OPS-2B-003（NAS 现网零干扰）**：
   - Portainer 使用独立目录与独立数据卷（`portainer_data`），端口使用 `9443/tcp`（HTTPS），不触碰现有 `X:\docker\karma-loop`（`6173/4173`）的容器、网络或数据目录。
4. **OPS-2B-004（控制面与数据面解耦）**：
   - 云服务器上的应用容器与反向代理完全由本地 Docker 引擎守护运行（`restart: unless-stopped`），Portainer 仅作为远程管理控制面；NAS 关机或断网时，云服务器对外 Web/Android 服务 0 秒中断。

### 3.3 多服务器扩展模型

未来接入第二台、第三台云服务器（腾讯云、阿里云、Hetzner、Vultr 等任意厂商），或纳入 Karma Art Studio / InkTree Reader 等其他项目时：
1. 新节点加入同一 Tailscale Tailnet（标记 `tag:karma-node`）。
2. 在新节点启动同一份 `agent.compose.yaml`（设置各自的 `AGENT_BIND_IP` 与对应密钥）。
3. 在 NAS Portainer 网页端 **Environments -> Add environment -> Docker Standalone -> Agent** 填入 `<节点私网IP>:9001` 即可纳入统一管理，**无需修改 NAS 端任何架构或配置**。

---

## 四、远程 Docker 测试节点验证方案（7 项验收清单）

> 说明：由于当前操作环境位于本地 Windows 开发机，未直接连接 NAS Docker API 与测试云服务器，以下 7 项实机联调需在你于 UGOS Docker 与测试云服务器部署 `deploy/portainer/` 后按清单逐项勾选验证。

| 编号 | 验收项 | 验证动作（零生产影响） | 预期结果 |
| :---: | :--- | :--- | :--- |
| **V-01** | Portainer 管理 NAS 本机 | 浏览器打开 `https://<NAS局域网IP>:9443`，完成管理员初始化并进入 `local` 环境 | 可只读看到 NAS 本机现有容器列表（含 `karma-loop`），且不改动现网容器 |
| **V-02** | 远程测试节点通过 Agent 接入 | 在测试云服务器部署 `agent.compose.yaml`，在 NAS Portainer 添加 `<测试节点TailscaleIP>:9001` | 环境状态显示 `Up`，展示测试节点 CPU/内存与 Docker 版本 |
| **V-03** | 查看远程资源与日志 | 在 NAS Portainer 切换至测试节点，进入 Containers / Images / Stacks / Logs | 均可正常加载并实时查看容器输出日志 |
| **V-04** | 远程生命周期操作与更新 | 在测试节点通过 Portainer Stack 部署一个隔离测试容器（如 `nginx:alpine` 或独立端口的 Karma Loop 临时测试栈，**不连生产库**），依次执行 Stop -> Start -> Restart -> Pull & Redeploy | 每次状态变更与重建均在 Web UI 成功完成，无须登录 SSH |
| **V-05** | NAS 离线生产不中断 | 临时停止 NAS 上的 Portainer 容器（或断开 NAS 网络），从手机/外部网络访问测试节点的 HTTP 服务 | 测试节点容器持续 `Up`，对外响应完全不受影响 |
| **V-06** | 管理接口公网不可达 | 从公网尝试探测 `<云服务器公网IP>:9001` 与 `<NAS公网入口>:9443` | 均被拒绝/超时；仅通过 Tailscale 私网 IP 与内网可访问 |
| **V-07** | 多节点扩展验证（架构复核） | 检查 `agent.compose.yaml` 与 Portainer Environments 列表 | 新增节点仅需运行标准 Agent 并在 UI 添加 Environment，零 NAS 端改造 |
