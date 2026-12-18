---
name: soft-doodle-ui
description: Design or refine warm, minimalist, hand-drawn lifestyle interfaces for habits, journals, calendars, challenges, memories and emotional feedback. Use when the user requests cozy, pastel, scrapbook or Suki-inspired UI. Preserve functional clarity and existing behavior.
---
# Soft Doodle UI

## Principles
Structure is rational; expression is emotional. Minimize input cost, preserve hierarchy, and make primary actions obvious. Use standard accessible controls with selective hand-drawn decoration. Never copy a reference product's branding, characters or proprietary artwork.

## Workflow
1. Inspect existing screens, components, tokens and interaction contracts. Identify primary action and friction before styling.
2. Classify content as functional, emotional or decorative. Keep functional surfaces calm; reserve illustration for emotional moments.
3. Reuse existing components; introduce shared tokens and primitives rather than page-local overrides.
4. Implement responsive layout, all states and accessibility. Produce a visual review at mobile and desktop widths; report what was not tested.

## Visual rules
- Warm off-white canvas, white surfaces, charcoal text. Pastel accents, not pastel body text.
- Standard readable Chinese sans-serif for body and dates; handwriting only for optional short expressive headings.
- 4px spacing base; page gutters 16–24px; card radius 12–20px; minimum tap target 44px.
- Stable hand-drawn strokes 1.5–2px on selected cards. Subtle irregularity 0.4–1.2px. Prefer SVG decorative overlay, fixed seeds; never distort text or hit targets.
- No heavy shadows, glassmorphism, neon gradients, pervasive borders or arbitrary rotations.
- Use original simple mascots with minimal expressions, subdued pastel sticker backplates and consistent line weight. Avoid emoji as a replacement for a coherent icon set.
- Paper grids, stamps and stickers are optional, low-contrast and confined to relevant content.

## Component behavior
- Habit: one-tap check-in; explicit completed/undone state, optional undo and detail.
- Calendar: legible dates, quiet empty cells, distinguish future/current/missed/completed without relying on color alone.
- Challenge: illustration banner plus readable title, progress fraction and clear next action.
- Journal: low-friction entry; optional mood, tags and media; not mandatory.
- Weekly recap: real data, small milestones, optional sticker-like highlights; no invented metrics.
- Success: brief warm feedback, no guilt, no mandatory extra interaction.
- Settings and forms: conventional controls, minimal decorative framing.

## Implementation
Read references/tokens.css and references/recipes.md when implementing. Preserve existing routing, data and business logic unless explicitly asked to change them. Use CSS variables and reusable SVG. Rough.js is optional; avoid adding dependencies without justification. Ensure keyboard navigation, visible focus, appropriate contrast, reduced motion and accessible labels. Decorative artwork is aria-hidden. Never redraw randomly on every render.

## Acceptance criteria
Primary action is obvious; information remains readable without artwork; narrow layout does not overflow; empty/loading/error/disabled states exist; visual style is coherent; interaction cost has not increased; no fake data or copied IP. Deliver changed files, design rationale, and verification limits.
