# 任务交接单：正式版接入双套美术素材包与生活语义图标选择器（Stage 3）

- **状态**：已确认，可实现（用户明确指令：先把现有的图标素材集成到软件的正式版中）
- **待确认问题**：无
- **依据规则**：`AA-005`、`AA2-001 ~ AA2-006`（见 [art-asset-stage2.spec.md](file:///e:/0Project/item/karma-loop-v3/design/data/art-asset-stage2.spec.md)）

## 允许修改范围
- `src/types/domain.ts`
- `src/lib/artAssets/packLoader.ts`
- `src/stores/useArtPackStore.ts`（新增）
- `src/components/icons/habitIconCatalog.ts`
- `src/components/icons/HabitLibraryIcon.tsx` & `HabitLibraryIcon.test.ts`
- `src/lib/habitTotalCalendar.ts` & `habitTotalCalendar.test.ts`
- `src/features/dashboard/components/CompactHabitCalendar.tsx`
- `src/features/habits/components/HabitTotalCalendar.tsx`
- `src/features/habits/components/HabitIconPickerPanel.tsx`（新增）
- `src/features/habits/components/HabitFormModal.tsx`
- `src/features/settings/components/SettingsArtPackCard.tsx`（新增）
- `src/features/settings/SettingsPage.tsx`
- `src/features/shop/ShopArtwork.tsx`
- `src/app/App.tsx`

## 验收场景
1. **双套正式画风切换**：设置页提供「绒边蜡笔手账」（默认）与「彩铅绘本精绘」两套正式素材包切换（不暴露开发测试包），切换后今日页、习惯页、月历、周报、商店心愿与习惯表单内图标即时生效并持久化到本地。
2. **习惯表单零额外默认成本**：新建/编辑习惯弹窗默认折叠图标面板，不选图标也可直接保存；展开「换图标」后支持按习惯名称本地推荐、关键词即时检索、最近使用（最多 6 个）及分类浏览全部 52 枚正式图标（44 枚正式生活 WebP + 8 枚经典自由装饰）。
3. **历史兼容与日历聚簇**：已有 8 种 `HabitIconId` 与旧 `flower-yellow` 零破坏；老 `flower-*` 习惯保持原有花朵聚簇，新 `life.*` 习惯走通用渲染分支。
4. **安全回退与工程检查**：素材未加载或单图失败时自动回退功能图标，不报错、不空白；全部单元测试、`pnpm lint`、`pnpm typecheck` 与 `pnpm build` 通过。
