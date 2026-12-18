# 任务交接单：手机端紧凑首页

## 任务状态

- [x] 已完成（用户于 2026-11-05 确认后实现）。

## 待确认问题

- 无。

## 关联规则

- `design/pages/today.intent.md`：`TODAY-M-005` 至 `TODAY-M-008`。
- `design/pages/today-mobile.spec.md`：`TM-005` 至 `TM-008`、`AC-TM-005`、`AC-TM-006`。

## 允许修改范围

- 上述 Intent、Spec、本交接单。
- `src/features/dashboard/DashboardPage.tsx`、`components/TodaySummary.tsx`、`HabitPlanCard.tsx`、`HabitProgressRing.tsx`、`HabitItem.tsx` 的手机布局与文案。
- `src/styles/global.css` 中打卡按钮及本页必要的手机样式。
- 与手机视口密度和可点击性直接相关的必要测试。

## 验收场景

- `AC-TM-005`、`AC-TM-006`；手机 Karma 始终可见且打卡后更新。
- TypeScript、改动文件 ESLint、生产构建通过。

## 复杂度升级门

- 当前问题：手机端欢迎区和全宽打卡按钮占用过多高度，首屏显示的习惯入口少。
- 对应需求：用户要求手机首页尽量多展示打卡按钮，同时保持轻巧。
- 最简单方案不足：只缩小文字不会收回 Karma 独立整行、半圆图与每条按钮下移的占高。
- 不升级后果：用户需频繁滚动才能完成当天常用打卡。
- 范围控制：仅调整手机端视觉密度，不改变习惯进度算法、数据或桌面布局。

## 实现与检查

- 手机欢迎区合并为一行，简短问候与今日 Karma 同时可见；半圆天数环缩小，保留可点击日期热区。
- 习惯信息与短文案按钮在同一行，手机端按钮保持 44px 高；保留桌面端原有按钮文案与尺寸。
- Headless Chromium 用 5 条习惯在 390×844、375×812、320×720 检查：三档首屏均可见全部 5 个按钮，页面无横向滚动，按钮不与底部导航或快捷记录入口重叠。打卡后 Karma 更新；1280px 桌面维持双栏。
- Prettier、改动文件 ESLint、TypeScript 与 Vite 生产构建通过。
