# 任务交接单：愿望备注

## 状态

已确认，可实现。用户本轮明确要求愿望增加备注，用于详细描述商品情况。

## 待确认问题

无。

## 关联规则

- `design/features/shop-refresh.intent.md`：`SH-INT-014`、`AC-SH-010`。
- `design/data/shop-refresh.spec.md`：`SH-D-009`、`SH-D-010`、`AC-SH-D-008`。
- 既有 `SH-D-001` 至 `SH-D-008` 的一次性兑换、服务端校验与历史保护继续适用。

## 允许修改范围

- `src/types/domain.ts` 中 `Wish` 的可选备注字段。
- `src/stores/usePrototypeStore.ts` 中未兑换愿望创建／编辑的备注保存。
- `src/features/shop/ShopPage.tsx` 中按需输入及查看备注。
- 相关 Store、同步或服务端测试中验证备注持久化与历史冻结；必要时仅局部修复实际发现的透传问题。
- 上述 Intent、Spec 与本交接单的实现对账。
- 不改 Karma 计算、素材目录、花束、账号隔离、API 路径或数据库表。

## 验收场景

- `AC-SH-010`、`AC-SH-D-008`；现有兑换与同步测试继续通过。
- TypeScript、ESLint、生产构建及相关测试通过。

## 复杂度升级门

现有账号快照、同步、备份与服务端兑换均透传 `Wish`，可选字段即可满足需求；不引入新表、接口或独立备注实体。

## 实现对账

- `SH-INT-014`：`ShopPage.tsx` 在新建／编辑弹窗按需展开备注输入，愿望卡片和兑换记录按需查看备注全文。
- `SH-D-009`：`domain.ts` 的 `Wish.note?` 与 `usePrototypeStore.ts` 的创建／编辑动作保存裁剪后的多行备注；空备注省略字段，三参数旧编辑调用保留原备注。
- `SH-D-010`：现有快照、备份与服务端兑换透传备注，无接口或数据库变更。
- `AC-SH-D-008`：`shop.test.ts` 覆盖多行备注、编辑、清空、旧调用和备份；`shop-http.test.mjs` 覆盖兑换历史冻结与普通同步改写拒绝。Store 4/4、服务端 27/27、TypeScript、全量 ESLint 与生产构建通过。
