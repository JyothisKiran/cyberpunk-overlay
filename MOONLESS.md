# Moonless

Black surfaces, white brushwork and drifting smoke, with two optional long-click effects: Moonless Slash and Mugetsu Cinematic Mode. Shared lifecycle and limits: [docs/architecture.md](docs/architecture.md). Acceptance steps: [docs/testing.md](docs/testing.md#manual-acceptance).

## Presets

| Preset | Behavior |
| --- | --- |
| Silent | Black and white with fine, static edges. No smoke, trail, click effect or slash |
| Abyss (default) | Ash surfaces, ink borders, smoke and restrained crimson and violet accents |
| Awakened | Stronger brushwork, energy, pointer effects and slash |
| Custom | Last edited values, including both slash modes |

Every preset starts with original images and Mugetsu off.

## Theme controls

- **Effects:** ink texture, border roughness, spiritual energy, crimson accents, violet accents and ambient smoke, each 0–100%.
- **Interaction effects:** ink trail flow and ink click spread.
- **Image treatment:** Original, Grayscale or High-contrast monochrome. Filters apply to eligible photos, chosen by size, file type and surrounding markup.

## Moonless Slash

Hold the primary mouse button on a plain paragraph, photo or empty margin. The page splits at the pointer, a void opens and the page recovers. A short click behaves normally. One hold fires once. Release and wait for recovery before starting again.

| Control | Abyss default | Range |
| --- | --- | --- |
| Hold duration | 850 ms | 500–1,500 ms |
| Spiritual energy | 62% | 0–100% |
| Slash intensity | 72% | 10–100% |
| Fracture displacement | 20 px per side | 12–30 px |
| Void width | 46 px | 25–70 px |
| Recovery speed | 100% | 65–160% |

Awakened uses 95% energy, 100% intensity, 29 px displacement and a 66 px void. Custom profiles saved before v1.3.3 receive the Abyss defaults.

## Mugetsu Cinematic Mode

Turn on **Customize → Signature slash → Mugetsu Cinematic Mode**. It replaces the standard slash while it is on, and each mode keeps its own values. The hold leads to a blackout, the 無月 / MUGETSU title, a collapse toward the pointer, the blade, the fracture and recovery.

| Control | Abyss default | Range or behavior |
| --- | --- | --- |
| Charge duration | 700 ms | 500–1,500 ms |
| Calligraphy duration | 1,000 ms | 500–2,000 ms |
| Darkness collapse speed | 100% | 50–150%. The collapse takes 250 ms at 100% |
| Spiritual energy | 62% | 0–100% for crimson and violet accents |
| Slash intensity | 72% | 10–100% for ink size and travel |
| Fracture displacement | 24 px | 12–30 px per side |
| Void width | 48 px | 25–70 px before edge texture |
| Recovery speed | 100% | 65–160%. Recovery takes 840 ms at 100% |
| Micro-shake | Off | Moves the ink and smoke, not the page, during the blade |

In Awakened, Mugetsu starts with 95% energy and 100% intensity. Displacement and void width stay at 24 px and 48 px.

### Replacing the title

1. Prepare a PNG with white brush lettering, 無月 above MUGETSU, on a transparent or pure black background. The original is 1536 × 1024 px. Keep a similar 3:2 ratio and leave space around the strokes.
2. Replace `assets/moonless/mugetsu-text.png`.
3. Reload the unpacked extension and the test page, then run **Preview → Mugetsu Cinematic Sequence**.

The worker reads the packaged image on demand, so no web-accessible resource, remote font or host permission is needed. If it is missing, invalid or late, the title uses installed fonts.

## What cancels a hold

Early release, movement, text selection, dragging, scrolling, Escape or focus loss cancels the charge. Links, controls, editors and media controls are excluded. Reduced motion disables both sequences. Hiding the tab, resizing, switching themes or turning the overlay off removes any active effect. Pressing a key, clicking or scrolling with the wheel also stops Mugetsu before the blade.

## Code map

| File | Responsibility |
| --- | --- |
| `moonless-settings.js` | Presets, control bounds and `normalize()` |
| `moonless.js` | Entry, element roles, protected content, brush layer and smoke |
| `moonless-content.js` | The site's own colors, readability checks and overlap with pictures |
| `moonless-graphics.js` | Seeded brush strokes, smoke and canvas helpers |
| `moonless-input.js` | Ink trail and click dispersion |
| `moonless-slash.js` | Hold routing, slash timeline and artwork |
| `mugetsu.js` | Cinematic stages, artwork, title and cancellation listeners |
| `moonless-fracture.js` | Region selection and the split SVG filters, used by both modes |
| `moonless.css` | Palette, roles and layers |

## How it works

### Protected content

`moonless-content.js` records each element's own colors while it is being classified, before any mark is written. `protect()` in `moonless.js` uses them:

| Content | Result |
| --- | --- |
| Code that only follows the page's text | Stays in Moonless ink |
| Code with its own colors or a light box, and labelled charts | Keeps the site's text color and background |
| SVG and math | Follow Moonless when readable on black. Otherwise they keep the site's background |
| Small, dark, colorless icons | Inverted to white |
| Canvas, embeds and images that may be transparent, on light sites | Keep the site's background, placed on the wrapper when layers are stacked |
| See-through elements on a picture | Keep their own look, including their contents |
| Empty see-through layers over other content | No surface. Pale fades and scrims are inverted, so they fade into black |
| Pale fades drawn by a pseudo-element | Inverted through a mark on their parent. A gloss on a picture stays |
| Masks | An empty element with a fill is an icon. Any other mask only fades its contents |
| Blended pictures | Keep the site's background behind them |

"Readable" means 4.5:1 for text and 3:1 for chart shapes, or 1.6:1 for small icons. Plain code, SVG and math are judged after the last batch, when the text around them already has its new color. The page body is transparent, with the void on the root, so pictures placed behind the content stay visible. When the site switches between light and dark, its colors are read again.

### Other parts

**Hold routing.** `moonless-slash.js` registers one `session.longPress` and sends it to the standard slash or to Mugetsu. A successful hold skips only the decorative ink click. The native click still happens.

**Stages.** The standard slash runs charge → slash → fracture → recovery. Mugetsu runs CHARGING → BLACKOUT (100 ms) → CALLOUT → COLLAPSE → SLASH (150 ms) → FRACTURE (360 ms) → RECOVERY. An early release fades the artwork in 160 ms for the slash and 140 ms for Mugetsu.

**Fracture.** `moonless-fracture.js` samples visible surfaces once, at release for the standard slash and at charge start for Mugetsu. It gives each selected region an SVG filter with two clipped offsets, which move the page's own pixels apart. Mugetsu also removes color. A temporary stylesheet applies the filters and is removed during cleanup, and layout never changes.

**Canvas.** Both modes draw on a single fixed, non-interactive canvas. Mugetsu pauses the smoke and brush redraws and clears the trail while it runs.

Coverage limits are listed in [KNOWN-ISSUES.md](KNOWN-ISSUES.md#platform-and-design-limitations).
