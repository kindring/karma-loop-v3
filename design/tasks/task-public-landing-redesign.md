# 任务交接单：Karma Loop 未登录公开官网与产品宣传页面改造

- **状态**：已确认，可实现（用户已审阅批准 Q1–Q4 及文案/布局/路由细化要求，批准进入编码并先部署 Staging 审查，不直接发布生产环境）
- **依据规格**：`design/pages/landing.intent.md`、`design/pages/landing.spec.md`
- **视觉原型**：`design/previews/landing/desktop.html`、`design/previews/landing/mobile.html`
- **对应规则编号**：`LAND-ROUTE-001`、`LAND-ROUTE-002`、`LAND-ROUTE-003`、`LAND-ROUTE-004`、`LAND-NATIVE-001`、`LAND-PERF-001`、`LAND-PERF-002`、`LAND-SEO-001`、`LAND-A11Y-001`、`LAND-COMPAT-001`

---

## 1. 目标与边界

### 本期目标
1. 将根路径 `/` 改造为完整的 8 区域公开产品官网（品牌、理念、8 项真实核心功能、一日生活场景、回顾成长、多端体验与路线图透明标注、个人数据归属、底部 CTA 与真实可用页脚链接）。
2. 将公开路由与受保护业务路由统一收拢至 React Router，补齐受保护路径重定向至 `/login?redirect=...` 及登录后安全返回机制，修复登录/注册 URL 脱节问题。
3. 通过 `React.lazy` 隔离公开官网壳与已登录业务工作台（`AuthenticatedAppShell`），确保未登录访客不提前下载工作台业务依赖，也不阻塞于全屏会话加载白屏。
4. 保持 Android 原生 App（Capacitor）未登录时的精简欢迎/登录/离线入口，不强制加载长版宣传官网。
5. 补齐 `index.html` 的 SEO / Open Graph 元信息与 `manifest.webmanifest` 的 PWA 启动路径适配。

### 明确不做（范围边界）
- **严禁修改** KL-S01（`server/routes/sync.mjs`、`server/sync-*.mjs`、`src/lib/accountSync.ts`）、KL-A01（`server/routes/actions.mjs`、`server/action-service.mjs`）、KL-D01（`server/routes/device.mjs`、`server/device-service.mjs`）的既有接口协议与同步状态机。
- 不修改登录后 `/today`、`/habits`、`/records`、`/records/weekly`、`/shop`、`/settings` 的业务交互与视觉布局。
- 不在本轮新增后端新接口，不引入额外第三方动画/UI 库依赖，不直接发布生产环境。

---

## 2. 已确认决议（待确认问题已清空）

- **Q1（已确认）**：采用方案 A。已登录用户访问 `/` 默认进入 `/today`，支持 `/?view=home` 主动回看官网；设置页保留「产品官网」入口；使用非敏感本地会话提示减少已登录访问 `/` 时的官网闪烁，最终认证仍由服务端确定。
- **Q2（已确认）**：首期实现 `/about`、`/guide`、`/privacy` 三个公开静态页面，版本信息优先复用现有发布信息，不硬编码重复维护。
- **Q3（已确认）**：使用本地独立脱敏演示账号实拍生成真实产品截图（桌面 `/today`、移动 `/today`、生活时间线、生活周报、习惯日历与愿景进度），严禁包含真实个人数据或敏感配置。
- **Q4（已确认）**：改造前基线截图不作为实施阻塞条件；优先使用独立浏览器自动化实例完成截图与验证。
- **文案与布局细化（已确认）**：官网定位于「个人生活管理与成长记录工具」，弱化自律/效率/连续打卡导向，移除「三分钟热度」「克制消费」「自律兑现」等行为评判表达；核心功能通过「建立生活秩序 / 记录真实生活 / 在实践中成长」三大生活场景组织 8 项真实能力；`sanitizeRedirectPath` 采用真实受保护路由白名单校验。
- **发布范围（已确认）**：完成后先部署 Staging 供人工体验审查，不直接发布生产环境。

---

## 3. 允许修改范围（获批进入编码后生效）

### 路由与启动壳
- `src/app/App.tsx`：抽离会话状态管理，挂载统一 `RouterProvider`，不再静态导入工作台页面与 `usePrototypeStore`
- `src/app/router.tsx`：注册公开路由（`/`、`/login`、`/register`、`/about`、`/guide`、`/privacy`）与受保护工作台路由，接入路由守卫与 `sanitizeRedirectPath`
- `src/app/AuthenticatedAppShell.tsx`（新增）：承接登录后的数据水合、主题同步、`NativeUpdateBanner`、SSE 实时同步生命周期与 `AppLayout`
- `src/app/redirectGuard.ts`（新增）及 `src/app/redirectGuard.test.ts`（新增）：`sanitizeRedirectPath` 与路由守卫纯函数及单测

### 公开官网与登录页
- `src/features/landing/LandingPage.tsx`：按 `landing.intent.md` 与双端原型重写 8 大区域
- `src/features/landing/LandingLayout.tsx`（新增）：公开页统一顶栏、移动端精简导航与页脚（复用 `BeianFooter`）
- `src/features/landing/landingContent.ts`（新增）：集中存放文案、8 项功能与路线图状态数据
- `src/features/landing/AboutPage.tsx`、`GuidePage.tsx`、`PrivacyPage.tsx`（新增，按 Q2 确认结果落地）
- `src/features/account/AuthPage.tsx`：接入 React Router 导航（`/login`、`/register` 切换同步更新 URL、保留 `redirect` 参数、优化移动端「← 返回官网」触控热区 `>=44px`）
- `src/features/settings/components/SettingsAboutCard.tsx`：在关于卡片增加「产品官网（`/?view=home`）」真实可用入口

### 静态元信息与素材
- `index.html`：补齐 `title`、`description`、`og:*`、`twitter:card`
- `public/manifest.webmanifest`：调整 `start_url` 为 `/today`、`name` 为 `Karma Loop · 习惯循环`
- `public/landing/*.webp` 与 `public/og-cover.png`（新增）：脱敏实拍产品截图与社交分享封面

---

## 4. 验收标准

### A. 路由与登录流程（`LAND-ROUTE-001` ~ `LAND-ROUTE-004`）
1. 未登录访问 `/`：直接渲染 8 区域公开官网，无全屏「正在加载…」闪烁，页面不泄露任何账号数据。
2. 未登录直接访问 `/today`、`/habits`、`/records?view=timeline`：自动重定向至 `/login?redirect=...`；登录成功后精准返回原目标路径。
3. 恶意构造 `/login?redirect=//evil.com` 或 `/login?redirect=https://evil.com` 或 `/login?redirect=/login`：登录后一律安全回落至 `/today`。
4. 在官网点击「登录」URL 变为 `/login`，点击「开始使用」URL 变为 `/register`，浏览器前进/后退正常。
5. 已登录用户访问 `/` 按 Q1 最终确认策略生效；登出后 Web 端返回 `/`，不再残留旧账号数据与 SSE 连接。

### B. Android 原生客户端隔离（`LAND-NATIVE-001`）
6. 在原生环境（`isNativeApp() === true`）下，未登录启动直接显示精简欢迎/登录/离线入口，不加载长版营销官网；云端登录、离线模式、服务器地址切换与返回键行为无回归。

### C. 内容真实性与视觉质量
7. 官网 8 个区块完整呈现，展示截图均为真实脱敏软件界面，不含虚构功能。
8. Karma Hub 联动、InkTree 联动、Excel 账单导入等未正式发布能力均显式标注「开发中 / 规划中」；个人数据说明与实际代码能力完全一致。
9. 页脚所有链接（关于项目、使用指南、隐私与数据说明、版本信息、工信部备案链接）均真实可点击、无死链。

### D. 响应式、性能与 SEO（`LAND-PERF-001`、`LAND-PERF-002`、`LAND-SEO-001`、`LAND-A11Y-001`）
10. 在桌面（1440px）、平板（768px）、手机（390px）三种视口下布局清晰、无横向滚动条、中文换行自然、主要按钮触控高度 `>=44px`。
11. `pnpm build` 产物中，公开官网首屏 chunk 与已登录工作台业务 chunk 清晰分离；未登录访问 `/` 时 Network 面板不加载工作台业务 chunk，也不发起 `/api/data*`、`/api/sync/*` 请求。
12. 非首屏图片均带 `loading="lazy"` 与 `decoding="async"`，无明显 CLS 抖动。
13. `index.html` 包含完整有效的 `title`、`description` 与 Open Graph 标签，`/og-cover.png` 可正常访问（200 OK）。

### E. 工程与兼容性回归（`LAND-COMPAT-001`）
14. `pnpm typecheck`、`pnpm build`、`pnpm test:server` 及新增路由守卫单元测试全部通过。
15. 验证 KL-S01（SSE 同步）、KL-A01（动作接口）、KL-D01（局域网设备绑定）及 PWA 安装/推送未受影响。
