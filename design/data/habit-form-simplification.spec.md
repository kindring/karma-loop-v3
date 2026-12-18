# Data/UI Spec：习惯表单默认值与字段映射（已确认）

## 范围与数据

- 输入：当前计划 ID、计划列表、可选的已有 `Habit`、用户表单草稿；输出：既有 `Omit<Habit, 'id'>` 和目标计划 ID。
- 使用原 `Habit` 字段：`name`、`iconId`、`description`、`schedule`、`target`、`karmaPoints`、`allowMultipleCheckInsPerDay`、`timed`、`rewardTiming`、`tagIds`。不增加持久化字段。
- 已有进度、周期、图标、计时和奖励规则分别由 `CR-001` 至 `CR-006`、`HICON-001` 至 `HICON-005`、`TA-001` 至 `TA-004` 负责。本规范只规定表单呈现和序列化，不计算 Karma 或进度。

## 规则

- `HF-001` 新建初始草稿：`planId=activePlanId`（无有效计划则为空）；粉花、空说明和标签、Karma 5、`target.type='completion-days'`、`timed=false`、`allowMultipleCheckInsPerDay=false`。独立习惯周期为周。目标数值按有效周期为日 1、周 3、月 12；独立习惯为周 3。计划若有明确默认配置则优先；当前模型只有周期，没有计划级目标／奖励／标签／打卡方式字段，不从其他习惯推断。
- `HF-002` 有效周期：计划内由计划周期决定，旧计划缺少周期按周；独立习惯使用草稿周期。提交计划内习惯的 `schedule` 写入所选计划有效周期以保持元数据一致；统计仍以 `CR-001` 的计划周期为准。编辑从计划移出为独立习惯时沿用 `CR-001`，使用原计划有效周期。
- `HF-003` 目标映射：单行按「目标　[周期] [数值] [天／次]」呈现。计划内周期只读并来自有效计划；独立习惯在该行用“每天／每周／每月”选择周期，沿用 `HF-002/007` 的继承、默认值适配和校验。数值输入仍写 `target.count`；单位选“天”写 `completion-days`，选“次”写 `check-in-count`。切换单位不更改 `timed`、`allowMultipleCheckInsPerDay` 或已输入数值。不再展示独立目标类型分段区、第二行单位或重复目标摘要。
- `HF-004` 打卡方式映射：完成（原普通） = `timed=false, allowMultiple=false`；计数 = `timed=false, allowMultiple=true`；计时 = `timed=true`，下级“单日多次”保留并编辑 `allowMultiple`。由完成或计数切入计时保留原 `allowMultiple` 值；由计时切出按所选完成／计数写对应值。`rewardTiming` 仅在计时时作为有效配置，默认 `end`。
- `HF-005` 编辑回显：从已有 `Habit` 原样载入所有有效字段；旧记录无图标时按 `HICON-002` 回退粉花，无计时或奖励时机时按非计时／结束时。隐藏的非默认配置使更多设置初始展开。仅切换折叠状态不改草稿。
- `HF-006` 提交：名称去首尾空白后非空；数值按 `HF-007` 校验，其余沿用既有合法数值处理。保存后关闭。取消不调用 Store。计划变更只更新归属和有效周期，历史事实不变。
- `HF-007` 切换计划与校验：仅新建时自动适配未手动改动的默认目标数值；手改后保留原数值。新建提交，或编辑中手动改变目标类型／数值／所属计划后，校验 `completion-days` 不超过选定周期可用天数（日 1、周 7、月按当前本地日历月天数）；超出时保留输入并给出提示，提交前需调整。`check-in-count` 沿用现有正整数及上限校验，不按天数限制。编辑既有习惯未改目标类型、数值和所属计划时原样保存；本地月份变化不触发旧目标的重新校验或覆盖。
- `HF-008` 新建与编辑：共用字段和映射；新建按 `HF-001` 初始化，编辑按 `HF-005` 初始化，提交按 `HF-006` 走现有新增或更新动作。
- `HF-009` 第二轮布局：名称行仅保留可访问名称及输入框提示，不常显独立标题；打卡方式标题与“普通／计数／计时”选项同一行，窄屏可自然换行；“更多设置”整行按钮、箭头右对齐。缩小行距及底部无意义留白；表单输入、选择器统一高度、圆角与主题背景。桌面弹窗四角使用同一圆角，手机底部面板仅顶部两角同尺寸圆角、底边贴屏。自动填充后的输入背景与文字仍使用主题色。上述变化只影响显示和操作入口，不改 `HF-001/002/004~008` 的数据初始化、映射、提交及统计语义。
- `HF-010` 说明位置：新建和编辑共用表单中的习惯说明输入框常显于名称输入框正下方，并与名称输入框左边缘对齐；不显示独立标题，用 placeholder 表达用途并保留可访问名称。从“更多设置”移除原位置，且只渲染一次。说明仍非必填，编辑从 `initialHabit.description` 回显，提交仍写入原 `description` 字段；展开和折叠更多设置不改变说明草稿。
- `HF-011` 控件可发现性：图标入口仍为单个按钮，包含当前图标、右下角纯铅笔标识和低强调“换图标”文字；整个按钮触发原图标选择面板，并具可见 hover、键盘 focus 与 active 状态。名称及说明输入框对齐不变。打卡方式内部值仍为 `normal/count/timed`，仅把 `normal` 显示为“完成”；按顺序显示 CheckCircle／Plus／Timer 线性图标，图标使用 `src/components/icons/` 组件，复用现有 `PlusIcon`。当前选择下方展示对应的一行 12–13px 次级文字：“点击一次即完成，如早睡。”、“每次打卡累加次数，如喝水。”、“记录执行时长，如阅读。”。切换选项只更新说明及既有方式状态，不改变 `HF-004` 映射；计时的单日多次与奖励时间继续可用。说明行保留稳定高度，窄屏可读且不溢出。

切换计划的最小伪代码：

```text
nextPeriod = selectedPlan?.schedule?.period ?? (selectedPlan ? 'week' : independentPeriod)
if creating && !targetCountWasEdited:
  targetCount = defaultDays(nextPeriod) // day 1, week 3, month 12
else:
  keep targetCount
if (creating || editedTargetType || editedTargetCount || editedPlan) &&
   target.type == completion-days && targetCount > daysInCurrentPeriod(nextPeriod):
  show validation error; keep draft; do not submit
```

## 映射核对向量

| ID | 草稿或原数据 | 预期 |
| --- | --- | --- |
| TV-HF-001 | 周计划，新建只填“阅读” | 当前计划；周、达成 3 天，单行显示“目标　每周 [3] [天]”；打卡方式显示“完成”（原普通），Karma 5、粉花、无标签 |
| TV-HF-002 | 日计划，新建只填“早起” | 当前计划；日、达成 1 天，可在当天达标 |
| TV-HF-007 | 月计划，新建只填“阅读” | 当前计划；月、达成 12 天，单行显示“目标　每月 [12] [天]” |
| TV-HF-008 | 新建周计划默认 3 天，未手改即切到月计划 | 自动变为 12 天；若先手改为 5 天，再切月计划，则保留 5 天 |
| TV-HF-009 | 新建周计划手改为 5 天，再切日计划 | 保留草稿 5 天，提示超过日周期 1 天，提交前调整；计数目标 5 次则可保留 |
| TV-HF-003 | 旧习惯：`target=check-in-count/8, timed=false, allowMultiple=false` | 目标行显示原周期、8、次；打卡方式显示“完成”；保存后值不变 |
| TV-HF-004 | 旧习惯：`target=completion-days/3, timed=true, allowMultiple=true, rewardTiming=start` | 目标行显示原周期、3、天；计时＋单日多次、开始奖励回显；保存后值不变 |
| TV-HF-005 | 名称下输入说明，展开输入 Karma、标签，折叠再展开 | 全部草稿仍在；关闭后原记录不变 |
| TV-HF-010 | 编辑已有说明的习惯；不展开更多设置即修改说明并保存 | 名称下回显原说明；保存后原字段更新，其他配置不变 |
| TV-HF-011 | 新建打开图标入口并切换三种打卡方式；编辑旧普通与计时且单日多次习惯 | 现有面板仍打开；辅助说明对应当前方式；普通显示“完成”但序列化仍为 `timed=false, allowMultiple=false`；计时组合原样回显和保存 |
| TV-HF-006 | 周计划习惯移动到独立习惯 | 独立周期为周；原打卡与 Karma 不改 |

## 不变量与待确认

- 每个习惯仍只属于一个计划或独立集合；`id` 和既有打卡事实不因表单视觉重构改变。
- `target.type`、`allowMultipleCheckInsPerDay`、`timed` 独立保存；“目标类型”与“打卡方式”不得互相推断。
- 待确认问题：无。用户已确认默认值、计划继承、自然语言摘要、打卡方式映射与新建编辑共用表单。
