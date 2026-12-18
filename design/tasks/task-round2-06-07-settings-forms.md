# 任务交接单：Round 2 第三批次 — Task 06（设置页面信息架构）与 Task 07（表单与移动端弹窗精修）

- **状态**：已确认，可实现
- **依据规格**：[mobile-ux-polish-round2.spec.md](file:///e:/0Project/item/karma-loop-v3/design/mobile-ux-polish-round2.spec.md)
- **待确认问题**：无

---

## 规则编号与要求

- **R2-SET-01（五分组信息架构与二级子页）**：将超长平铺的 `/settings` 拆分为「账号管理、个性化、生活管理、数据与安全、关于应用」五组入口；移动端采用「分组首页 → 二级配置子页（`← 返回设置`）」，桌面端采用「左侧分组导航 + 右侧实时配置面板」双栏结构，通过 `?section=` 同步浏览器历史。
- **R2-SET-02（主题配色与图标画风独立预览页）**：主题颜色与图标画风各自拥有独立二级页面与顶部实时预览区，直观展示配色层级与柔彩画风切换效果；100% 保留原有账号、标签、分类、计时推送、服务端增量备份、JSON/CSV 备份导出与关于应用全部能力。
- **R2-FORM-01（新建习惯表单视觉权重精修）**：保留 `HabitFormModal` 全部核心字段与「更多设置」折叠结构，弱化「习惯说明」等非核心字段的边框与视觉权重，为「更多设置」补充当前默认摘要提示。
- **R2-FORM-02（统一移动端 Bottom Sheet、滚动与键盘安全区规范）**：抽出共享 `useVisualViewport` 钩子，统一移动端弹窗/表单（`HabitFormModal`、`QuickExpenseModal`、`QuickEventModal`、`QuickTimerModal`、`VisionFormModal`、`RecordEditModal`）为移动端底部抽屉（`items-end rounded-t-2xl`）、可视视口高度自适应（键盘弹出不顶飞）、中部独立滚动（`min-h-0 flex-1 overflow-y-auto overscroll-contain`）与底部安全区常驻保存栏（`pb-[max(0.875rem,var(--kl-safe-bottom))]`）；桌面端保持居中弹窗。

---

## 允许修改范围

- `src/features/settings/SettingsPage.tsx`
- `src/features/settings/components/SettingsThemeCard.tsx`
- `src/features/settings/components/SettingsArtPackCard.tsx`
- `src/lib/useVisualViewport.ts`（新增：共享 `visualViewport` 钩子）
- `src/features/habits/components/HabitFormModal.tsx`
- `src/components/QuickExpenseModal.tsx`
- `src/components/QuickEventModal.tsx`
- `src/components/QuickTimerModal.tsx`
- `src/features/visions/VisionFormModal.tsx`
- `src/features/records/components/RecordEditModal.tsx`

不修改业务校验规则、存储结构或数据导出逻辑。

---

## 验收场景

1. `/settings` 移动端首页高度由 `3681px` 收敛为紧凑的一屏五分组入口列表；点击各分组可进入对应二级子页并返回，标签/分类可直接呼出对应管理弹窗，数据备份与服务端版本备份 100% 可达。
2. 主题颜色与图标画风二级页均带顶部实时预览，切换主题/画风立即更新预览与全站样式。
3. 新建习惯弹窗与核心速记/编辑弹窗在移动端均采用底部抽屉规范，支持独立滚动与底部安全区保存按钮常驻可见，`HabitFormModal` 非核心字段视觉权重更克制。
4. `320 / 375 / 390 / 430 / 768 / 1023 / 1024 / 1280px` 八断点均无横向溢出；`eslint`、`typecheck`、`build` 与全部前后端单元测试通过。
