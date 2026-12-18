# 任务交接单：移除主页欢迎区多余主题色块

## 状态

- 已确认，可实现。用户指出主页 section 的 `::after` 装饰色块多余，要求移除。

## 待确认问题

- 无。

## 关联规则

- `design/features/app-themes.intent.md` 的 `THEME-004`、`AC-THEME-005`。
- `design/calculations/app-themes.spec.md` 的 `THEME-SPEC-001`、`THEME-SPEC-007`。

## 当前差异

- `TodaySummary` 的欢迎 section 带 `theme-detail-corner` 类；`src/styles/global.css` 对雾蓝浮棠及霞梨松烟以该类的 `::after` 生成右上角短色块。

## 允许修改范围

- `src/features/dashboard/components/TodaySummary.tsx`：移除欢迎 section 的 `theme-detail-corner` 类。
- `src/styles/global.css`：移除仅服务于 `.theme-detail-corner` 的主题选择器、`position: relative` 和 `::after` 色块规则。
- 不改四组原始 HEX、设置页色块预览、其他主题变量、欢迎区内容与月历交互、其他页面或业务数据；不添加新装饰。

## 验收场景

- 选择雾蓝浮棠、霞梨松烟分别进入主页，欢迎 section 右上角不再出现短色块；其他主题也无此色块。
- 设置页五套主题名称、四个原始色块及切换保持；雾蓝粉色 `#F2C4C7`、霞梨蓝灰色 `#6D7F91` 仍在各自预览中，主题页面背景、文字与按钮仍正确。
- 320px 手机及桌面主页欢迎区内容、月历与日期选择不受影响；相关样式核对及构建通过。

## 复杂度升级门

- 仅删除一处装饰类及其专属 CSS，局部修改即可，无需新增抽象或改主题模型。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账

- `THEME-SPEC-001/007`：移除 `TodaySummary` 欢迎 section 的 `theme-detail-corner` 类及 `global.css` 中仅服务该类的定位和 `::after` 色块规则。主题变量与设置预览未改。
- 检查：`rg` 确认 `src` 中无 `theme-detail-corner` 引用；`tsc -b --pretty false`、目标 ESLint、`vite build` 通过。构建仍有既有的 500 kB chunk 提示。
