# 任务交接单：Artwork Lab Stage 2（生活语义资产库与习惯图标选择器原型）

- **状态**：已确认，可实现（原型与规范阶段，暂不迁移正式业务页面）
- **对应 Intent**：[art-asset-stage2.intent.md](../features/art-asset-stage2.intent.md)
- **对应 Spec**：[art-asset-stage2.spec.md](../data/art-asset-stage2.spec.md)
- **规则编号**：`AA2-001 ~ AA2-006`（复用 `AA-001 ~ AA-008`）
- **待确认问题**：无

---

## 允许修改范围

1. **扩展核心资产库（复用 Stage 1 解析与回退机制，零业务页面侵入）**：
   - `src/lib/artAssets/types.ts`（补充生活语义分类、优先级、正式/占位/缺失状态、推荐与覆盖率报告类型）
   - `src/lib/artAssets/lifeCatalog.ts`（12 分类 + 74 项静态语义元数据 + P0 24 项 AI 提示词摘要 + 历史 `HabitIconId` 兼容映射 + 本地关键词推荐 + 搜索 + 覆盖率与生产缺口统计）
   - `src/lib/artAssets/index.ts`（导出新模块）
   - `src/lib/artAssets/artAssets.test.mjs`（补充 Stage 2 单元测试）
2. **复用现有素材包（仅更新 manifest 映射已有占位图，不造假正式图）**：
   - `public/art-packs/c2-soft-pencil/manifest.json`（为已存在占位图的 `life.sneaker` / `life.lamp_warm` / `life.gift_parcel` 建立映射，仍明确标注 `placeholder: true`，其余 P0/P1 保持真实缺失状态供缺口清单与回退验证）
3. **Artwork Lab Stage 2 与习惯图标选择器原型（仅限 Playground）**：
   - `design/previews/soft-doodle-ui/lab/HabitIconPickerPrototype.tsx`（按需展开的习惯图标选择器交互原型 + 模拟新建习惯表单）
   - `design/previews/soft-doodle-ui/lab/ArtworkLabView.tsx`（新增 `生活素材库 (74)`、`习惯图标选择器原型`、`生产缺口清单 (P0 24)` 子视图，保留全部 Stage 1 成长序列/多尺寸/主题/回退能力）

### 严禁修改范围

- `src/features/**`、`src/stores/**`、`src/types/domain.ts`、`src/styles/global.css`、`server/**`、`package.json` 及所有未提交业务改动。
