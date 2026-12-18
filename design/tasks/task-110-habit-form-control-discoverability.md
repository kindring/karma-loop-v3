# 任务交接单：习惯表单控件可发现性

## 状态与待确认

- 已确认，可实现。用户本轮明确要求局部优化图标选择与打卡方式的语义表达。
- 待确认问题：无。

## 规则与允许修改范围

- 项目准则：`design/project.intent.md` 第 2 节“简化的是操作路径，而不是必要的信息”。
- Intent：`design/features/habit-form-simplification.intent.md` 的 `HF-INT-009`；验收 `AC-HF-010`。
- Spec：`design/data/habit-form-simplification.spec.md` 的 `HF-011`、`TV-HF-011`；原 `HF-001~010` 继续适用。
- 允许修改 `src/features/habits/components/HabitFormModal.tsx` 的图标入口和打卡方式呈现；`src/components/icons/index.tsx` 可最小新增 CheckCircle、Timer、纯 Pencil 线性图标，复用现有 `PlusIcon`。可增补直接覆盖本轮交互的必要测试及本交接单对账。
- 不改领域模型、`habitFormLogic.ts`、Store、进度／奖励／计时算法、图标面板选项、其他页面或全局视觉体系。

## 实施与验收

1. 图标按钮覆盖图标、右下角小型 Pencil 与下方低强调“换图标”；整个区域点击打开既有面板，hover、focus、active 状态可辨。名称和说明输入框保持左对齐。
2. 三种打卡方式展示“完成／计数／计时”和对应 CheckCircle／Plus／Timer 图标；原 `normal/count/timed` 值及字段映射不变。下方单行辅助文字随选择同步为用户提供的三句话，使用 12–13px 次级文字。
3. 保留计时下单日多次和原编辑回显；在 320px 窄屏核对文字可读、无横向溢出、说明切换无明显高度跳动。新建只输入名称仍可创建；旧普通习惯显示“完成”后直接保存不改变语义。
4. 运行 TypeScript、目标 ESLint、相关直接测试与构建，记录未能完成的浏览器／设备验收。

## 复杂度边界

本轮只增必要视觉线索和辅助文字；不新增配置步骤、数据字段、依赖或结构重构。

## 实现对账与检查

- `HF-INT-009/HF-011`：图标入口仍是原选择面板的单个按钮，现有图标右下显示 Pencil，按钮下方显示“换图标”，整块区域具有 hover、focus、active 状态；名称与说明共用两列布局并保持左对齐。
- 打卡方式只把 `normal` 的显示文案改为“完成”，三项使用 CheckCircle／Plus／Timer 线性图标；下方辅助说明由原方式状态切换，沿用 `modeFields` 和计时下单日多次配置。
- 检查：TypeScript、目标文件 ESLint、原习惯表单逻辑测试 4 项、Vite 生产构建通过。构建仅有既有 SVG 路径和大 chunk 提示；320px 及真实浏览器状态尚未完成视觉实测。
