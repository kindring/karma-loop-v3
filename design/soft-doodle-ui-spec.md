# Soft Doodle UI 视觉与美术资产规范（正式实施版 · A+B+C2 柔边彩铅）

> 状态：**已确认，进入正式实现**（三页原型今日 L1 / 周报 L2 / 收获 L3 及五套主题适配已获人工确认）。

## 1. 核心设计原则：手绘的是生活物件，而不是整个软件界面

融合已验证的三维视觉语言：

- **A · 清爽留白容器**：功能数据区、列表、导航与图表保持干净明亮的纯白卡片底面与清晰留白；默认不在功能页面大面积铺设颗粒纸纹。
- **B · 自然生活场景**：以晨光窗台、阳光远山、花束窗角与萌芽花盆承载生活节律，建立温和的情感焦点。
- **C2 · 柔边彩铅资产**：原创生活物件、场景插画与印章均采用同色系柔边彩铅笔触，拒绝生硬纯黑描边与滤镜式矢量线稿。

### 表达分层（SD-001）

| 层级 | 正式页面 | 容器表面 | 柔边彩铅重心 | 纸张隐喻边界 |
| --- | --- | --- | --- | --- |
| **L0 纯功能层** | 快捷录入弹窗、设置页、筛选条、登录表单 | 干净纯白、1px 标准描边、清晰焦点环 | 零多余装饰 | 无纸纹 |
| **L1 温暖功能层** | 今日看板（`DashboardPage`）、主导航（`AppLayout`/`AppNavigation`） | 纯白核心习惯卡（`.sd-card-bright`）+ 柔和退让次级卡（`.sd-card-quiet`） | 顶栏晨光窗台场景（`C2MorningScene`）+ 角落开放枝叶 + 打卡轻印章反馈 | 仅用于点击记录打开的票据弹窗 |
| **L2 手账叙事层** | 周/月回顾（`LifeWeeklyReportPage`）、记录详情票据（`RecordDetailDialog`） | 纯白数据卡 + 暖白封面卡（`.sd-hero-sunlit`） | 封面远山晨景（`C2WeeklyHorizonScene`）、峰顶小太阳、Karma 萌芽里程碑与「悄悄长大」印章 | 仅用于 `RecordDetailDialog` 暖棉纸面与周/月记格纹纸面（`.sd-journal-paper` + `.sd-washi-tape`） |
| **L3 情感资产层** | 收获页（`ShopPage`、`ShopArtwork`） | 柔光主题英雄卡（`.sd-harvest-hero`）+ 纯白愿望卡 | 阳光花束主插画（`C2HarvestCornerScene`）、5 类愿望物件（`C2WishObject`）、棉纸奖票柔边邮戳（`C2PostmarkStamp`）、统一插花工坊花材、萌芽空状态 | 仅用于待实现撕口棉纸奖票与花束工作台 |

---

## 2. 五套主题严格兼容规则（SD-002）

严格遵守 [app-themes.intent.md](./features/app-themes.intent.md) 与 [app-themes.spec.md](./calculations/app-themes.spec.md)：

- **零修改五套主题原始色值与同步逻辑**：`classic-green`（默认）、`mist-blue`、`apricot-tea`、`celadon-vine`、`sunset-pine` 在 `src/styles/global.css` 与 `src/lib/appTheme.ts` 中的 HEX 定义、默认主题及账号同步规则保持原样。
- **功能色与美术辅助色解耦**：功能卡片、强调按钮、导航高亮、图表与文字读取 `--color-*` 主题令牌；生活物件插画与印章使用独立明亮彩铅色板（`--sd-art-*`），确保在五套冷暖主题下均明朗自然且正文对比度 ≥ 4.5:1。

---

## 3. C2「柔边彩铅」笔触与资产标准（SD-003）

- **全局滤镜与排线（`src/components/soft-doodle/CPencilDefs.tsx`）**：在应用根层（`AppLayout`）统一挂载一次 `#cp-grain-soft`、`#cp-fill-tooth`、`#cp-hatch-light`，**严禁作用于文字与点击热区**。
- **线条与配色**：
  - 禁用纯黑及近黑 `#463930` 统一描边，全部采用与填色协调的深同色/暖灰棕彩铅色（胡桃棕 `#8a6f59`、陶土 `#a86747`、暖珊瑚 `#b8634d`、灰松绿 `#558255`、雾蓝 `#5382a8`、琥珀褐 `#b88332`、玫瑰粉 `#c46d86`）。
  - 外轮廓线宽 `1.25–1.45px`，内部结构线 `0.95–1.05px`（更细更浅）。
  - 允许受光面与非关键边缘自然断开，保留轻微溢色与彩铅纸齿颗粒，**禁止用全局降透明度或高斯模糊模拟柔和**。
- **无障碍规范**：纯装饰性 SVG 标注 `aria-hidden="true"` 与 `focusable="false"`；具独立语义的容器保留原有 `aria-label` 与键盘焦点逻辑。

---

## 4. 既定工程与业务红线（SD-004 ~ SD-006）

- **SD-004（零业务逻辑变更）**：不得改动数据结构、接口协议、状态 store 业务规则、路由路径与现有操作步骤。
- **SD-005（404 资产修复）**：替换 `src/styles/global.css` 中失效的 `/journal_card_assets/08-paper-grain-tile.svg` 与 `RecordDetailDialog.tsx` 中失效的 `/journal_card_assets/04-complete-stamp.svg`，改用轻量内联棉纸颗粒纹理与 `C2Stamp`。
- **SD-006（独立差异隔离）**：`UI-05`（`QuickExpenseModal` 与 `ME-001` 分类必填冲突）不并入本视觉改造任务，保持隔离。
