# 任务交接单：最近标签显示 3–5 个候选

## 状态与待确认

- 已确认，可实现。用户于 2026-11-26 要求“常用标签调整为显示最近 3 个–5 个”。本轮指录入与编辑弹窗中共用的标签面板最近候选。
- 待确认问题：无。

## 规则与现状

- Intent：`design/features/minimal-expense-record.intent.md` 的 `ME-014`、`AC-ME-013`。
- Spec：`design/data/record-tags.spec.md` 的 `RT-021`、`TV-RT-020` 至 `TV-RT-022`；`RT-018` 的单面板交互继续适用。
- 当前 `recentUsedTags` 默认先截取最近 5 个，`TagMultiSelect` 再过滤已选标签；已选项占去名额时，可见未选候选少于实际仍可提供的数量。搜索匹配另有独立列表。

## 允许修改范围

- `src/components/TagMultiSelect.tsx` 中最近候选的过滤和截取顺序；必要时局部修改 `src/lib/recordTags.ts` 的 `recentUsedTags` 参数或增加直接相关测试 `src/lib/recordTags.test.ts`。
- 共用该组件的录入／编辑标签面板自动获得一致规则。不改 `QuickExpenseModal`、`QuickEventModal`、`RecordEditModal` 的表单流程或其他 UI。
- 不改最近使用排序依据、标签选择与创建、搜索匹配、Karma、记录数据模型、Store 或依赖。

## 实施与验收

1. 空检索时从最近使用记录取得候选，排除已选后最多展示 5 个；有 3 个以上未选历史时可见 3–5 个，历史不足如实显示，已选标签仍单独列出。
2. 搜索时最近候选隐藏，匹配结果不套用 5 个推荐上限；选中、取消和摘要行为保持。
3. 核对消费／事件新增与编辑面板，最近 7 个含 2 个已选、仅 2 个可推荐、无历史、搜索超过 5 个匹配的场景；运行直接相关测试、TypeScript、目标 ESLint、构建。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账与检查

- `RT-021`：`recentUsedTags` 新增可选的已选标签排除参数，先按原最近使用顺序取去重历史，再排除已选，最后截取上限；`TagMultiSelect` 传入当前已选标签并直接渲染剩余最多 5 个。搜索匹配及标签选择、创建、Karma 逻辑未改。
- `TV-RT-020` 至 `TV-RT-022`：直接测试覆盖最近 7 个含前 2 个已选、仅 2 个历史或无历史、搜索匹配 7 个标签。`recordTags` 测试向量 17/17 通过。
- TypeScript、目标 ESLint 与 Vite 生产构建通过。构建仍有既有静态资源路径和大 chunk 提示。
