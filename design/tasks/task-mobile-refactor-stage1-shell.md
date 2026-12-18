# 任务交接单：移动端布局重构 · 阶段 1（全局导航、安全区与 FAB 治理）

- **状态**：已确认，可实现（用户已批准启动阶段 1，完成后须先进行视觉验收再进入阶段 2）
- **待确认问题**：无
- **依据规格**：`design/mobile-layout-refactor.spec.md` 第 1、2、3 节（阶段 1）与第 4 节功能可达性核对

## 允许修改范围（严格限定全局 Shell，不改业务页面组件）
- `index.html`（viewport 补齐 `viewport-fit=cover`）
- `src/styles/global.css`（统一 `--kl-safe-bottom`、`--kl-bottom-nav-height`、`--kl-content-pb`、`--kl-fab-bottom` 变量并对齐 `.karma-feedback` `< 1024px` 偏移）
- `src/components/layout/AppLayout.tsx`（使用统一底部安全区留白变量与底栏高度）
- `src/components/layout/AppNavigation.tsx`（弱化移动端底栏大块选中背景，改为轻量小底托 + 微圆点；桌面侧边栏保持不变）
- `src/components/layout/QuickActionFAB.tsx`（使用统一 `--kl-fab-bottom` 变量、修复 `768–1023px` 改用 `lg:` 断点、按路由克制显隐、路由变化自动收起菜单、修复 `useEffect` 依赖数组）

## 验收场景与交付清单
1. 改造前先建立基准截图，改造后同尺寸对照验收（覆盖 `/today`、`/habits`、`/records/weekly` 等典型页面）。
2. 全 8 个断点验证：`320px`、`375px`、`390px`、`430px`、`768px`、`1023px`、`1024px`、`1280px`：
   - 无横向溢出；
   - `768–1023px` 区间 FAB 位于底栏上方不重叠；
   - `1024px` 与 `1280px` 桌面侧边栏布局正常无回归；
   - `/records/weekly` 与 `/settings` 隐藏 FAB；`/habits` 与 `/shop` 在 `< 1024px` 隐藏 FAB 且原快捷操作可达；
   - 移动端底栏选中态轻盈克制，iOS `viewport-fit=cover` 与 Safe Area 变量生效。
3. 执行 `pnpm test:server`、`pnpm lint`、`pnpm typecheck`、`pnpm build` 并交付 6 项完整验收报告后暂停，等待用户视觉验收。
