# Artwork Lab Stage 2 · 资产审计、生活语义规格与 AI 生产清单（Spec）

> 规则编号：`AA2-001 ~ AA2-008`（完全复用 Stage 1 `AA-001 ~ AA-008` 解析与回退引擎，不重复造轮子）。

---

## 1. 现有资产审计清单（AA2-001）

### 1.1 习惯图标数据与历史兼容现状

- **枚举定义**：[domain.ts](file:///e:/0Project/item/karma-loop-v3/src/types/domain.ts) 中 `HabitIconId` 仅含 8 项装饰图标：`flower-pink`、`bear-yellow`、`flower-blue`、`flower-purple`、`flower-orange`、`star-gold`、`bunny-lilac`、`moon-blue`。
- **历史映射**：[habitIconCatalog.ts](file:///e:/0Project/item/karma-loop-v3/src/components/icons/habitIconCatalog.ts) 已将旧 ID `flower-yellow` 映射到 `bear-yellow`，缺省回退 `flower-pink`。
- **存储兼容**：[storage.ts](file:///e:/0Project/item/karma-loop-v3/src/lib/storage.ts) 与服务端透传 `habit.iconId` 字符串，未对新语义 ID 做硬拦截；但 [habitTotalCalendar.ts](file:///e:/0Project/item/karma-loop-v3/src/lib/habitTotalCalendar.ts) 存在 `.startsWith('flower-')` 的花朵聚簇逻辑，正式迁移时须保留老 `flower-*` 聚簇并让新生活语义 ID 走通用渲染分支。
- **现有选择器**：[HabitFormModal.tsx](file:///e:/0Project/item/karma-loop-v3/src/features/habits/components/HabitFormModal.tsx) 默认折叠（仅展示当前图标 + `换图标` 入口），点开后平铺 8 个装饰图标；无名称推荐、无分类、无搜索、无最近使用。

### 1.2 资产四分类盘点（正式 / 占位 / 重复 / 缺失）

| 分类 | 资产项 | 路径 | 当前结论与后续动作 |
| --- | --- | --- | --- |
| **正式素材（Official）** | 8 枚 C2 升级版自由装饰图标 | `src/components/icons/HabitLibraryIcon.tsx` | 归入 `decor`（自由装饰）分类，永久保留并映射 `decor.*` |
| **正式素材（Official）** | 正式页面场景/印章/愿望/花材组件 | `src/components/soft-doodle/C2ArtAssets.tsx` | 已用于今日/周报/收获正式页；后续可渐进替换为独立素材包文件 |
| **正式素材（Official）** | 既有静态花束与印章 SVG | `public/karma-assets/*.svg`、`public/{round-complete,rectangle-postmark,achievement-seal}.svg` | 保留兼容，避免破坏旧引用 |
| **占位素材（Placeholder）** | Stage 1 三套成长序列（18 枚）+ 5 枚静态 + 淡墨对照包 + 探针包 | `public/art-packs/{c2-soft-pencil,ink-sketch-minimal,fallback-probe}/` | 均已显式标注 `placeholder: true`，仅作管线验证，**不视作美术终稿** |
| **重复 / 待归口素材（Duplicate）** | `sneaker` / `lamp` / `gift` / `completed` / `windowsill` 在组件、V2 原型与 `c2-soft-pencil` 中三处并存；3 个未解压 `.zip` 归档 | `public/*.zip`、`design/previews/soft-doodle-ui/v2/` | Stage 3 接入正式页时收敛至单一资产包源；本阶段不删未确认文件 |
| **缺失素材（Missing）** | **64 项生活物件语义**（优先 P0 24 项 + P1 40 项）待正式 AI 生产 | 见第 2、3 节 | 通过 AI 绘图管线分批补齐，缺失期间由三级回退兜底 |

---

## 2. 12 大生活语义分类与 74 项注册规范（AA2-002）

分类定义独立于任何素材包（`src/lib/artAssets/lifeCatalog.ts`）：

| 分类 ID | 中文名称 | 规划项数 | P0 优先 | 说明 |
| --- | --- | --- | --- | --- |
| `learning` | 学习阅读 | 6 | 3 | 阅读、笔记、背单词、网课、备考、自习 |
| `diet` | 饮食健康 | 6 | 3 | 喝水、好好吃饭、水果、热茶、咖啡、营养素 |
| `fitness` | 运动身体 | 6 | 3 | 跑鞋、瑜伽垫、哑铃、骑行、游泳、跳绳 |
| `sleep` | 作息休息 | 6 | 2 | 暖台灯、小闹钟、眼罩、枕头、泡脚、断网沙漏 |
| `creative` | 艺术创作 | 6 | 2 | 画笔、吉他、相机、写作羽笔、手工、黑胶 |
| `work` | 工作专注 | 6 | 2 | 番茄钟、电脑、待办夹板、收件箱、公文包、日历 |
| `order` | 生活秩序 | 6 | 2 | 扫帚整理、牙刷护肤、洗衣篮、桌面托盘、床铺、做饭 |
| `mind` | 内在情绪 | 6 | 2 | 冥想莲叶、情绪日记、香薰、晒太阳、呼气云、肯定镜 |
| `social` | 关系陪伴 | 6 | 2 | 暖心信封、宠物爪印、双人茶杯、礼盒、电话、亲子 |
| `finance` | 财务消费 | 6 | 2 | 存钱罐、记账本、冷静标签、定投嫩芽、钱包、便当 |
| `nature` | 自然成长 | 6 | 1 | 窗台盆栽、破土新芽、洒水壶、树叶标本、远山、晴雨 |
| `decor` | 自由装饰 | 8 | 0（已内置正式） | 完整保留 8 项历史装饰图标（粉/蓝/紫/橙花、小熊、小兔、星星、月亮） |

- **元数据字段**：`id`、`label`、`lifeCategory`、`keywords: string[]`、`selectable: boolean`、`priority: 'p0' | 'p1' | 'builtin'`、`linkedGrowthId?: 'habit.hydration' | 'habit.reading' | 'growth.generic'`、`fallbackIconId: HabitIconId`、`legacyIconId?: HabitIconId`、`promptSubject?: string`。

---

## 3. AI 素材生产规范与 P0 24 项优先清单（AA2-003）

### 3.1 目录与版本留痕规范

```text
art-source/
  c2-soft-pencil/
    STYLE_GUIDE.md          # 统一 C2 风格规范与负向提示词
    prompts.json            # 每个 semanticId 的提示词、seed、模型版本与审核状态
    raw/                    # 原始高清透明底 PNG（1024×1024）
public/art-packs/
  c2-soft-pencil/
    manifest.json           # 运行时清单（明确区分 official 与 placeholder）
    assets/                 # 运行时导出 WebP / PNG / 原创 SVG（建议 256×256 或 512×512）
```

### 3.2 C2 柔边彩铅 AI 生成统一风格约束

- **画风核心**：日系温暖绘本感彩色铅笔 / 柔蜡笔手绘单物件插画，同色系柔和轮廓，**严禁统一纯黑/深炭黑粗描边**，不依赖 CSS 噪点滤镜伪造手绘感。
- **构图约束**：透明背景、居中单主体（占画布 74%–80%）、**不加强制白色贴纸背板与厚描边**、**绝不嵌入文字与数字**、在 `24px` 缩略图下主体外轮廓仍清晰可辨。
- **禁止项**：禁止以 emoji、字体符号或临时拼凑的低质几何 SVG 标记为 `official`。

### 3.3 P0 24 项高频生活物件优先生产清单

1. `life.book_open`（翻开的书） 2. `life.notebook_pen`（笔记本与钢笔） 3. `life.flashcards`（单词记忆卡）
4. `life.water_glass`（柠檬温水杯） 5. `life.healthy_bowl`（轻食暖餐碗） 6. `life.apple_fruit`（新鲜苹果水果）
7. `life.sneaker`（帆布跑鞋） 8. `life.yoga_mat`（卷起的瑜伽垫） 9. `life.dumbbell`（柔和配色小哑铃）
10. `life.lamp_warm`（晚间暖台灯） 11. `life.alarm_clock`（圆润桌面闹钟）
12. `life.paintbrush`（水彩画笔调色碟） 13. `life.guitar_note`（暖木吉他）
14. `life.tomato_timer`（番茄计时器） 15. `life.laptop_desk`（干净笔记本电脑）
16. `life.broom_tidy`（原木小扫帚） 17. `life.toothbrush`（牙刷与陶瓷漱口杯）
18. `life.meditation_leaf`（静心莲叶） 19. `life.journal_heart`（情绪日记本）
20. `life.letter_envelope`（暖心信封） 21. `life.paw_pet`（小猫爪印）
22. `life.piggy_jar`（零钱玻璃存钱罐） 23. `life.receipt_book`（记账票据本）
24. `life.potted_plant`（窗台迷迭香盆栽）

---

## 4. 习惯图标选择器交互规格（AA2-004）

- **零额外默认成本**：新建/编辑习惯弹窗默认保持现状——仅展示当前图标按钮（+ `换图标`）与名称/说明输入；不填写或不动图标即可直接保存，不强制选择分类或成长模式。
- **按需展开面板**：
  1. **智能本地推荐条**：根据用户输入的习惯名称实时匹配 `keywords`（纯本地字符串与分词包含，零网络请求），最多展示 4–6 个最相关生活物件，点一下即选中并收起（可选保持打开）。
  2. **即时搜索框**：按中文名称、关键词或语义 ID 检索全部 74 项可选图标。
  3. **最近使用**：本地记录最近选择的最多 6 枚图标（去重保序），老用户复选一步完成。
  4. **12 分类标签栏**：支持按生活语义分类浏览，并单独保留 **自由装饰** 标签直达全部 8 项经典装饰图标。
  5. **当前选中态 & 占位可见性**：清晰高亮当前图标；若所选语义在当前包中尚属缺失或占位，直接安全回退并标注状态（正式页面中不暴露开发态技术词）。

---

## 5. 静态身份图标与成长序列解耦规范（AA2-005）

- 习惯的 `iconId`（静态身份图标，如 `life.water_glass` 或旧 `flower-blue`）负责在**今日列表、月历与习惯卡片**中提供稳定的视觉锚点，不会因某天打卡次数变化而让列表图标反复跳变。
- `linkedGrowthId`（可选关联成长序列，如 `habit.hydration`、`habit.reading`、`growth.generic`）仅用于**习惯详情、周月回顾或情感里程碑**场景；无专属序列时可展示 `growth.generic` 或仅保持静态图标。
- 切换素材包、替换图标或增减成长序列，**绝不改变**习惯的 `id`、历史打卡、连胜、Karma 或统计数据。

---

## 6. 历史兼容映射规范（AA2-006）

- 8 项历史 `HabitIconId` 与 `decor.*` 语义 ID 双向映射，旧记录 `flower-yellow` 自动兼容至 `decor.bear_yellow` / `bear-yellow`。
- 统一解析函数 `resolveHabitVisualAsset(iconIdOrSemanticId, activePack, defaultPack)`：
  - 若为历史 `HabitIconId` 或 `decor.*`：在自定义素材包提供覆盖时使用素材包资源，否则直接渲染内置正式 `HabitLibraryIcon`（标为 `builtin-official`）。
  - 若为 `life.*`：走 Stage 1 三级回退（`activePack -> defaultPack -> fallbackIconId`），保证缺失资产永不空白、永不报错。
