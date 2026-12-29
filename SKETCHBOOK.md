# Sketchbook

Paper texture, graphite outlines and pencil interactions. Open defect: [SK-001](KNOWN-ISSUES.md#sk-001-sketchbook-content-rendering-in-authenticated-chatgpt). Shared lifecycle and limits: [docs/architecture.md](docs/architecture.md).

## Presets

| Preset | Behavior |
| --- | --- |
| Clean | Light grain and thin outlines. No trail, click marks or image treatment |
| Graphite (default) | Moderate shading, pencil trail and click marks. Image treatment off |
| Rough | Strong texture, hatching and construction strokes. Image treatment on |
| Custom | Last edited values |

## Controls

- **Effects:** paper texture, pencil borders, decorative marks, graphite shading, handwritten headings and image sketch, each 0–100%.
- **Interaction effects:** pencil trail and pencil click pressure.

## Code map

| File | Responsibility |
| --- | --- |
| `sketchbook-settings.js` | Presets, bounds and `normalize()` |
| `sketchbook.js` | Entry, element roles, DOM batches, visible-surface tracking and outline drawing |
| `sketchbook-graphics.js` | Seeded paper tile, strokes, hatching and margin marks |
| `sketchbook-input.js` | Pencil trail and click marks |
| `sketchbook.css` | Paper palette, roles and layers |

## How it works

**Theming.** `sketchbook.js` assigns ink and surface roles through `data-sb-*` attributes. It skips code, SVG, canvas, media, math and `role="img"` elements with everything inside them. It does not add a backdrop behind skipped content, which is the leading suspicion for SK-001.

**Paper and outlines.** One canvas holds a seeded paper texture and redraws on activation, resize or settings changes. A second draws outlines around visible elements, clipped around controls. Each element keeps its own seed, so its outline stays the same while scrolling.

**Headings.** Handwritten type uses installed fonts. It applies only to short, single-line Latin headings with enough room, because wider lettering could push neighboring elements. Other headings keep their original type.

**Image sketch.** Eligible photos receive a grayscale, contrast and brightness filter. This is a tonal treatment, not an edge drawing. Size, file type, surrounding markup and names such as "logo" or "chart" decide eligibility.

**Interactions.** One animation loop runs only while a trail or mark is visible. Scrolling clears active strokes. The native pointer stays visible.
