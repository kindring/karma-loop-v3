# 任务交接单：愿望兑换接口可用性

## 状态

已确认，可实现。用户本轮明确要求服务器提供可用的兑换商品接口。

## 待确认问题

无。

## 关联规则

- `design/features/shop-refresh.intent.md`：`SH-INT-004`、`AC-SH-002`。
- `design/data/shop-refresh.spec.md`：`SH-D-003` 至 `SH-D-008`、`AC-SH-D-001`、`AC-SH-D-002`、`AC-SH-D-006`、`AC-SH-D-007`。

## 允许修改范围

- `server/routes/data.mjs` 中新增显式兑换路由，复用 `server/data-service.mjs` 现有商城动作；仅为确有问题时局部修复该动作或 `server/db.mjs`。
- `src/lib/accountSync.ts` 中愿望兑换路径与旧服务 404 提示；不修改素材解锁路径和账号同步语义。
- 相关 HTTP 集成测试及必要客户端测试；仅为对账更新上述 Spec 与本交接单。
- 不修改愿望或花束数据结构、素材价格、Karma 算法、数据库表、商城视觉或其他页面。

## 验收场景

- `AC-SH-D-006`、`AC-SH-D-007`；现有 `AC-SH-D-001`、`AC-SH-D-002` 继续通过。
- TypeScript、构建、ESLint、服务端及相关客户端测试通过。

## 复杂度升级门

现有泛化 `POST /api/shop/actions` 已实现事务兑换，但缺少用户明确要求的可辨识愿望兑换入口和该入口的 HTTP 级验收。最小方案是一个路由适配层和客户端路径切换；无需新算法、表或架构。

## 实现对账

- `SH-D-007`：`server/routes/data.mjs` 注册 `POST /api/shop/redeem`，由登录态取账号 ID，固定 `type='wish'` 并复用原有事务动作。
- `SH-D-008`：`src/lib/accountSync.ts` 的愿望兑换改走新入口；旧服务返回 404 时提示更新并重启服务端，素材解锁仍走 `/api/shop/actions`。
- `AC-SH-D-006`、`AC-SH-D-007`：`server/shop-http.test.mjs` 从 HTTP 层验证鉴权、一次扣点、余额不足、重复请求、旧 revision 与账号隔离；`src/lib/accountSync.test.ts` 验证新路径及 404 不改变本地数据。
- 验证：服务端测试 26/26、账号同步测试 9/9、TypeScript、ESLint、生产构建通过。未修改数据库表或 Karma 算法。
