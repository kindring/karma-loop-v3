# 任务交接单：商城显示名称改为收获

## 状态

已确认，可实现。用户本轮明确要求“商城名称改为收获”。

## 待确认问题

无。

## 关联规则

- `design/features/shop-refresh.intent.md`：`SH-INT-013`、`AC-SH-009`；更新后的 `SH-INT-001`。
- 既有商城数据与兑换规则继续适用。

## 允许修改范围

- `src/features/shop/ShopPage.tsx`：页面标题与模块切换栏的无障碍名称。
- `src/components/layout/AppNavigation.tsx`：桌面及移动共用的导航标签和单字字标。
- `src/lib/accountSync.ts`：两处用户可见的商城同步冲突提示。
- 上述 Intent 与本交接单的实现对账。

## 验收场景

- `AC-SH-009`：页面、导航、相关提示显示“收获”；原 `/shop` 路由、API 与账号数据行为不变。
- TypeScript、ESLint 与生产构建通过。

## 复杂度升级门

仅替换用户可见文案，不新增架构、接口、数据迁移或依赖。

## 实现对账

- `SH-INT-013`、`AC-SH-009`：`ShopPage.tsx` 的页面标题与切换栏无障碍名称、`AppNavigation.tsx` 的导航标签与字标、`accountSync.ts` 的两处冲突提示均使用“收获”。
- `/shop` 路由、API 路径和账号数据字段保持不变；`src/` 中已无“商城”文案。
- TypeScript、全量 ESLint、生产构建通过。构建仅保留既有 journal 素材路径与包体积提示。
