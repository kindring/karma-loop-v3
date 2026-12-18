# 任务交接单：计时自动结束推送

## 状态

- 已实现，待 HTTPS 实机验证。用户于 2026-11-20 确认对应 Intent 与 Spec。

## 待确认问题

- 无。

## 关联规则

- `design/features/timer-push.intent.md`：`TP-INT-001` 至 `TP-INT-005`、`AC-TP-INT-001` 至 `AC-TP-INT-004`。
- `design/data/timer-push.spec.md`：`TP-001` 至 `TP-006`、`AC-TP-001` 至 `AC-TP-005`。
- 既有 `TA-004`、`TA-008`、`TA-012` 继续定义自动结算、去重和开始同步；`PWA-004` 的无离线缓存约束继续有效。

## 允许修改范围

- 上述 Intent、Spec、本任务交接单，以及 `design/features/pwa.spec.md` 中服务工作线程边界的必要修订。
- `public/` 中的最小 push 服务工作线程；`src/features/settings/` 的通知开关；登录／退出及账号切换所需的 `src/app/App.tsx` 局部接入；订阅 API 的客户端局部模块与相关测试。
- `server/` 中通知订阅的 SQLite 表、鉴权 API、到期扫描与 Web Push 发送；`package.json` 与锁文件中必要的 Web Push 依赖及直接相关测试。
- 仅在现有计时保存事件无法让后台看到最新状态时，局部调整 `src/lib/accountSync.ts`。不改计时结算算法、核心数据模型、离线缓存或账号数据合并流程。

## 验收场景

- 完成 `AC-TP-001` 至 `AC-TP-005`、`AC-TP-INT-001` 至 `AC-TP-INT-004`。
- TypeScript、相关 ESLint、服务端和客户端必要测试、生产构建通过；HTTPS 环境下在支持 Web Push 的手机／电脑实际验证一次关闭页面后的通知。

## 复杂度升级门

- 当前问题：关闭页面后客户端定时器停止，无法触发系统通知。
- 对应需求：`TP-INT-001` 的后台提醒。
- 最简单方案不足：页面内 `Notification` 或 `setTimeout` 在页面关闭后不可运行。
- 现实后果：没有服务工作线程、服务端订阅和到期发送，无法满足关闭页面后提醒。范围只覆盖通知，不改已有自动结算。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现与检查

- `TP-001`：按账号保存设备订阅；设置页由用户主动开启，并在退出账号或关闭通知时解除本设备关联。
- `TP-002` 至 `TP-004`：服务端按已同步账号快照扫描到期计时，发送前复核最新截止时间，SQLite 按账号、计时、截止时间和订阅去重；通知仅提醒到期，打开应用后沿用 `TA-004` 补结算。
- `TP-005`：服务工作线程只显示通知及打开应用，无缓存处理。
- 部署需配置 `KARMA_VAPID_PUBLIC_KEY`、`KARMA_VAPID_PRIVATE_KEY`、`KARMA_VAPID_SUBJECT`（`mailto:` 联系地址）。可用 `node -e "import('web-push').then(m => console.log(m.default.generateVAPIDKeys()))"` 生成密钥；公私钥应成对、稳定保存，私钥只放服务端。
- `web-push@3.6.7` 已加入依赖与锁文件；模块导入、VAPID 密钥生成及配置通过烟测。
- 已通过 TypeScript、改动文件 ESLint、服务端测试 12/12（含推送去重、延后、重启与账号隔离场景）、Vite 生产构建。全仓库 ESLint 仍有一处既有错误：`src/features/records/components/RecordsFilterBar.tsx` 未使用的 `FilterIcon` 导入。真实 HTTPS 设备后台推送尚待部署后验证。

