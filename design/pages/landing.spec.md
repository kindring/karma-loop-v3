# Page Spec: Karma Loop 公开官网与路由守卫规格

> **关联 Intent**：`design/pages/landing.intent.md`  
> **阶段状态**：待确认（确认后方可用于编码实现）

---

## 1. 规则编号总览

| 规则编号 | 类别 | 核心约束 |
| --- | --- | --- |
| `LAND-ROUTE-001` | 路由结构 | 统一在 React Router 下管理公开路由（`/`、`/login`、`/register`、`/about`、`/guide`、`/privacy`）与受保护业务路由（`/today`、`/habits`、`/records`、`/records/weekly`、`/timeline`、`/shop`、`/settings`） |
| `LAND-ROUTE-002` | 登录守卫与返回地址 | 未登录访问受保护路由必须重定向至 `/login?redirect=<encodedTarget>`；登录成功后仅跳转经白名单校验的站内相对路径，否则回落 `/today` |
| `LAND-ROUTE-003` | 已登录访问根路径 | 已登录用户访问 `/` 时默认重定向 `/today`（若携带 `?view=home` 允许回看官网，且顶栏 CTA 显示「进入今日工作台」） |
| `LAND-ROUTE-004` | 公开路由非阻塞渲染 | Web 端访问 `/`、`/about`、`/guide`、`/privacy` 时不得被 `GET /api/session` 阻塞为全屏「正在加载…」，应直接渲染公开内容并在后台静默探测会话 |
| `LAND-NATIVE-001` | Android 原生隔离 | `isNativeApp() === true` 时不渲染长版宣传官网；未登录且未选择离线时直接渲染精简欢迎与登录/离线页（`/login`），保留现有离线模式、服务器地址切换与 Keystore Token 机制 |
| `LAND-PERF-001` | 首屏懒加载分包 | 公开官网壳（`PublicLandingPage` 及子页）不得静态导入 `AppLayout`、`DashboardPage`、`HabitsPage`、`RecordsSectionPage`、`ShopPage`、`SettingsPage`、`usePrototypeStore`；登录后工作台必须通过 `React.lazy` 独立拆包 |
| `LAND-PERF-002` | 图片与资源加载 | 非首屏图片一律设置 `loading="lazy"` 与 `decoding="async"`，显式声明 `width`/`height` 或 `aspect-ratio` 防止 CLS 布局偏移；不预先请求未使用的整套 art-pack manifest |
| `LAND-SEO-001` | 元信息与数据隔离 | 补齐 `title`、`meta[name="description"]`、`og:title`、`og:description`、`og:type`、`og:url`、`og:image`；公开页禁止渲染任何个人账号字段、Cookie 状态数据或私有统计 |
| `LAND-A11Y-001` | 响应式与触控 | 覆盖桌面（`>=1024px`）、平板（`640–1023px`）、手机（`<640px`）三档布局；所有可点击按钮与链接触控热区高度 `>=44px`；移动端禁止横向溢出 |
| `LAND-COMPAT-001` | 业务接口零破坏 | 不修改 KL-S01（`server/routes/sync.mjs`、`src/lib/accountSync.ts`）、KL-A01（`server/routes/actions.mjs`）、KL-D01（`server/routes/device.mjs`）的接口协议与同步生命周期 |

---

## 2. 路由守卫与 `redirect` 校验伪代码

```ts
// LAND-ROUTE-002: Allowlist-based safe internal redirect validator
const PROTECTED_ROUTE_PREFIXES = [
  '/today',
  '/habits',
  '/records',
  '/timeline',
  '/shop',
  '/settings',
] as const

export function sanitizeRedirectPath(raw: string | null | undefined): string {
  if (!raw) return '/today'
  const trimmed = raw.trim()
  // Reject empty, protocol-relative, backslash, control chars, or encoded slashes/backslashes
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /[\u0000-\u001f\u007f]/.test(trimmed) ||
    /%2f|%5c/i.test(trimmed)
  ) {
    return '/today'
  }
  let parsed: URL
  try {
    parsed = new URL(trimmed, 'https://karma.local')
  } catch {
    return '/today'
  }
  if (parsed.origin !== 'https://karma.local') return '/today'
  const normalizedPath = parsed.pathname.replace(/\/+$/, '') || '/'
  if (normalizedPath === '/login' || normalizedPath === '/register') return '/today'
  const allowed = PROTECTED_ROUTE_PREFIXES.some(
    (prefix) => normalizedPath === prefix || normalizedPath.startsWith(`${prefix}/`),
  )
  if (!allowed) return '/today'
  return `${parsed.pathname}${parsed.search}${parsed.hash}`
}

// Route resolution matrix
function resolveGuard({ pathname, search, isNative, authStatus }) {
  const isProtected = /^\/(today|habits|records|timeline|shop|settings)(\/|$)/.test(pathname)
  const isAuthPage = pathname === '/login' || pathname === '/register'
  const isPublicLanding = pathname === '/'

  if (isNative) {
    if (authStatus === 'unauthenticated' && !isAuthPage) {
      return { redirect: '/login' }
    }
    if (authStatus === 'authenticated' && (isPublicLanding || isAuthPage)) {
      return { redirect: '/today' }
    }
    return { allow: true }
  }

  // Web / PWA
  if (isProtected) {
    if (authStatus === 'checking') return { render: 'SessionLoadingShell' }
    if (authStatus === 'unauthenticated') {
      const target = encodeURIComponent(`${pathname}${search}`)
      return { redirect: `/login?redirect=${target}` }
    }
    return { allow: true }
  }

  if (isAuthPage && authStatus === 'authenticated') {
    const params = new URLSearchParams(search)
    return { redirect: sanitizeRedirectPath(params.get('redirect')) }
  }

  if (isPublicLanding && authStatus === 'authenticated') {
    const params = new URLSearchParams(search)
    if (params.get('view') !== 'home') {
      return { redirect: '/today' }
    }
  }

  return { allow: true }
}
```

---

## 3. 代码分割与模块边界设计（`LAND-PERF-001`）

```text
src/app/
├── App.tsx                  # 轻量入口：AuthSessionProvider + RouterProvider（不静态引入工作台页面与 store）
├── router.tsx               # 路由定义：公开路由直接/轻懒加载；工作台路由整体 React.lazy(() => import('./AuthenticatedAppShell'))
├── AuthenticatedAppShell.tsx # 仅在已登录时加载：AppLayout、usePrototypeStore、useArtPackStore、SSE 同步、NativeUpdateBanner
└── AccountContext.tsx       # 保持接口不变

src/features/landing/
├── LandingPage.tsx          # 8-Section 公开官网主页面
├── LandingLayout.tsx        # 公开页统一顶栏 + 页脚（复用 BeianFooter）
├── AboutPage.tsx            # /about（复用 APP_LEGAL_INFO + APP_CHANGELOG）
├── GuidePage.tsx            # /guide（5 步上手与常见问题）
├── PrivacyPage.tsx          # /privacy（如实说明账号、同步与备份）
└── landingContent.ts        # 集中管理文案、功能映射与路线图状态标签
```

**不变量**：
1. 打包后执行 `pnpm build`，检查 `dist/assets/` 产物：公开官网入口 chunk 中不得包含 `usePrototypeStore`、`LifeWeeklyReportPage`、`ShopPage`、`HabitsPage`、`RecordsPage` 等工作台业务代码。
2. 未登录访问 `/` 时，网络面板不应触发 `/api/data`、`/api/data/bootstrap`、`/api/sync/events` 等受保护业务接口；仅允许 `GET /api/session`（静默判断登录态）与 `GET /api/releases/latest?channel=stable`（公开 APK 版本信息）。

---

## 4. 视觉与响应式布局规格（`LAND-A11Y-001`）

- **色彩与字体**：严格沿用 `src/styles/global.css` 默认 `classic-green` 主题变量：
  - 页面底色 `--color-page: #f4f5f0`
  - 卡片底色 `--color-card: #ffffff` / 柔和底 `--color-subtle: #eef1ea`
  - 主强调色 `--color-accent: #5e7d68` / 深绿 `--color-accent-strong: #3f5f4a` / 浅绿底 `--color-accent-soft: #e4ece4`
  - 主文字 `--color-text-primary: #25302a` / 次文字 `--color-text-secondary: #657069` / 弱文字 `--color-text-muted: #8b948f`
  - 标题字体 `.sd-editorial-heading`（`Songti SC / Noto Serif SC / Georgia`）与正文字体（`PingFang SC / Microsoft YaHei / Noto Sans SC`）
- **视觉克制守则**：
  - 禁止大面积霓虹/紫色 SaaS 渐变、毛玻璃重重叠层、重阴影（仅允许现有 `--sd-shadow-calm` 与 `--sd-shadow-hero`）。
  - 版心最大宽度 `max-w-6xl`（1152px），区块垂直间距桌面 `py-20`（80px）、移动端 `py-12`（48px），保持宽松留白。
- **三端断点行为**：
  - **桌面端（`>=1024px`）**：Hero 左右双栏（左文右实景组合图）；核心功能 4 列×2 行或 2 列×4 行卡片网格；一日时间线横向/交替双列排布；顶栏显示完整 5 项锚点导航。
  - **平板端（`640px–1023px`）**：Hero 上下或紧凑双栏；核心功能 2 列网格；顶栏隐藏部分次要锚点或折叠。
  - **手机端（`<640px`）**：全单列堆叠；顶栏仅保留 Logo + `登录` + `开始使用`（触控高度 `>=44px`）；Hero 主副按钮全宽或自适应折行不挤压；产品截图优先展示移动端实景或居中自适应卡片；正文不出现单词/中文标点异常截断，无水平滚动条。

---

## 5. SEO 与 Open Graph 规格（`LAND-SEO-001`）

`index.html` 需更新为：
- `<title>Karma Loop · 习惯循环 — 认真生活，自在成长</title>`
- `<meta name="description" content="Karma Loop（习惯循环）是一款温和、可持续的个人生活秩序与成长工具，将习惯养成、愿景计划、专注计时、生活记录、极简记账、Karma 积分、心愿商城与周期回顾自然连接。" />`
- `og:type="website"`、`og:site_name="Karma Loop"`、`og:title`、`og:description`、`og:url="https://karma.kindring.cn/"`、`og:image="https://karma.kindring.cn/og-cover.png"`
- `twitter:card="summary_large_image"`

PWA `public/manifest.webmanifest`：
- `start_url`: `"/today"`（使已安装的 PWA 图标直接打开工作台；未登录自动跳 `/login?redirect=%2Ftoday`）
- `name`: `"Karma Loop · 习惯循环"`，`short_name`: `"习惯循环"`（保留中文短名以适配桌面图标宽度）
