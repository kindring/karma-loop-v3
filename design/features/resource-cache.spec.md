# Feature Spec: 原始网页与服务端资源缓存与带宽优化

- **状态**：已确认，可实现
- **核心目标**：在不改动任何业务规则、不新增第三方 npm 依赖、不影响 Android APK 产物的前提下，通过「服务端分层 HTTP 缓存 + 零依赖响应压缩 + `GET /api/data` 条件缓存 + 网页端浏览器/SW 静态资源缓存」显著降低服务器带宽消耗。

---

## 1. 现状带宽审计（2026-12-07 实测）

当前 `dist/` 静态资源体量分布：
- `.webp` 手绘图标/收获插画（88 个）：**2,626 KB**
- `.js` 构建产物（4 个）：**858.8 KB**（其中主包 `857.1 KB`）
- `.css` 样式表（1 个）：**119.3 KB**
- `.svg` 矢量图标（44 个）：**70.1 KB**
- `.json` 素材包清单（4 个）：**32.1 KB**

当前存在 4 个直接浪费服务器带宽的问题：
1. **`server/index.mjs` 静态资源默认 `max-age=0`**：`@fastify/static` 未配置分层 `Cache-Control`，每次刷新网页都会向服务端重新校验/拉取 JS、CSS 与手绘图片。
2. **服务端无响应压缩**：`857 KB` JS、`119 KB` CSS、`70 KB` SVG 与持续增长的 `/api/data` 账号 JSON 均以明文未压缩传输（开启 `br`/`gzip` 可直接减少 **70%–85%** 传输字节）。
3. **`src/lib/artAssets/packLoader.ts` 硬编码 `cache: 'no-store'`**：每次打开页面强制跳过浏览器缓存，重复下载全部素材包 `manifest.json`。
4. **网页端缺少静态资源离线/本地缓存**：现有 `public/push-sw.js` 仅在用户开启计时推送后才注册且只处理 `push` 事件，未对静态资源做 Cache Storage 缓存。

---

## 2. 缓存与压缩规则设计

### 2.1 服务端分层 `Cache-Control` 与 `ETag`（`server/http-cache.mjs` + `server/index.mjs`）
| 规则编号 | 资源类别 | 匹配路径 | `Cache-Control` 策略 | 说明 |
| --- | --- | --- | --- | --- |
| **`CACHE-001`** | Vite 内容哈希静态包 | `/assets/*` | `public, max-age=31536000, immutable` | 文件名含内容哈希，1 年强缓存，二次访问 **0 请求** |
| **`CACHE-002`** | 静态图片与图标资源 | `/art-packs/*/assets/*`、`/karma-assets/*`、`*.webp`、`*.png`、`*.svg`、`*.ico`、`*.woff2` | `public, max-age=604800, stale-while-revalidate=2592000` | 7 天浏览器强缓存 + 30 天后台更新 + `ETag` `304` |
| **`CACHE-003`** | 半静态清单文件 | `/art-packs/*/manifest.json`、`/manifest.webmanifest` | `public, max-age=300, stale-while-revalidate=86400` | 5 分钟内直出缓存 + 24 小时后台刷新 + `ETag` `304` |
| **`CACHE-004`** | 入口 HTML 与 SW 脚本 | `/`、`/index.html`、SPA 回退 `index.html`、`/push-sw.js` | `no-cache` | 始终走 `ETag`/`Last-Modified` 校验（未变更返回 `304`），确保发版立即生效绝不卡旧版 |
| **`CACHE-005`** | 账号业务数据读取 | `GET /api/data` | `private, no-cache` + `ETag: "u<userId>-r<revision>"` | 仅限本机浏览器私有缓存；携带 `If-None-Match` 且版本未变时直接返回 **`304 Not Modified`**（0 字节响应体） |
| **`CACHE-006`** | 认证与其余敏感/写接口 | 其余 `/api/*`（登录、注册、备份、修改等） | `private, no-store` | 严禁代理或浏览器缓存敏感凭证与写操作响应 |

### 2.2 零依赖 Brotli / Gzip 压缩（`server/http-cache.mjs`）
- **`CACHE-007` 文本与 JSON 响应压缩**：
  - 使用 Node 24 内置 `node:zlib`（**零新增 npm 依赖**），在 Fastify `onSend` 钩子中按请求头 `Accept-Encoding` 优先选择 `br`，其次 `gzip`，始终附带 `Vary: Accept-Encoding`。
  - 仅压缩体积 `>= 1024 B` 且为可压缩类型（`text/*`、`application/javascript`、`application/json`、`application/manifest+json`、`image/svg+xml`）；自动跳过已压缩二进制格式（`.webp`、`.png`、`.zip`）与 `304`/空响应。
  - 对静态文件启用轻量有界内存压缩缓存（按 `路径 + mtimeMs + encoding` 缓存，上限 48 项），同一文件每次发版仅压缩一次、后续零 CPU 重复压缩；不在 `dist/` 内产生 `.br`/`.gz` 文件，保持 Android APK 体积干净。

### 2.3 网页端缓存协同（`packLoader.ts` + `push-sw.js` + `main.tsx`）
- **`CACHE-008` 解除 `manifest.json` 禁用缓存**：移除 [packLoader.ts](file:///e:/0Project/item/karma-loop-v3/src/lib/artAssets/packLoader.ts) 第 37 行的 `cache: 'no-store'`，恢复浏览器正常 HTTP 缓存与 `304` 协商。
- **`CACHE-009` 统一 Service Worker 静态资源缓存（仅 Web 生产环境）**：
  - 复用现有唯一根作用域 SW [push-sw.js](file:///e:/0Project/item/karma-loop-v3/public/push-sw.js)（避免双 SW 冲突，100% 保留原有 `push` 与 `notificationclick` 逻辑）：
    - **绝不拦截 `/api/*`**、非 `GET` 请求或跨域请求；
    - `/assets/*` 与图片/图标（`.webp`/`.png`/`.svg`）：**Cache-First**（命中本地 Cache Storage 直接返回，0 服务端带宽）；
    - `/art-packs/*/manifest.json` 与 `/manifest.webmanifest`：**Stale-While-Revalidate**；
    - HTML 页面导航：**Network-First**（优先拉最新发版，断网回退缓存）；
    - SW `activate` 时自动清理旧版本缓存桶，并对媒体缓存做条数上限控制（避免无限膨胀）。
  - 在 `src/main.tsx` 中仅于 Web 生产环境（`import.meta.env.PROD && !isNativeApp()`）静默注册 `/push-sw.js`，Capacitor 原生 App 不注册 SW（原生端直接读取本地包内 `dist/`）。

---

## 3. 预期带宽收益估算
- **首次访问**：主包 JS（`857 KB → ~215 KB br`）+ CSS（`119 KB → ~18 KB br`）+ `/api/data`（压缩 ~80%），首屏下行流量减少 **约 70%–75%**。
- **二次及日常打开**：`/assets/*`、手绘 `.webp`/`.svg` 图标与素材包清单全部命中浏览器强缓存 / SW Cache Storage，叠加 `GET /api/data` 版本未变时的 `304 Not Modified`，日常刷新服务端下行带宽降至 **接近 0 KB**（仅保留极小校验请求）。

---

## 4. 验收场景
1. **`AC-CACHE-01`**：验证服务端对 `/assets/*.js` 返回 `public, max-age=31536000, immutable` 及 `Content-Encoding: br/gzip` + `Vary: Accept-Encoding`。
2. **`AC-CACHE-02`**：验证服务端对 `/art-packs/*/assets/*.webp` 返回 `max-age=604800, stale-while-revalidate=2592000` 且不对 `.webp` 二次压缩；对 `/index.html`、SPA 路由回退及 `/push-sw.js` 返回 `no-cache`。
3. **`AC-CACHE-03`**：验证 `GET /api/data` 返回 `private, no-cache` + `ETag`，携带匹配 `If-None-Match` 时返回 `304 Not Modified`；数据更新后 `revision` 变化，旧 `ETag` 重新返回 `200` 最新数据；其余 `/api/*`（如 `/api/login`、`/api/session`）返回 `private, no-store`。
4. **`AC-CACHE-04`**：验证 `packLoader.ts` 不再发送 `no-store`，且 Web 生产环境加载页面二次刷新时静态资源命中浏览器/SW 缓存；原有推送测试、服务端单测（`pnpm test:server`）、前端单测与构建全部通过，Android `cap:sync` 无多余压缩文件污染。
