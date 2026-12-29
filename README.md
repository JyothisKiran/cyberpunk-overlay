# DOM Overlay

DOM Overlay applies a reversible visual theme to the current tab. Version 1.3.4 adds optional **Mugetsu Cinematic Mode** to Moonless alongside **Sketchbook** and **Cyberpunk**. The Manifest V3 Chrome extension uses vanilla JavaScript and CSS, needs no build step, and requests `activeTab`, `scripting`, and `storage`.

## Install or update

1. Keep the project files together and open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and select the folder containing `manifest.json`. For an existing unpacked installation, click **Reload** on the extension card and refresh any test tabs.
4. Pin **DOM Overlay** in the Extensions menu for quick access.

## Use and test

1. Open the toolbar popup on **Themes** and choose **Moonless**, **Sketchbook** or **Cyberpunk**. The extension remembers the choice. Use **Overlay on current tab** to activate it. The badge and popup reflect the current document. Open a second tab to try a separate toggle and reload a page to confirm activation resets.
2. Open **Customize** to choose a preset and adjust the selected theme. Editing a setting selects **Custom**. Cyberpunk provides **Minimal**, **Balanced**, and **Overdrive**, with ambient and activation settings under **Timing & display**.
3. Open **Preview** with the overlay on to play an effect on the page. Effects use your current settings. Reduced motion, hidden tabs, text selection, and ongoing animations can pause previews.
4. Use **Restore defaults** in Customize to reset the selected theme. Moonless returns to Abyss, Sketchbook to Graphite and Cyberpunk to Overdrive. Each reset clears only that theme's saved Custom profile. Settings persist across restarts and apply to tabs using that theme. Selecting an available theme replaces an active overlay in the current tab and leaves an inactive tab off.
5. Press **Alt+Shift+Y** to toggle without opening the popup. Select **Edit shortcut** to reassign the command in Chrome. Chrome and system shortcuts can take precedence.

## Theme architecture and settings

- `themes.js` registers each theme's metadata, palette, typography, settings model and renderer files. The Cyberpunk model in `settings.js` supplies its presets, validation, effect controls and previews. A theme becomes selectable when it provides both a model and a renderer.
- `service-worker.js` serializes actions per tab, checks the current document ID, and injects the selected theme's resources. It removes the previous renderer and stylesheet before activation. A full page navigation resets activation.
- `runtime.js` owns the session's input listeners, motion preferences, animation handles, timers and live settings subscription. Renderers supply `start`, `update`, `preview` and `disable`. Cyberpunk keeps its own DOM restoration, display and interaction algorithms. The optional `session.longPress` tracks a single hold, reports charge progress and cancels on early release, movement, scrolling, selection, focus changes or disposal. It leaves browser actions intact.
- `chrome.storage.local` stores `overlayConfig` with `version: 1`, `selectedTheme` and a `themes` map. Each theme has its own `preferences` and `customPreferences`. On first use the worker imports the legacy keys into `themes.cyberpunk`, validates fields with the existing model and keeps the old values as a backup. Later writes update the selected theme's record. Activation state is document-local.

## Moonless

**Silent** uses black and white with fine brushwork and static edges. **Abyss** is the default with ash surfaces, ink borders, drifting smoke and restrained crimson and violet accents. **Awakened** strengthens the brushwork, energy and pointer effects. Each preset starts with original images.

**Customize** adjusts ink texture, border roughness, energy, both accent colors, smoke, trail flow and click spread independently. **Image treatment** offers Original, Grayscale and High-contrast monochrome. The filters target eligible photos using dimensions, file type and surrounding markup. Classification is heuristic. Check diagrams and other sensitive images before applying a filter. The Image treatment preview uses a locally drawn landscape.

`moonless.js` batches DOM classification, tracks visible surfaces and restores original attributes when disabled. `moonless.css` colors text, panels and controls while preserving the contrast context of protected code and graphics. `moonless-graphics.js` draws seeded brushwork on a viewport canvas and animates two small smoke layers. `moonless-input.js` uses a separate canvas only during interaction. It interpolates up to 72 pointer samples and draws up to 12 simultaneous ink dispersions. The native cursor and page geometry stay in place. Reduced motion pauses smoke, trails, clicks and previews.

### Moonless Slash

Hold the primary mouse button on a plain paragraph, photo or empty margin. Abyss charges for 850 ms, opens a 46 px void with up to 20 px recoil per side and recovers in about 2.16 seconds from the initial press. A short release fades the charge and preserves the ordinary click. A continuous hold fires once. Release and wait for recovery before starting again. **Preview → Moonless Slash** runs the same sequence at the viewport center.

**Customize → Signature slash** controls the long-click switch, hold duration (500–1500 ms), spiritual energy (0–100%), slash intensity (10–100%), displacement per side (12–30 px), void width (25–70 px) and recovery speed (65–160%). Silent disables the slash. Awakened raises energy and displacement. Existing Custom profiles retain their settings and receive Abyss defaults for the new fields.

The shared hold lifecycle cancels a charge on movement, selection, drag, scrolling, Escape, focus loss or early release. Links, controls, editors and media controls are excluded. Reduced motion disables the sequence. Hiding the tab, switching themes, resizing or disabling the overlay removes active effects.

`moonless-slash.js` draws the procedural charge, blade, void and debris on one reusable canvas. `moonless-fracture.js` samples visible elements once at release and selects up to 12 disjoint regions with a combined area limit of 1.7 million CSS pixels or 1.3 viewports, whichever is smaller. Two clipped SVG offsets move the rendered halves of each selected region about the same viewport X. A temporary stylesheet applies the filters and is removed during recovery. The extension uses local SourceGraphic without capturing the page.

Coverage depends on the page. The renderer skips interactive and oversized regions, fixed or sticky targets, scroll containers and elements with existing filters or transforms. Nested content may qualify separately. A region entirely on one side recoils as a unit. The blade and void span the viewport even when no eligible region crosses the cut.

### Mugetsu Cinematic Mode

Enable **Moonless → Customize → Signature slash → Mugetsu Cinematic Mode**. The switch starts OFF for all presets and older configurations. It selects the cinematic hold independently of the standard switch. Both modes keep their own values in the existing `overlayConfig` version 1 record in `chrome.storage.local`. Choosing Silent turns both off. Custom restores the last edited values.

Hold the primary mouse button over a plain paragraph, photograph or empty margin for 700 ms. The page darkens and loses color in eligible regions. After a short blackout, 無月 and MUGETSU appear for 1,000 ms. Darkness contracts toward the original pointer X in 250 ms. The 150 ms blade opens a 48 px void, with 24 px of recoil per side and about 1,200 ms for fracture and recovery. Use **Preview → Mugetsu Cinematic Sequence** to run the same renderer at the viewport center. See [Moonless documentation](MOONLESS.md) for the asset, controls, coverage and acceptance checks.

### Manual acceptance

For the slash, use a wide photo or grid and hold near its center. Check that recognizable details on both sides move apart, the void opens and the image returns to its original alignment. Try a short release, drag, Escape and a second hold after recovery. Check that a button or editor still behaves normally. Switch themes during recovery and repeat with reduced motion enabled.

1. Enable Abyss on Wikipedia and a GitHub repository. Check headings, navigation, links, photos and form fields. Switch between Silent and Awakened, then adjust an effect and reopen the popup to check Custom.
2. Move the mouse slowly and quickly, click several times in one spot and scroll a nested panel. Check that the trail follows the pointer, each click disperses independently and the page stays steady. Enable reduced motion and confirm that only the static styling remains.
3. In an authenticated ChatGPT conversation, check streaming Markdown, code, images, embedded visualizations and the composer. Try each image mode and compare against Original. Switch themes and disable the overlay. Check the second tab independently.

## Sketchbook

- **Clean** uses light grain, restrained outlines and static paper. **Graphite** is the default with moderate shading, a pencil trail and click marks. **Rough** increases the texture, cross-hatching and construction strokes and enables the optional image treatment.
- Customize **Paper texture**, **Pencil borders**, **Decorative marks**, **Graphite shading**, **Handwritten headings** and **Image sketch** independently. Under **Interaction effects**, adjust the trail and click pressure. Preview displays short samples of the enabled effects. The pointer stays native, and motion stops with reduced motion or when the document is hidden.
- `sketchbook-graphics.js` creates a seeded paper tile locally. A fixed, non-interactive canvas draws the paper once on activation, resize or settings changes. A second layer draws stable outlines and studies around visible surfaces. `sketchbook.js` batches DOM reads and writes, observes visible regions and clips marks around controls. It restores the original attributes on disable.
- `sketchbook-input.js` uses one on-demand frame loop with 80 pointer samples and up to ten simultaneous click marks. It interpolates the trail and varies pencil pressure with speed. Scrolling clears active strokes. No page capture is used by the extension.
- Headings use locally installed handwriting fonts where the available space allows. Inline headings and technical or multilingual content retain their original typography. Image sketch uses grayscale, contrast and brightness on eligible photos. It is a tonal treatment. It skips common logos, diagrams, video and canvas content. Image classification is heuristic, so review sensitive pages before enabling it.

## Cyberpunk interaction effects

Expand **Interaction effects** under **Customize**. Minimal disables both interactions, Balanced uses lower intensities, and Overdrive enables both by default. Editing a setting selects Custom. Existing saved profiles keep their original values and receive defaults for any missing interaction settings.

- **Cursor trail** follows mouse and trackpad movement with a short cyan, magenta, yellow, and violet trace. Intensity sets opacity, length controls the 100–500 ms fade, and colour speed adjusts the cycle. The native pointer stays visible. The trail stops drawing once it fades.
- **DOM ripple** starts from a primary mouse click. Use the displacement slider for up to 18 px, duration for 600–1,000 ms, wavefront width for 36–84 px, and chromatic fringe for up to 3 px of channel separation. **Preview → DOM ripple** starts a wave at the centre of the viewport. The preview respects the ripple switch and reduced motion.
- Each click starts a wave with its own origin, radius and lifetime. Up to 16 waves contribute to the same SVG field. The oldest retires at that limit. At intersections the renderer sums the vectors and limits their magnitude before applying them to the page content. A canvas draws a separate fringe or a short neutral ring when fringe is off.
- The trail and ripples share one animation loop. The trail uses timestamped pointer samples, including coalesced samples where available, and connects them with quadratic curves. The renderer reuses the canvas and caches geometry for each sequence. During sustained slow frames it updates the displacement field less frequently while continuing to draw the trail and new clicks. Scrolling or resizing ends the current sequence so subsequent clicks use fresh coordinates.
- Ambient events wait for a break in pointer movement and ripples. Input, scrolling, dragging, text selection, hidden tabs, forced colours, and reduced motion suppress or interrupt effects. Click actions proceed normally.

## Interaction stress test

Use Node.js 22 or later and Chromium for Testing with a fresh, disposable browser profile. In PowerShell, start Chromium from this repository, substituting your executable path. The test uses a local debugging port and strict-CSP fixtures on loopback. Leave the test window visible or use `--headless=new` for a long run.

```powershell
$profileDir = Join-Path $env:TEMP ("cp-test-" + [guid]::NewGuid())
& "C:\path\to\chrome.exe" --remote-debugging-port=9351 "--user-data-dir=$profileDir" "--load-extension=$PWD" "--disable-extensions-except=$PWD" about:blank
```

In a second terminal, set the extension ID from `chrome://extensions` or the service worker URL at `http://127.0.0.1:9351/json/list`. Use the same ID and an output directory outside the repository for each run.

```powershell
$env:EXTENSION_ID = "your-extension-id"
$env:OUTPUT = Join-Path $env:TEMP "cp-results"
$env:RUN = "after"
node tests/interaction.mjs
```

The script uses the toolbar popup and trusted Chromium input. It runs 10 seconds of curved motion with 10 clicks at 5 Hz and 20 at 10 Hz, then scrolls. It tests the fixture with ambient effects on and off, Wikipedia and GitHub, and checks profiles, reduced motion and rapid toggles. Set `SITE` to `fixture`, `wikipedia` or `github` to select one site. Set `SITE=fixture` and `CAPTURE=1` for a separate visual recording. An optional `PHOTO` path supplies a local JPEG for the fixture. For a comparison, run the same harness against a separate v1.2.0 installation with `BASELINE=1` and `RUN=baseline`.

The JSON reports frame intervals in milliseconds, counts above 16.75 and 33.3 ms, and long-task durations. `decorative` measures canvas rings. `responses` and `peakDisplacement` count waves contributing to active SVG fields. The two latency measures cover drawing work before presentation. A page with no suitable target can still show a ring.

Run the following checks separately using the same browser and environment. Change `RUN` for each benchmark to preserve earlier results.

- `node tests/themes.mjs` checks migration, keyboard navigation, popup screenshots, reduced motion, long-press cancellation and theme replacement. It uses a disposable test profile and a temporary test-only renderer. The migration test seeds demo preferences, so use a fresh profile.
- `node tests/mugetsu.mjs` records the unpacked extension on the local fracture fixture, captures eight stages and compares the SVG offsets with decorative canvases hidden. It tests gesture cancellation, reduced motion, preview, edge cuts and cleanup. Use `SITES=fracture` for loopback only. The default run also checks Wikipedia, GitHub and anonymous ChatGPT access. The recording and screenshots are produced by the external test harness only.
- `node tests/fracture-prototype.mjs` compares translation, a displacement field and paired SVG offsets. It measures marker movement using synthetic pixels. `node tests/slash.mjs` validates real gesture timing, filter coverage, zoom, settings and cleanup. Use `SITES=fracture,stream` for loopback. The full run also checks Wikipedia, GitHub and anonymous ChatGPT access.
- `node tests/slash-art.mjs` renders seven stages and 150 animation frames from a standalone canvas scene. Set `PHOTO` to a local JPEG such as [NASA’s Blue Marble](https://science.nasa.gov/resource/the-blue-marble/). These tests use generated artwork and numerical DOM checks without page screenshots. Set `NO_CAPTURE=1` for the older Moonless regression script to skip page captures.
- `node tests/moonless.mjs` checks contrast, protected content, image modes, previews, interactions, settings isolation, tab activation and cleanup. It records fixture timings, PNGs and timestamped JPEG frames in `OUTPUT`. Set `SITES=fixture,stream` for loopback only. The full run includes public Wikipedia, GitHub in both color schemes and an anonymous ChatGPT access check. A verification page is recorded as blocked. Use a disposable profile.
- `node tests/sketchbook.mjs` compares disabled and enabled frame timing on the local fixtures, checks presets and switching, and records the pencil effects on the local fixture. Set `SITES=fixture,stream` to restrict testing to loopback. The browser can also test public Wikipedia, GitHub, ChatGPT and Google pages. Use a disposable profile. The test saves local fixture and public-page screenshots outside the extension when `OUTPUT` is set.
- `node tests/stability.mjs` records Chromium timing and trace summaries for the public ChatGPT page, Wikipedia, GitHub and seven configurations of the streaming fixture. Set `SITES=stream` for local testing. Presentation intervals include periods when the page is idle. Click Event Timing entries have a 16 ms reporting threshold.
- `node tests/visual.mjs` records only the local reference grid, hiding the canvas to check three independently propagating waves. Set `ZOOM=1` to check browser zoom from 80% through 200% at DPR 1 and 2. `node tests/prototype.mjs` compares local SVG and CSS techniques.
- Set `SOAK=900` and run `node tests/stability.mjs` in a dedicated headless browser for the 15-minute streaming test. It records heap, DOM and listener counts, active resources, cancellations, expirations and cleanup. Close the test browser after the run.

For manual testing, use Overdrive on a long article. Trace slow circles and fast zigzags with a mouse, then repeat with a trackpad at 100% and 150% zoom. Click several blank areas in quick succession and watch for overlapping rings. Scroll mid-wave, drag to select text, type in a field and follow a link. Check that normal page actions work, that the trail fades, and that scrolling or disabling the overlay clears the waves. Repeat with reduced motion enabled and verify that the theme stays active without movement.

## Theme behavior

- Chrome injects and removes a packaged user stylesheet through `chrome.scripting`, including on pages that restrict DOM-injected styles with Content Security Policy.
- The engine pairs computed surfaces with semantic text roles. Ordinary themed text targets 4.5:1 contrast and qualifying large text targets 3:1. SVG artwork, media, syntax-highlighted blocks, gradients, and other complex regions retain their original rendering where feasible.
- The initial pass is batched and applies the theme once ready. A mutation observer handles added or changed subtrees. Disabling disconnects the observer, cancels queued work, and restores extension-touched attributes and inline properties.
- Scrollbars keep their existing width. Sharp cyan, magenta, and red copies sit behind major heading and HUD lettering. Active controls and primary button borders carry localized color separation. CRT scanlines and a faint phosphor pattern stay in place.
- The display renderer isolates RGB channels from SVG SourceGraphic with color matrices, offsets and recombines them, and preserves a portion of the central signal. A procedural displacement map uses neutral and tinted rectangles to select sharp horizontal offsets. Events can share a viewport-space scan row across regions. Traveling waves move the map, and localized corruption adds displaced signal trails.
- Shared settings map profile values and sliders to bounded renderer parameters. The seven intensity sliders range from 0 to 100 percent. Glitch duration ranges from 180 to 420 ms. Slider writes are debounced. The overlay reconfigures the existing effect scheduler and CSS properties without rebuilding the theme. The scheduler suspends motion in background tabs and honors reduced motion and forced colors.
- Minimal turns off ambient and activation animations. Balanced reduces the strength and frequency of effects. Overdrive is the default. The last Custom profile stays available after switching presets. Restore defaults clears that saved profile.

## Known limitations

- **SK-001 — Sketchbook.** Markdown content, embedded visualizations and images may become invisible or render incorrectly in authenticated ChatGPT conversations. The root cause is unconfirmed. Investigation is deferred.
- **CY-001 — Cyberpunk.** Occasional rendering stalls and interaction lag remain unresolved. Investigation is deferred.
- **CY-002 — Cyberpunk.** Genuine DOM ripple latency exceeds performance targets on some websites. Investigation is deferred.
- **Cyberpunk v1.2.2 manual acceptance remains open.** The earlier headed tests missed the 20 ms frame p95 target on Wikipedia and the streaming fixture. Genuine displacement latency exceeded 33.3 ms p95 on the anonymous ChatGPT page and GitHub. Long frame gaps remain unexplained. The v1.3.0 architecture change leaves these performance concerns open. Test with a physical mouse in an authenticated, streaming ChatGPT conversation and on Wikipedia, watching text and panel edges during successive clicks, scrolling and zoom changes. See [DEVELOPMENT-STATUS.md](DEVELOPMENT-STATUS.md) for the measurements.
- Chrome blocks injection on internal browser pages, the Chrome Web Store, and other restricted pages. The action shows an unavailable indicator when Chrome rejects the toggle.
- The theme is scoped to the current document's light DOM. Embedded frames and shadow DOM interiors retain their own styles. A full reload or navigation resets the theme.
- Complex image-backed panels, logo wrappers, code samples, and charts can retain lighter original surfaces to keep their content readable. CSS-only state changes, overlapping layers, and custom-drawn widgets can still need site-specific styling.
- Spatial effects are limited to visible regions. The selector skips large containers, authored filters, video players, and subtrees with positioned descendants that could move under a filter. If no eligible page surface is found or SVG setup fails, the previous canvas renderer supplies text slices. Browser top-layer elements can cover the HUD.

- Ripple coverage depends on visible, eligible elements. The engine skips the document root, large or transformed regions, form controls, video, fixed and sticky targets, and containers with positioned descendants. Blank areas and pages without eligible regions show the canvas ring alone. The browser can clip displacement at overflow boundaries.

## Developer preview

Enable Cyberpunk, open DevTools, and choose the DOM Overlay extension context in the Console. Run `cyberpunkOverlay.preview("combined", 103)` to replay a burst. The seed fixes region and band selection for the same viewport and DOM. Choose `drift`, `tear`, `wave`, `corruption`, or `combined`. Use `canvas` to compare the previous renderer or `ripple` to trigger a centred wave. A false return means the request was suppressed, for example during typing, an existing event, or reduced motion.

The glitch renderer limits each burst to four non-overlapping targets totaling at most 640,000 CSS pixels. The ripple uses up to six regions totaling at most 540,000 CSS pixels, with at most 36 cells per region. Filters and their animation handles are removed after the event, on interruption, and on disable. The extension renders locally using the browser's existing page paint. It uses no screen capture API.

Run `cyberpunkOverlay.debug(true)` in the extension console to start diagnostics, `cyberpunkOverlay.debug()` to read a snapshot and `cyberpunkOverlay.debug(false)` to stop. Counters distinguish eligible clicks, decorative strokes, displacement contributions, cancelled and expired waves, and waves that never reached a field. The snapshot includes the active origins, radii, target geometry, frame timing, quality, invalidations, pointer samples and pool usage. Latency histories retain the most recent 128 samples per type. Diagnostics are off by default.
