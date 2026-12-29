# Sketchbook

Paper texture, graphite outlines and pencil interactions. Awaiting confirmation: [SK-001](KNOWN-ISSUES.md#sk-001-sketchbook-content-rendering-in-authenticated-chatgpt). Shared lifecycle and limits: [docs/architecture.md](docs/architecture.md).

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
| `sketchbook-content.js` | Decides whether protected content can be read on paper |
| `sketchbook-graphics.js` | Seeded paper tile, strokes, hatching and margin marks |
| `sketchbook-input.js` | Pencil trail and click marks |
| `sketchbook.css` | Paper palette, roles and layers |

## How it works

**Theming.** `sketchbook.js` assigns ink and surface roles through `data-sb-*` attributes. It reads each element's own colors before theming it, so the site's original text color and background stay known.

### Protected content

Code, SVG, canvas, embeds, math and `role="img"` elements are islands: nothing inside them is themed, including content added later. An island stays on paper whenever it can be read there. Otherwise it gets back the colors the site designed it for:

| Situation | Result |
| --- | --- |
| Readable on paper | Unchanged |
| Dark site, own dark background | Original text color (`data-sb-source`) |
| Dark site, no background of its own | Original text color and backdrop (`data-sb-backdrop`) |
| Dark site, canvas or embed | Original backdrop, placed on the wrapper when layers are stacked |
| Dark site, image that may be transparent (48 × 24 px or larger) | Original backdrop |
| Light site, code colors just short on paper | The lighter paper shade |
| Light text over a background picture | The whole caption keeps its colors |

"Readable" means 4.5:1 for text and 3:1 for chart shapes, sampled from up to 120 elements. Small icons use 1.6:1, because a faint icon looks better than a dark tile. When the site switches between light and dark, the original colors are read again.

### Pictures

With **Image sketch** off, pictures look exactly as the site made them.

- **Nothing opaque goes over a picture.** An element whose own background is see-through and that lies on a picture keeps its original look, including everything inside it. Examples are click layers, tints, captions, toolbars and second images. `overPicture()` decides this from size and position. It ignores sticky bars and separately scrolling content, which only pass over a picture for a while.
- **Small buttons** that cover less than half of a picture keep their paper surface.
- **No grain or strokes on pictures.** The paper layer has cut-outs, and pencil strokes stop 3 px inside the edge. Hidden pictures and parts below a bar, menu or dialog get no cut-out.
- **Blend modes** keep the site's background behind the picture.
- **The page body is transparent**, with the paper on the root, so pictures placed behind the content stay visible.
- **Late pictures** are checked again when they load or change size, and lazy-loaded backgrounds are read when they arrive.

### Other parts

**Paper and outlines.** One canvas holds a seeded paper texture and redraws on activation, resize or settings changes. A second draws outlines around visible elements, clipped around controls. Each element keeps its own seed, so its outline stays the same while scrolling.

**Headings.** Handwritten type uses installed fonts. It applies only to short, single-line Latin headings with enough room, because wider lettering could push neighboring elements. Other headings keep their original type.

**Image sketch.** Eligible photos receive a grayscale, contrast and brightness filter. This is a tonal treatment, not an edge drawing. Size, file type, surrounding markup and names such as "logo" or "chart" decide eligibility.

**Interactions.** One animation loop runs only while a trail or mark is visible. Scrolling clears active strokes. The native pointer stays visible.
