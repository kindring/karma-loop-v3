# 任务交接单：愿望与虚拟插花商城

## 状态

- 已确认，可实现。用户在审阅草案及四项具体选择后要求“实现编码”，按草案执行。

## 待确认问题

无。

## 关联规则

- `design/features/shop-wishes-floristry.intent.md`：`SW-INT-001` 至 `SW-INT-006`、`AC-SW-INT-001` 至 `AC-SW-INT-003`。
- `design/data/shop-redemption.spec.md`：`SR-001` 至 `SR-008`、`AC-SR-001` 至 `AC-SR-005`。
- 首批目录：花为小雏菊 0、粉玫瑰 10、黄郁金香 12；丝带为棉绳 0、亚麻丝带 5、缎面丝带 8；纸为牛皮纸 0、雾白纸 5、浅粉珠光纸 8；包法为简单手捧 0、螺旋包 6、层叠包 9（均为 Karma）。基础花束由三支小雏菊、棉绳、牛皮纸和简单手捧组成；花材可逐支更换，所有付费素材只在首次解锁扣点。
- 既有 `KC-002`、`KC-003`、`KC-005`、新增 `KC-006`，以及 `AS-001` 至 `AS-005`、`MG-002` 继续适用；商城支出需局部扩展积分来源、账号快照和合并规则。

## 允许修改范围

- 上述 Intent、Spec、本交接单及 `design/calculations/karma-calculation.spec.md` 中今日净变动与记录数口径的局部修订。
- `src/features/shop/` 新商城页及局部组件，`src/app/router.tsx`、`src/components/layout/AppNavigation.tsx` 的入口。
- `src/types/domain.ts`、`src/stores/usePrototypeStore.ts`、`src/lib/storage.ts`、`src/lib/mergeAccountData.ts`、`src/lib/karmaCalculation.ts`、`src/lib/exportData.ts`、`src/features/settings/SettingsPage.tsx` 中商城状态、扣点、持久化、合并与备份所需的局部改动及对应测试。
- `server/db.mjs` 中账号快照缺省字段和格式接纳的局部改动；如现有 `/api/data` 足够，不增加商城专用 API 或 SQLite 业务表。
- 仅为商城展示所需的样式和小型资源；不修改消费记录、标签计分或习惯打卡规则。

## 验收场景

- `AC-SW-INT-001` 至 `AC-SW-INT-003`、`AC-SR-001` 至 `AC-SR-005`。
- TypeScript、相关 ESLint、核心 Store／同步测试与生产构建通过；手机与桌面宽度下商城入口、素材选择及花束预览可操作。

## 复杂度升级门

- 当前具体问题：现有应用没有商城、愿望、素材所有权或支出事实；现有同步合并可能把两设备各自合法的扣点合成超额支出。
- 对应需求：用户本轮要求添加／兑换愿望，并以点数解锁插花素材。
- 最简单方案为何不足：仅在页面记“已兑换”会丢失扣点依据；仅把两端数组按 ID 合并可能超额兑换。
- 不升级的现实后果：刷新／换设备后状态不一致，积分可重复扣除或超支。只局部扩展现有快照和合并检查，不新建服务端商城架构。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账

- `SW-INT-001`—`004`、`SR-001`—`004`、`SR-007`：`src/features/shop/` 的商城页面与素材目录，`src/stores/usePrototypeStore.ts` 的愿望、解锁、搭配和原子扣点动作；无效愿望价格在兑换入口被拒绝。
- `SW-INT-005`、`SR-005`—`006`：`src/lib/storage.ts`、`src/lib/mergeAccountData.ts`、`server/db.mjs` 的账号快照、旧数据缺省值与超额合并冲突；`src/features/settings/SettingsPage.tsx`、`src/lib/exportData.ts` 的 JSON 备份。
- `SR-008`、`KC-006`：`src/lib/karmaCalculation.ts` 将商城扣点计入今日净变动，并排除今日行为记录数。

## 完成状态与验证

已实现。TypeScript、生产构建、相关 ESLint、商城 Store／合并测试和服务端测试通过；页面入口已适配六项移动导航。
