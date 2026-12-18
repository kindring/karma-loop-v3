# 任务交接单：Fastify 服务端与统一 API

## 任务状态

- [x] 已确认，可实现（用户于 2026-11-05 确认）。

## 待确认问题

- 无。

## 关联规则

- `design/features/server-api.intent.md`：`API-INT-001` 至 `API-INT-003`、`AC-API-001` 至 `AC-API-003`。
- `design/data/api-contract.spec.md`：`API-001` 至 `API-009`、`AC-API-S-001` 至 `AC-API-S-004`。
- 原有 `AM-001` 至 `AM-007`、`AS-001` 至 `AS-013` 的账号、存储及会话语义保持有效。

## 允许修改范围

- 上述 Intent、Spec、本交接单与必要的运行说明。
- `server/index.mjs`、`server/db.mjs` 及新增的 Fastify 应用、路由、服务、响应模块。
- `server/server.test.mjs` 及必要的 API 契约测试。
- `src/app/App.tsx`、`src/features/account`、`src/lib/accountSync.ts` 及新增的共享 API 客户端。
- `package.json`、`pnpm-lock.yaml` 及必要的服务端依赖配置。

## 验收场景

- 全部现有 `/api/**` 成功与失败响应符合 `{ code, msg, data }`；对象直接放 `data`，列表直接为 `data` 数组。
- 现有非分页子账号列表无分页字段；分页格式由规格定义，不为未出现的业务列表增添分页功能。
- 登录、验证码、子账号权限、业务快照同步、版本冲突、导入、静态页面行为保持正确。
- 相关服务端测试、账号同步测试、TypeScript、改动文件 ESLint、Vite 构建通过。

## 复杂度升级门

- 当前问题：单个原生 HTTP 文件承担全部路由、业务和静态内容，返回形状不一致。
- 对应需求：用户明确要求成熟框架、服务端分层和统一 API 契约。
- 最简单方案不足：仅更换 `send` 包装仍把认证、业务和 SQL 判断留在一个文件。
- 不升级后果：后续接口增加会持续复制路由与错误处理分支，并扩大客户端耦合。
- 范围控制：保留 SQLite 与完整快照模型，不引入 ORM、数据库服务、未被业务使用的分页接口。

## 实现与检查

- `API-INT-001`、`API-008`、`API-009`：Fastify 入口注册账号／数据路由和静态资源；账号与数据规则放入服务模块，SQL 与事务集中于 SQLite 模块。保留本机首次设置、Cookie、跨站来源校验和现有路径。
- `API-001` 至 `API-007`：服务端统一成功／失败 JSON 外壳与数字错误码；对象直接放 `data`，子账号列表直接为数组，版本冲突返回 `40901` 和当前 `revision`。前端共用 API 客户端，快照请求和响应使用 `payload`。
- `API-003`：仅定义未来分页列表的顶层 `page`、`size`、`total`，未给现有子账号列表增加无业务需要的分页。
- 服务端接口测试 5/5、账号同步测试 1/1、账号切换测试 1/1、TypeScript、改动文件 ESLint、Vite 构建通过。
- Docker 裸 Node 镜像仅挂载 `server/` 与 `dist/` 的旧部署方式不再足够；Fastify 运行依赖需随镜像安装，SQLite 数据目录保持独立。
