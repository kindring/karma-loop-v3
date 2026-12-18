# 腾讯云 SES 邮箱验证 Spec

## 状态

- 已确认本地实施。用户于 2026-11-27 确认规则；正式模板内容、代理链及实际投递仍须在生产验收前核实。

## 已有链路与兼容边界

- Fastify 路由 `POST /api/setup/code`、`/api/register/code`、`/api/subaccounts/code` 调用 `account-service`，再调用 `auth-service.requestCode`；`db.mjs` 的 SQLite `registration_codes` 以邮箱为主键。创建账号时先校验码，再在 `createUser` 事务内检查并删除该行。
- 现有表保存 scrypt 加盐散列、用途、申请者、申请时间、到期时间和失败次数；六码由 `crypto.randomInt` 生成，10 分钟有效，60 秒冷却，至多 5 次尝试。现有表和用户数据不得删除。现有密码登录不使用验证码。
- 已确认旧规则要求终端输出验证码；本次用户要求禁止明文日志，确认后以本 Spec 替代该项。既有 `users`、`account_data` 和会话语义保持不变。

## 规则

- **SES-S-001 服务模块**：后端统一邮件接口包含 TencentSesMailProvider 和仅用于自动化测试的 MockMailProvider。正式调用官方腾讯云 SDK `SendEmail`，区域、发信地址、审核模板 ID 和凭证来自服务端环境变量；建议发件人名称为 `Karma Loop`。已知模板 ID `238132` 与发信地址 `karma@email.kindring.cn` 只作为部署说明，代码不硬编码。实际模板变量名称和文案须从腾讯云配置核实；示例变量 `code` 不能作为验收证据。核实后设置 `TriggerType=1`。保存返回 `MessageId`，状态命名为“请求已接受”，不得声称送达。
- **SES-S-002 验证码**：保留 `crypto.randomInt` 生成六位数字和前导零，默认 600 秒。新码使用服务端密钥 HMAC 保存校验值，比较时采用恒时比较；绑定邮箱、用途、申请者，成功创建账号和消费码仍在一个 SQLite 事务内。旧 scrypt 记录不删除，可按原有效期完成验证；新码生效才替换旧码。发送明确失败或结果未知时不使旧码失效。不可先覆盖旧码再请求 SES。
- **SES-S-003 限流与并发**：SQLite 事务内原子检查并预占同邮箱 60 秒、每小时 5 次、每日 10 次配额，同一邮箱在请求未决时不得再次发送。基于直接连接 Fastify 的 socket 地址实施持久化 IP 限流；只有确认代理链及可信地址后才能使用代理转发的真实客户端 IP。不能无条件信任 `X-Forwarded-For`，也不能把共享代理地址误称为用户 IP。子账号请求按已认证主账号 ID 额外限流；公开注册无账号 ID 时仍受邮箱与连接地址限制。发送结果未知保留限流占位，避免客户端重试产生多封邮件；明确失败可在合理限制内重试。生产代理信息未知时，不得宣称按真实客户端 IP 限流已经达标。
- **SES-S-004 状态与日志**：验证码有效、验证成功、过期、失效的状态与邮件待发送、请求已接受、明确失败、结果未知分开记录。轻量日志保存用途、脱敏展示邮箱、发送时间、Provider、MessageId、请求状态、错误类别及时间；不含明文验证码、密钥、令牌。仅管理员可读取存储/日志；发送日志保留 30 天并定期清理，仍参与小时／日限流的数据不得提前删除。首版不开发邮件管理网站或投递 Webhook。
- **SES-S-005 接口与界面**：沿用既有账号接口与 JSON 外壳，验证码申请成功返回服务端 `nextAllowedAt` 或 `retryAfter`；429 同样返回重试时间。前端发送中禁用重复点击，六码文本输入支持粘贴，刷新后从服务端限制恢复倒计时；错误文案不泄露密钥或内部堆栈。登录仍是密码登录，暂不新增邮箱登录码或自助密码重置。
- **SES-S-006 部署**：后端环境变量为 `TENCENT_SES_SECRET_ID`、`TENCENT_SES_SECRET_KEY`、`TENCENT_SES_REGION`、`TENCENT_SES_FROM_EMAIL`、`TENCENT_SES_TEMPLATE_ID`、`MAIL_PROVIDER`，另需服务端 HMAC 密钥。`.env.example` 只放占位值；实际密钥文件加入 `.gitignore`，凭证仅注入后端容器。NAS 数据目录必须持久挂载。仓库没有现成 Dockerfile/Compose，不猜测或覆盖 NAS 配置。SES 主动发信不增加 FRP 入站端口。
- **SES-S-007 未配置模式**：`MAIL_PROVIDER` 未设置时正常启动，验证码申请返回统一的 `50300` 中文提示，不生成验证码、不预留发送限额、不输出明文。`MAIL_PROVIDER=tencent-ses` 时必须配置稳定的 `MAIL_CODE_SECRET` 及全部 SES 参数；其他 Provider 值在启动时拒绝。关闭邮件发送不影响已有账号的密码登录或业务数据。
- **SES-S-008 诊断日志**：沿用现有持久化 `server.log`，启动记录 Provider 为 `disabled` 或 `tencent-ses`（后者仅表示配置存在，不代表腾讯云可用）；验证码申请记录用途、脱敏邮箱、请求标识、`accepted`／`failed`／`unknown`／`rate_limited`／`disabled` 状态，成功时记录 MessageId，失败时只记录固定错误类别。不得记录原始 SDK 错误、验证码、完整邮箱、密钥或请求体；沿用现有日志滚动与访问权限。
- **SES-S-009 错误诊断**：失败日志可附加经过白名单筛选的腾讯云公开错误码或固定的 SDK／响应错误标记；不写原始错误消息、堆栈或任意未经筛选的 `error.code`。`unknown` 不可推定为具体配置问题；缺少 MessageId 与 SDK 异常需有不同标记。
- **SES-S-010 NAS 启动依赖**：现有 Compose 从 NAS 目录只读挂载 `server/`，而 Dockerfile 在镜像构建时安装依赖；为支持图形界面重启后读取新依赖清单，额外只读挂载 `package.json` 与 `pnpm-lock.yaml`，并在实际项目 Compose 配置中设置启动命令：先执行 `pnpm install --prod --frozen-lockfile`，成功后才启动服务。清单未变时沿用已有安装结果；清单与锁文件不一致或安装失败时启动失败并在容器日志中给出诊断，不使用不完整依赖运行服务。
- **SES-S-011 构建诊断**：Dockerfile 设置明确的构建版本，服务代码设置独立代码版本；启动时同时写入容器日志与现有持久日志，附带 SES SDK 是否可导入的安全状态。镜像版本为缺省值时应显示 `unversioned`，避免把新版挂载代码误认成新版镜像。绿联云项目界面的“重新部署”不能当作已构建镜像的证据；状态检查不发送邮件，也不输出凭证。
- **SES-S-012 必填主题**：`SendEmail` 模板发信请求必须设置 `Subject`，使用不误报业务用途的“Karma Loop 验证码”。腾讯云 `MissingParameter` 属明确请求参数失败，写入安全错误类别并允许按现有限流规则重试；不得把它当作发送结果未知。
- **SES-S-013 模板所在 Region**：已审核模板 `238132` 通过腾讯云只读 `GetEmailTemplate` 在 `ap-hongkong` 确认，`TemplateStatus=0`，变量为 `code`。NAS 的 `TENCENT_SES_REGION` 应设置 `ap-hongkong`；原 `ap-guangzhou` 配置会使模板查询返回 `InvalidParameterValue.TemplateNotExist`。腾讯云明确返回 `FailedOperation.SendEmailErr` 时记为明确失败，不能标成发送结果未知。

## 迁移与回滚

- 仅采用向现有 SQLite 文件增加表或列的迁移；部署前使用项目 `pnpm backup` 生成一致性备份。不得删除或重写 `users`、`account_data`、`sessions` 或现有 `registration_codes`。
- 回滚代码前停止容器并保留新表；旧代码可忽略新增表/列。若新码改为 HMAC，旧代码无法验证这些新码，因此回滚后须要求重新申请验证码；用户与已创建账号不受影响。恢复数据库备份仅在明确接受备份后新增数据丢失时才可操作。

## 验收

- 自动化测试覆盖格式、过期、一次性消费、五次失败、邮箱/用途/申请者隔离、小时/日/IP/账号限流、并发发送及验证、SES 错误映射和超时、重启持久化、三种账号创建入口及密码登录回归。
- 真实 QQ、163、Gmail 邮箱测试必须取得测试地址与明确发信授权；未配置凭证或未授权时标记为未验证。模板文案、变量名、三种用途适用性及可信代理链也须独立核实，不能由 Mock 测试推定生产通过。
