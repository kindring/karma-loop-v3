# 任务交接单：手机端首页布局修正

## 任务状态

- [x] 已完成（用户于 2026-11-05 确认后实现）。

## 待确认问题

- 无。

## 关联规则

- `design/pages/today.intent.md`：`TODAY-M-001` 至 `TODAY-M-003`。
- `design/pages/today-mobile.spec.md`：`TM-001` 至 `TM-003`、`AC-TM-001` 至 `AC-TM-003`。

## 允许修改范围

- 上述 Intent、Spec、本交接单。
- `src/features/dashboard/DashboardPage.tsx`、`components/TodaySummary.tsx`、`HabitPlanCard.tsx`、`HabitItem.tsx`、`HabitProgressRing.tsx`、`TodayTimeline.tsx` 中必要的布局类名。
- `src/components/layout/AppLayout.tsx` 与 `src/styles/global.css` 中与手机宽度及打卡按钮有关的样式。
- 与移动端可见性直接相关的验证脚本或测试。

## 验收场景

- `AC-TM-001` 至 `AC-TM-003`；TypeScript、改动文件 ESLint、构建通过。

## 复杂度升级门

- 当前问题：用户在手机上看到欢迎区过小偏位、习惯打卡卡片部分落在屏幕外。
- 对应需求：手机端首页完整适配。
- 最简单方案不足：仅缩小字体不能解决网格最小内容宽度和打卡行按钮占宽。
- 不升级后果：打卡按钮不可见或难以触及。
- 范围控制：只调整响应式布局，不变更数据与交互规则。

## 实现与检查

- 手机端欢迎区改为纵向居中，问候语使用标题字号；首页网格允许收缩，打卡按钮在手机端排到习惯信息下方。
- Headless Chromium 使用独立内存数据检查 320px、375px、390px：页面无横向滚动，欢迎区、半圆环、打卡卡片及按钮边界全部位于视口内。
- TypeScript、改动文件 ESLint 与生产构建通过。
