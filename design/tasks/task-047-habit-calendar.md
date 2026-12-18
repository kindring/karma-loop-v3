# 任务交接单：习惯打卡月历

## 状态

- 已确认，可实现。用户于 2026-11-19 明确要求按本交接单实现。

## 待确认问题

- 无。

## 关联规则

- `HCAL-001` 至 `HCAL-004`；验收 `AC-HCAL-001` 至 `AC-HCAL-004`。

## 允许修改范围

- `src/features/habits/HabitsPage.tsx`、`src/features/habits/components/HabitCard.tsx`、`src/features/habits/components/` 下新增的月历视图组件。
- `src/lib/` 下新增的月历派生函数及必要测试；花朵图标如需组件化可修改 `src/components/icons/index.tsx`。
- 不修改领域模型、Store 业务动作、存储格式、积分与进度规则或其他页面。

## 验收场景

- `AC-HCAL-001` 至 `AC-HCAL-004`，并确保现有习惯打卡、编辑、删除和计划切换可继续使用。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

当前规格可直接实现。

## 实现对账

- `HCAL-001`、`HCAL-004`：`src/lib/habitCalendar.ts` 按周一开始生成完整自然月网格，并提供跨年月份切换；`HabitCalendar.tsx` 呈现月份导航。
- `HCAL-002`、`HCAL-003`：月历只统计当前习惯的 `checkIns`，一天显示一朵花，多次打卡显示次数；未来日期不显示花朵。
- `AC-HCAL-001`：每张习惯卡片的月历按钮打开当前习惯视图，返回后保留原计划列表；打开月份为当前月。
- 将 `src/lib/habitCalendar.test.ts` 用本地 esbuild 打包为临时 `.mjs` 后执行 `node .tmp-habit-calendar.test.mjs`，10 项断言通过（输出：`habitCalendar: 10 assertions passed`）；TypeScript、目标文件 ESLint、Vite 生产构建通过。直接 `node --test` 运行该 `.ts` 文件不适用当前项目的扩展名解析方式。移动端网格使用七列与弹性宽度，未进行真实设备截图验收。
