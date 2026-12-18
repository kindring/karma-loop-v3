# 任务交接单：霞梨松烟第三色显示在主页

## 状态

- 已确认，可实现。复核发现霞梨松烟原始第三色 `#6D7F91` 目前只在设置预览出现，实际页面未使用，属于已确认四配色方案的实现缺口。

## 待确认问题

- 无。

## 关联规则

- `design/calculations/app-themes.spec.md` 的 `THEME-SPEC-001`。
- `design/features/app-themes.intent.md` 的 `THEME-001`、`THEME-004`、`AC-THEME-002`。

## 当前差异

- `src/styles/global.css` 已给霞梨松烟定义 `--color-theme-detail: #6D7F91`，但 `.theme-detail-corner` 与其 `::after` 目前仅以雾蓝浮棠主题选择器启用；霞梨松烟的第三色因此没有进入实际主页。

## 允许修改范围

- 只修改 `src/styles/global.css` 中现有 `.theme-detail-corner` 及 `::after` 的雾蓝主题选择器，让 `sunset-pine` 同样命中现有规则并继续读取 `--color-theme-detail`。
- 不修改主题 HEX、语义变量值、点缀尺寸／位置、`TodaySummary` 结构、其他主题样式或业务代码；不新增依赖或组件。

## 验收场景

- 选择霞梨松烟后，主页欢迎横幅角落出现原有大小和位置的蓝灰色 `#6D7F91` 小面积点缀；雾蓝浮棠继续显示粉色 `#F2C4C7` 点缀。
- 经典绿、杏雾岩茶、月藤青瓷的主页角落保持现状；四套主题原始 HEX、页面背景、强调按钮、文字可读性及设置预览不变。
- 桌面和 320px 手机端点缀不遮挡文案或月历；必要的 CSS 核对与构建通过。

## 复杂度升级门

- 当前 CSS 选择器漏掉一个已有主题；扩展同一规则即可，不需要新变量、组件或架构。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账

- `THEME-SPEC-001`：`src/styles/global.css` 现有 `.theme-detail-corner` 和 `::after` 选择器加入 `sunset-pine`；两套主题均读取各自的 `--color-theme-detail`，点缀尺寸与位置未改。其他主题、HEX、变量映射及页面结构未动。
- 检查：核对 CSS 选择器与点缀变量、`tsc -b --pretty false` 和 `vite build` 通过；构建仍有既有的 500 kB chunk 提示。
