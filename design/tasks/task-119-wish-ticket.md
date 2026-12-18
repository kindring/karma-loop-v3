# 任务交接单：愿望奖票、已兑现与时间线

## 状态

已确认，可实现。用户本轮明确要求愿望兑换进入时间线统计、愿望作为可兑现奖票并支持“已兑现”。

## 待确认问题

无。

## 关联规则

- `design/features/wish-ticket.intent.md`：`WT-INT-001` 至 `WT-INT-004`、`AC-WT-INT-001` 至 `AC-WT-INT-003`。
- `design/data/wish-ticket.spec.md`：`WT-D-001` 至 `WT-D-005`、`AC-WT-D-001` 至 `AC-WT-D-004`。
- 既有 `SR-001` 至 `SR-008` 的兑换安全、账号隔离及余额口径继续适用；`WT-D-005` 仅将兑换纳入时间线展示条数，不改行为记录与 CSV 口径。

## 允许修改范围

- `src/types/domain.ts` 的可选兑现时间和时间线展示类型；`src/stores/usePrototypeStore.ts`、`src/lib/accountSync.ts` 的兑现动作及服务端响应水合。
- `server/db.mjs`、`server/data-service.mjs`、`server/routes/data.mjs` 的当前账号兑现端点与事务校验；相关服务端测试。
- `src/features/shop/ShopPage.tsx` 的待兑现／已兑现奖票展示及兑现操作；复用现有商城样式、弹窗和短暂提示。
- `src/lib/recordManagement.ts`、`src/features/dashboard/types.ts`、`src/features/dashboard/components/TodayTimeline.tsx`、`src/features/timeline/TimelinePage.tsx`、`src/features/timeline/timelineDisplayType.ts`、`src/features/timeline/components/TimelineFilterBar.tsx`、`src/features/timeline/components/TimelineNodeItem.tsx` 及必要的直接相关时间线投影／测试。
- `src/lib/mergeAccountData.ts` 仅当实测兑现状态会被已有合并覆盖时作局部修正；JSON 备份与存储若已透传可选字段，不作额外改造。
- 上述 Intent、Spec 与交接单的实现对账。不得改花材、花束规则、Karma 计算、消费统计、其他页面布局或全局主题。

## 验收场景

- `AC-WT-INT-001` 至 `AC-WT-INT-003`、`AC-WT-D-001` 至 `AC-WT-D-004`；既有 shop 兑换、账号隔离、时间线和同步测试继续通过。
- TypeScript、ESLint、相关测试与生产构建通过。

## 复杂度升级门

兑现需要服务端确认，因为普通 PUT 冻结已兑换愿望且跨端需防重复；沿用账号快照 JSON 和 revision，不新增数据表、架构层或依赖。时间线复用已有兑换事实，不建第二条积分流水。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。
