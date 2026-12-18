# 可替换成长式美术资产系统技术规格（Spec）

> 状态：第一阶段架构与 Artwork Lab 规格（规则编号 `AA-001 ~ AA-008`）。

---

## 1. 语义 ID 注册表（AA-001）

所有美术引用统一使用点分层级语义 ID（`<domain>.<name>`），业务层禁止直接引用 `/art-packs/...` 路径。

### 1.1 第一阶段已注册语义 ID

| 语义 ID | 分类 | 类型 | 名称 | 兜底功能图标 ID | 说明 |
| --- | --- | --- | --- | --- | --- |
| `habit.hydration` | `habit` | `progressive` | 饮水成长系列 | `flower-blue` | 6 阶段饮水生活物件成长序列 |
| `habit.reading` | `habit` | `progressive` | 阅读成长系列 | `flower-pink` | 6 阶段阅读与书桌成长序列 |
| `growth.generic` | `habit` | `progressive` | 通用成长系列 | `flower-orange` | 6 阶段种子破土至向阳盛开，供未专属定制习惯复用 |
| `status.completed` | `status` | `static` | 已完成印章 | `star-gold` | 打卡或目标达成轻印章 |
| `object.sneaker` | `object` | `static` | 散步帆布鞋 | `flower-orange` | 户外散步静态生活物件 |
| `object.lamp` | `object` | `static` | 晚间暖台灯 | `moon-blue` | 睡前秩序静态生活物件 |
| `object.gift` | `object` | `static` | 心愿小礼盒 | `flower-purple` | 收获愿望静态生活物件 |
| `scene.morning_windowsill` | `scene` | `static` | 晨光窗台场景 | `star-gold` | 顶栏自然晨光生活微场景 |

---

## 2. 资产类型模型（AA-002）

- **`static`（第一阶段实现）**：单一资源路径，支持 `.svg` / `.png` / `.webp`。
- **`progressive`（第一阶段实现）**：按成长阶段 `1..6` 映射对应资源路径。
- **`state`（预留扩展）**：按语义状态键（如 `idle` / `active` / `completed`）映射资源。
- **`composite`（预留扩展）**：声明图层列表与锚点顺序，后续用于多物件组合场景，第一阶段不开发编辑器。

---

## 3. Asset Pack 与 `manifest.json` 规范（AA-003）

每个素材包独立存放于 `public/art-packs/<packId>/`，根目录包含 `manifest.json` 及 `assets/` 资源文件：

```json
{
  "schemaVersion": 1,
  "packId": "c2-soft-pencil",
  "name": "C2 柔边彩铅",
  "version": "0.1.0-placeholder",
  "author": "Karma Loop Studio",
  "style": "柔边同色系彩铅手绘",
  "description": "首套 C2 柔边彩铅成长素材包（当前含架构验证占位素材）。",
  "isDefault": true,
  "assets": {
    "habit.hydration": {
      "kind": "progressive",
      "placeholder": true,
      "note": "架构验证占位素材，待 AI 绘图终稿替换",
      "stages": {
        "1": "assets/habit-hydration-s1.svg",
        "2": "assets/habit-hydration-s2.svg",
        "3": "assets/habit-hydration-s3.svg",
        "4": "assets/habit-hydration-s4.svg",
        "5": "assets/habit-hydration-s5.svg",
        "6": "assets/habit-hydration-s6.svg"
      }
    },
    "status.completed": {
      "kind": "static",
      "placeholder": true,
      "src": "assets/status-completed.svg"
    }
  }
}
```

### 路径与格式安全约束

- 资源路径必须为素材包内的相对路径（禁止 `..`、`http://`、`https://`、`/` 开头路径）。
- 仅允许 `.svg`、`.png`、`.webp` 扩展名（不区分大小写）。
- 允许单条素材标注 `placeholder: true`，Artwork Lab 必须显式展示占位警示，禁止将占位素材视作美术终稿验收通过。

---

## 4. 独立成长阶段映射规则（AA-004）

成长阶段计算独立维护于 `src/lib/artAssets/growthStages.ts`，与具体素材包无关：

| 阶段 | 名称 | 累计记录次数区间 | 说明 |
| --- | --- | --- | --- |
| Stage 1 | 起步 · 初芽 | `0` | 尚未开始或首笔前 |
| Stage 2 | 萌动 · 初现 | `1 – 2` | 完成最初一两次行动 |
| Stage 3 | 渐进 · 舒展 | `3 – 5` | 节奏开始显现 |
| Stage 4 | 成势 · 丰润 | `6 – 11` | 形成稳定生活习惯 |
| Stage 5 | 丰盈 · 积淀 | `12 – 20` | 持续沉淀的日常秩序 |
| Stage 6 | 盛放 · 圆满 | `21+` | 长期坚持后的丰盛状态 |

边界处理：负数、`NaN`、非有限数值安全归零至 Stage 1；小数向下取整。

---

## 5. 三级素材解析与安全回退机制（AA-005）

解析输入：`{ semanticId, recordCount?, activePack, defaultPack }`。

1. **优先读取当前激活素材包**：
   - `static`：取 `activePack.assets[semanticId].src`。
   - `progressive`：先由 `resolveGrowthStage(recordCount)` 计算目标阶段 `stage`，再取 `activePack.assets[semanticId].stages[stage]`。
2. **第一层回退（默认素材包）**：
   - 若当前包缺少该 `semanticId`（`fallbackReason: 'pack-missing-asset'`）或缺少目标 `stage`（`fallbackReason: 'pack-missing-stage'`），自动查询 `defaultPack` 的对应语义 ID 与阶段。
3. **第二层回退（内置功能图标）**：
   - 若默认包同样缺失或路径非法（`fallbackReason: 'default-missing-fallback-icon'`），返回 `src: null` 与 `fallbackIconId`，UI 层渲染内置 `HabitLibraryIcon`（现有功能图标）。
4. **第三层运行时回退（图片加载失败）**：
   - 渲染组件 `ArtAssetView` 监听 `<img>` `onError`；若文件 404 或损坏，自动切换至内置功能图标并标注 `runtime-load-error`，绝不导致页面报错或交互不可用。

---

## 6. 素材包完整性校验规范（AA-006）

`validateArtPackManifest(manifest, registry)` 输出结构化检查报告：

- 元数据必填校验：`packId`、`name`、`version`、`author`、`schemaVersion === 1`。
- 覆盖度统计：对比 `SEMANTIC_ASSET_REGISTRY` 报告 `missingAssets`（缺失语义 ID）与 `missingStages`（成长系列缺失阶段）。
- 类型一致性校验：包内条目的 `kind` 必须与注册表一致。
- 路径合法性校验：禁止 `..`、绝对路径或非 `.svg/.png/.webp` 格式，异常写入 `invalidPaths`。
- 未知语义 ID 提示：`unknownSemanticIds`（不阻断扩展，仅在实验室提示）。
- 占位状态汇总：`placeholderAssets`，明确列出尚未替换为终稿的素材。

---

## 7. Artwork Lab 验收规格（AA-007）

挂载于现有 Soft Doodle Playground（不进入正式导航），提供以下完整能力：

1. 按素材包切换与浏览（默认 C2 柔边彩铅包、极简淡墨部分覆盖包、缺失/断链回退验证包）。
2. 按语义分类筛选（全部 / 习惯 / 状态 / 物件 / 场景）。
3. 同一素材在不同风格包 + 功能图标兜底下的横向对比。
4. 成长系列 1–6 阶段连续视图，支持滑块、加减与快捷档位模拟记录次数并实时高亮当前阶段。
5. `24 / 32 / 48 / 64 / 104 / 256px` 六档真实像素尺寸对照。
6. 跟随顶部五套主题切换，并提供主题小卡预览。
7. 缺失素材、缺失阶段、无默认包与图片 404 运行时回退的独立验证面板。
8. 展示解析路径、来源包、版本号、占位标识及完整性校验明细。

---

## 8. AI 素材生产与零代码替换指南（AA-008）

后续由 AI 绘图工作流生产新素材或整套新风格时，**无需修改任何业务组件**：

1. **替换现有素材包中的占位图（如将 `c2-soft-pencil` 升级为 AI 终稿）**：
   - 将 AI 生成的透明底 `.png` / `.webp` 或清理后的 `.svg` 放入 `public/art-packs/c2-soft-pencil/assets/`（建议输出 512×512 或 1024×1024 正方形画布，主体占画布 72%–82%，留白均匀以兼顾 24px 与 256px）。
   - 在 `public/art-packs/c2-soft-pencil/manifest.json` 中更新对应 `src` 或 `stages["1".."6"]` 路径，并将该条目的 `"placeholder"` 改为 `false`（或移除），递增 `version`。
2. **新增整套美术风格包**：
   - 新建目录 `public/art-packs/<new-pack-id>/assets/` 并放入资源（可仅覆盖部分语义 ID 或部分阶段，其余自动回退默认包）。
   - 创建 `public/art-packs/<new-pack-id>/manifest.json`。
   - 将 `<new-pack-id>` 追加至 `src/lib/artAssets/packLoader.ts` 的 `ART_PACK_IDS` 列表。
3. **验证完整性与视觉效果**：
   - 运行 `node --test src/lib/artAssets/artAssets.test.mjs` 校验全部 manifest 语法、路径与磁盘文件存在性。
   - 打开 Playground 的 **Artwork Lab** 检查 24–256px 清晰度、6 阶段视觉递进、五套主题融合度与完整性报告。
