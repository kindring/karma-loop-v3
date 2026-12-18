# 任务交接单：商城附图视觉迭代

## 状态

已确认，可实现。本轮用户明确指定桌面横向愿望卡、移动单列和插花参考方向。

## 待确认问题

无。

## 关联规则

- `design/features/shop-refresh.intent.md`：`SH-INT-007` 至 `SH-INT-012`、`AC-SH-005` 至 `AC-SH-008`。
- `design/features/shop-visual.spec.md`：`SH-V-001` 至 `SH-V-006`、`AC-SH-V-001` 至 `AC-SH-V-004`。
- 既有 `SH-D-001` 至 `SH-D-006`、`SR-001`、`SR-007` 与花束价格目录继续适用。本轮视觉规则在单列布局和空状态新建按钮上优先于旧 `SH-INT-005`／`SH-INT-006`。

## 允许修改范围

- `src/features/shop/` 页面、局部展示组件和样式；`public/karma-assets/` 中商城本地 SVG。
- `src/components/layout/AppLayout.tsx` 仅对商城路由的主内容宽度作局部条件调整；不得影响其他路由。
- 必要的商城图标匹配测试和视觉交互测试；仅为对账更新上述 Intent、Spec、本交接单。
- 不修改服务端 API、数据库、Karma 算法、愿望或花束数据结构、素材目录 ID／价格、全局主题配色和其他页面。

## 验收与检查

- `AC-SH-005` 至 `AC-SH-008`、`AC-SH-V-001` 至 `AC-SH-V-004`。
- 执行现有 TypeScript、ESLint、构建与相关测试；检查宽屏、手机宽度、主题和保存后的花束展示。

## 复杂度升级门

本轮变化全部可由商城局部布局、确定性关键词匹配和本地 SVG 表达；无新增架构、依赖或数据迁移需求。

## 实现对账

- `SH-V-001`：`AppLayout.tsx` 仅对 `/shop` 放宽主区，`ShopPage.tsx` 在其中居中，桌面横向双列、手机单列。
- `SH-V-002`、`SH-V-003`：`wishIcon.ts`、`ShopArtwork.tsx` 与 `wish-icons.svg` 按名称选图，卡片的兑换按钮按内容定宽。
- `SH-V-004`：积分卡使用现有主题变量；操作提示定时浮层显示；空状态保留唯一的标题新建入口。
- `SH-V-005`：`flowers.svg` 在花束预览和花材选项共用，花束直接读取现有 `Bouquet`；桌面左右、手机上下布局。
- `SH-V-006`：未修改全局主题变量、素材目录、数据结构或服务端接口。

## 检查结果

TypeScript、全量 ESLint、生产构建、服务端测试 25/25、愿望图标匹配测试 1/1 通过。浏览器视觉检查被 Computer Use 的 Windows URL 安全校验中止，未取得实际屏幕截图；需在可用浏览器环境做最终宽屏和手机目测。
