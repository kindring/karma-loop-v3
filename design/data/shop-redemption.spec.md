# Data Spec：商城兑换与积分（已确认）

## 当前代码事实

- 新账号没有演示 Karma；现有 `selectKarmaTotal` 从打卡积分与 `KarmaEntry.points` 派生余额。标签只在提交记录时生成积分事实。
- 账号数据以 `PersistentData` 快照保存到服务端 SQLite，客户端按 ID 合并事实。商城数据目前不存在。

## 最小数据形状

```typescript
interface Wish {
  id: string
  name: string
  cost: number
  createdAt: string
  redeemedAt?: string
}
interface FloristryUnlock {
  assetId: string
  cost: number
  unlockedAt: string
}
interface Bouquet {
  flowerIds: [string, string, string]
  ribbonId: string
  paperId: string
  wrapId: string
}
```

账号快照增加 `wishes: Wish[]`、`floristryUnlocks: FloristryUnlock[]`、`bouquet: Bouquet`。旧快照缺失时分别默认为空、空、基础花束。愿望 `redeemedAt` 存在即已兑换，不能再次兑换或删除。每项素材以稳定 `assetId` 标识，首批 ID 见 `shop-wishes-floristry.intent.md`。商城扣点使用 `KarmaEntry.source.type = 'shop'`，`recordId` 对愿望为 `wish:<wishId>`，对素材为 `asset:<assetId>`；同一 `recordId` 只能有一条扣点条目。

## 规则

- **SR-001 可用点数**：商城展示和校验的可用点数等于当前账号 `selectKarmaTotal`，不以“今日 Karma”或标签配置重新计算。兑换价格为正安全整数；愿望价格由用户添加愿望时填写。
- **SR-002 兑换原子性**：一次愿望兑换或素材解锁，在同一 Store 更新中同时保存业务事实与一条负值 `KarmaEntry`。扣点数为兑换当时的价格；若可用点数不足、目标不存在或已兑换／已解锁，两个事实都不生成。
- **SR-003 不重复扣点**：每次兑换以愿望 ID 或素材 ID 作为稳定事实键，并按上方 `recordId` 唯一对应一条扣点条目；同一愿望只能兑换一次，同一素材只能解锁一次。刷新、重试、同步合并不得产生第二次扣点。
- **SR-004 历史快照**：愿望兑换事实保存名称、价格和时间；素材解锁事实保存素材 ID、价格和时间。后续修改素材目录价格不重算历史扣点。
- **SR-005 账户隔离与同步**：愿望、解锁事实、花束搭配和负值积分条目纳入账号快照、迁移缺省值、合并及 JSON 全量备份。旧数据缺少商城字段时按空集合与基础花束处理，不丢弃旧记录。不同账号数据隔离。
- **SR-006 合并余额检查**：同账号两设备各自成功发起兑换后，若合并后的扣点使原本可用点数不足，合并不能悄悄写入超额兑换；保留现有同步冲突和本地草稿提示，待用户处理。已兑换后因用户删除／修改早先的赚分记录而降低余额时，历史兑换仍保留，余额按现有事实重新派生。
- **SR-007 花束搭配**：每类当前选择只能指向基础素材或该账号已解锁素材；切换选择不计分。素材目录使用稳定 ID，避免展示名称变化导致历史解锁失效。
- **SR-008 今日 Karma 口径**：商城负值 `KarmaEntry` 沿用 `KC-002`、`KC-003`，计入总余额及兑换当天“今日 Karma”的净变动。商城兑换不是打卡、消费或事件记录，不增加“今日记录数”；现有按 `KarmaEntry` 数量统计记录数的计算须排除商城条目。商城兑换历史由商城页展示，现有行为记录 CSV 不混入商城兑换；JSON 全量备份包含它们。

## 计算与更新伪代码

```text
redeem(target, state):
  if target missing or already redeemed/unlocked: return unchanged
  cost = target's current positive integer price
  if selectKarmaTotal(state) < cost: return unchanged
  add redemption/unlock fact and KarmaEntry(points = -cost, source = target)
  persist both in the same account snapshot
```

## 不变量

1. 每个成功兑换事实恰好对应一条等额负值 `KarmaEntry`；失败时两者均不存在。
2. 同一愿望或素材不能重复扣点；搭配选择不扣点。
3. 历史价格按兑换时快照，不被后续目录价格变化改写。

## 验收场景

- **AC-SR-001** 余额 10、愿望价格 10：兑换后余额 0，恰有一条 `-10` 积分条目；重复触发不变。
- **AC-SR-002** 余额 9、价格 10：愿望／素材均不能兑换，余额与事实不变。
- **AC-SR-003** 素材解锁后切换花束多次不再扣点；刷新、重新登录和 JSON 备份保留解锁与搭配。
- **AC-SR-004** 两设备各有 10 点、分别兑换价格 8 的内容：第二次同步不能产生服务端余额 `-6` 的已合并兑换。
- **AC-SR-005** 今日兑换 8 点后，总余额和今日 Karma 均减少 8；今日行为记录数不增加，商城已兑换列表展示该笔历史。

## 待确认问题

无。
