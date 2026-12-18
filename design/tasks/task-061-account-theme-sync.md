# 任务交接单：主题随同一账号跨设备同步

## 状态

- 已确认，可实现。用户明确“未能同步”指同一账号其他设备没有获得所选主题。

## 待确认问题

- 无。

## 关联规则

- `design/features/app-themes.intent.md` 的 `THEME-003`、`AC-THEME-003`、`AC-THEME-004`。
- `design/calculations/app-themes.spec.md` 的 `THEME-SPEC-003`、`THEME-SPEC-005`、`THEME-SPEC-006`。
- `design/pages/settings.intent.md` 的 `SET-THEME-002`、`AC-SET-008`。

## 当前差异

- `src/lib/appTheme.ts` 只读写无账号归属的 `karma_loop_theme_v1`；`SettingsThemeCard` 选择后仅更新本机。`PersistentData`、`usePrototypeStore.syncStorage`、`mergeAccountData` 和 `server/db.mjs normalizeData` 未携带主题。`App.finishLogin/startAccount/hydrateAccount` 也未在账号切换时应用主题。现有账号同步无推送，其他设备需刷新／重登读取。

## 允许修改范围

- `src/lib/storage.ts` 的可选主题字段及旧负载／无效值处理；`src/lib/appTheme.ts` 的账号主题应用与旧独立键迁入辅助；`src/main.tsx` 的初始外观读取；`src/stores/usePrototypeStore.ts` 中主题状态、水合及 `syncStorage` 快照；`src/app/App.tsx` 的登录、合并水合与登出主题应用；`src/features/settings/components/SettingsThemeCard.tsx` 的账号主题选择保存；`src/features/settings/SettingsPage.tsx` 全量 JSON 备份字段。
- `src/lib/mergeAccountData.ts` 的主题标量合并；`server/db.mjs` 的主题字段保留／取值校验；`src/lib/exportData.ts` 的 `formatFullBackupToJson` 字段组装及其直接测试，确保全量 JSON 备份包含 `themeId`；以上路径直接相关的客户端、服务端与同步测试。
- 不改五套名称、HEX 与 CSS 样式，习惯／消费／积分数据规则、账号 API 形态、同步传输协议、schema 版本；不新增实时推送、轮询、依赖或通用偏好框架。

## 实现口径

- 账号数据缺 `themeId` 表示尚未选主题；页面显示经典绿。账号有有效值时它始终优先于旧全局本机键。旧键只在完成账号待同步草稿处理后、账号仍无主题时迁入该账号一次；迁入或读取已有账号主题后移除旧键，防止切换账号污染。无效值回经典绿。
- 设置点击即应用并走现有账号保存／同步；后续业务保存必须保留 `themeId`。冲突合并使用现有 `choose` 标量规则，合并水合后应用结果主题。登出回经典绿；下一账号登录再应用其账号主题。
- 设备 A 同步成功后，设备 B 刷新或重新登录可见；已打开的 B 页面不要求实时变化。同步失败沿用本机草稿及现有状态／重试。

## 验收场景

- 设备 A 在账号甲选择霞梨松烟，同步成功；同账号设备 B 刷新或重新登录显示霞梨松烟，跨页和再次刷新保持。A 离线选择月藤青瓷时本机立即变化，网络恢复并成功重试后 B 刷新才变化。
- 同一浏览器退出账号甲后登录账号乙：登录页与无主题的乙显示经典绿；乙若已有雾蓝浮棠则显示雾蓝浮棠，不承继甲的主题。甲再次登录恢复甲的选择。
- 升级前本机存有有效 `karma_loop_theme_v1`、账号主题缺失时，首次登录迁入该账号并同步；若账号已存其他主题，账号值优先且旧键被清除。旧键未知值及旧账号负载缺字段均安全回退经典绿。
- 两设备基于同一版本分别改了业务数据与主题时，现有三方合并保留各自无冲突修改；若两端都把主题改成不同值，沿用现有冲突状态，不静默覆盖。
- JSON 全量备份包含当前账号 `themeId`；用户原始四组 HEX、习惯图标、打卡与 Karma 不变。相关类型、同步／迁移／服务端测试和构建通过。

## 复杂度升级门

- 当前问题是账号主题字段未随既有数据同步。最小方案是在现有快照、归一化和三方合并中贯通一个可选标量；仅保留本机键无法实现跨设备同步。无需新接口、推送服务或独立偏好系统。字段为向后兼容可选项，旧数据无需 schema 版本升级。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账

- `THEME-SPEC-003`：`PersistentData.themeId` 为可选的五值字段；客户端迁移和服务端 `normalizeData` 仅保留有效值，不升级 schema。store 水合、后续 `syncStorage` 快照和三方 `choose` 合并均包含主题，冲突仍走现有状态。设置页选择立即应用并保存账号快照；JSON 全量备份的字段组装保留 `themeId`。
- `THEME-SPEC-005`：启动页先使用经典绿。`App.finishLogin` 在 `startAccount` 处理本机草稿后应用账号主题；缺主题时才从旧全局键迁入有效非默认值并走原同步路径，随后清除旧键。若冲突草稿缺主题而服务端已有主题，服务端值优先于旧键。登出通过 `clearAccount` 恢复经典绿，下一账号由其数据重新决定外观。
- `THEME-SPEC-006`：主题使用原 `saveAccountData`、本机待同步缓存和重试机制；没有新增轮询或推送。冲突合并水合调用同一 `hydrateAccount`，会应用合并结果主题。
- 检查：主题迁入测试 10 断言、客户端存储／合并／同步／导出测试 28 项、服务端主题归一化测试 1 项均通过；`tsc -b --pretty false`、目标 ESLint、`vite build` 通过。构建仍有既有的 500 kB chunk 提示。未做双设备浏览器实测。
