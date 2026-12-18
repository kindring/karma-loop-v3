# 任务交接单：Karma Loop Android App · Phase 1A（原生外壳与可安装 APK）

- **状态**：已确认，可实现（用户已在架构审查反馈第九节明确批准启动 Phase 1A）
- **待确认问题**：无
- **依据规格**：[android-app.spec.md](file:///e:/0Project/item/karma-loop-v3/design/app/android-app.spec.md) 第 1、2 节（规则 `APP-1A-001` – `APP-1A-006`）

## 允许修改范围（严格限定 Phase 1A 原生外壳）
- `package.json`（锁定安装 Capacitor 8.6.3 核心、CLI、Android 平台及 8.x 官方插件 `@capacitor/app@8.1.2`、`@capacitor/splash-screen@8.0.2`，新增 `cap:sync` / `cap:open:android` 脚本）
- `capacitor.config.ts`（新增 Capacitor 8 配置文件）
- `android/`（Capacitor 官方模板生成的 Android 原生工程、Adaptive Icon、Splash 资源、Edge-to-Edge 配置）
- `src/lib/native/platform.ts`（原生环境判定）
- `src/lib/native/systemBars.ts`（Capacitor 8 `SystemBars` + `theme-color` 主题联动）
- `src/lib/native/backButton.ts`（Android 硬件/手势返回键分级栈与轻提示）
- `src/lib/appTheme.ts`（`applyAppTheme` 联动调用 `syncNativeSystemBars`）
- `src/styles/global.css`（补充 `--kl-safe-top: env(safe-area-inset-top, 0px)` 顶栏安全区适配）
- `src/components/layout/AppLayout.tsx`（接入顶栏安全区与返回键分级处理器、双击退出轻提示）
- `src/app/App.tsx`（仅在首屏挂载完成后调用 `SplashScreen.hide()`，**不改动认证与数据流**）
- 弹层关闭栈注册（最小接入现有主 Modal/Bottom Sheet，使返回键优先关闭打开中的弹窗）

## 严格禁止范围（Phase 1A 不得触碰）
- 不重构 `src/lib/storage.ts`、`src/lib/accountSync.ts`、`src/lib/mergeAccountData.ts`
- 不修改 `server/` 认证、同步、数据库或 CORS 逻辑
- 不提前引入本地通知、Haptics、分享导出或 Widget 代码

## 验收场景
1. **工具链与版本锁定**：`package.json` 精确锁定 Capacitor 8.x 稳定版本；本机 Android 编译环境检查结论清晰（JDK 21 / Android SDK 36 齐备并成功编出 APK，或在工具链缺口未安装前明确列出阻塞项）。
2. **原生工程与构建产物复用**：`pnpm build` → `pnpm cap:sync` 正常将现有 `dist/` 同步入 `android/app/src/main/assets/public`，无手动复制或破坏原有 Web 构建。
3. **APK 编译安装与五大页面显示**：编译 Debug APK，安装至 Android 模拟器或真机，验证今日、习惯、记录、收获、设置五大页面正常渲染。
4. **系统栏、安全区、键盘与返回键**：切换主题时系统栏样式正常、顶/底安全区无遮挡、Bottom Sheet 弹出键盘保存按钮可达、返回键按「关弹层 → 退子页 → 回今日 → 二次退出」运行。
5. **Web 端零回归**：`pnpm lint`（改动文件）、`pnpm typecheck`、`pnpm build`、既有前端单测与 `pnpm test:server` 全部通过，Web 浏览器打开无任何 Capacitor 运行时报错。
