# 任务交接单：动态记账选择

## 任务状态

- [x] 已确认，可实现（用户于 2026-11-03 确认修订草案）

## 待确认问题

- 无

## 关联规则

- `design/features/minimal-expense-record.intent.md`：`ME-010` 至 `ME-012`、`AC-ME-009` 至 `AC-ME-011`
- `design/data/transaction-category-tree.spec.md`：`CT-002`、`CT-008`、`AC-CT-006`
- `design/data/record-tags.spec.md`：`RT-003` 至 `RT-005`、`RT-012` 至 `RT-018`
- `design/calculations/tag-karma.spec.md`：`TK-006`

## 允许修改范围

- `AGENTS.md`、上述 Intent / Spec 与本交接单
- `src/components/QuickExpenseModal.tsx`
- `src/components/TransactionSubcategorySelect.tsx`
- `src/components/TagMultiSelect.tsx`
- `src/lib/recordTags.ts` 及其测试

## 验收场景

- 完成 `AC-ME-009` 至 `AC-ME-011`、`AC-CT-006`。
- 原有单笔总金额、多路径、标签 Karma、事件／习惯标签选择及编辑继续可用。
- 类型检查、构建、相关 lint 与必要测试通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现与检查

- `ME-010`：新建表单默认展示金额、当前时间、分类、标签和保存；“更多”保留备注与既有快捷关联。
- `ME-011`、`CT-008`：选择大类后展示对应子类，点选即更新多路径；自定义大类和子类仍可使用。
- `ME-012`、`RT-018`：消费与事件共用标签字段内已选项、最近使用直选和展开检索／新建；最近使用由纯函数按记录时间提取。
- TypeScript、相关 ESLint、Vite 构建通过；标签测试向量 12/12，通过表单与餐饮子类服务端渲染检查。
- 2026-11-04 根据用户反馈，将最近标签并入唯一的标签选择区域；选中项原位显示，去除默认状态下第二排标签选择。TypeScript、相关 ESLint、Vite 构建再次通过。
- 2026-11-04 按参考图将“选标签”按钮替换为面板内常驻检索输入；已选项、最近项、匹配项和新建操作共用一个面板，Karma 输入仅在主动新建时出现。TypeScript、相关 ESLint、Vite 构建及默认面板渲染检查通过。
- 2026-11-04 修复新建子类时大类与子类输入同时出现：改为互斥的新建模式，且新建大类输入的回车不提交记账表单。TypeScript、相关 ESLint 与 Vite 构建通过。
