# Known issues

Unresolved defects and limitations as of v1.3.4. Work status and acceptance criteria are in [BACKLOG.md](BACKLOG.md) under the same IDs.

Each defect separates what has been **confirmed** by a measurement or report from what is only **suspected**. Move a cause to confirmed only with evidence.

## Open defects

### CY-001: Intermittent Cyberpunk rendering stalls

**Status:** Confirmed symptom, unknown cause. Investigation deferred.

**Confirmed**
- Headed v1.2.2 runs recorded isolated frame gaps of 699.8 ms on anonymous ChatGPT, 199.7 ms on the streaming fixture, 133.3 ms on GitHub and 116.7 ms on Wikipedia.
- The 699.8 ms gap had no reported long task. The longest extension interaction callback in that run was 8.5 ms. GitHub had one 78 ms theme callback.
- In six headless fixture runs from v1.2.2 to v1.3.4, the largest gap with ambient effects on was 250–533 ms. With ambient off it was about 17 ms.

**Suspected**
- *Ambient glitch bursts.* They fit the on/off difference, but the ambient run is always the first page the test opens, so the two factors are mixed.
- *First-page browser warm-up.* Some runs with **no theme active** also show gaps of 133–500 ms on the first page, and about 17 ms on the second. Part of the fixture result may come from the test itself.
- *Compositor or GPU work.* This would explain gaps without long tasks. No GPU trace has been matched to a gap.

**Proposed next step:** Run the fixture with ambient off first, then on, and repeat each after a warm-up page. If a gap still follows ambient effects, capture a compositor and GPU trace around it. Change the renderer only after that.

**Evidence:** `../cyberpunk-overlay-v1.2.2-evidence/rechecked.json`, `../cyberpunk-overlay-v1.3.4-evidence/benchmark.json`, `../cyberpunk-overlay-v1.3.4-evidence/handover/`

### CY-002: Genuine DOM ripple latency exceeds targets on some websites

**Status:** Confirmed. Investigation deferred.

**Confirmed:** time from click to the first contribution to an active displacement field, against a 33.3 ms p95 target.

| Page | Median | p95 | Target met |
| --- | --- | --- | --- |
| GitHub (headed, v1.2.2) | 143.1 ms | 172.7 ms | No |
| Anonymous ChatGPT (headed, v1.2.2) | 71.5 ms | 120.6 ms | No |
| Interaction fixture (headless, v1.3.0–v1.3.4) | not recorded | 62–91 ms | No |
| Streaming fixture (headed, v1.2.2) | 10.2 ms | 19.3 ms | Yes |
| Wikipedia (headed, v1.2.2) | 3.5 ms | 10.9 ms | Yes |

All 30 clicks in each run produced a response. The decorative ring appears within about 13 ms p95 on the fixture.

**Suspected**
- *Travel time counted as latency.* The timer starts at the click and stops when the wave first reaches an eligible region (`interaction.js` `render`, `display.js` `updateField`). A click on blank space includes the time the wave needs to get there. This follows from the code but its share has not been measured.
- *Sparse or distant eligible regions* on pages such as GitHub would make this worse.

**Proposed next step:** Record the distance from each click to its nearest eligible region along with the latency. That separates travel time from rendering delay and shows whether to change the renderer, the region selection or the metric.

**Evidence:** `../cyberpunk-overlay-v1.2.2-evidence/rechecked.json`, `../cyberpunk-overlay-v1.3.0-evidence/current.json`

### SK-001: Sketchbook content rendering in authenticated ChatGPT

**Status:** Cause confirmed and fixed on local fixtures. Not yet confirmed in a signed-in conversation.

**Reported:** Markdown content, embedded visualizations and images may become invisible or render incorrectly in authenticated ChatGPT conversations. The preset and color scheme in use were not recorded.

**Confirmed cause:** Sites choose text and background colors as a pair. Sketchbook replaced only one of the two around content it leaves alone, mostly on dark pages.
- *Background replaced, text kept:* light syntax colors, chart labels, embeds and transparent drawings ended up on light paper.
- *Text replaced, background kept:* code blocks and inline chips with their own dark background inherited dark ink.
- *Streaming:* tokens added to an existing code block were inked directly, because only the new element was checked and not its ancestors.
- *Related cases:* containers with a fading mask were filled with solid graphite, gradient lettering became invisible, and light captions over pictures turned dark.

On the dark fixture, 19 text elements fell below 4.5:1 and graphics dropped to 1.2–1.7:1. Restoring only the missing color brought contrast back without any other change.

**Fix:** See [SKETCHBOOK.md](SKETCHBOOK.md#protected-content). It has no ChatGPT-specific rules. All fixture text now meets 4.5:1 in both schemes and all presets.

**Remaining limits**
- On dark sites, transparent images keep a dark backdrop, because their pixels are not read. A logo that would also suit paper gets one too.
- Pictures taller than 90% of the window keep the old behavior, so light text over them can turn dark.
- A site that switches its scheme on a wrapper instead of `<html>` or `<body>` is not detected until the overlay is turned off and on.

**Evidence:** `../cyberpunk-overlay-v1.3.4-evidence/sk-001/`

### ML-004: Moonless content that becomes hard to read

**Status:** Confirmed on the local fixture. Not fixed. Found while testing SK-001.

**Confirmed** with `THEME=moonless` in `tests/conversation.mjs`
- Containers with a fading mask are filled with white, which hides their text. Gradient lettering disappears. Both happen on light and dark pages.
- On light pages, transparent charts keep dark labels on black. The clearest part of the canvas chart drops from 10.1:1 to 3.2:1, and tinted inline code falls to 2.6:1.

**Suspected:** `classify()` in `moonless.js` treats every masked element as an icon, and `preserve()` adds no backdrop to SVG or canvas. Cyberpunk shows the same light-page chart drop (3.1:1), which has not been investigated.

**Evidence:** `../cyberpunk-overlay-v1.3.4-evidence/sk-001/other-themes/`

## Not yet validated

These are gaps in testing, not known defects.

- Manual acceptance is pending for all three themes, Moonless Slash and Mugetsu Cinematic Mode (CY-003, SK-002, ML-001, ML-002, ML-003).
- No theme has been validated in an authenticated ChatGPT conversation (QA-001). Automated visits reached an anonymous shell or a verification page.
- Automated tests ran only on Chromium 159 for Windows (QA-002). Code uses recent features such as typed CSS `attr()` and `Uint8Array.toBase64`, but the manifest sets no minimum Chrome version (CORE-003).
- Timings come from short samples of `requestAnimationFrame` intervals with synthetic input. They do not measure physical mouse latency, GPU presentation or long-term performance.

## Platform and design limitations

**All themes**
- Chrome blocks injection on internal pages, the Chrome Web Store and other restricted pages. The badge shows `!`.
- Only the document's light DOM is themed. Embedded frames and shadow DOM interiors keep their own styles.
- A reload or navigation turns the overlay off.
- Browser top-layer elements, such as modal dialogs and fullscreen video, can cover overlay layers.
- Image classification is heuristic. Check diagrams and other sensitive images before enabling an image treatment.

**Cyberpunk**
- Image-backed panels, logo wrappers, code samples and charts can keep lighter original surfaces. CSS-only state changes, overlapping layers and custom-drawn widgets may need site-specific styling.
- Glitches and ripples affect only eligible visible regions. Large containers, transformed or filtered elements, form controls, video, fixed or sticky targets and containers with positioned descendants are skipped. A page with none shows only the canvas ring.
- Displacement can be clipped at overflow boundaries.

**Sketchbook**
- Handwritten headings depend on installed fonts and available space. Inline, technical and multilingual headings keep their original type.

**Moonless**
- Slash and Mugetsu move at most 12 eligible regions. Interactive, oversized, fixed, sticky, scrolling, filtered or transformed elements are skipped, so some pages show the full blade with little movement.
- A region entirely on one side of the cut moves as a unit.
- The Mugetsu title falls back to system fonts if its image cannot load, and Japanese glyphs then depend on installed fonts.
