# 任务交接单：Soft Doodle UI（A+B+C2 柔边彩铅）正式业务页面改造

- **状态**：已确认，可实现
- **对应规格**：[soft-doodle-ui-spec.md](../soft-doodle-ui-spec.md)
- **规则编号**：`SD-001`（L0–L3 表达分层）、`SD-002`（五套主题原值保护）、`SD-003`（C2 柔边彩铅资产与滤镜规范）、`SD-004`（零业务逻辑变更）、`SD-005`（修复 404 纸纹与印章引用）、`SD-006`（隔离 UI-05 业务差异）
- **待确认问题**：无（用户已于三页视觉原型后明确指示“确认实现”）

---

## 允许修改范围

1. **共享视觉令牌与柔边彩铅资产**：
   - `src/styles/global.css`（新增 `.sd-*` 表面类、解耦美术色变量、修复 `.record-detail-paper` 内联棉纸纹理，严禁改动五套主题原色）
   - `src/components/soft-doodle/CPencilDefs.tsx`（新增全局干媒材滤镜/排线定义）
   - `src/components/soft-doodle/C2ArtAssets.tsx`（新增正式 C2 柔边彩铅插画、印章与生活物件组件）
2. **主布局与全局反馈**：
   - `src/components/layout/AppLayout.tsx`（挂载 `<CPencilDefs />`，优化干净亮白侧边栏与底栏质感，不新增导航项）
   - `src/components/layout/AppNavigation.tsx`（将文字方块升级为统一柔和线性图标，保持全部路由与结构不变）
   - `src/features/dashboard/components/KarmaFeedback.tsx`（在打卡/操作反馈条中融入轻量 `C2Stamp`，保留完整撤销逻辑）
3. **L1 今日页与 L2 票据弹窗**：
   - `src/features/dashboard/components/TodaySummary.tsx`（升级为晨光暖白卡片 + `C2MorningScene` + 开放枝叶，保留原有问候、Karma 汇总、手机端紧凑版与月历交互）
   - `src/features/dashboard/components/HabitPlanCard.tsx`（应用 `.sd-card-bright`）
   - `src/features/dashboard/components/ActiveVisionsCard.tsx`（应用 `.sd-card-quiet` 形成视觉主次）
   - `src/features/dashboard/components/TodayTimeline.tsx`（应用 `.sd-card-quiet` 并保持现有时间线详情/编辑/删除全部逻辑）
   - `src/features/records/components/RecordDetailDialog.tsx`（修复 404 印章，升级为 `C2Stamp` / `C2PostmarkStamp` 柔边印章）
4. **L2 周/月报页**：
   - `src/features/weekly-report/LifeWeeklyReportPage.tsx`（封面采用 `.sd-hero-sunlit` + `C2WeeklyHorizonScene`；数据章节采用 `.sd-card-bright` 并在周视图峰顶加轻小太阳；Karma 积累卡使用 `C2LifeObject("seed-growth")` + `C2Stamp("悄悄长大")`；周/月记区使用 `.sd-journal-paper` + `.sd-washi-tape`）
5. **L3 收获页与花束资产**：
   - `src/features/shop/ShopPage.tsx`（顶部 Karma 横幅升级为 `.sd-harvest-hero` + `C2HarvestCornerScene`；愿望卡用 `.sd-card-bright`；待实现奖票用 `.sd-ticket-paper` + 左右撕口 + `C2PostmarkStamp`；已实现列表含 `C2Stamp("已实现")`；空状态用 `C2EmptyGardenScene`；插花工坊左卡用 `.sd-ticket-paper`）
   - `src/features/shop/ShopArtwork.tsx`（`WishArtwork` 升级为 5 类 C2 柔边彩铅生活物件；`FlowerArtwork` 与 `BouquetPreview` 升级为统一 C2 柔边彩铅花材与丝带，完整保留 3 种包法/纸材/丝带数据映射）
6. **补充批次（用户确认延展）：全站 PC 居中 + 习惯 / 愿景 / 记录 / 时间线 / 设置迁移**：
   - `src/components/layout/AppLayout.tsx`（PC 端以 `md:pl-64` 包裹层 + `main` `mx-auto`，解决原 `mx-auto` 与 `md:ml-64` 冲突导致主页靠左的问题）
   - `src/features/habits/{HabitsPage.tsx,components/HabitCard.tsx}` & `src/features/visions/VisionsPanel.tsx`（L1 纯白主卡 + 柔边彩铅空状态与达成印章）
   - `src/features/records/{components/WeeklyReportCard.tsx,components/RecordsSummaryCards.tsx,components/RecordsList.tsx}` & `src/features/timeline/TimelinePage.tsx`（L1 纯白主卡 + 周报入口卡预览 `.sd-hero-sunlit` 与远山景）
   - `src/features/account/AccountSettingsCard.tsx` & `src/features/settings/components/{SettingsThemeCard,SettingsTimerPushCard,SettingsStatsCard,SettingsTagCard,SettingsCategoryCard,SettingsBackupCard,SettingsAboutCard}.tsx`（L0 统一 `.sd-card-bright` 干净卡片，零多余装饰）

### 严禁改动范围

- `src/stores/**`、`src/lib/**`、`src/types/**`、`server/**`、`src/components/QuickExpenseModal.tsx`、`package.json`、`src/app/router.tsx` 及所有已有未提交业务改动。

---

## 验收场景

1. **视觉与主题一致**：今日、周报、收获三页均符合已确认的 A+B+C2 柔边彩铅风格；切换五套主题无文字低对比度或发灰发暗问题。
2. **业务零回归**：今日打卡/计时/愿景推进/查看票据弹窗、周报周月切换/分类展开/反思保存、收获愿望增删改/兑换奖票/标记已实现/插花搭配解锁均可正常使用。
3. **404 资产清零**：`RecordDetailDialog` 的纸纹与习惯印章不再请求不存在的 `/journal_card_assets/*`。
4. **工程检查通过**：`pnpm lint`、`pnpm typecheck`、`pnpm build`、`pnpm test:server` 及已有前端测试全部通过；实机浏览器桌面端与移动端无布局异常。
