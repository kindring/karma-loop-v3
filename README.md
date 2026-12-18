# Karma Loop · 习惯循环

> 认真生活，自在成长 —— 建立属于自己的生活秩序，让每一次行动与经历，都成为成长的积累。

Karma Loop 是一款 Web-first 的个人生活管理与成长记录工具，支持 **Web、PWA、Android 原生客户端** 及外部设备动作接口接入。账号数据保存在应用服务内嵌的 SQLite 数据库中，支持独立部署、多端实时同步与独立目录增量备份。

---

## 核心功能

- **建立生活秩序**
  - **习惯与计划**：支持按日/周/月等周期的习惯计划与独立习惯、多档目标、连击加成及习惯日历。
  - **长期愿景**：将习惯、事件与计时活动关联至长期愿景，持续追踪投入与阶段进展。
  - **计时管理**：支持习惯与事件计时、暂停/恢复时长统计、自动结算与跨设备状态机保护。
- **记录真实生活**
  - **个人记账**：遵循「少输入、少选择、少思考」原则，仅输入合法金额即可保存，支持常用快捷项、多分类分摊与自定义分类。
  - **生活记录与时间线**：统一沉淀事件、习惯打卡、计时活动与消费记录，按日/周/月浏览真实生活轨迹。
  - **标签体系**：独立于分类的标签与分组管理，标签同时作为 Karma 点数变化的来源。
- **在实践中成长**
  - **Karma 积分与心愿商城**：通过持续行动积累 Karma，在心愿商城兑换愿望与花艺装扮，记录阶段性兑现。
  - **周期回顾**：自动生成生活周报与统计视图，记录每周反思，帮助认识自己而非评判自己。
- **多端同步与账号数据**
  - **实时多端同步**：支持分页冷启动、SSE 失效通知、轻量游标巡检、增量补丁（`/api/data/diff`）与三方自动合并，保留差异选择器兜底。
  - **独立账号与数据掌控**：支持邮箱注册、子账号管理、JSON 导入导出及服务端增量备份与回滚。
  - **开放设备接口**：提供统一动作接口（KL-A01）与设备绑定管理（KL-D01），可供桌面硬件或外部脚本接入。

---

## 技术栈

| 层级 | 选型 |
| :--- | :--- |
| **前端** | React 19 · TypeScript · Vite 7 · Tailwind CSS v4 · Zustand 5 · React Router 7 |
| **服务端** | Node.js 24（内置 `node:sqlite`）· Fastify 5 · `@fastify/static` · `web-push` |
| **移动端** | Capacitor 8（Android 原生壳、离线本地模式与云端双模式） |
| **部署运维** | Docker / Docker Compose · 独立增量备份 · 静态/镜像版本化发布 |

---

## 目录结构

```text
karma-loop-v3/
├── src/                  # 前端源码（公开官网、工作台、习惯、记录、时间线、商城、愿景、周报、设置）
│   ├── app/              # 路由、认证会话、Web 懒加载壳与 Android 原生壳
│   ├── features/         # 各业务模块页面与组件
│   ├── lib/              # 同步状态机、三方合并、差分补丁、离线仓储与领域计算
│   └── stores/           # Zustand 状态管理
├── server/               # Fastify 后端、SQLite 存储、同步 SSE/Cursor、动作与设备接口、备份服务
├── shared/               # 前后端共享领域纯函数（习惯周期与连击计算等）
├── android/              # Capacitor Android 原生工程
├── deploy/               # Dockerfile 编排、镜像构建归档、APK 发布、NAS 运维与云端更新器
├── design/               # Intent / Spec / 任务交接单与部署规格文档
└── public/               # PWA 清单、图标、手绘素材包与公开页静态资源
```

---

## 快速开始

### 环境要求

- **Node.js** `>= 24.15.0`
- **pnpm** `11.x`（推荐使用 `corepack enable`）

### 本地开发

```bash
pnpm install
pnpm dev
```

默认访问 `http://127.0.0.1:4173`：

- 未登录访问 `/` 展示公开产品官网，登录入口为 `/login`，注册入口为 `/register`；已登录默认进入 `/today` 工作台。
- 可通过 `pnpm dev --port 6173` 或环境变量 `PORT` 修改监听端口。
- 修改服务端代码后需重启开发/生产进程使新接口生效。

### 生产构建与启动

```bash
pnpm build
pnpm start
```

数据库默认位于 `data/karma-loop.sqlite`（可通过 `KARMA_DATA_FILE` 指定路径）。

---

## 环境变量配置

完整模板与注释见 [`.env.example`](.env.example)。复制为 `.env` 后按需填写（**严禁将真实 `.env` 或任何密钥提交至 Git 仓库，也不要注入前端构建变量**）：

| 变量 | 说明 | 默认值 |
| :--- | :--- | :--- |
| `HOST` / `PORT` | 服务监听地址与端口 | `127.0.0.1` / `4173` |
| `KARMA_DATA_FILE` | SQLite 数据库文件路径 | `data/karma-loop.sqlite` |
| `KARMA_BACKUP_DIR` | 独立增量备份目录（**不可位于 `data/` 内**） | `backups/` |
| `KARMA_SECURE_COOKIE` | 通过 HTTPS 反向代理对外提供服务时设为 `1` | `0`（生产建议 `1`） |
| `KARMA_BACKUP_INTERVAL_MINUTES` | 自动增量备份检查周期（分钟，`0` 为关闭） | `60` |
| `KARMA_BACKUP_MAX_CHAIN` | 同一全量基线下最大连续增量数 | `12` |
| `KARMA_BACKUP_ADMIN_EMAIL` | 允许在设置页管理服务端备份的管理员邮箱（留空默认首个主账号） | — |
| `KARMA_BACKUP_API_TOKEN` | 运维端拉取只读一致性备份的令牌（`>= 32` 字符） | — |
| `KARMA_RELEASE_API_TOKEN` | Android APK 发布的独立鉴权令牌（`>= 32` 字符） | — |
| `MAIL_PROVIDER` | 邮件验证码服务（`tencent-ses`；留空则仅关闭邮件验证码接口） | — |
| `TENCENT_SES_*` / `MAIL_CODE_SECRET` | 启用腾讯云 SES 时必填的凭证、地域、发信地址、模板 ID 及验证码密钥 | — |
| `KARMA_VAPID_*` | 可选，Web Push 浏览器推送提醒 VAPID 密钥对 | — |

---

## 部署与运维

### Docker 与云服务器部署

项目根目录提供 [`Dockerfile`](Dockerfile) 与 [`compose.yaml`](compose.yaml)，详细部署与反向代理配置请参阅：

- 部署说明：[`deploy/DEPLOYMENT.md`](deploy/DEPLOYMENT.md)
- 云端上线核对清单：[`deploy/CLOUD-DEPLOYMENT-CHECKLIST.md`](deploy/CLOUD-DEPLOYMENT-CHECKLIST.md)
- 反向代理示例：[`deploy/nginx.conf.example`](deploy/nginx.conf.example) / [`deploy/Caddyfile.example`](deploy/Caddyfile.example)

构建并归档指定版本离线镜像（含 `.tar.gz`、`.sha256` 与 `.meta.json`）：

```bash
node deploy/build-and-archive.mjs --version v0.1.0 --platform linux/amd64
```

> 更新容器或升级镜像时请始终保留独立挂载的数据目录（`/app/data`）与备份目录（`/app/backups`），切勿直接复制或覆盖正在运行中的 SQLite 文件。

### 服务端增量备份与版本管理

采用「全量 SQLite 基线（`.base.sqlite.gz`）+ 按账号 `revision` 变更的 gzip 增量（`.delta.json.gz`）」机制：无数据变更时不生成空版本，恢复前自动创建安全快照。

- **网页端**：管理员账号可在「设置 → 服务端增量备份与版本管理」中查看历史版本、手动创建快照、回滚或清理旧版。
- **命令行**：
  ```bash
  pnpm backup create [--full] [--note "备注"]   # 创建增量或全量备份
  pnpm backup list                              # 列出全部备份版本
  pnpm backup restore <versionId>               # 回滚到指定版本（自动先做安全备份）
  pnpm backup verify                            # 校验全部备份 SHA-256 完整性
  pnpm backup prune <保留个数>                   # 安全清理旧版（自动维护基线不断链）
  ```

### PWA 与 Android 客户端

- **PWA 安装**：通过 HTTPS 域名访问后，可在移动端/桌面端浏览器菜单中选择「安装应用」或「添加到主屏幕」。
- **Android 签名构建与发布**：
  ```bash
  pnpm cap:sync                                                      # 构建前端并同步至 android/
  pnpm app:release --version 1.0.0 --bump --notes "更新说明"          # 递增 versionCode 并签名打包
  pnpm app:push --target prod --token <KARMA_RELEASE_API_TOKEN>      # 推送并校验 SHA-256 发布至服务端
  ```
  正式签名密钥存放于本地未入库的 `android/karma-loop-release.jks` 与 `android/keystore.properties`，严禁提交至 Git。

### 运行日志与排查

服务端将结构化 JSON 日志写入 `data/logs/server.log`（容器内为 `/app/data/logs/server.log`），单文件 10 MiB 滚动，最多保留 7 个文件并自动清理超过 7 天的旧日志。密码、验证码、Cookie、请求体与业务数据不写入日志。

---

## 常用脚本与检查

```bash
pnpm format       # Prettier 格式化
pnpm lint         # ESLint 检查
pnpm typecheck    # TypeScript 类型检查
pnpm build        # 生产前端构建
pnpm test:server  # 服务端自动化测试
```
