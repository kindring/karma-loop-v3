# 任务交接单：愿望支持自选图标

- **状态**：已确认，可实现（用户明确指令：愿望增加图标功能）
- **待确认问题**：无
- **依据规则**：`AA-005`、`AA2-004`、`AA2-006`、最小充分与「少输入、少选择、少思考」原则

## 允许修改范围
- `src/types/domain.ts`（`Wish` 增加可选 `iconId?: HabitVisualIconId`）
- `src/stores/usePrototypeStore.ts`（`addWish` / `updateWish` 支持可选 `iconId`，老调用签名完全兼容）
- `src/features/shop/ShopArtwork.tsx`（`WishArtwork` 优先渲染显式 `iconId`，缺省保留按名称自动推断）
- `src/features/shop/ShopPage.tsx`（`WishForm` 增加默认折叠的「换图标」按钮并复用 `HabitIconPickerPanel`；待兑换/待实现奖票/已实现三处统一展示 `wish.iconId`）
- `src/stores/shop.test.ts`（补充愿望图标创建、编辑与恢复自动推断断言）

## 验收场景
1. **默认零额外操作**：新建愿望时不点「换图标」，仅填名称和 Karma 即可保存，图标自动按名称推断（兼容全部历史愿望）。
2. **自选与修改**：新建或编辑待兑换愿望时，可展开「换图标」通过按名推荐、搜索、最近使用或分类选择全部 52 枚正式图标；也可一键恢复自动推断。
3. **全状态一致与画风同步**：所选图标在待兑换愿望卡、待实现奖票与已实现列表中一致展示，且随设置页「图标画风」切换实时更新；已兑换愿望快照保持冻结，不破坏服务端防篡改校验。
