# Known issues

Defects and limitations as of v1.3.4. Work status and acceptance criteria are in [BACKLOG.md](BACKLOG.md) under the same IDs.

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

### ML-004: Moonless content that becomes hard to read

**Status:** Confirmed on the local fixture. Not fixed. Found while testing SK-001.

**Confirmed** with `THEME=moonless` in `tests/conversation.mjs`
- Containers with a fading mask are filled with white, which hides their text. Gradient lettering disappears. Both happen on light and dark pages.
- On light pages, transparent charts keep dark labels on black. The clearest part of the canvas chart drops from 10.1:1 to 3.2:1, and tinted inline code falls to 2.6:1.

**Suspected:** `classify()` in `moonless.js` treats every masked element as an icon, and `preserve()` adds no backdrop to SVG or canvas. Cyberpunk shows the same light-page chart drop (3.1:1), which has not been investigated.

**Evidence:** `../cyberpunk-overlay-v1.3.4-evidence/sk-001/other-themes/`

## Closed defects

### SK-001: Sketchbook content rendering in authenticated ChatGPT

**Status:** Accepted and closed by the owner on 2026-12-29. Fixed in `f18742b` (text and charts) and `211b048` (images).

**Confirmed in ChatGPT by the owner:** text, code and charts are readable. All eight image checks passed, including image grids, carousels, hover states, full-size viewing, light/dark switching and dynamically loaded images. No remaining image failures were reported.

**Cause 1: half of a color pair was replaced.** Around content it leaves alone, Sketchbook changed only the text color or only the background.

**Cause 2: something over the image became opaque.** The images themselves were intact. See-through elements lying on a picture received an opaque background: click layers, tints, gradients, captions, toolbars, masked layers and second images. `f18742b` had added a dark backdrop to transparent or unloaded layers, which made this worse. Three related cases lost pictures too: a background combining a gradient with a picture, a negative z-index, and a `screen` blend. Which of these ChatGPT uses was never established.

**Fix:** See [SKETCHBOOK.md](SKETCHBOOK.md#protected-content). It has no ChatGPT-specific rules. `tests/conversation.mjs` and `tests/images.mjs` guard against a return.

**Accepted limitations:** Listed under [Sketchbook](#platform-and-design-limitations) below.

**Evidence:** `../cyberpunk-overlay-v1.3.4-evidence/sk-001/`

## Not yet validated

These are gaps in testing, not known defects.

- Manual acceptance is pending for all three themes, Moonless Slash and Mugetsu Cinematic Mode (CY-003, SK-002, ML-001, ML-002, ML-003).
- Cyberpunk and Moonless have not been checked in an authenticated ChatGPT conversation (QA-001). Sketchbook has, under SK-001. Automated visits reached only an anonymous shell or a verification page.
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
- On dark sites, transparent images keep a dark backdrop, because their pixels are not read. A logo that would also suit paper gets one too.
- Fading or partly transparent pictures blend into paper instead of the site's own color.
- While scrolling, paper grain can briefly show on a picture or be missing beside one. It settles within about 0.2 seconds.
- Pages with many pictures can drop an occasional frame while scrolling. With 300 pictures, the slowest 1% of frames took 33.4 ms, up from 17.2 ms before `211b048`. The p95 stayed at about 17 ms.
- Light text over a background picture taller than 90% of the window can turn dark.
- A site that switches its color scheme on a wrapper instead of `<html>` or `<body>` is not detected until the overlay is turned off and on.

**Moonless**
- Slash and Mugetsu move at most 12 eligible regions. Interactive, oversized, fixed, sticky, scrolling, filtered or transformed elements are skipped, so some pages show the full blade with little movement.
- A region entirely on one side of the cut moves as a unit.
- The Mugetsu title falls back to system fonts if its image cannot load, and Japanese glyphs then depend on installed fonts.
