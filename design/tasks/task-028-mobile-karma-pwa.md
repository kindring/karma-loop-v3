# 任务交接单：手机今日 Karma 与 PWA 安装

## 任务状态

- [x] 已完成（用户于 2026-11-05 确认后实现）。

## 待确认问题

- 无。

## 关联规则

- `design/pages/today.intent.md`：`TODAY-M-004`。
- `design/pages/today-mobile.spec.md`：`TM-004`、`AC-TM-004`。
- `design/features/pwa.intent.md`：`PWA-INT-001` 至 `PWA-INT-003`、`AC-PWA-001` 至 `AC-PWA-003`。
- `design/features/pwa.spec.md`：`PWA-001` 至 `PWA-004`、`AC-PWA-S-001` 至 `AC-PWA-S-003`。

## 允许修改范围

- 上述 Intent、Spec、本交接单及 PWA 部署说明。
- `src/features/dashboard/components/TodaySummary.tsx` 中今日 Karma 的手机布局。
- `index.html`、`public/` 中清单与图标资产、构建所需的最少配置。
- 与清单字段、图标尺寸和今日 Karma 可见性直接相关的必要测试。

## 验收场景

- 手机端今日 Karma 值包括 0 完整显示；既有打卡更新逻辑不变。
- 生产构建包含有效清单及 192px、512px 图标；路由与登录行为不变。
- TypeScript、改动文件 ESLint、构建和必要检查通过。

## 复杂度升级门

- 当前问题：手机首页今日 Karma 信息不明显；站点缺少可安装应用所需的清单与图标。
- 对应需求：用户明确要求修正今日点数显示、设计为 PWA。
- 最简单方案不足：仅改 HTML 标题不能提供独立窗口和平台图标。
- 不升级后果：手机用户仍无法明确看到今日点数，也不能以应用形态添加到主屏。
- 范围控制：保留现有服务端数据模型，不增加离线同步和新依赖。

## 实现与检查

- `TM-004`：手机端以独立区块显示“今日 Karma”及实时数值，`0` 与负数格式正确；桌面端保留总分与今日分值。
- `PWA-001`、`PWA-002`：HTML 引用 `public/manifest.webmanifest`、SVG favicon 与 Apple touch 图标；清单使用 192px、512px PNG，起始地址和范围为 `/`，独立窗口显示。
- `PWA-003`、`PWA-004`：部署说明写明 HTTPS 与 Secure Cookie 条件；不缓存账号 API 或实现离线写入。
- 320px、375px、390px 浏览器视口均显示今日 Karma `0`；测试打卡后更新为 `+5`。
- 图标实测尺寸为 180px、192px、512px；生产构建输出清单与图标，服务端测试确认正确提供资源及 Manifest MIME 类型。
- 服务端测试 7/7、TypeScript、改动文件 ESLint、Prettier 与 Vite 生产构建通过。实际手机安装需部署到 HTTPS 域名后验证。
