# 任务交接单：Karma Loop Android App · Phase 1B（纯本地离线模式与可靠持久化）

- **状态**：已确认，可实现（用户已确认启动 Phase 1B）
- **待确认问题**：无
- **依据规格**：[android-app.spec.md](file:///e:/0Project/item/karma-loop-v3/design/app/android-app.spec.md) 第 3 节（规则 `APP-1B-001` – `APP-1B-004`）

## 允许修改范围（严格限定 Phase 1B 本地持久化与离线运行）
- `package.json`（精确锁定新增 `@capacitor/filesystem@8.1.6`）
- `src/lib/persistence/accountRepository.ts`（新增：`AccountRepository` 异步适配接口、命名空间隔离、信封校验、`AtomicFileAccountRepository` 原子临时写 + `.bak` 异常恢复 + 高版本 Schema 防覆盖保护 + 串行写队列）
- `src/lib/persistence/nativeFileDriver.ts`（新增：基于 `@capacitor/filesystem` `Directory.Data` 应用私有目录的文件驱动实现）
- `src/lib/persistence/localShop.ts`（新增：纯本地模式愿望兑换/实现/插花解锁纯函数，严格复用服务端余额校验、防重 `recordId` 与流水格式）
- `src/lib/persistence/localAccountService.ts`（新增：本机离线账号启动加载、落盘、状态订阅与本地版本元数据）
- `src/lib/persistence/accountRepository.test.ts`（新增：单元测试覆盖原子写入、损坏主文件 `.bak` 恢复、高版本 Schema 保护、多服务器/账号命名空间隔离、串行并发写入与纯本地收获事务）
- `src/app/AccountContext.tsx`（扩展可选 `mode?: 'cloud' | 'local'` 字段，Web 端默认 `'cloud'` 不变）
- `src/lib/accountSync.ts`（增加 `startLocalAccount` 分支：本地模式持久化路由至 `AccountRepository`、收获操作走 `applyLocalShopAction`；Web 端云同步路径 100% 保持原样）
- `src/app/App.tsx`（原生端冷启动直接加载 `localAccountService`，零网络请求秒开；遇到高版本不兼容本地文件时安全提示不覆盖；Web 端路径 100% 不变）
- `src/features/account/AccountSettingsCard.tsx`、`src/features/settings/SettingsPage.tsx`、`src/features/settings/components/SettingsTimerPushCard.tsx`（本机离线模式下展示私有存储状态、本地版本与命名空间，不发起任何 `/api/*` 请求）

## 严格禁止范围（Phase 1B 不得触碰）
- 不修改 `server/` 认证、CORS、数据库或云端同步 API（留待 Phase 1C）
- 不在 Phase 1B 引入 Android Keystore Token 存储或跨设备云同步切换（留待 Phase 1C）
- 不引入本地通知、Haptics、原生分享或桌面小组件（留待 Phase 2/3）

## 验收场景
1. **原子写入与异常恢复单测**：`accountRepository.test.ts` 覆盖正常读写、`localVersion` 递增、主快照截断/损坏自动从 `.bak` 恢复、高版本 `dataSchemaVersion`/`envelopeVersion` 拒绝覆盖、按 `serverOrigin + accountId` 目录隔离、连续高频写入串行不丢数据、以及纯本地愿望兑换/实现/插花解锁。
2. **脱离服务器独立运行**：编译最新 APK 安装至真机（`22041211AC`），完全断网/不连本地服务即可秒开进入主界面，五大页面正常显示，可新建习惯、打卡、记账、许愿/兑换并查看设置页「本机离线模式」状态（含 `localVersion` 递增）。
3. **杀进程重启与覆盖更新保留**：强杀 App 重启及 `adb install -r` 覆盖安装新版 APK 后，应用私有目录 `Directory.Data` 中的数据完整保留不丢失。
4. **Web 端零回归**：ESLint、`pnpm typecheck`、`pnpm build`、前端单测、`pnpm test:server` 全部通过，Web 端原有 `localStorage` 与 Cookie 云同步路径无任何改变。
