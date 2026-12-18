# C2 柔边彩铅 · AI 素材生产风格规范（Style Guide v1.0）

## 核心视觉基调

- **画风定位**：温暖、自然、明亮的日系绘本彩色铅笔 / 柔蜡笔手绘单物件插画。
- **轮廓要求**：
  - 使用与物体主填色相协调的深同色系或暖灰棕彩铅线条（胡桃棕、赤陶、灰松绿、雾蓝、琥珀褐）。
  - **严禁**统一纯黑或深炭黑粗描边。
  - 允许受光面轮廓轻柔断开或融入填色，呈现真实手绘干媒材呼吸感。
- **材质与画布**：
  - 真实彩铅纸齿颗粒与轻柔排线阴影，**不依赖后期叠加重噪点滤镜伪造手绘感**。
  - **默认透明背景（Transparent PNG / WebP）**。
  - **不强制添加白色贴纸背板或粗白描边**。
  - **严禁在画面中嵌入任何文字、数字、字母或水印**。
- **小尺寸清晰度**：
  - 原始输出 `1024×1024` 透明底 PNG 存档至 `art-source/c2-soft-pencil/raw/<semanticId>.png`。
  - 主体居中占画布 `74%–80%`，外轮廓完整清晰，确保缩放到 `24px` / `32px` 时仍可一眼识别。
  - 运行时导出 `512×512` 无损/高质 WebP 或 PNG 至 `public/art-packs/c2-soft-pencil/assets/`，并在 `manifest.json` 将对应条目 `placeholder` 设为 `false`。

## 标准正向提示词模板（Base Prompt）

```text
Single hand-drawn everyday life object illustration of {SUBJECT}, soft Japanese picture-book colored pencil and light wax crayon style, gentle hue-matched colored pencil outlines (warm walnut brown, terracotta, muted sage, soft slate blue, honey ochre), NO harsh black outlines, subtle dry paper grain texture and delicate pastel shading, warm sunlit natural colors, centered composition filling 78% of square canvas, clean crisp silhouette readable at small icon sizes, isolated on pure transparent background, no white sticker border, no text, no letters, no numbers, no watermark.
```

## 标准负向提示词（Negative Prompt）

```text
thick black outline, dark charcoal outline, vector flat icon, emoji, 3D render, glossy plastic, heavy drop shadow, white sticker die-cut border, background scenery, busy clutter, text, numbers, letters, typography, watermark, blurry, low contrast edges
```
