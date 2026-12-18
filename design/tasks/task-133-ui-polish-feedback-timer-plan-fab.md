# 任务交接单：Web 与 App 四项体验精修（提示位置、计时选时长、首页切计划、全局添加按钮）

- **状态**：已确认，可实现（用户实测手机 App 后明确提出 4 项 UI 调整，Web 与 App 同步生效）
- **待确认问题**：无
- **规则编号**：`UI-POLISH-001` – `UI-POLISH-004`

## 允许修改范围
- `src/styles/global.css`（`UI-POLISH-001`：`.karma-feedback` 改至页面上半部分显示，避开右下角 `+` 快速添加按钮并兼容 `--kl-safe-top`）
- `src/lib/timerDurationPrefs.ts`（新增：`UI-POLISH-002` 本地记录上一次选择的计时时长）
- `src/components/QuickTimerModal.tsx`（`UI-POLISH-002`：点击时长直接展示数字自定义输入框 + 上一次时长 + 默认推荐 + 手动结束）
- `src/components/TimerHabitAction.tsx`（`UI-POLISH-002`：移除二级自定义弹窗，点击时长直接弹出含数字输入框 + 上一次时长 + 默认推荐的轻量选择面板）
- `src/features/dashboard/components/HabitPlanCard.tsx`（`UI-POLISH-003`：多计划时支持卡片左右滑动切换、轻箭头切换及底部可点击小圆点指示器）
- `src/components/layout/QuickActionFAB.tsx`（`UI-POLISH-004`：习惯页 `/habits` 与收获页 `/shop` 保持显示 `+` 快速添加按钮，设置页 `/settings` 不显示）

## 验收场景
1. `UI-POLISH-001`：移动端与桌面端打卡/记账成功提示均在页面上半部分弹出，完全不遮挡右下角 `+` 添加按钮，且不被状态栏安全区裁切。
2. `UI-POLISH-002`：快捷计时与习惯计时点击时长后直接出现默认推荐时长、上一次使用的时长与可直接输入数字的自定义分钟框，无需先点「自定义」再弹二级框。
3. `UI-POLISH-003`：存在 2 个及以上有效习惯分组（多计划或计划+独立习惯）时，首页计划卡片支持触控左右滑、轻点左右箭头或点小圆点切换，底部以小圆点标识当前计划；仅 1 个分组时不显示多余圆点。
4. `UI-POLISH-004`：`/today`、`/habits`、`/records`、`/shop` 均显示 `+` 快速添加按钮，`/settings` 不显示。
5. ESLint、`pnpm typecheck`、`pnpm build`、相关单测与 `pnpm cap:sync` 全通过。
