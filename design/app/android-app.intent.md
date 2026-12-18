# App Intent: Karma Loop 移动端原生 App（Android 首发）

## 1. 产品定位与存在目的
- **[产品目标]** 采用 **Capacitor 8.x + 现有 React 前端 + 可选 Fastify/SQLite 云端服务**的技术路线，将 Karma Loop v3 打造为可完全脱离服务器独立运行、也可按需安全同步的原生 Android App（架构兼容未来扩展 iOS）。
- **[核心原则]** 坚持**最小充分**与**分期验收**：不进行 Flutter 或 Kotlin 全量重写，100% 复用既有业务规则、数据 JSON Schema、5 套主题系统与手绘资产体系；按 6 个独立子阶段循序落地，每阶段单独验收，不同时改造全部模块。

---

## 2. 核心使用场景
1. **独立离线可靠运行**：Android App 可完全脱离服务器独立使用，数据落盘于应用私有目录原子 JSON 快照（保留未来平滑迁移至本地 SQLite 的适配层），不依赖脆弱的 WebView `localStorage`。
2. **安全跨端云同步**：服务器地址与敏感凭据分离存储（Bearer Token 存于 Android Keystore 安全存储）；在断网/弱网/多设备并发场景下通过明确的 Base/Local/Remote 三版本基线与状态机保障数据安全。
3. **现代 Android 原生外壳体验**：基于 Capacitor 8 官方 `SystemBars` 实现 Edge-to-Edge 状态栏与系统导航栏主题联动、安全区与输入法键盘适配、硬件/手势返回键分级栈、手绘风格应用图标与启动页。
4. **可靠的计时本地提醒**：基于持久化时间戳恢复计时器，严格区分通知权限与精确闹钟权限；通知仅负责提醒、不直接结算或发放 Karma。
5. **轻触觉与原生分享**：克制的触觉反馈（Haptics）与系统分享面板导出 JSON/CSV 备份。
6. **桌面小组件与 Deep Link 直达**：提供 4×1 快捷记录条与 4×2 今日节奏卡片，首版统一通过 Deep Link 唤醒 App 执行业务（不做 Widget 内直接打卡）。

---

## 3. 六阶段独立验收路线

| 阶段 | 里程碑目标 | 独立验收边界 |
| --- | --- | --- |
| **Phase 1A** | 原生外壳与可安装 APK | 环境检查、Capacitor 8.x 锁版集成、Android 原生工程、复用 `dist/`、APK 编译安装、五大页面显示、SystemBars/安全区/键盘/返回键验证、Web 回归（**不重构持久化与同步层**） |
| **Phase 1B** | 纯本地离线模式与可靠持久化 | 引入 `AccountRepository` 适配层与私有目录原子 JSON 快照、异常恢复、数据隔离、无服务器完整运行（含纯本地收获/兑换逻辑） |
| **Phase 1C** | 安全认证与跨设备同步 | Android Keystore 存储 Bearer Token、Release 仅 HTTPS + Debug 独立 HTTP 配置、服务端 Bearer/CORS 扩展、三方同步状态机加固与并发验收 |
| **Phase 2A** | 本地通知与计时生命周期 | 区分通知权限与精确闹钟权限、持久化时间戳恢复、通知仅提醒不结算、进程回收/重启/提前结束/跨日等异常测试 |
| **Phase 2B** | 触觉反馈与原生分享 | `@capacitor/haptics` 克制震动开关 + 升级 `downloadBlobFile` 接入系统原生分享面板导出 JSON/CSV |
| **Phase 3** | 桌面小组件与 Deep Link | 4×1 快捷记录条 + 4×2 今日节奏卡片、带 `schemaVersion/accountKey/updatedAt` 快照同步、退登/切服清快照、跨日刷新提示、Deep Link 冷热启动队列 |
