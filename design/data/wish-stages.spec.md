# Data Spec：愿望三阶段映射（已确认）

## 当前事实

`Wish` 已有 `createdAt`、可选 `redeemedAt` 与 `fulfilledAt`。现有 `/api/shop/redeem` 扣点并记录兑换时间；`/api/shop/fulfill` 在当前账号事务内写入 `fulfilledAt`，不扣点；同步保护已兑换愿望。现有页面把 `fulfilledAt` 展示成“已兑现”。

## 规则

- **WS-D-001 阶段计算**：按现有时间字段派生状态，不新增数据库字段或迁移：无 `redeemedAt` 为“已许下”；有 `redeemedAt` 且无 `fulfilledAt` 为“已兑换 · 待实现”；两者均有为“已实现”。`createdAt` 是许下日期，`redeemedAt` 是兑换日期，`fulfilledAt` 是实现日期。旧数据按字段有无直接映射，不补造时间。
- **WS-D-002 实现动作**：复用现有 `fulfillWish` 客户端动作及 `/api/shop/fulfill` 服务端接口。只有已兑换且未实现愿望可操作；成功时间由服务端生成并随账号快照返回。操作不更改 `redeemedAt`、原 KarmaEntry、余额、愿望名称／价格／备注，失败不变更状态。
- **WS-D-003 时间线**：现有兑换节点仍仅在 `redeemedAt` 对应日期出现一次。“实现”是奖票状态，本次不增加独立时间线节点或统计条数。愿望的三阶段日期在收获模块查看。

## 验收场景

- **AC-WS-D-001** 创建、兑换、实现各阶段可从相应时间字段稳定重建；旧快照缺少 `fulfilledAt` 时处于待实现。
- **AC-WS-D-002** 实现一次后再次请求被拒绝；原兑换扣点和时间线节点不变。跨账号请求、旧 revision 和普通 PUT 伪造状态仍被现有服务端保护拒绝。
- **AC-WS-D-003** JSON 备份、刷新和跨端同步继续透传 `fulfilledAt`；无需迁移或新接口。

## 待确认问题

无。
