# 任务交接单：Round 2 第二批次 — Task 04（收获页面）与 Task 05（插花创作模式）

- **状态**：已确认，可实现（交互视觉原型已获用户确认）
- **依据规格**：[mobile-ux-polish-round2.spec.md](file:///e:/0Project/item/karma-loop-v3/design/mobile-ux-polish-round2.spec.md) 与 [round2-shop-bouquet-prototype.md](file:///C:/Users/24601/.gemini/antigravity/brain/94bb6c9b-a3bf-4c84-ae10-ad413e1ff1d0/round2-shop-bouquet-prototype.md)
- **待确认问题**：无

---

## 规则编号与要求

- **R2-SHOP-01（压缩顶部 Karma 余额卡）**：将移动端 Karma 余额大卡压缩为紧凑横向暖阳余额条（保留可用 Karma、可兑换愿望提示、Karma 明细展开与 `C2HarvestCornerScene`），释放首屏展示空间。
- **R2-SHOP-02（三态清晰分层与去重复文案）**：严格遵循既有愿望状态机（待兑换 / 已兑换待实现奖票 / 已实现），去除卡片内重复状态词，不混淆「兑换」与「实现」，完整保留新建、编辑、删除、备注、兑换与实现确认弹窗。
- **R2-BOUQUET-01（花束预览常驻与花枝点选）**：插花页顶部预览舞台在移动端常驻可见（`sticky`），支持直接点击花束花枝或下方单行花枝胶囊（`第 1 支 / 第 2 支 / 第 3 支`）切换当前编辑花枝；切换至丝带/包装纸/包法时自动收起花枝选择条。
- **R2-BOUQUET-02（四分类视觉缩略图与即时预览）**：花材、丝带、包装纸、包法采用 4 分类切换与 3 列视觉缩略图（复用 `C2StudioFlower`、真实丝带与包装纸色板及三种包法轮廓）；点击已拥有素材即时更新花束并沿用既有 `selectBouquetAsset` 保存，未拥有素材沿用既有 `unlockFloristryAsset` 解锁规则；适配 `320px–430px` 及桌面双栏。

---

## 允许修改范围

- `src/features/shop/ShopArtwork.tsx`（扩展 `BouquetPreview` 支持紧凑尺寸与花枝点击高亮；新增 `ShopAssetThumbnail`）
- `src/features/shop/ShopPage.tsx`（实现 Task 04 收获页与 Task 05 插花创作模式）

不修改 Store 愿望状态机、解锁计费规则、花束数据结构或 `shopCatalog.ts`。

---

## 验收场景

1. `/shop` 在 `320 / 375 / 390 / 430 / 768 / 1023 / 1024 / 1280px` 八断点均无横向溢出，移动端无 FAB 遮挡。
2. `375px` 愿望页首屏可同时看到压缩余额条、待兑换愿望卡及待实现奖票；三态文案不重复且明确区分「立即兑换」与「标记已实现」。
3. `320px` 与 `375px` 插花页一屏内同时呈现常驻花束预览、花枝选择、四分类切换与 3 列视觉缩略图；点击花材/丝带/包装纸/包法即时更新预览并持久化；桌面端保留双栏布局。
4. `eslint`、`typecheck`、`build` 与全部前后端单元测试通过。
