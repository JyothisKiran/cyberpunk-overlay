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
- *First-page browser warm-up.* Some runs with **no theme active** also show gaps of 133–500 ms on the first page, and about 17 ms on the second. During SK-001, two Sketchbook versions stalled for 483–600 ms on the first page and never beyond 33 ms on the next two. Part of the fixture result probably comes from the test itself.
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

**Status:** Two causes confirmed and fixed on local fixtures. The text and chart fix passed the owner's check. The image fix awaits a new check.

**Reported**
1. Markdown, visualizations and images became invisible or rendered incorrectly. Fixed for text and charts in `f18742b`.
2. After that fix, the owner still saw no images: ChatGPT in dark mode, Graphite, image transformation off. The image areas looked grey.

**Cause 1, confirmed: half of a color pair was replaced.** Around content it leaves alone, Sketchbook changed only the text color or only the background. Restoring the missing color restored contrast.

**Cause 2, confirmed locally: something over the image became opaque.** The images themselves were intact. Of 17 inspected style properties, only `background-color` and `background-image` differed from the original page. Undoing one theme mark on the covering element brought the picture back in every case but one, where the page body itself was the cover.
- Transparent click layers, tints, gradients, captions and toolbars over a picture received a paper surface (grey-beige).
- An empty masked layer was filled with graphite (dark grey).
- Transparent, unloaded or canvas layers over a picture received a dark backdrop. **`f18742b` introduced this one.**
- A background that combined a gradient with a picture lost the picture.
- Pictures with a negative z-index disappeared behind the opaque page body or panel.
- Pictures using a `screen` blend washed out, because paper lay behind them.

On the affected version, 25 of 51 cases lost their picture on a dark page and 19 on a light one. With the fix, all 51 match the original within 3 of 255 color levels, except three that are partly transparent by design.

**Not known:** which of these ChatGPT uses, because its signed-in pages were not accessible. If images are still missing there, run the [image diagnostic](docs/testing.md#image-diagnostic).

**Fix:** See [SKETCHBOOK.md](SKETCHBOOK.md#protected-content). It has no ChatGPT-specific rules.

**Remaining limits**
- On dark sites, transparent images keep a dark backdrop, because their pixels are not read. A logo that would also suit paper gets one too.
- Fading or partly transparent pictures blend into paper instead of the site's own color.
- While scrolling, grain can briefly show on a picture or be missing beside one. It settles within about 0.2 seconds.
- Pictures taller than 90% of the window keep the old behavior for text over them.
- A site that switches its scheme on a wrapper instead of `<html>` or `<body>` is not detected until the overlay is turned off and on.

**Evidence:** `../cyberpunk-overlay-v1.3.4-evidence/sk-001/` (`images-before/` and `images-after/` for cause 2)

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
