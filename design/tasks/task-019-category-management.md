# 任务交接单：设置页分类管理

## 任务状态

- [x] 已确认，可实现（用户于 2026-11-04 确认管理及历史规则）

## 待确认问题

- 无

## 关联规则

- `design/data/transaction-category-tree.spec.md`：`CT-001`、`CT-002`、`CT-005`、`CT-009` 至 `CT-011`；`AC-CT-007` 至 `AC-CT-009`

## 允许修改范围

- `design/data/transaction-category-tree.spec.md` 与本交接单
- `src/lib/transactionSubcategories.ts` 及相关测试
- `src/stores/usePrototypeStore.ts` 及其测试
- `src/features/settings/SettingsPage.tsx`
- 新增 `src/features/settings/components/SettingsCategoryCard.tsx`
- 新增 `src/components/CategoryManagementModal.tsx`

## 验收场景

- 完成 `AC-CT-007` 至 `AC-CT-009`。
- 新增和变更的目录继续由现有 LocalStorage、JSON 备份保存；记账及编辑选择器同步更新。
- 金额、标签和 Karma 点数不因分类重命名而变化；仍在使用的节点删除失败。
- TypeScript、相关 ESLint、构建与关键状态测试通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 复杂度升级门

- 当前只有新增分类接口，无法管理已保存分类。重命名必须同步历史路径和快捷关联，否则记录编辑会校验失败；删除必须检查引用，避免历史分类丢失。沿用现有字符串目录和 Store，不增加新数据模型或架构层。

## 实现与检查

- `CT-009`：设置页增加消费分类卡片和两层分类管理弹窗；内置节点只读，自定义节点可新建、重命名、删除。
- `CT-010`：Store 重命名同步目录、历史消费路径和兼容字段、关联 Karma 文案、快捷关联；金额和点数不变。
- `CT-011`：Store 与界面均阻止删除仍被消费或快捷规则引用的自定义节点；删除无引用大类时一并移除子类目录。
- TypeScript、相关 ESLint、Vite 构建、状态测试 15/15、设置页／弹窗渲染以及 LocalStorage 目录持久化检查通过。
