# 任务交接单：原始网页与服务端资源缓存及带宽优化

- **状态**：已确认，可实现
- **待确认问题**：无
- **依据规格**：[resource-cache.spec.md](file:///e:/0Project/item/karma-loop-v3/design/features/resource-cache.spec.md)（规则 `CACHE-001` – `CACHE-009`，验收 `AC-CACHE-01` – `AC-CACHE-04`）

## 允许修改范围（严格最小局部范围）
- `server/http-cache.mjs`（新增：分层 `Cache-Control` 规则、`If-None-Match` 匹配、基于 Node 内置 `node:zlib` 的 `br`/`gzip` 响应压缩及有界静态压缩缓存）
- `server/index.mjs`（接入 `@fastify/static` 分层缓存头、SPA 回退 `no-cache`、`installHttpCacheAndCompression`）
- `server/routes/data.mjs`（`GET /api/data` 增加 `Cache-Control: private, no-cache` + `ETag` + `304 Not Modified`）
- `server/http-cache.test.mjs`（新增自动化测试，覆盖 `AC-CACHE-01` – `AC-CACHE-04`）
- `src/lib/artAssets/packLoader.ts`（移除 `cache: 'no-store'`）
- `public/push-sw.js`（保留全部推送通知逻辑，新增静态资源 Cache-First / 清单 SWR / 导航 Network-First 缓存，严禁拦截 `/api/*`）
- `src/main.tsx`（仅 Web 生产环境静默注册 `/push-sw.js`，原生 App 不注册）

## 验收场景
1. `AC-CACHE-01`：`/assets/*.js` 返回 `public, max-age=31536000, immutable`、`Content-Encoding: br`（或 `gzip`）、`Vary: Accept-Encoding`，且压缩后体积显著缩小。
2. `AC-CACHE-02`：`/art-packs/*/assets/*.webp` 返回 `public, max-age=604800, stale-while-revalidate=2592000` 且不被二次压缩；`/index.html`、SPA 回退路由与 `/push-sw.js` 返回 `no-cache`。
3. `AC-CACHE-03`：`GET /api/data` 返回 `private, no-cache` 与 `ETag`，带匹配 `If-None-Match` 返回 `304`；数据更新后 `revision` 变化重新返回 `200`；`/api/session`、`/api/login` 等其余 API 返回 `private, no-store`。
4. `AC-CACHE-04`：`packLoader.ts` 恢复默认 HTTP 缓存；`pnpm test:server`、`artAssets.test.mjs`、ESLint、`pnpm typecheck`、`pnpm build` 全通过，且 `dist/` 中无 `.br`/`.gz` 落盘文件污染 APK。
