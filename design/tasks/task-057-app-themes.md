# 任务交接单：新增四套软件主题色

## 状态

- 已确认，可实现。用户指定四套名称及 HEX，并确认保留当前绿色；UI 名称不加“调”。

## 待确认问题

- 无。

## 关联规则

- `design/features/app-themes.intent.md` 的 `THEME-001` 至 `THEME-004`、`AC-THEME-001` 至 `AC-THEME-004`。
- `design/calculations/app-themes.spec.md` 的 `THEME-SPEC-001` 至 `THEME-SPEC-004`。
- `design/pages/settings.intent.md` 的 `SET-THEME-001`、`SET-THEME-002`、`AC-SET-007`、`AC-SET-008`。

## 当前差异

- `src/styles/global.css` 只有一组固定绿色语义变量；设置页无主题选择。`SettingsAboutCard` 仍将主题切换写成后续功能。`PersistentData` 为业务记录且同步至账号，不需要为本机外观偏好扩展。

## 允许修改范围

- `src/styles/global.css` 的主题变量映射与实际用到的点缀样式；`src/main.tsx` 或最邻近启动入口的主题键初始化；设置页局部主题选择组件及 `SettingsPage.tsx` 接入；`SettingsAboutCard.tsx` 过时主题预告文案。
- 仅那些阻止主题统一显示的局部硬编码主色类可就地改为语义色，包括主页周期下划线；必要的主题偏好小工具和直接相关测试。
- 不改 `PersistentData`、账号同步、服务端 API、备份格式、习惯图标库配色、业务状态语义色、打卡与积分算法；不加依赖或通用主题框架。

## 验收场景

- 设置页按经典绿、雾蓝浮棠、杏雾岩茶、月藤青瓷、霞梨松烟的顺序展示，四套新增项各按用户原始顺序显示四个准确 HEX 色块，名称无“调”后缀；选中项明确，键盘可操作。
- 选取任一主题即刻更新页面、卡片、导航、强调按钮、文字和主页周期下划线；跨今日／习惯／记录／设置页一致，刷新后仍保留。经典绿与现有外观一致。
- 缺失或未知本机主题值回到经典绿；主题不随账号业务数据同步、不进入 JSON 备份，换主题不修改打卡／积分；各新主题在白色卡片上的小字号次要与弱化文字对比度至少约 4.5:1，按钮可读，320px 手机无新增横向滚动。
- 相关类型检查、构建及必要的主题选择持久化测试通过。

## 复杂度升级门

- 当前问题是五套固定本机配色切换；语义 CSS 变量与独立 `localStorage` 键已足够。跨设备账号同步未被要求，加入账号字段会触发模型、迁移、合并和备份修改且对本轮验收无收益，因此不升级。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账

- `THEME-001`、`THEME-SPEC-001/002`：`src/lib/appTheme.ts` 固定五项名称与原始色块顺序；`src/styles/global.css` 保留经典绿原值，并用四组根元素主题变量映射页面、卡片、文字、强调及边框。蓝主题主页横幅右上角使用粉色小面积点缀。
- `THEME-002`：设置页新增 `SettingsThemeCard`，每项四个原始 HEX 色块、选中状态与键盘焦点；点击立即应用，无保存按钮。`SettingsAboutCard` 移除过时的主题预告。
- `THEME-003`、`THEME-SPEC-003`：`src/main.tsx` 首次 React 渲染前读取独立键 `karma_loop_theme_v1`；无值或未知值回落经典绿。未修改业务持久化、账号同步及备份。
- `THEME-004`、`THEME-SPEC-004`：主页周期下划线原本已使用 `bg-accent-strong`，随变量切换；习惯图标与正负状态色保持现值。新增四套的 `accent` 与 `strong` 均为同一可读深色，现有白字按钮通过语义色自动使用该色，经典绿按钮外观保留。
- 检查：`node --experimental-strip-types src/lib/appTheme.test.mjs`、`tsc -b --pretty false`、目标文件 ESLint、`vite build` 均通过；构建仅有既有的 500 kB chunk 提示。未做浏览器视觉截图检查。
- 后续复核发现 `--color-text-muted` 原按 `ink 60% + white 40%` 混合时，四套新主题在白卡片的小字对比度约为 2.43、3.31、3.47、3.62:1。`THEME-SPEC-002/004` 已修订；该已发生问题由 `task-058-theme-text-contrast.md` 修复，以上实现对账只记录 task-057 初次实现状态。
