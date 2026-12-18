# 任务交接单：SQLite 多账号

## 任务状态

- [x] 已确认，可实现（用户于 2026-11-04 确认）。

## 待确认问题

- 无。

## 关联规则

- `design/features/account-management.intent.md`：`AM-001` 至 `AM-006`；`AC-AM-001` 至 `AC-AM-005`。
- `design/data/account-server-storage.spec.md`：`AS-001` 至 `AS-005`、`AS-007` 至 `AS-012`；`AC-AS-001` 至 `AC-AS-005`、`AC-AS-007`。
- `design/data/data-version.spec.md`：`DV-001` 至 `DV-005`。

## 允许修改范围

- 上述 Intent、Spec、`design/project.intent.md` 与本交接单。
- 新增同进程 SQLite 服务端、账号／会话／业务快照接口及相关必要测试。
- `src/lib/storage.ts`、`src/stores/usePrototypeStore.ts` 及相关必要测试。
- `src/app`、登录／首次设置界面、设置页子账号管理及同步状态界面。
- `src/features/settings/components/SettingsAboutCard.tsx`，仅更新过时的“纯本地”文案。
- `src/features/dashboard/components/TodayTimeline.tsx`，仅移除登录账号下的演示时间线混入。
- `package.json`、`vite.config.ts`、部署／开发说明及必要配置文件。

## 验收场景

- 完成 `AC-AM-001` 至 `AC-AM-005` 与 `AC-AS-001` 至 `AC-AS-005`、`AC-AS-007`。
- 本地原型数据可经确认导入且不自动覆盖服务端；单账号 JSON 导出继续可用。
- 相关测试、TypeScript、ESLint 和构建通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现与检查

- `AM-001`、`AM-002`、`AS-010`：同进程 SQLite 服务端提供首次主账号设置、登录会话和子账号创建、启停及密码重设；会话失效与跨账号访问由服务端校验。
- `AM-003`、`AS-001`、`AS-011`：账号登录后重载其独立业务快照，新账号为空，演示 Karma 与演示时间线不混入。
- `AM-004`、`AS-004`、`AS-005`：旧本地数据仅经确认导入空账号，服务端保留现有记录 ID 与标签／Karma 关联。
- `AM-005`、`AM-006`、`AS-002`、`AS-003`、`AS-012`：按账号缓存和串行快照同步；版本冲突不覆盖服务端并保留可导出的草稿；退出清空内存数据。
- `AS-008`、`AS-009`：SQLite 文件位于持久化目录，提供在线备份脚本；开发和生产均通过同一服务进程运行。
- TypeScript、Vite 构建、相关 ESLint、账号 API 与开发服务测试 3/3、同步测试 1/1、账号切换测试 1/1、原记录 Store 测试 15/15 通过。全仓 ESLint 的 4 处既有未使用变量错误位于未改动文件。

## 复杂度升级门

- 当前没有服务端、身份与授权能力，单靠 LocalStorage 无法实现跨设备同步和账号隔离。采用一个服务进程及嵌入式 SQLite，保留现有 JSON 数据结构与 Store 业务算法；不拆业务实体表、不增加共享或细粒度权限。
