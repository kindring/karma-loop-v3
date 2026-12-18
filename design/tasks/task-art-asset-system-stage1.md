# 任务交接单：可替换成长式美术资产系统（第一阶段）

- **状态**：已确认，可实现
- **对应 Intent**：[art-asset-system.intent.md](../features/art-asset-system.intent.md)
- **对应 Spec**：[art-asset-system.spec.md](../data/art-asset-system.spec.md)
- **规则编号**：`AA-001` ~ `AA-008`
- **待确认问题**：无

---

## 允许修改范围

1. **核心解耦资产系统模块（不侵入现有业务页面）**：
   - `src/lib/artAssets/types.ts`
   - `src/lib/artAssets/registry.ts`
   - `src/lib/artAssets/growthStages.ts`
   - `src/lib/artAssets/resolver.ts`
   - `src/lib/artAssets/packLoader.ts`
   - `src/lib/artAssets/artAssets.test.mjs`
   - `src/components/soft-doodle/ArtAssetView.tsx`
2. **独立静态素材包目录**：
   - `public/art-packs/c2-soft-pencil/{manifest.json,assets/*.svg}`（默认包，明确标注 `placeholder: true`，含 3 套 6 阶段成长系列 + 5 枚静态资产）
   - `public/art-packs/ink-sketch-minimal/{manifest.json,assets/*.svg}`（第二风格对照 + 阶段/资产级回退测试包）
   - `public/art-packs/fallback-probe/{manifest.json,assets/*.svg}`（缺失与断链 404 运行时回退验证包）
3. **Artwork Lab（仅限现有 Soft Doodle Playground）**：
   - `design/previews/soft-doodle-ui/lab/ArtworkLabView.tsx`
   - `design/previews/soft-doodle-ui/PlaygroundApp.tsx`（增加 `Artwork Lab` 顶栏模式切换，零影响正式导航）

### 严禁修改范围

- `src/features/**`、`src/stores/**`、`src/app/**`、`src/styles/global.css`（五套主题色）、`server/**`、`package.json` 及所有未提交业务改动。

---

## 验收场景

1. **独立成长映射**：模拟记录次数 `0 / 1 / 3 / 6 / 12 / 21` 能稳定驱动 `habit.hydration`、`habit.reading`、`growth.generic` 在 Stage 1–6 之间平滑切换。
2. **风格包对比与多尺寸**：Artwork Lab 中可在 24/32/48/64/104/256px 六档尺寸与五套功能主题下预览，并并排对比不同素材包表现。
3. **三级回退不报错**：验证当前包缺资产→默认包、当前包缺阶段→默认包、无默认包→内置功能图标、图片 404 加载失败→内置功能图标四类场景均安全回退且清晰展示回退来源。
4. **占位标识与完整性**：校验报告准确输出覆盖数、缺失清单、非法路径与占位标记，绝不将占位素材伪装为终稿通过。
5. **工程检查**：`pnpm lint`、`pnpm typecheck`、`pnpm build`、`pnpm test:server` 及 `node --test src/lib/artAssets/artAssets.test.mjs` 全部通过。
