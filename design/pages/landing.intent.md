# Page Intent: Karma Loop 公开官网与未登录引导页（Landing）

> **阶段状态**：设计稿（待用户确认）  
> **规则依据**：`AGENTS.md`（最小充分原则）、`design/project.intent.md`、`design/soft-doodle-ui-spec.md`、`design/app/android-app.intent.md`

---

## 1. 存在目的与改造目标

- **[产品规则]** 公开根路径 `/` 是 Karma Loop 的正式产品官网与使用引导入口，承担**产品认知、理念传达、真实功能展示、日常场景代入及注册/登录引导**职责。
- **[产品规则]** 登录后路由 `/today` 继续作为个人生活工作台，职责与现有布局保持不变；公开官网不得复用登录后的左侧业务导航栏、底部业务 Tab 栏或高密度工作台数据卡片。
- **[产品规则]** 严禁宣传尚未正式上线的能力。所有展示功能必须与代码库真实实现一一对应；开发中或规划中的能力必须显式标记状态。
- **[产品规则]** Android 原生客户端（Capacitor）未登录时继续呈现精简欢迎与登录/离线入口，不强制加载长版营销官网。

---

## 2. 实施前审计报告（当前状态与问题分析）

### 2.1 基线截图采集状态

- **自动化截图阻塞说明**：本轮已尝试启动本地开发服务（`node server/index.mjs --dev`）并通过 Chrome DevTools 抓取桌面端（1440×900）与移动端（390×844）基线截图，但因宿主机 Chrome 未开启 Remote Debugging（缺少 `DevToolsActivePort`），暂未能自动落盘 PNG 截图。
- **补采方式**：在 Chrome 地址栏打开 `chrome://inspect/#remote-debugging` 开启远程调试后，可立即补采改造前 `/today`（未登录）桌面端与移动端基线截图存档至 `design/previews/landing/baseline/`。

### 2.2 代码级真实渲染与架构审计

通过审计 `src/app/App.tsx`、`src/app/router.tsx`、`src/features/landing/LandingPage.tsx`、`src/features/account/AuthPage.tsx`、`index.html`、`public/manifest.webmanifest` 与 `server/index.mjs`，当前未登录状态存在以下 7 类核心问题：

| 维度 | 当前真实实现 | 存在问题 |
| --- | --- | --- |
| **1. 未登录 `/today` 渲染行为** | `App.tsx` 先调用 `GET /api/session`；收到 `401` 后 `phase` 变为 `'login'`，**未挂载 `RouterProvider`**，而是根据 `authView`（初始非 `/login`、`/register` 一律为 `'landing'`）直接渲染旧版 `LandingPage.tsx` | 访问 `/today`、`/habits`、`/records` 等受保护路由时，地址栏仍停留在 `/today` 却渲染了旧宣传页，未跳转 `/login?redirect=...`；刷新或登录成功后无法可靠回到原目标深链接 |
| **2. 登录/注册 URL 脱节** | 点击旧 `LandingPage` 上的「登录」「立即开始」仅调用 `setAuthView('login' \| 'register')` | 浏览器 URL 不变化（仍停在 `/` 或 `/today`），无法直接分享 `/login`、`/register` 链接，也不支持浏览器前进/后退 |
| **3. 官网内容单薄、缺乏真实界面** | 旧 `LandingPage.tsx` 仅含 1 个 Hero 卡片（右侧放 `icon-512.png` + `C2MorningScene` 线稿）、4 张纯文字特性卡与 1 个底部 CTA | 缺少真实桌面/移动端产品截图，用户无法直观看见 Karma Loop 长什么样；缺少产品理念阐述、完整 8 项核心能力介绍、一日生活场景时间线、回顾成长展示、多端状态说明与个人数据能力说明 |
| **4. 首屏性能与包体耦合** | `App.tsx` 静态 `import { router } from './router'`，而 `router.tsx` 静态导入 `DashboardPage`、`HabitsPage`、`RecordsSectionPage`、`ShopPage`、`SettingsPage`、`LifeWeeklyReportPage` 及 `usePrototypeStore` | 未登录访客访问 `/` 时被迫下载完整业务工作台 JS 依赖；`App.tsx` 启动时还会先执行 `useArtPackStore.getState().ensureLoaded()` 并阻塞于 `GET /api/session` 的「正在加载…」白屏 |
| **5. SEO 与分享元信息缺失** | `index.html` 仅有 `<title>习惯循环</title>`，无 `meta description`、无 Open Graph（`og:title` / `og:description` / `og:image` / `og:type`）、无规范链接 | 微信/社交媒体/搜索引擎抓取时无有效摘要与分享封面 |
| **6. 移动端排版与触控细节** | 旧 `LandingPage` 顶部按钮区与 Hero 按钮区在小屏（390px）容易折成 3 行，且无锚点导航；`AuthPage` 顶部返回按钮为纯小字（`text-xs`，高度不足 44px） | 移动端视觉节奏偏紧，部分交互热区偏小 |
| **7. 品牌命名不统一** | `index.html` 与 `manifest.webmanifest` 写「习惯循环」，侧边栏写「Karma Loop」，旧官网同时混用「习惯循环（Karma Loop）」与「Karma Loop」 | 需明确统一对外主品牌为 **Karma Loop**（中文副名/备案名保留「习惯循环」） |

---

## 3. 路由与登录流程调整建议

### 3.1 完整路由表

| 路径 | 访客（未登录） | 已登录用户（Web/PWA） | Android 原生 App（Capacitor） |
| --- | --- | --- | --- |
| `/` | 渲染公开官网 `PublicLandingPage`（独立轻壳，不加载工作台 chunk） | 默认显示官网并在顶栏/首屏提供「进入今日工作台」主按钮，**或**自动跳转 `/today`（见待确认问题 Q1，默认推荐：**已登录访问 `/` 自动跳转 `/today`，并提供 `/?view=home` 或设置内「产品官网」入口可回看**） | 不渲染营销官网：已登录/已选离线直接进 `/today`；未登录直接进精简欢迎/登录页 `/login` |
| `/today` | 重定向至 `/login?redirect=%2Ftoday` | 进入个人生活工作台（`AppLayout` + `DashboardPage`） | 进入个人生活工作台 |
| `/habits`、`/records`、`/records/weekly`、`/timeline`、`/shop`、`/settings` | 重定向至 `/login?redirect=<encodedPathAndSearch>` | 进入对应业务页面（`/timeline` 保持重定向至 `/records?view=timeline`） | 进入对应业务页面 |
| `/login` | 渲染登录页（支持切换注册/找回密码，带「← 返回官网」链接） | 自动重定向至合法的 `redirect` 参数或 `/today` | 渲染精简欢迎 + 登录/注册/离线使用页（保留现有 `AuthPage` 原生能力） |
| `/register` | 渲染注册页（`AuthPage` 初始为 `register` 模式） | 自动重定向至合法的 `redirect` 参数或 `/today` | 渲染注册模式 |
| `/about`（可选） | 公开「产品理念与关于项目」静页（复用 `APP_LEGAL_INFO`、`APP_CHANGELOG`） | 可正常访问，顶栏提供「进入工作台」 | 可通过设置「关于」查看 |
| `/guide`（可选） | 公开「使用指南」静页（快速上手 5 步 + 常见问题） | 可正常访问，顶栏提供「进入工作台」 | 按需跳转或站内查看 |
| `/privacy`（建议补充） | 公开「隐私与数据说明」静页（如实说明账号、同步与本地备份机制） | 可正常访问 | 可在登录页/设置页查看 |
| `*`（未知路径） | 重定向至 `/` | 重定向至 `/today` | 未登录至 `/login`，已登录至 `/today` |

### 3.2 登录跳转与返回地址（`redirect`）流程

1. 访客直接访问受保护路由（如 `/records?view=timeline` 或 `/habits`）时，路由守卫重定向至 `/login?redirect=%2Frecords%3Fview%3Dtimeline`。
2. 登录或注册成功后，校验 `redirect` 参数：
   - 必须以单个 `/` 开头且不以 `//` 开头，不含协议头（防开放重定向漏洞）；
   - 不得指向 `/login`、`/register`；
   - 合法则 `navigate(redirect, { replace: true })`，否则 `navigate('/today', { replace: true })`。
3. 退出登录（`logout`）后：Web 端回到 `/`（公开官网），Android 原生端回到精简 `/login` 页。
4. 公开路径（`/`、`/about`、`/guide`、`/privacy`）**不阻塞渲染等待 `/api/session`**：首屏立即可见，后台静默探测会话；若已登录则按策略更新顶栏按钮或跳转 `/today`（不会把个人账号数据写入公开页 DOM 或静态 HTML）。

### 3.3 现有能力与接口兼容性保证

- **KL-S01（多端实时同步）**：`startRealtimeSync`、`reconcileCloudAccount`、`GET /api/sync/events`、`GET /api/data/diff`、Single Flight 与断线退避逻辑**完全不变**，仅在 `phase === 'ready'`（已登录工作台）挂载后启动。
- **KL-A01（统一动作协议）与 KL-D01（局域网设备发现与绑定）**：服务端路由与前端调用路径**完全不变**。
- **PWA（`manifest.webmanifest` + `push-sw.js`）**：建议将 `manifest.webmanifest` 的 `start_url` 调整为 `/today`（已安装 PWA 用户点击桌面图标直达工作台，未登录时由守卫平滑跳 `/login?redirect=%2Ftoday`）；`scope` 保持 `/`，`push-sw.js` 保持兼容。
- **Fastify 服务端**：`server/index.mjs` 已有非 `/api/*` 回退 `index.html` 的 SPA 逻辑，无需改动后端接口即可原生支持 `/login`、`/register`、`/about`、`/guide`、`/privacy`。

---

## 4. 官网 8 大区域正式产品文案

> 文案原则：克制、真诚、有生活温度；以“个人生活秩序与长期成长”为主线，不使用焦虑营销词、不自称“待办/打卡工具”，不虚构功能。

### 顶部导航栏（Header）
- **品牌标识**：图标 + **Karma Loop**（副标：`习惯循环`）
- **锚点导航（桌面端）**：`理念`（#philosophy） · `功能`（#features） · `一日场景`（#day-in-life） · `多端体验`（#platforms） · `数据归属`（#data）
- **右侧操作**：次按钮 `登录`（`/login`） · 主按钮 `开始使用`（`/register`，已登录态切换为 `进入今日工作台`）

---

### Section 1：产品首屏（Hero）
- **眉标（Eyebrow）**：`Karma Loop · 个人生活秩序与成长空间`
- **主标题（H1）**：`认真生活，自在成长。`
- **副标题**：`建立属于自己的生活秩序，让每一次行动与经历，都成为成长的积累。`
- **主要按钮**：`开始使用`（跳转 `/register`）
- **次要按钮**：`了解功能`（平滑滚动至 `#features`）
- **轻辅助提示（仅文本链接）**：`已有账号？直接登录` ·（若服务端有最新稳定版 APK，展示轻量标签 `Android 客户端 v1.0.8`）
- **右侧视觉**：真实 Karma Loop 桌面端 `/today` 工作台截图（主视图）+ 叠加右下角真实移动端 `/today` 竖屏截图（脱敏示例数据，展示今日习惯进度环、活动计时与今日时间线）。

---

### Section 2：产品理念（Philosophy）
- **区域眉标**：`产品理念`
- **主标题（H2）**：`生活不只是完成任务。`
- **导语**：`大多数工具把一天拆成待勾选的清单，勾完之后只剩空落落的列表。Karma Loop 想陪你做的，是看见生活本身的节奏。`
- **三段式理念卡片（配 `c2-soft-pencil` 手绘插画）**：
  1. **长期成长，而非短期冲刺**
     - `习惯不必每天满分。支持按日、按周与自定义周期安排节奏，允许补记、调整与休息，让可持续的小步前进取代三分钟热度。`
  2. **持续行动，留下可触摸的回响**
     - `无论是晨间饮水、专注阅读、一次克制的消费，还是认真记录的生活片段，都能通过你自定义的 Karma 标签获得温和的正向回馈。`
  3. **生活觉察，由你定义秩序**
     - `记账、计时、习惯与愿景原本就属于同一段生活。把它们收进同一条时间线，你不需要为了整理自己而同时维护四五个软件。`

---

### Section 3：核心功能（Core Features — 8 项已实现能力）
- **区域眉标**：`核心功能`
- **主标题（H2）**：`八个日常切面，收进一处安静的空间。`
- **副标题**：`每一项都来自真实日常的反复打磨，按需开启，互不打扰。`

| # | 功能名称 | 简短描述（正式文案） | 搭配素材 |
| --- | --- | --- | --- |
| 1 | **习惯养成** | 支持按日/周/月/自定义周期的独立习惯与习惯计划，支持计数与计时双模式、进度圆环、补签与全局热力日历。 | `c2-soft-pencil/habit-hydration-s6.svg` + 习惯页/进度环真实截图 |
| 2 | **愿景与计划** | 写下跨周或跨月的长期愿景，拆解阶段里程碑并在今日工作台随时推进，让日常琐碎始终对齐远方方向。 | `c2-soft-pencil/growth-generic-s6.svg` + 愿景卡片真实截图 |
| 3 | **时间管理** | 一键开启无标题或关联习惯的专注计时，支持中途暂停/继续与精确耗时统计，结束后自动沉淀进时间线。 | `c2-minimal-doodle/life-tomato-timer.webp` + 计时卡片真实截图 |
| 4 | **生活记录** | 随手记录灵感、运动、阅读或生活事件，自由搭配自定义标签与备注，并支持票据风详情卡回看。 | `c2-minimal-doodle/life-journal-heart.webp` + 事件详情卡真实截图 |
| 5 | **个人记账** | 少输入、少选择：只输金额即可保存。分类与标签彻底独立，支持大类/子类树、周期账单统计与快捷常用项。 | `c2-minimal-doodle/life-receipt-book.webp` + 记账弹窗/账单统计截图 |
| 6 | **Karma 积分** | 由你自定义标签赋予正向或提醒点数，把消费、事件与习惯自然联结，给每一次自律选择留下温柔反馈。 | `c2-soft-pencil/C2Stamp` / `life-sprout-seed.webp` + Karma 反馈提示截图 |
| 7 | **心愿商城** | 把积攒的 Karma 换成给自己的一杯咖啡、一场电影或一段无所事事的假期，让自律有看得见的兑现时刻。 | `karma-assets/bouquet.svg` + 心愿商城真实截图 |
| 8 | **周期回顾** | 自动聚合每周习惯完成度、时间投入、消费结构与生活事件，生成可手写复盘与导出 Prompt 的周度生活报告。 | `C2WeeklyHorizonScene` + 生活周报真实截图 |

---

### Section 4：使用场景（A Day With Karma Loop）
- **区域眉标**：`使用场景`
- **主标题（H2）**：`与 Karma Loop 一起度过一天。`
- **副标题**：`不需要刻意“使用软件”，只在生活发生的瞬间轻轻记下一笔。`
- **6 个生活时间线节点**：
  1. **`07:30 · 晨间习惯`** — 喝完第一杯温水、拉开窗帘，在今日看板轻点打卡，圆环向前迈出一小格。（图标：`life-water-glass.webp`）
  2. **`09:30 · 专注计时`** — 开启一段深度工作或学习计时，临时被打断时轻轻暂停，回到桌前继续累计。（图标：`life-laptop-desk.webp`）
  3. **`12:20 · 日常消费`** — 午饭后 3 秒记下一笔金额，顺手点选「自己做饭 / 健康饮食」标签，收获一小份正向 Karma。（图标：`life-lunch-box.webp`）
  4. **`19:00 · 阅读与运动`** — 晚饭后跑完 5 公里或翻开床头书，记录事件并关联长期愿景进度，让坚持落到实处。（图标：`life-book-open.webp`）
  5. **`22:15 · 晚间记录`** — 睡前翻一眼今日时间线，补记漏掉的习惯或写两句当日感受，平静结束今天。（图标：`life-lamp-warm.webp`）
  6. **`周日晚 · 周期回顾`** — 打开生活周报，看看这一周把时间和花销留给了什么，在心愿商城兑现一个小小奖励。（图标：`life-tea-cup.webp`）

---

### Section 5：回顾与成长（Reflection & Growth）
- **区域眉标**：`回顾与成长`
- **主标题（H2）**：`数据用来认识自己，而不是评判自己。`
- **副标题**：`没有排行榜，也没有红字警告。时间线、周报与愿景进度只为你保留一份诚实、安静的自我观察。`
- **三组真实界面展示（桌面端 Tab 或并排画廊，移动端横向滑动/竖排折叠）**：
  1. **全量生活时间线**：把打卡、计时、记账与生活事件按时间顺序收拢，支持筛选与按日/周/月回看。
  2. **周度生活报告**：汇总一周的行动轨迹与消费分布，写下本周小结，也可一键导出结构化复盘提示词。
  3. **长期愿景与习惯日历**：在跨月日历和阶段里程碑里，看见长期积累的真实轨迹，而非单日得失。

---

### Section 6：多端体验（Multi-Platform & Roadmap）
- **区域眉标**：`多端体验`
- **主标题（H2）**：`在你常用的屏幕上，保持同一份安静。`
- **当前可用端（3 张主卡片，明确标注「已上线」）**：
  1. **Web 网页端**（`已上线`）
     - `打开浏览器即可使用，大屏适合深度回顾、愿景整理与周报复盘；支持 5 套柔和主题与两套手绘图标包自由切换。`
  2. **PWA 桌面应用**（`已上线`）
     - `支持从桌面或手机浏览器一键“添加到主屏幕”，以独立窗口运行，并支持网页计时提醒推送。`
  3. **Android 原生客户端**（`已上线 · v1.0.8`）
     - `基于原生容器构建，支持纯本机离线使用、云端账号安全同步、原生状态栏适配与系统分享导出。`（提供真实 APK 下载入口）
- **持续演进与规划中（独立轻量提示条，严格诚实标注状态，不作为已发布卖点）**：
  - `开发中 / 内测中`：**Karma Hub 局域网桌面硬件联动**（设置页已内置局域网设备发现与配对入口，硬件固件持续打磨中）
  - `持续完善中`：**多端实时同步体验**（前台 SSE 失效通知与差量收敛已在 v1.0.8 启用，持续优化弱网与多端并发细节）
  - `规划中`：**InkTree 灵感联动**、**Excel / 账单文件批量导入**

---

### Section 7：个人数据（Your Data, Your Control）
- **区域眉标**：`个人数据`
- **主标题（H2）**：`你的生活记录，始终属于你自己。`
- **4 项基于真实代码实现的能力卡片**（不使用未实现的“端到端加密 / 零知识证明”等虚假承诺）：
  1. **独立账号隔离** — `每个账号拥有独立的数据空间，支持邮箱验证码注册与密码重置，个人记录不会暴露于任何公开页面。`
  2. **增量差量同步与离线可用** — `本地缓存优先启动，断网时仍可继续记录；恢复联网后自动差量同步，发生并发冲突时提供可视化对比选择。`
  3. **随时一键导入导出** — `支持将全部习惯、记录与流水随时导出为标准 JSON 全量备份或 CSV 行为明细，不受平台绑定。`
  4. **服务端增量备份机制** — `自托管与云端服务内置定时增量快照与恢复前自动保护点，降低误操作导致的数据风险。`

---

### Section 8：开始使用与页脚（Final CTA & Footer）
- **收尾行动区（配 `C2MorningScene` 手绘窗台插画）**：
  - **主标题**：`从今天的一件小事开始。`
  - **副标题**：`不需要准备完美的计划，记录下第一个习惯或一笔日常消费就足够。`
  - **按钮组**：主按钮 `免费注册并开始`（`/register`） · 次按钮 `登录已有账号`（`/login`）
- **页脚链接（全部为真实可用链接）**：
  - `关于项目`（`/about`） · `使用指南`（`/guide`） · `隐私与数据说明`（`/privacy`） · `版本 v1.0.8`（`/about#changelog`）
  - 下方保留现有 `BeianFooter` 组件（`© 2026 习惯循环 (karma.kindring.cn)` + `湘ICP备19020103号-1` + `APP备案：湘ICP备19020103号-3A`，均链接工信部备案查询）。

---

## 5. 素材清单（可复用 vs 缺失）

### 5.1 可直接复用的现有素材

| 类别 | 路径 / 组件 | 官网用途 |
| --- | --- | --- |
| **品牌图标** | `public/icon-192.png`、`public/icon-512.png`、`public/icon.svg`、`public/favicon.ico` | 顶栏 Logo、页脚标识、PWA/浏览器图标 |
| **手绘场景 SVG 组件** | `src/components/soft-doodle/C2ArtAssets.tsx`：`C2MorningScene`、`C2WeeklyHorizonScene`、`C2HarvestCornerScene`、`C2BotanicalSprig`、`C2Stamp`、`C2EmptyGardenScene` + `CPencilDefs` | Section 2 理念点缀、Section 3/5/8 插画装饰 |
| **彩铅成长与习惯 SVG** | `public/art-packs/c2-soft-pencil/assets/growth-generic-s1~s6.svg`、`habit-hydration-s1~s6.svg`、`habit-reading-s1~s6.svg` | Section 2 理念插画、Section 3 习惯与愿景卡片图标 |
| **日常手绘生活图标（WebP）** | `public/art-packs/c2-minimal-doodle/assets/life-*.webp`（共 40+ 枚，如 `life-tomato-timer.webp`、`life-receipt-book.webp`、`life-journal-heart.webp`、`life-water-glass.webp`、`life-laptop-desk.webp`、`life-lunch-box.webp`、`life-book-open.webp`、`life-lamp-warm.webp`、`life-tea-cup.webp`、`life-sprout-seed.webp`、`life-piggy-jar.webp`） | Section 3 核心功能图标、Section 4 一日时间线节点图标 |
| **心愿商城手绘插画** | `public/karma-assets/bouquet.svg`、`flowers.svg`、`wish-icons.svg` | Section 3 心愿商城功能卡片 |
| **主题与手绘样式系统** | `src/styles/global.css`（`--color-page: #f4f5f0`、`--color-accent: #5e7d68`、`--color-accent-strong: #3f5f4a`、`.sd-editorial-heading`、`.sd-card-bright`、`.sd-card-quiet`、`.sd-hero-sunlit`、`.sd-journal-paper`） | 全站视觉基底，确保官网与工作台视觉一脉相承 |

### 5.2 缺失素材清单（需在编码/发布前补齐）

| 序号 | 缺失素材 | 建议路径与规格 | 用途 | 产出方式 |
| --- | --- | --- | --- | --- |
| 1 | **桌面端 `/today` 真实产品截图** | `public/landing/hero-desktop-today.webp`（1440×900，2x 或清晰 WebP，<180KB） | Section 1 首屏主产品展示 | 使用脱敏演示账号实拍当前系统 |
| 2 | **移动端 `/today` 真实产品截图** | `public/landing/hero-mobile-today.webp`（390×844，WebP，<90KB） | Section 1 首屏移动端叠加展示 | 使用脱敏演示账号在 390px 视口实拍 |
| 3 | **生活时间线真实截图** | `public/landing/preview-timeline.webp`（~1000×640，WebP，<120KB） | Section 5 回顾与成长 Tab 1 | 实拍 `/records?view=timeline` |
| 4 | **生活周报真实截图** | `public/landing/preview-weekly-report.webp`（~1000×640，WebP，<120KB） | Section 5 回顾与成长 Tab 2 | 实拍 `/records/weekly` |
| 5 | **习惯日历 / 愿景进展真实截图** | `public/landing/preview-habits-visions.webp`（~1000×640，WebP，<120KB） | Section 5 回顾与成长 Tab 3 | 实拍 `/habits`（含热力日历与愿景） |
| 6 | **Open Graph 社交分享封面图** | `public/og-cover.png`（1200×630，PNG/JPG，<200KB） | `index.html` 的 `og:image` 与微信/社交媒体分享卡片 | 基于手绘风 + 品牌标语 + 首屏画面合成 |
| 7 | **改造前基线对比截图** | `design/previews/landing/baseline/before-desktop.png` & `before-mobile.png` | 验收前后对比存档 | 开启 Chrome Remote Debugging 后实拍 |

---

## 6. 实际功能与宣传内容对应表

| 官网模块 / 宣传点 | 真实代码实现依据 | 当前状态 | 宣传口径约束 |
| --- | --- | --- | --- |
| 习惯养成（周期、计数/计时、补签、热力日历） | `src/features/habits/HabitsPage.tsx`、`HabitCalendar.tsx`、`HabitTotalCalendar.tsx`、`HabitBackfillModal.tsx` | **已上线** | 如实介绍，不夸大 AI 习惯推荐 |
| 愿景与阶段计划 | `src/features/visions/VisionsPanel.tsx`、`ActiveVisionsCard.tsx` | **已上线** | 如实介绍长期愿景与阶段推进 |
| 专注计时（暂停/继续、无标题快启） | `src/features/dashboard/components/ActiveTimers.tsx`、`server/timer-pause.mjs` | **已上线** | 如实介绍暂停统计与时间线沉淀 |
| 生活记录与票据风详情卡 | `src/features/records/RecordsPage.tsx`、`RecordDetailDialog.tsx` | **已上线** | 如实介绍事件记录与标签关联 |
| 极简记账（仅输金额保存、分类/标签解耦、周期统计） | `src/features/records/components/ExpensePeriodPanel.tsx`、`SettingsCategoryCard.tsx`、`SettingsTagCard.tsx` | **已上线** | 遵循“少输入、少选择、少思考”守则 |
| Karma 积分激励 | `src/stores/usePrototypeStore.ts`、`design/calculations/karma-calculation.spec.md`、`tag-karma.spec.md` | **已上线** | 强调标签是积分来源，分类本身不计分 |
| 心愿商城兑换 | `src/features/shop/ShopPage.tsx`、`shopCatalog.ts` | **已上线** | 如实介绍自定义心愿与积分兑换 |
| 生活周报与复盘 Prompt 导出 | `src/features/weekly-report/LifeWeeklyReportPage.tsx`、`ReportPromptModal.tsx` | **已上线** | 如实介绍周报聚合与导出 Prompt，不宣传内置大模型生成 |
| Web / PWA / 5 套主题 / 2 套手绘包 | `public/manifest.webmanifest`、`src/lib/appTheme.ts`、`SettingsArtPackCard.tsx` | **已上线** | 如实介绍，支持浏览器安装 PWA |
| Android 原生客户端（离线 + 云同步 + APK 下载） | `capacitor.config.ts`、`android/`、`src/lib/persistence/localAccountService.ts`、`server/routes/releases.mjs` | **已上线（v1.0.8）** | 如实展示最新版本与离线/云端双模式；不宣传 iOS App Store 已上架 |
| 账号隔离、JSON/CSV 导出、服务端增量备份 | `server/account-service.mjs`、`SettingsBackupCard.tsx`、`server/backup-service.mjs` | **已上线** | 严禁宣传“端到端加密”或“零知识架构” |
| 多端实时同步（前台 SSE + 差量收敛） | `server/sync-sse.mjs`、`src/lib/accountSync.ts`（v1.0.8 已合入前台实现，后台仍依赖切回前台同步） | **已启用 / 持续完善中** | 明确说明为“前台多端同步持续完善中”，不承诺 Android 后台常驻实时推送 |
| Karma Hub 86 盒子局域网设备联动 | `src/features/settings/components/SettingsDeviceBindingCard.tsx`、`server/routes/device.mjs` | **开发中 / 内测中** | 必须显式标注「开发中」，不作为已发布卖点 |
| InkTree 联动 | 暂无正式生产接入 | **规划中** | 仅在路线图提示条中标记「规划中」 |
| Excel / 微信支付宝账单批量导入 | 暂无正式生产实现 | **规划中** | 仅在路线图提示条中标记「规划中」 |
