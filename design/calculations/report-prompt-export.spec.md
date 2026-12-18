# Calculation & Display Spec：月报聚合与完整提示词整理复制

## 状态与范围

- 已确认，可实现。用户于 2026-12-01 确认本 Spec 与 `design/features/report-prompt-export.intent.md`；规则编号为 `RPE-001` 至 `RPE-006`。
- 既有周报规则 `LWR-01`～`10`、`LWR12-01`～`08` 在周报模式下完全保持不变；本 Spec 仅补充月报聚合、周／月切换和提示词整理复制能力。

## 规则

- **RPE-001 模式与路由参数**：
  - 路由继续使用 `/records/weekly`；记录页 `WeeklyReportCard` 链接保持有效（文案可延续或兼顾回顾入口）。
  - 查询参数：`mode = params.get('mode') === 'month' ? 'month' : 'week'`。
    - `mode === 'week'`：沿用 `resolveLifeReportWeek(params.get('week'), now)`（`YYYY-MM-DD` 周一）。
    - `mode === 'month'`：使用 `resolveLifeReportMonth(params.get('month'), now)`（`YYYY-MM`），合法历史月份保留，无效或未来月份回退至当前本地月。
  - 月报感想复用既有 `weeklyReflections` 映射，以 `YYYY-MM` 作为键（与周键 `YYYY-MM-DD` 严格互斥），不修改服务端接口、数据库结构或持久化 schema 版本。
- **RPE-002 月报纯函数聚合（`buildLifeMonthlyReport`）**：
  - 复用 `LifeWeeklyFacts` 与 `LWR-02`～`08` 同一套事实口径，时间窗口改为所选本地自然月 `[YYYY-MM-01 00:00, 下月 1 日 00:00)`；当前月截止 `now`，历史月截止月末。
  - 统一返回与周报同构的 `LifeWeeklyReport` 结构（或共享类型 `LifePeriodReport`）：
    - `days` 覆盖当月全部 28–31 个自然日；
    - `habits` 按当月事实汇总次数、活跃天数、计时分钟数；仅当前月、有效周期为 `month` 且 `target.count > 0` 时计算 `goal`（与 `LWR-03` 一致）；
    - `timedMinutes` / `activityComposition` 按与月窗口及截止点的交集汇总（`LWR-04`）；
    - `expenseCents` / `categories` / `categoryRecords` 复用 `summarizeExpenses(transactions, range, 'month')` 与 `allocateCents`（`LWR-05`）；
    - `themes` 沿用有效标签去重计数（`LWR-06`）；
    - `moments` 沿用 `LWR12-06`～`07` 跨日优先选取算法，周报最多 5 条、月报最多 8 条，覆盖全月更多不同日期；
    - `karma` 沿用 `LWR-08`。
  - 月报视图复用既有章节：封面显示 `YYYY 年 M 月` 与「这一月的生活」；足迹章以紧凑全月柱条展示 28–31 天（标 1 日／10 日／20 日／末日刻度，不横向溢出）；习惯章以列表行展示名称、次数、天数、耗时与月目标进度条（不强行塞入 31 列矩阵）；其余章节与周报共用渲染。
- **RPE-003 报告纯函数文本整理（`formatReportForPrompt`）**：
  - 纯函数输入：`report`、`mode: 'week' | 'month'`、`periodTitle`（如 `2026 年第 48 周` / `2026 年 11 月`）、`isCurrentPeriod: boolean`、`reflection?: string`。
  - 输出结构化 Markdown 文本，严格基于真实事实，空分节自动省略：
    1. 标题与周期范围（进行中周期注明“截至今日”）；
    2. `## 整体概览`：总记录数、活跃天数／总天数、习惯打卡次数、已记录活动时长、消费总额与笔数（有支出时）、Karma 获得／消耗／净变化（有变动时）；若全周期无任何事实则输出“本周期暂无生活记录”；
    3. `## 习惯打卡`：每条习惯的次数、活跃天数、已记录时长（有则写）、当前目标进度（有则写）；
    4. `## 时间去向`：按时长降序列出活动名与分钟数；
    5. `## 生活开销`：总额及各分类金额与占比；
    6. `## Karma 与兑换`：获得、消耗、净值及愿望／花艺兑换项；
    7. `## 高频主题`：标签名与关联记录数；
    8. `## 生活片段与备注`：每条片段的日期、来源、标题与原文备注（保留换行缩进）；
    9. `## 我的复盘感想`：非空周记／月记原文。
- **RPE-004 提示词预设与本地自定义（`reportPrompt.ts`）**：
  - 内置 3 套预设（按周／月自动适配“这一周／这一月”称谓，或使用通用“本周期”表述）：
    1. `gentle-review`（默认，**温和生活复盘**）：以温和、不评判的视角总结亮点、观察生活节奏、提出 1–2 个轻量微调建议。
    2. `habit-time`（**习惯与时间诊断**）：分析习惯执行稳定性与时间投入结构，指出精力分布与下周期可行优化。
    3. `expense-insight`（**消费结构分析**）：结合消费分类占比与生活片段分析开销结构，给出温和实用的下周期消费建议。
  - 拼接规则 `composeFullReportPrompt(promptText, reportMarkdown)`：
    - 若 `promptText.trim()` 非空：返回 `${promptText.trim()}\n\n---\n\n${reportMarkdown}`；
    - 若为空：直接返回 `reportMarkdown`。
  - 本地偏好保存：保存在 `localStorage` 键 `karma_loop_report_prompt_v1`（`{ presetId, customByPreset: Partial<Record<PresetId, string>> }`），按预设分别记住用户修改的自定义提示词；支持「恢复默认」清除当前预设的自定义覆盖。读取异常时安全回退内置默认，不阻塞页面。不修改 `PersistentData` 或服务端表结构。
- **RPE-005 弹窗交互与剪贴板复制**：
  - 页面头部提供「复制提示词」按钮，打开 `ReportPromptModal`（支持 `Escape` 与点击遮罩关闭，320px 手机端纵向滚动无横向溢出）。
  - 弹窗内包含：
    - 3 套预设切换按钮 + 当前预设被修改时显示的「恢复默认」按钮；
    - 可编辑「特定提示词」多行输入框（实时更新本地偏好与预览）；
    - 可展开／只读「完整提示词预览」（显示总字数与完整拼接结果，支持直接全选）；
    - 主按钮「复制完整提示词」：优先调用 `navigator.clipboard.writeText`，不可用时降级到临时 `<textarea>` + `document.execCommand('copy')`；成功显示「已复制」状态提示，失败提示用户展开预览手动复制。
- **RPE-006 事实边界**：
  - 整理文本为只读投影，不修改任何记录、Karma、习惯或感想事实。
  - 若当前在页面感想区输入了内容但尚未点击保存，弹窗仍从 Store 事实读取已保存感想（或仅读取已保存状态，避免未保存草稿歧义）。

## 测试向量

| 向量 ID | 规则 | 输入与场景 | 预期输出 |
| :--- | :--- | :--- | :--- |
| **TV-RPE-001** | RPE-001 | `resolveLifeReportMonth` 传入合法历史月、未来月、非法串、`null` | 历史月原样返回；未来／非法／空均回退当前本地月 `YYYY-MM` |
| **TV-RPE-002** | RPE-002 | 跨 2 月（28/29 天）与 3 月的计时会话、消费、月目标习惯与跨日片段 | 月报精确切分至当月窗口与截止点；仅当前月月目标显示 `goal`；月报片段最多 8 条且跨日优先 |
| **TV-RPE-003** | RPE-003 | 完整周报数据含习惯、计时、消费、Karma 兑换、标签、带备注片段与周记 | 输出包含全部非空章节与真实数值／原文，数据一致无虚构 |
| **TV-RPE-004** | RPE-003 | 全空月报（无记录、无消费、无感想） | 输出周期头与「本周期暂无生活记录」，不生成空白分节 |
| **TV-RPE-005** | RPE-004 | 分别拼接非空提示词、空白提示词，及读写／重置自定义本地偏好 | 非空提示词用 `---` 分隔拼接；空白仅返回报告正文；自定义按预设持久保存并可恢复默认 |
| **TV-RPE-006** | RPE-001 | 在 `weeklyReflections` 中同时保存周键 `2026-11-30` 与月键 `2026-11` | 两者互不覆盖，读取、清空与持久化兼容 |

## 不变量

1. 周报模式下既有全部指标、排版、URL 兼容性和测试向量保持零回归。
2. 完整提示词只拼接用户选定／编辑的提示词与真实周期报告文本，不编造缺失字段或修改任何事实数据。
3. 月报感想键 `YYYY-MM` 与周报感想键 `YYYY-MM-DD` 永不冲突。

## 待确认问题

- 无。
