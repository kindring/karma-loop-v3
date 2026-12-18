# 任务交接单：商城 UI/UX 重构

## 状态

已确认，可实现。本轮用户已明确页面、交互、数据一致性和验收要求。

## 待确认问题

无。

## 关联规则

- `design/features/shop-refresh.intent.md`：`SH-INT-001` 至 `SH-INT-006`、`AC-SH-001` 至 `AC-SH-004`。
- `design/data/shop-refresh.spec.md`：`SH-D-001` 至 `SH-D-006`、`AC-SH-D-001` 至 `AC-SH-D-005`。
- 既有 `SW-INT-003` 至 `SW-INT-006`、`SR-001`、`SR-004`、`SR-005`、`SR-007`、`SR-008`、`KC-002`、`KC-003` 继续适用；本轮服务端兑换规则优先于旧 `SR-002`／`SR-003` 的客户端 Store 扣点实现描述。

## 允许修改范围

- `src/features/shop/` 页面及局部组件／样式；`public/` 中本轮提供的商城 SVG；必要时调整商城相关主题变量或局部主题样式。
- `src/types/domain.ts`、`src/stores/usePrototypeStore.ts`、`src/lib/accountSync.ts`、`src/lib/mergeAccountData.ts` 中商城愿望编辑、服务端动作、响应同步的局部改动。
- `server/routes/data.mjs`、`server/data-service.mjs`、`server/db.mjs` 中商城动作、原子事务及普通快照写入保护的局部改动；相关现有测试和必要新测试。
- 对账需要时仅局部更新上述商城 Intent／Spec／任务文件；不改无关页面、花束布局算法、素材目录与价格、Karma 计算公式或全局导航名称。

## 验收与检查

- `AC-SH-001` 至 `AC-SH-004`、`AC-SH-D-001` 至 `AC-SH-D-005`。
- 执行现有 `typecheck`、`build`、相关客户端测试、服务端测试；检查桌面和手机宽度、键盘弹窗、主题与失败反馈。

## 复杂度升级门

当前服务端只保存整个账号快照，无法在兑换时防止并发超支；新增最小账号商城动作接口及现有快照写入约束是满足服务端校验与同事务要求所必需。沿用 SQLite JSON 快照与现有 revision，不增加业务表或通用交易层。

## 实现对账与结果

- `SH-INT-001` 至 `SH-INT-006`：`src/features/shop/ShopPage.tsx` 与 `public/karma-assets/` 提供页面结构、弹窗、响应式愿望卡片、历史入口和花束优先展示。
- `SH-D-001`、`SH-D-002`：`src/stores/usePrototypeStore.ts` 只编辑未兑换愿望；兑换后冻结原愿望名称、价格和时间。
- `SH-D-003`、`SH-D-004`、`SH-D-006`：`server/db.mjs`、`server/data-service.mjs`、`server/routes/data.mjs` 在账号快照事务内校验余额并写入兑换／解锁事实，普通同步不得改写商城历史。
- `SH-D-005`：`src/lib/accountSync.ts` 等待草稿同步后发送服务端动作，再以响应更新本地账号数据。
- 验证：服务端测试 25/25、商城 Store 测试 3/3、账号同步测试 8/8、TypeScript、ESLint 与生产构建通过。未新增数据库表或迁移。
