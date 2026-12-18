# Display Spec：软件主题色（已确认）

## 主题目录与色值

四个 HEX 按用户给出的原始顺序保留，设置页预览色块也按此顺序呈现。以下 `page`、`soft`、`accent`、`strong`、`detail`、`ink` 是页面色、浅色层、可读强调色、强强调色、预览保留色与主文字色的映射，不改变原始色值。

| ID | UI 名称 | 四个原始 HEX | page | soft | accent | strong | detail | ink |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `classic-green` | 经典绿 | `#f4f5f0` `#e4ece4` `#5e7d68` `#3f5f4a` | `#f4f5f0` | `#e4ece4` | `#5e7d68` | `#3f5f4a` | `#5e7d68` | `#25302a` |
| `mist-blue` | 雾蓝浮棠 | `#D6E6F2` `#88AEC9` `#4A6F91` `#F2C4C7` | `#D6E6F2` | `#88AEC9` | `#4A6F91` | `#4A6F91` | `#F2C4C7` | `#4A6F91` |
| `apricot-tea` | 杏雾岩茶 | `#F2DCC7` `#D9B08C` `#8A6F5B` `#4B4036` | `#F2DCC7` | `#D9B08C` | `#8A6F5B` | `#8A6F5B` | `#4B4036` | `#4B4036` |
| `celadon-vine` | 月藤青瓷 | `#D3E7E0` `#88B7B0` `#4F7974` `#2D3F3C` | `#D3E7E0` | `#88B7B0` | `#4F7974` | `#4F7974` | `#2D3F3C` | `#2D3F3C` |
| `sunset-pine` | 霞梨松烟 | `#FFCFAE` `#E27D6B` `#6D7F91` `#2E3742` | `#FFCFAE` | `#E27D6B` | `#2E3742` | `#2E3742` | `#6D7F91` | `#2E3742` |

## CSS 语义映射

- `THEME-SPEC-001`（2026-11-23 展示修订）：`classic-green` 完全保留当前 `:root` 的 `--color-*` 值。其他四套设置 `--color-page = page`、`--color-card = #ffffff`、`--color-accent = accent`、`--color-accent-strong = strong`、`--color-text-primary = ink`。`soft` 用于浅强调底；`detail` 色值仍保留在主题目录与设置预览，不作小字号正文色。用户现要求移除主页欢迎 section 的主题专属装饰短色块，先前雾蓝浮棠粉色与霞梨松烟蓝灰色必须在主页角落显示的要求由此覆盖。
- `THEME-SPEC-007`：`TodaySummary` 欢迎 section 不带 `theme-detail-corner` 装饰钩子；`global.css` 不再通过 `.theme-detail-corner::after` 生成色块。移除这条仅用于装饰的规则及对应 `position: relative`，其余主题变量与设置页四原色预览不变。
- `THEME-SPEC-002`（2026-11-20 可读性修订）：其余非状态语义色从本行色值派生：`--color-subtle = color-mix(in srgb, page 50%, white)`；`--color-accent-soft = color-mix(in srgb, soft 35%, white)`；`--color-border = color-mix(in srgb, soft 45%, white)`。雾蓝浮棠的 `--color-text-secondary = ink` 原色、`--color-text-muted = color-mix(in srgb, ink 95%, white)`；其余三套的 `--color-text-secondary = ink` 原色、`--color-text-muted = color-mix(in srgb, ink 75%, white)`。主文字仍用 `ink`，主次层级另由现有字号／字重区分。按 sRGB 与白色 `#ffffff` 计算，四套弱化文字对比度分别约为 4.77、4.87、5.23、5.56:1，均达到小字号文字至少 4.5:1；次要文字不低于弱化文字。`--color-positive`、`--color-negative`、习惯图标原色与图表数据色保持现值。现有 `@theme inline` 的语义类继续指向这些变量。
- `THEME-SPEC-003`（2026-11-20 账号同步修订）：以根元素 `data-theme` 选择五套映射。`PersistentData` 新增可选 `themeId`，取值只允许本规格的五个 ID；旧账号负载缺失此字段时视为尚未选主题，显示 `classic-green`，无效值也回到 `classic-green`。设置点击时立即应用并通过现有 `saveAccountData` 路径保存当前账号的完整数据快照；`syncStorage` 不得在后续业务保存时丢掉主题。客户端迁移／水合、服务端 `normalizeData`、缓存及 JSON 全量备份均保留该字段，不更改现有 schema 版本。冲突合并将 `themeId` 与 `activePlanId` 一样按现有标量三方 `choose(base, local, remote)` 处理；同一基线两端选成不同主题时沿用当前同步冲突状态，不引入时间戳或新合并策略。
- `THEME-SPEC-005`（旧本机选择与账号边界）：旧独立键 `karma_loop_theme_v1` 只作一次迁移来源。完成账号 `startAccount`（含本机待同步草稿合并）后，若所得账号数据有有效 `themeId`，立即应用账号值并清除旧键；若账号数据缺 `themeId` 且旧键为有效的非默认主题，则将其写入该账号数据、应用并走现有同步，再清除旧键。旧键无效／不存在时使用经典绿；旧键不能覆盖已有账号值，也不能继续作为设置选择的持久化目标。登出时清除当前外观状态并显示经典绿；下一账号登录由其数据决定主题。首次加载／登录页可先显示经典绿，账号数据就绪后再应用账号主题。
- `THEME-SPEC-006`（跨设备可见时机）：设备 A 选择主题后，先本地立即呈现，现有同步成功才视为已跨设备保存；设备 B 在此之后刷新或重新登录，从 `/api/data` 读取并应用。设备 B 已打开的页面不会自动变化，因为现有账号同步只在启动／刷新读取服务端，本轮不新增实时推送。账号同步失败时沿用现有本机待同步草稿及状态提示，待重试成功后其他设备才会获得新主题。
- `THEME-SPEC-004`：白色卡片上的小字号主色、次要及弱化文字对比度至少约 4.5:1；需要白字的按钮背景使用 `strong`，尤其霞梨松烟不能以珊瑚色 `#E27D6B` 直接承载小字号白字。主题预览中的原始色块可包含浅色及粉色，但附文字仍用 `ink`。保持当前绿色外观；本轮不新增深浅色模式切换。

## 现状与边界

- 当前主题仅写在独立全局本机键；`App.finishLogin → startAccount → hydrateAccount` 是账号加载入口，`setAccountDataHydrator` 负责冲突合并后水合，`SettingsThemeCard` 选择后还未进入账号保存。账号 `PersistentData` 经 `accountSync` 同步，但 `server/db.mjs normalizeData` 当前会过滤未知字段。因此需要将主题贯通客户端数据快照、服务端归一化和现有三方合并；CSS 配色映射本身不变。
- 当前若有局部 Tailwind 硬编码绿色等主色，只有在其妨碍五套主题统一显示时才局部换为语义类。状态色、图标库固定配色、数据可视化颜色不因主题覆盖。

## 待确认

- 无。
