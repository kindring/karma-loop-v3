# 任务交接单：腾讯云 SES 邮箱验证

## 任务状态

- [x] 已确认，可实现本地代码与 Mock 测试。用户于 2026-11-27 明确授权，并在后续对话授权 NAS 部署配置修复；真实发信与生产数据库操作仍未授权。

## 待确认问题

- 无。以下生产验收前置尚未验证，不阻碍本地实现：实际模板文案和变量名、三个用途的适用性、NAS Docker/FRP/反向代理链与可信地址、真实发信和出站连通性。

## 关联规则

- `design/features/ses-email-verification.intent.md`：`SES-001` 至 `SES-008`。
- `design/data/ses-email-verification.spec.md`：`SES-S-001` 至 `SES-S-013`。
- 保持 `design/data/account-server-storage.spec.md` 的 `AS-010`、`AS-013`、`AS-014` 中账号隔离、用途、申请者、事务消费规则；明文日志条款由本次确认后的 `SES-001` 取代。

## 允许修改范围

- 上述 Intent、Spec、本交接单、`README.md`、`.env.example`。
- `server/auth-service.mjs`、`server/account-service.mjs`、`server/db.mjs`、`server/index.mjs`、`server/routes/accounts.mjs`、`server/api.mjs` 及新增局部邮件服务模块。
- `src/features/account/AuthPage.tsx`、`src/features/account/AccountSettingsCard.tsx`、必要的 API 类型与样式。
- `server/server.test.mjs` 及邮件服务相关测试、`package.json` 与锁文件（官方 SDK 依赖）、`.gitignore` 和新增本地 Docker 部署说明。实际 NAS Dockerfile／Compose 未确认，不覆盖。

## 验收场景

- 仅适用模板的现有验证码入口可通过 SES 发送；注册后密码登录、旧用户名登录与账号隔离保持有效。
- 发送限制、错误次数、有效期、用途隔离、一次性消费、并发和重启持久化均通过测试。
- 前端使用服务端重试时间倒计时，发送失败与验证失败提示准确；正式模式无明文验证码日志。
- 容器仅后端持有凭证，能 HTTPS 出站访问 SES；真实邮件仅在用户授权测试邮箱后验证。
- Mock 测试证明发送失败不覆盖旧有效验证码；发送结果未知抑制重复发送。邮件日志保留 30 天，限流数据按其自身窗口保留。

## 复杂度升级门

- 当前问题：验证码仍由管理员从终端日志转发，发送冷却和登录失败限制有进程内/非原子部分。
- 对应需求：用户本轮要求正式 SES、持久限流、邮件日志与并发安全。
- 简单替换日志回调不足：无法记录 SES 受理/失败、保证并发限流、避免明文日志或跨容器失效。
- 升级边界：只扩展现有 Fastify + SQLite 验证码链路；不新增认证系统或改变用户数据模型。

## 本地实现对账（2026-11-27）

- `SES-S-001`：新增统一邮件 Provider 与官方腾讯云 SES SDK；正式配置只从服务端环境读取。Mock 测试校验模板请求、`TriggerType=1`、MessageId 与错误映射。实际模板文案和变量尚未取得腾讯云侧证据。
- `SES-S-002`：新码使用绑定邮箱／用途／申请者的 HMAC；旧 scrypt 码仍可在原有效期内验证。新码仅在 SES 请求被接受后激活，失败或结果未知时旧码保持有效。
- `SES-S-003/004`：SQLite 增量创建发送记录与索引，原子预留发送配额，保存发送状态和 MessageId；以连接 Fastify 的 socket 地址限流，清理 30 天以前的发送记录。真实代理链未核实，不能宣称按公网客户端 IP 限流已达标。
- `SES-S-005/006`：三个现有验证码入口返回服务端重试时间，前端显示发送中和倒计时；新增环境示例、密钥文件忽略和 NAS 部署说明。未修改生产数据库。
- `SES-006/SES-S-007`：按用户后续要求，未配置邮件服务时应用可启动并保留密码登录；验证码申请返回 50300，且不生成验证码、不占用发送限额。显式启用 SES 时仍校验完整配置。
- `SES-007/SES-S-008`：按用户反馈增加持久化邮件诊断日志，区分未配置、限流、失败、未知和请求已接受；只记录脱敏邮箱、固定错误类别及 MessageId。Mock 日志测试确认不含完整邮箱或验证码。
- `SES-S-009`：针对生产 `unknown` 排障，增加白名单筛选的 `providerCode`；官方 SES 已知错误码可直接定位模板、发件人、配额等问题，缺少 MessageId 标记为 `MISSING_MESSAGE_ID`，其他未经筛选的错误统一标记为 `UNCLASSIFIED_ERROR`。
- `SES-S-010`：根据绿联云 NAS 图形化部署反馈，两个实际 Compose 文件只读挂载最新依赖清单，Dockerfile 在容器启动时先核对并安装锁定的生产依赖；保留现有密钥、端口与数据挂载。
- `SES-S-011`：按用户反馈加入镜像构建版本、代码版本与启动时 SDK 导入检查，帮助区分旧镜像、新挂载代码和依赖缺失；检查不调用 SES 发信。
- `SES-S-012`：生产首次 SES 请求返回 `MissingParameter`；对照腾讯云官方参数表确认模板邮件仍必须提供 `Subject`，补充通用主题并将该错误归为明确请求参数失败。Mock 测试需断言主题字段。
- `SES-S-013`：补主题后真实测试返回 `FailedOperation.SendEmailErr`。只读 `GetEmailTemplate` 在 NAS 原 `ap-guangzhou` 返回模板不存在，在 `ap-hongkong` 返回模板 `238132`、审核通过、变量 `code` 和通用账号验证文案。需备份实际 NAS Compose 后把 Region 改为 `ap-hongkong`，并再用用户指定邮箱进行一次发信验证。
- NAS 验证：实际 `docker-compose.yaml` 已备份并改为 `ap-hongkong`，绿联云项目重新部署后启动日志为 `codeVersion=ses-20261127.3`、`sesSdkStatus=available`。向用户指定的 `kindring.jiang@szhfy.com.cn` 申请一次注册验证码返回 HTTP 200；脱敏日志为 `accepted` 且有 SES MessageId。腾讯云只读 `GetSendEmailStatus` 返回 `SendStatus=0`、`DeliverStatus=1`（递送成功）。未读取收件箱或验证码，未完成验证码提交与 UI 展示验收。
- 用户随后确认上述测试邮件已到达收件箱。验证码提交、一次性消费及实际模板展示仍待用户在页面验证；不向 Agent 提供验证码。
- NAS 运行检查：绿联云项目界面保存的 `docker-compose.yaml` 已加入启动时依赖安装命令并重新部署；容器日志显示安装 `tencentcloud-sdk-nodejs-ses 4.1.271` 且 `sesSdkStatus=available`。界面重新部署没有构建镜像，所以 `imageVersion=unversioned`；真实 SES API 发送和投递仍待授权验收。两份 Compose 文件通过 `docker compose config --quiet`。
- 检查：服务端测试 21/21，TypeScript、ESLint、生产构建通过；未真实发信。增量迁移测试验证旧用户和验证码行保留；生产迁移、实际邮件投递和回滚演练未执行。
