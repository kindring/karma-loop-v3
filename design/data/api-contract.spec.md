# API Spec：统一响应与服务端边界

## 状态

- 已确认。用户于 2026-11-05 确认数字错误码、直接承载对象或数组的 `data`、顶层分页字段、Fastify 5 分层及公开注册接口。

## 响应契约

- **API-001 外壳**：每个 `/api/**` 响应，包括非 2xx 错误，均为 `application/json`，顶层必有 `code`、`msg`、`data`，仅分页列表额外带 `page`、`size`、`total`。HTTP 状态仍表达成功、无权限、冲突等语义；`code === 0` 当且仅当 HTTP 状态为 2xx。响应不使用 204 空体。
- **API-002 对象与列表**：对象响应的 `data` 直接是业务对象，无有效内容时为 `{}`；列表响应的 `data` 直接是数组 `T[]`。对象和未分页列表均没有 `page`、`size`、`total`。
- **API-003 分页**：启用分页的列表请求使用 `page`、`size` 查询参数，页码从 1 开始。响应顶层带 `page`、`size`、`total`；不增加 `totalPages` 或 `pagination` 包装。本轮现有子账号列表不分页，暂不强制所有列表分页。
- **API-004 错误**：失败响应的 `msg` 为可展示的简短中文信息；一般 `data: null`。需要机器可读上下文时可返回对象；当前仅数据版本冲突返回 `data: { revision: number }`。客户端不得解析 `msg` 决定业务分支。
- **API-005 请求**：有请求体时使用 `application/json`；GET 和无请求体的 POST 不必发送 `{}`。非法 JSON、字段校验错误和未知 API 路径也遵循统一响应契约。

```ts
interface ApiResponse<T> {
  code: ErrorCode
  msg: string
  data: T | null
}

interface PagedResponse<T> extends ApiResponse<T[]> {
  page: number
  size: number
  total: number
}
```

成功响应 `msg` 固定为 `"ok"`。示例：

```json
{ "code": 0, "msg": "ok", "data": { "id": "u1", "username": "a@example.com", "isOwner": true } }
```

```json
{ "code": 0, "msg": "ok", "data": [{ "id": "u2", "username": "b@example.com", "enabled": true }] }
```

```json
{ "code": 0, "msg": "ok", "data": [], "page": 1, "size": 20, "total": 0 }
```

```json
{ "code": 40901, "msg": "数据已在另一设备更新", "data": { "revision": 7 } }
```

## 错误码

- **API-006 稳定错误码**：数字码不等于 HTTP 状态。已发布码不复用；新增码只针对客户端确需区分的业务分支。

| `code` | 含义 | HTTP |
| ---: | --- | ---: |
| 0 | 成功 | 200 / 201 |
| 40000 | 请求或字段无效 | 400 |
| 40001 | 验证码无效或过期 | 400 |
| 40100 | 未登录或会话失效 | 401 |
| 40101 | 登录凭据错误 | 401 |
| 40300 | 无权限或跨站请求被拒绝 | 403 |
| 40400 | API 资源不存在 | 404 |
| 40900 | 已存在或状态冲突 | 409 |
| 40901 | 数据快照版本冲突 | 409 |
| 41300 | 请求内容过大 | 413 |
| 42900 | 请求过于频繁 | 429 |
| 50000 | 服务端异常 | 500 |

## 现有接口对应

- **API-007 迁移映射**：路径及 HTTP 方法保持不变。对象响应 `data` 分别为：`/api/setup` → `{ needsSetup }`；注册／登录／会话 → 用户对象；验证码申请、退出、子账号更新 → `{}`；`GET /api/data` → `{ revision, payload }`（快照本体，版本与内容需一起读取）；写入／导入 → `{ revision }`；创建子账号 → 账号对象。`GET /api/subaccounts` 的 `data` 直接是账号数组。`PUT /api/data` 请求体为 `{ revision, payload }`，导入请求体为 `{ payload }`；`payload` 仍是现有 `PersistentData` JSON。客户端与服务端同批迁移。

## 服务端组织

- **API-008 框架与分层**：采用稳定版 Fastify 5。应用入口负责注册框架插件与静态资源；路由层负责请求校验、调用服务与封装 JSON；服务层保留注册验证码、账号权限、同步冲突等规则；SQLite 模块负责 SQL 和事务。统一错误处理器映射 HTTP 状态与 `ErrorCode`。当前不引入 ORM、通用仓储层或新数据库。
- **API-009 边界**：路由和静态文件由 Fastify 及其静态资源插件承载。账号 Session Cookie、跨站来源校验和本机首次主账号创建限制保留。服务端 API 不返回 HTML 错误页；SPA 的 HTML、JS、CSS 不包 JSON 外壳。
- **API-010 自主注册接口**：新增 `POST /api/register/code`，JSON 请求 `{ email }`，成功响应 `data: {}`；新增 `POST /api/register`，请求 `{ email, password, code }`，成功 HTTP 201、`data` 为用户对象并签发 Session Cookie。两者不要求登录，错误继续遵守统一外壳及既有数字码。现有 `/api/setup/**`、`/api/subaccounts/**` 路径语义不变。

## 验收场景

- **AC-API-S-001**：逐一检查全部现有 API 的成功、认证失败、无权限、参数错误及不存在路径响应，外壳字段和 HTTP 状态一致。
- **AC-API-S-002**：数据版本冲突返回 HTTP 409、`code: 40901` 和服务端 `revision`，服务端数据不被覆盖，本地草稿仍保留。
- **AC-API-S-003**：子账号列表的 `data` 为数组且无分页字段；分页字段留待首次引入分页列表时按 `API-003` 实现。
- **AC-API-S-004**：登录与会话、邮箱验证码、数据导入和静态页面的行为在迁移后保持可用。

## 复杂度升级门

- 当前具体问题：一个原生 HTTP 文件混合处理路由、认证、业务规则、SQLite 与静态文件，响应形状不一致。
- 对应需求：用户要求非原生服务端、架构分离与统一对象／列表 JSON 契约。
- 最简单方案不足之处：只添加 `send()` 包装不能分开职责，校验与异常仍散落在各分支，后续接口继续重复。
- 不升级的现实后果：当前客户端已依赖多种响应形状，新增接口会持续扩大契约不一致和修改范围。

## 待确认问题

- 无。

## 依据

- [Fastify 路由校验与序列化](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/)
- [Fastify 5 Node 版本要求](https://fastify.dev/docs/latest/Guides/Migration-Guide-V5/)
