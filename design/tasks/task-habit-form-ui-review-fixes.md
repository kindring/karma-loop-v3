# 任务交接单：习惯添加/编辑界面 UI 审查全量优化

- **状态**：已确认，可实现（用户确认：全部优化）
- **待确认问题**：无
- **依据规则**：`HF-001`–`HF-011`、`SD-001`（L0 纯功能层）、`UI-04`（≥44px 热区与统一焦点反馈）

## 允许修改范围
- `src/features/habits/components/HabitFormModal.tsx`
- `src/features/habits/components/HabitIconPickerPanel.tsx`
- `src/components/TagMultiSelect.tsx`

## 验收项（对应本轮审查 1–7）
1. 编辑仅填写了 `description` 的习惯时，「更多设置」保持默认折叠（符合 `HF-005` & `HF-010`）。
2. 目标数值输入改用字符串草稿，退格清空不再回填 `0`；独立周期/数值/单位三控件在移动端 `16px` 下无文字裁切且 320px 不横向溢出。
3. 点击外层遮罩可关闭弹窗，键盘支持 `Escape` 关闭、`Tab`/`Shift+Tab` 焦点循环及关闭后归还焦点。
4. 错误提示改用主题语义色 `text-negative`，常驻固定底部操作栏正上方（展开长面板时仍可见），且名称/目标数值出错时给出边框提示。
5. 关闭按钮达到 `44×44px` 触控热区；习惯说明、奖励时机补齐 `focus:border-accent focus:outline-none`；图标面板搜索框升至 `h-9`、分类胶囊与最近图标扩大热区。
6. 左侧图标按钮垂直居中并采用 `size-12` 框体；「所属计划 / 目标 / 打卡方式」统一左侧定宽标签对齐；弹窗外框、标题栏、底部栏补齐轻量边界线。
7. 计时高级项收进统一分组卡；`TagMultiSelect` 内新建标签 Karma 输入框使用 `bg-card` 与外框 `bg-subtle` 拉开对比。
