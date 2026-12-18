# 任务交接单：图标库小熊与星月排序

## 状态

- 已确认，可实现。用户于 2026-11-19 明确要求“星星和月亮放一块，黄色小花换成小熊”。

## 待确认问题

- 无。

## 关联规则

- `design/data/habit-icon-library.spec.md` 的 `HICON-001`、`HICON-002`、`HICON-005`；保留 `HICON-003`、`HICON-004`。
- `design/features/habit-icon-library.intent.md` 的 `AC-HICON-005`；保留 `AC-HICON-001` 至 `AC-HICON-004`。

## 当前实现差异

- 图标目录仍有 `flower-yellow`，无小熊；星星与月亮之间隔着小兔。已保存的黄色小花 ID 需要在读取时映射到新小熊。

## 允许修改范围

- `src/types/domain.ts` 中图标 ID 联合类型。
- `src/components/icons/habitIconCatalog.ts`、`HabitLibraryIcon.tsx` 及直接相关测试。
- 仅当这些组件仍直接依赖旧 ID 时，局部修改 `src/features/habits/components/HabitFormModal.tsx` 和相关习惯图标呈现组件。
- 不改习惯存储格式、Store、打卡记录、积分／进度／月历日期算法或其他图标。

## 验收场景

- `AC-HICON-005`、`TV-HICON-004`：选择器显示黄色小熊而无黄色小花，星星与月亮相邻；旧 `flower-yellow` 在卡片、今日页、月历、编辑选择器中呈现小熊，编辑保存写 `bear-yellow`；其他未知 ID 仍回退粉花。
- 必要的相关测试、TypeScript、目标 ESLint 和生产构建通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 实现对账

- `HICON-001`、`HICON-005`：固定目录以 `bear-yellow` 替换 `flower-yellow`，SVG 绘制黄色小熊；星星与月亮相邻，顺序与规格一致。
- `HICON-002`：`resolveHabitIconId('flower-yellow')` 返回 `bear-yellow`，统一组件与编辑表单均使用解析结果；保存现有表单选择时写入新 ID，未知值仍回退粉花。未迁移或改写旧存储。
- `TV-HICON-004`：图标测试 10 项断言通过，包含目录顺序、旧 ID 解析和旧 ID 与新小熊相同的 SVG 呈现；TypeScript、目标 ESLint、Vite 构建通过。
