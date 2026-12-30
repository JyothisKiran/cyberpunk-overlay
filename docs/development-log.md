# Development log (archive)

Checkpoints from v1.2.2 to v1.3.5. Those up to v1.3.4 are kept verbatim. Search for the section a task needs instead of reading the whole file. "Next action" lines here are historical. The live checkpoint is [DEVELOPMENT-STATUS.md](../DEVELOPMENT-STATUS.md).

When a task finishes, append its condensed checkpoint at the end under a `## vX.Y.Z — Title` heading.

---

# v1.2.2 Rendering Stabilization

Manual acceptance pending. Preserve the unstaged dependency-recovery fixes in overlay.js and service-worker.js. No staged changes or repository AGENTS.md found.

## Recovered state

- v1.2.1 limited genuine waves to three or four, let earlier waves exhaust the strip budget, and merged overlapping strips by replacement. Its benchmark counted canvas gradients. The current renderer pools 16 independent waves, sums signed vectors in fixed per-surface SVG cells, bounds vector length, and reduces update frequency under load. A separate canvas draws the trail and fringe.
- Headed Chromium prototypes in tests/prototype.mjs showed visible displacement with feFlood and feMerge. The local feImage and data image variants did not move the grid reliably under strict CSP. CSS transforms shifted the entire panel. The extension uses local SourceGraphic only.
- display.js, interaction.js and overlay.js implement the renderer, selective geometry refresh, ambient gating and opt-in debug(). manifest.json and popup.html show 1.2.2. README.md requires revision. tests/ contains the interaction harness, streaming fixture, grid, prototypes, visual and trace runners.
- Baseline checks passed for JS syntax and git diff --check. Evidence is in the sibling directory ../cyberpunk-overlay-v1.2.2-evidence. base122.json is headed v1.2.1, after122.json is an intermediate build, and final122.json is the recovered headed build. Older traces lacked per-wave displacement instrumentation.
- soak-final.json contains 901 seconds of headless testing, 470 iterations, 6575 eligible clicks and displacement contributions, peak 11, 3748 cancellations during repeated scroll tests, 2827 expirations, zero skipped. Idle pool empty, no pending frame, four disable cycles ended with zero overlay nodes, listeners and animations. JS heap rose from 1.57 to 2.04 MB while the fixture grew. Investigate the much larger total DOM node count. The earlier headed soak was interrupted by tab visibility.
- zoom.json shows all five browser zoom levels at DPR 1 and 2. grid/states.json and grid/frame-*.png show overlapping grid distortion with the canvas hidden. Anonymous ChatGPT displayed an editor and zero conversation messages. The recovered run recorded 0/30 genuine responses there. Wikipedia, GitHub and the streaming fixture recorded 30/30. Some frame targets were missed. The trail-only run timed out.

## Next action

Inspect the ChatGPT target selection and test harness, investigate DOM node growth and the timing out trail case, rerun affected Chromium checks, revise README and update this checkpoint. Keep the physical mouse and authenticated ChatGPT checks pending.

## Headed Chromium recheck

The anonymous ChatGPT shell has a narrow heading between the original viewport samples. Its larger surrounding panel contains an editor and is ineligible. display.js now checks up to four H1 and four H2 elements and falls back to a safe leaf when the surrounding container is rejected. interaction.js retries a previously empty field on a subsequent click after 350 ms. Diagnostics expose target geometry and count vector contributions separately from decorative strokes.

rechecked.json contains 30/30 SVG responses on all four surfaces, with peaks of 11 on anonymous ChatGPT, 9 on the streaming fixture and 8 on Wikipedia. The public shell has no active conversation. The 700 ms anonymous-page frame gap had no reported long task. Its longest extension interaction callback was 8.5 ms. GitHub had a 78 ms theme callback, so site and extension work both warrant attention.

Next action is to rerun the trail-only scenario, visual overlap and zoom tests, stress profiles, regression checks and a focused memory comparison. Document benchmark limitations and update README.

## Interaction and memory checks

The trail-only retry passed with p95 16.8 ms and p99 16.9 ms. click-stress-verified.json records 60/60 genuine responses at 5 and 10 Hz, peak eight, zero cancellations, and six same-origin clicks with overlap. The headed test previously compared DPR to exactly 2. Chromium reported 2.00000003, so the test now uses a 0.001 tolerance. Profiles, scrolling, resize, reduced motion and rapid toggle cleanup passed.

The updated grid capture used a user-origin rule to hide the canvas and asserted display none. Grid frames 015–018 have three simultaneous contributing vectors with continuing radii. zoom.json contains 10/10 active displacement results, and all recorded trail tips and wave origins match the pointer within one CSS pixel. The 42-second node-count.json follow-up showed 294/294 responses. Total nodes rose by 665 and live nodes also rose by 665, including 593 new text nodes. The difference stayed at 24 and detached nodes were zero. Four disable cycles ended with no overlay nodes or animations.

README.md now describes v1.2.2, diagnostics and test commands. Remaining work is final regression verification, reporting the missed timing targets and manual acceptance instructions.

## Delivery checkpoint

The final headed grid test compared the original and presented frame 015 with the canvas hidden. It found 36,674 grid pixels with a red-channel delta above 40. The matching three wave radii were approximately 689, 355 and 110 CSS px. Frames 016 and 017 show subsequent propagation. grid/states.json stores per-frame radii and the pixel comparison. The benchmark rejects missing presented overlap or a static grid.

The headed regression checks passed partial script injection, settings migration, profiles, all interaction sliders, zero fringe, button actions, dragging, reduced motion, CSP, contrast, previews, accessibility labels, shortcut, rapid toggles, independent tabs, navigation reset and persistence after restart. Syntax checks and git diff --check passed. No changes staged, committed or pushed.

The 901.5-second run predates the small heading-target fix. The focused 42-second rerun covers the current renderer. The two GPU samples do not establish a long-term GPU trend. See rechecked.json for current timing. Frame p95 missed 20 ms on Wikipedia and the streaming fixture. Genuine response p95 exceeded 33.3 ms on anonymous ChatGPT, GitHub and the mixed-site fixture. Recurring long gaps remain unresolved. The 699.8 ms gap cannot be attributed to a single synchronous extension callback from these traces.

Next action is physical mouse acceptance on Wikipedia and an authenticated, streaming ChatGPT conversation. Retest repeated clicks, zoom changes and nested scrolling. If pauses recur, correlate the exact frame with compositor and GPU traces on the affected hardware before making further renderer changes.

## v1.3.0 modular theme upgrade

The starting tree is clean at 89ef2e8, including both dependency recovery fixes. The v1.2.2 physical acceptance and performance findings above remain open. The first headed baseline fixture run recorded 30/30 SVG responses, peak eight, and a 300 ms maximum. A headless baseline is running for comparison.

The planned registry keeps Cyberpunk as the only available renderer. Sketchbook and Moonless are preview-only metadata. A versioned local record will isolate preferences and saved Custom profiles by theme. The service worker will coordinate tab-scoped replacement and selection, with a shared runtime for motion, inputs, scheduling and cleanup. Next action is to implement the registry, storage adapter and runtime without changing Cyberpunk visual algorithms.

## v1.3.0 registry and lifecycle

The complete headless v1.2.2 fixture baseline passed with 60/60 genuine responses, peak nine and no cancellations. The baseline is in ../cyberpunk-overlay-v1.3.0-evidence/baseline-headless.json. It included a 449.9 ms maximum frame, so performance concerns remain open.

themes.js defines the registry, model metadata and version 1 overlayConfig normalization. The worker serializes migrations and writes and coordinates per-document activation. runtime.js owns the motion policy, listener scope, timers, animations, optional hold tracking and settings subscriptions. overlay.js and interaction.js now use that session while preserving the existing rendering algorithms and cyberpunkOverlay console alias. The manifest is at 1.3.0. Next action is to connect the popup, validate migration and test theme replacement with a fixture.

## v1.3.0 popup and theme replacement

The popup opens on Themes and shows a selectable Cyberpunk card plus two disabled previews. Customize contains the four Cyberpunk presets and all existing effect controls. Preview contains the seven actions. Keyboard navigation and master status are shared. A fixture exposed a stale panel after a worker-initiated theme change. The popup now refreshes the selected model when the active theme changes.

Headed Chromium passed migration of saved Custom settings and Minimal, inactive selection, unavailable-theme rejection, reduced motion and hold cancellation. The test-only registry entry in tests/themes.mjs verified replacement in both directions, separate stored presets, scoped defaults and cleanup. The production registry contains only Cyberpunk as an available theme. Screenshots are in ../cyberpunk-overlay-v1.3.0-evidence. The canvas-hidden grid check also passed. Next action is the full fixture regression, any remaining worker and popup fixes, and documentation.

## v1.3.0 delivery checkpoint

Manifest, popup and README now identify DOM Overlay 1.3.0. The new files are themes.js, runtime.js, tests/themes.mjs and tests/theme-fixture.js. The worker, Cyberpunk entry, input module, settings, popup and existing test harnesses were updated. Legacy preferences and customPreferences are retained as a backup. The worker serializes changes to overlayConfig and protects newer schema versions from accidental overwrite.

Headed Chromium verified popup navigation and screenshots, migration, safe bounds, inactive selection, hold progress and cancellation, native clicks, scoped defaults, switch cleanup and per-tab navigation. An occluded headed window suspended the long fixture run. The headless rerun passed 60/60 SVG responses, peak eight, zero premature cancellations, profiles, same-origin clicks, scroll, resize, DPR 2 and reduced motion. The maximum frame was 533.3 ms. The v1.2.2 performance and physical acceptance issues remain open.

Additional Chromium checks passed partial injection recovery, strict CSP and contrast, six glitch and activation previews, seven intensity controls, rapid slider updates, keyboard shortcut, restricted Chrome page, persistence after restart and cleanup. Syntax and git diff --check passed. Evidence is in ../cyberpunk-overlay-v1.3.0-evidence including themes.png, customize.png, preview.png, grid/states.json and current.json. No commits or pushes.

Next action is manual verification of the upgrade over an existing Custom profile, followed by the outstanding physical-mouse checks. Sketchbook and Moonless remain disabled until their own renderers and settings models are implemented.

## v1.3.1 Sketchbook implementation

Started from clean af042c8. The v1.3.0 Chromium theme tests passed before the changes. Sketchbook is registered with Clean, Graphite, Rough and Custom. The registry loads sketchbook-settings.js, sketchbook-graphics.js, sketchbook-input.js, sketchbook.js and sketchbook.css. Moonless remains preview-only. Cyberpunk retains its earlier performance and physical acceptance limitations.

The paper tile is seeded and generated once per session. A separate viewport layer draws seeded outlines on visible elements. The pointer renderer uses an 80-sample buffer, up to ten marks and one on-demand frame loop. The initial inspection covered public Wikipedia, GitHub dark, the anonymous ChatGPT shell, a Google verification page and the local strict-CSP fixture. A sticky composer had a panel line over it. Added clipping around controls, batched style reads before writes, and an original mountain thumbnail. Next action is to rerun visual inspection, verify geometry, interaction and cleanup, compare disabled performance, and record the fixture.

## v1.3.1 delivery checkpoint

The 1.3.1 manifest, popup, README, theme registry, worker, Sketchbook settings and renderer files are complete. The original thumbnail is icons/sketchbook.svg. The default Graphite preset keeps the optional image treatment off. Rough enables grayscale and contrast on eligible images. The handwritten face uses system fonts and is limited to headings with available room. Intrinsic-width headings retain their original type. The first Wikipedia run moved a heading and neighbouring button. The revised sample showed zero box changes.

Headless Chromium tested both local fixtures, Wikipedia, GitHub in light and dark modes, the anonymous ChatGPT shell and the Google verification page. The latter two did not provide a conversation or search results. The strict-CSP fixture passed native clicks, input, all four presets, previews, rapid clicks, settings isolation, reduced motion and cleanup. The final 3.2-second motion tests measured 16.9 ms p95 on the fixture and 16.8 ms on the streaming fixture, both unchanged from the disabled runs. The final sample contained zero enabled long tasks. The Cyberpunk regression passed 60/60 displacement responses with peak eight. Its 250 ms maximum frame and existing manual acceptance concerns remain open.

Evidence is in ../cyberpunk-overlay-v1.3.1-evidence, including wikipedia.png, githubLight.png, githubDark.png, stream.png, sketchbook.json and cyberpunk.json. The final subdirectory contains the local fixture, popup screenshots, 3.32-second pencil-interactions.webm and focused fixture timing. JS syntax and git diff --check passed. No commits or pushes.

Next action is physical mouse acceptance on a real conversation and a Google results page, plus review of photo eligibility on sensitive content. Moonless is still unavailable.

## v1.3.2 — Deferred issues before Moonless implementation

- SK-001. Sketchbook may cause Markdown content, embedded visualizations and images to become invisible or render incorrectly in authenticated ChatGPT conversations. The root cause is unconfirmed.
- CY-001. Cyberpunk has occasional rendering stalls and interaction lag.
- CY-002. Cyberpunk genuine DOM ripple latency exceeds performance targets on some websites.

Both investigations are deferred. The tree is clean at 313421a. Preserve both engines and their preferences. Next action is to implement Moonless through the shared registry and session, with an inactive slash integration point for v1.3.3.

## v1.3.2 — Recovery

Recovered nine modified files and six new files, with no staged changes or AGENTS.md. The registry, worker, popup and manifest already enable Moonless. The new moonless*.js modules, moonless.css and icons/moonless.svg supply the renderer, settings, brushwork and thumbnail. The shared session owns motion and the inactive hold hook. The seven original PNGs in ../cyberpunk-overlay-v1.3.2-evidence show the popup, fixtures, Wikipedia and GitHub. The Wikipedia wordmark has low contrast. No Moonless recording or timings were present. Syntax, git diff --check and tests/themes.mjs passed in disposable headless Chromium.

Next action is to preserve protected content contrast, finish the previews and interaction controls, then run Moonless-specific validation and capture evidence.

## v1.3.2 — Renderer and interaction validation

Updated moonless.js and moonless.css to preserve original colors around protected content and improve the Wikipedia wordmark. Updated moonless-input.js for accent strength and pointer diagnostics. Added accent and procedural image previews in moonless-settings.js and moonless-graphics.js. The bounded brush layer redraws on layout or scroll, the two small smoke layers use Web Animations and the input canvas runs only during active marks. No page displacement is used.

Added tests/moonless.mjs and shared the existing recording and timing helpers with tests/sketchbook.mjs through tests/theme-tools.mjs. The first run in ../cyberpunk-overlay-v1.3.2-evidence/trial passed four presets, eight previews, three image modes, isolated settings, tab activation, cleanup and reduced motion. Pointer error was zero at 24 sampled positions, with ten consecutive click origins. Both local fixtures measured 16.9 ms p95 off and on. Public Wikipedia and GitHub loaded. ChatGPT returned a verification page, so authenticated testing remains open.

Next action is to finish the nine-preview rerun with dynamic chart protection and nested scrolling, encode the recording, run regression checks and update README.

## v1.3.2 — Delivery

Manifest and popup show 1.3.2. README.md covers the three themes, Moonless options, manual acceptance and test commands. The release files are manifest.json, themes.js, service-worker.js, popup.html, popup.js, popup.css, icons/moonless.svg, moonless.css and the four Moonless JavaScript modules. Validation changes are in tests/themes.mjs, tests/moonless.mjs, tests/theme-tools.mjs and tests/sketchbook.mjs.

The final headless Chromium run passed all four presets, nine previews, three image modes, native form input, rapid clicks, reduced motion, theme switching, independent tabs and cleanup. Both strict-CSP fixtures passed. The streaming fixture exercised nested scrolling, new Markdown, syntax colors and a dynamically inserted chart. Sampled text contrast ranged from 7.25 to 18.92. The sampled layout boxes stayed in place on both fixtures, Wikipedia and GitHub in light and dark modes. The local image sample uses the fixture landscape. Image classification remains heuristic.

Frame intervals in milliseconds, disabled then enabled, during 3.2 seconds of pointer movement and 18 clicks plus scrolling and recovery. The interaction fixture measured p95 16.9 and 16.9, with maxima 500 and 17.2. The streaming fixture measured p95 17.0 and 17.0, with maxima 17.5 and 17.4. No long tasks were reported in these samples. The disabled fixture had one frame above 50 ms. The short headless samples measure requestAnimationFrame intervals and cannot establish physical mouse latency or long-term performance.

Evidence is in ../cyberpunk-overlay-v1.3.2-evidence/final including moonless.json, PNGs, ink-frames and ink-interactions.webm. The verified recording contains 185 frames over 3.08 seconds. The persistence folder holds matching before and after settings records from a browser restart. The regression folder holds shared lifecycle, Sketchbook and Cyberpunk results. Cyberpunk recorded 60/60 genuine responses, peak eight and displacement p95 of 78.4 and 79.9 ms with ambient on and off. Syntax checks and git diff --check passed. No commits or pushes.

SK-001 remains unconfirmed. CY-001 and CY-002 remain deferred. The anonymous ChatGPT request returned a verification page. Authenticated conversations and physical mouse acceptance remain pending. Next action is to follow the README manual acceptance steps in a signed-in conversation and on Wikipedia. For v1.3.3, implement the separate slash controller against session.longPress and validate charge, cancellation and recovery before enabling the dormant hook.

## v1.3.3 — Fracture prototype

Started at clean ffe87f6. Added tests/fracture.html and tests/fracture.css with fixed navigation, controls, nested scrolling, a grid and a photograph slot served by tests/interaction.mjs. Used the NASA Apollo 17 Blue Marble photograph from https://science.nasa.gov/resource/the-blue-marble/ as the local PHOTO input. The external evidence directory is ../cyberpunk-overlay-v1.3.3-evidence.

tests/fracture-prototype.mjs compared a static panel, CSS translation, a two-color SVG displacement field and paired clipped feOffset primitives in moonless-fracture.js. The final headless Chromium 159 sample measured 16.8 ms frame p95 for each over 70 frames. CSS translation moves a panel as one unit. A local SVG filter with two offsets produces a clean cut without a displacement texture. A synthetic canvas test moved source markers 120, 527, 539 and 947 to 100, 507, 559 and 967. OffscreenCanvas ignored the document filter URL, so the test uses a document canvas with generated pixels. See proto/prototype.json. No page captures.

Next action is to measure the original Moonless renderer on the fixture, then integrate the existing longPress hook and implement the procedural charge, slash and recovery.

## v1.3.3 — Hold contract and artwork

The tests/slash.mjs baseline against 1.3.2 is in baseline/slash.json. Ordinary input and the 1.02-second hold both measured 16.9 ms p95. Native click event delay p95 was 0.7 ms for 14 short clicks. The original hold produced one native click.

runtime.js now accepts an optional eligibility predicate and a duration read at press time. moonless-settings.js adds bounded slash controls to the existing interaction model and preserves saved fields. moonless-slash.js defines the shared timeline and procedural artwork for converging tendrils, fissure, blade, irregular void and outward debris. Next action is to connect the controller, select bounded regions and verify recovery.

## v1.3.3 — Gesture and fracture integration

Connected moonless-slash.js through themes.js, moonless.js and moonless-input.js. A successful hold consumes only the decorative click mark. The native event still runs. The controller gates concurrent holds, fades early cancellations and shares the timeline with preview. moonless-fracture.js samples visible surfaces once at activation, selects up to 12 disjoint regions within a pixel budget and attaches temporary SVG filters with a constructed stylesheet. moonless.css reduces competing smoke and brushwork. Recovery removes filters, attributes and the temporary stylesheet. Next action is to finish the popup and run live coverage, cancellation and cleanup tests.

## v1.3.3 — Popup and first live test

popup.html, popup.js and popup.css now expose the collapsible Signature slash controls and the tenth Moonless preview. The manifest and popup show 1.3.3. tests/moonless.mjs expects the new control and preview counts. The first tests/slash.mjs run in trial/slash.json applied opposing 19 px offsets to three regions spanning x=600, including the photograph, grid and paragraph. The held pointer triggered exactly once. All tested geometry and stylesheet counts returned to baseline. Frame p95 was 16.8 ms during the hold.

Next action is to inspect synthetic artwork from tests/slash-art.mjs and run gesture cancellation, edge, zoom, settings, lifecycle and public-page checks.

## v1.3.3 — Expanded validation

Added tests/slash-art.mjs for standalone artwork. The production timeline and SVG offsets draw a generated scene using the NASA fixture photo. The uncharged and recovered images match exactly. The first capture exposed residual drawing at zero progress, fixed by skipping the zero-progress paint. Strengthened the beam and ink edges, and increased the bounded sample grid to 60 points. The first expanded run confirmed 20 px offsets in both directions. The streaming application changed its own article heights while appending text, so static geometry assertions now run on the fixed fixture. The resize test now waits for motion to resume after toggling reduced motion. Negative tabindex containers allow non-interactive descendants to participate.

Next action is to finish the final gesture and public page rerun, verify zoom and settings, regenerate the synthetic recording and complete the regression checks.

## v1.3.3 — Public coverage and acceptance

README.md now documents the new gesture, controls, coverage limits, testing and acceptance steps. tests/moonless.mjs can skip page captures with NO_CAPTURE=1. The expanded run in final/slash.json measured opposing 20 px offsets on the Wikipedia heading and a text region at x=516 and on two streaming articles at x=711. The anonymous ChatGPT request returned a verification page. GitHub's first view had no eligible text point and a later load timed out. The test now scrolls to the repository README. The fixed fixture passed restoration and the held-pointer check. Test input needed a delay after reduced motion changed and a native double click fallback for text selection.

Next action is to finish the current fixture and GitHub rerun, encode the updated synthetic artwork and run the existing regressions with page capture disabled.

## v1.3.3 — Lifecycle checks

The verified/slash.json run passed early cancellation, drag, selection, Escape, scroll, reduced motion, resize, native button clicks and typing. It tested the left and right edges, 80%, 100% and 150% browser zoom, the six saved sliders, an old Custom profile, preview, switching to Sketchbook during charge and fracture, and deactivation during each animation stage. Ordinary clicks measured 0.7 ms p95 event delay, matching the 1.3.2 baseline. A GitHub wrapper with tabindex=0 excluded its entire README. Narrowed the focusable element exclusion to the target itself and the filtered region's descendants while retaining role and control exclusions. Added original attribute restoration. Next action is to finish the release rerun and document results.

## v1.3.3 — Delivery

The release candidate is ready for manual acceptance. The final changes in runtime.js and moonless-slash.js allow native focus on a pressed heading or its wrapper while still cancelling focus transfers to controls. The public test now lets scroll and hover settle before pressing. tests/slash.mjs verifies tab hiding and navigation. The artwork and prototype runners close their loopback connections when finished.

The final headless Chromium 159.0.8154.6 evidence is in ../cyberpunk-overlay-v1.3.3-evidence. The baseline/slash.json 1.3.2 sample measured 16.9 ms p95 for ordinary input and the hold. final-checks/slash.json measured 17.0 ms for both on 1.3.3, with maxima of 17.1 ms and no long tasks. The 14 native short clicks had 0.7 ms p95 event delay in both builds. The single hold click measured 0.8 ms before and 1.3 ms after. These are short requestAnimationFrame and event dispatch samples, not physical input or GPU presentation measurements.

The strict-CSP fixture applied paired 20 px offsets to the heading, grid article and photo figure across x=600. The streaming fixture applied two article filters at x=711. The public/slash.json rerun verified the GitHub README heading at x=437 and Wikipedia heading and text at x=516. The synthetic marker test independently measured movement of 20 px in both directions. GitHub coverage was limited to a heading at the tested position. The release/slash.json anonymous ChatGPT check reached a verification page. Final local tests passed repeated holds, early release, drag, selection, reduced motion, resize, 80%, 100% and 150% browser zoom, switching, tab hiding, navigation and deactivation in every stage. The shared lifecycle and Moonless regression tests passed. Syntax and git diff --check passed.

The release directory contains seven procedural PNG stages and slash.webm, verified at 150 frames over 2.5 seconds. Initial and recovered images have matching SHA-256 hashes. The artwork uses a synthetic canvas scene and the local NASA photo, without webpage screenshots. No Git commits, pushes or resets.

SK-001 remains unconfirmed. CY-001 and CY-002 are deferred. Chrome-family compatibility beyond the tested Chromium build, authenticated ChatGPT, physical mouse use and manual acceptance remain open. Next action is to reload the unpacked extension and perform the README manual acceptance steps with a physical mouse, including a wide photo and a signed-in streaming conversation.

## v1.3.4 — Configuration and popup

Added opt-in Mugetsu settings under overlayConfig version 1. Each preset starts with the mode off. The Signature slash switch exposes independent cinematic controls and preserves the standard settings. Registered the new renderer and preview. Next milestone is the shared hold integration and cinematic artwork.

## v1.3.4 — Renderer and title

Implemented the shared hold route, active-only cancellation, seven cinematic stages and regional saturation with the existing SVG offsets. Added original 1536 × 1024 brush lettering and a packaged PNG loader with text fallback. Chrome 159 measured 16.8 ms standard hold p95 on the fracture fixture. Updated the old popup test to target the standard controls explicitly. Next milestone is production capture and cinematic validation.

## v1.3.4 — First browser capture

The existing slash fixture passed after narrowing the popup selectors. The first cinematic capture revealed an inverted collapse mask. Changed the two ink paths to close at the stored axis and extended the black interval to 100 ms for reliable capture. Rerun the production recording and compare the grid pixels with the canvases hidden.

## v1.3.4 — Coverage and alignment

The corrected collapse revealed both sides. Grid markers moved from x=420 to 396 and from x=778 to 802 with the canvases hidden. The fixture, Wikipedia and GitHub completed the sequence. ChatGPT returned a verification page. The fixture p95 was 16.9 ms. Screenshot analysis found that the scrollbar compressed the canvas width by 15 px. Changed only the cinematic canvas to viewport units and added 80%, 150% and 100% zoom captures for the next run.

## v1.3.4 — Validation and delivery

Chrome for Testing 159.0.8154.6 on Windows passed the strict-CSP fracture fixture. The release screenshots show a black webpage during blackout and a blade centered at x=600, with edge tests at x=8 and x=1180. The 80%, 100% and 150% zoom captures place the blade at physical x=480. The canvas-hidden grid test confirmed opposing 24 px motion on the heading, grid and photo figure. The release recording used 187 timestamped browser frames. The resulting 1200 × 820 VP9 WebM played through in Chrome in 4.217 seconds. The peak blade image comes from frame 0125 of that recording.

The fixture measured 16.9 ms p95 and 17.1 ms p99 with one 66.7 ms interval across 203 samples and no long tasks. The second run measured 16.9 ms p95 and 17.1 ms maximum across 210 samples. The standard slash measured 16.9 ms p95 against 17.0 ms in v1.3.3. These timings measure requestAnimationFrame intervals. The cinematic sequence is longer than the standard slash.

The additional listener check found zero Mugetsu listeners while off and after cancellation. Charging, selection, movement, scrolling, Escape, native button handling, reduced motion, repeated input, preview, resize, tab hiding, theme switching and deactivation passed. Local Moonless, slash, Sketchbook, Cyberpunk interaction and shared theme regression scripts passed. The Cyberpunk ambient run still showed a 316.6 ms gap. SK-001, CY-001 and CY-002 retain their previous status.

The evidence is in ../cyberpunk-overlay-v1.3.4-evidence/release and the extra listener and timing check is in checks. README.md and MOONLESS.md cover controls, replacement and acceptance. Physical mouse testing, authenticated ChatGPT, other browsers and manual acceptance remain open. No commits or pushes were made.

## DOC-001 — Cross-agent repository preparation

Added `AGENTS.md` as the only instruction file (`CLAUDE.md` imports it), the backlog, known issues, roadmap, changelog, architecture, testing, templates and theme documents. No application changes. The owner committed it as 9b39452. All seven local suites passed on headless Chromium 159.0.8154.6 at that point. The interaction fixture showed a 416.6 ms gap with ambient on and 17.1 ms with it off (CY-001). Evidence: `../cyberpunk-overlay-v1.3.4-evidence/handover/`.

## SK-001 — Sketchbook content rendering in ChatGPT

Accepted and closed by the owner on 2026-12-29, after all eight image checks passed in signed-in ChatGPT. The manifest stayed at 1.3.4.

**First fix, `f18742b`.** Sketchbook replaced only the text color or only the background around content it skips. Skipped content now gets its original colors back where paper makes it unreadable. The owner confirmed text and charts, but images were still missing, with grey areas (ChatGPT dark, Graphite, Image sketch off).

**Second fix, `211b048`.** The images were intact, but see-through elements lying on them had received opaque backgrounds. The first fix had added one such case. On the fixture, 25 of 51 layouts lost their picture on a dark page and 19 on a light one. Afterwards all 51 matched the original within 3 of 255 color levels, except three that are partly transparent by design.

**Decisions**
- Original colors return only where paper makes content unreadable. Image pixels are never read.
- An overlay on a picture keeps the site's look, including its contents. Sticky bars and separately scrolling content are excluded, or their look would change while scrolling.
- The paper sits on the root and the body is transparent, so pictures behind the content stay visible.
- Paper grain is cut out around visible pictures. Hit tests run only at rest, because running them on every scroll frame raised p95 from 17 to 33 ms.
- Tests wait for rendered frames, because the first page in a new browser can stall for half a second.

**Results.** All regression suites passed on headless Chromium 159.0.8154.6. Scrolling past 300 pictures: 16.8 ms p95 (16.9 before) and 33.4 ms p99 (17.2 before). Streaming into about 9,500 elements: 17.0 ms p95 (16.8 before). ML-004 was found along the way.

**Evidence:** `../cyberpunk-overlay-v1.3.4-evidence/sk-001/`

## ML-004 — Moonless hard-to-read content

Accepted and closed by the owner on 2026-12-30, after all 12 manual checks passed, including signed-in ChatGPT with Abyss in light and dark mode. The manifest stayed at 1.3.4. Fixed in `72abe71`.

**Causes.** Six, confirmed on the unchanged theme independently of SK-001, and listed in `KNOWN-ISSUES.md`. The most serious depended on timing: on pages themed in several batches, Moonless stored its own white ink as the site's text color.

**Fix.** The new `moonless-content.js` holds the site's colors and judges readability, overlays and fades. `moonless.js` applies the rules, and judges plain code and drawings once, after the last batch. Judging them in every batch made a Wikipedia article take 2.5 s to theme instead of about 1.0 s.

**Decisions**
- Code that only follows the page's text stays in Moonless ink. Code with its own colors or a light box keeps the site's look.
- Drawings change only when unreadable on black.
- Pale fades are inverted instead of removed, so their shape stays.
- Ink shading and smoke still cover pictures near the window edges. The image test checks pictures with those layers lifted, and again with them on.
- The content code is separate from Sketchbook's to keep the themes isolated. Sharing it is CORE-004.

**Results.** Headless Chromium 159.0.8154.6, 2026-12-29. `conversation` and `images` with `THEME=moonless` failed on `c6d7c32` and passed with the fix, and all regression suites passed. Unreadable texts on the long pages fell from 407 (light) and 123 (dark) to 0. Lost or changed pictures fell from 20 (light) and 18 (dark) of 51 layouts to 0. Streaming into about 9,700 elements stayed at 16.9 ms p95. The first screen of a GitHub README differed in 0.02% of pixels, and a Wikipedia article only where the white bars had been.

SK-003, CY-004 and CORE-004 were found along the way.

**Evidence:** `../cyberpunk-overlay-v1.3.4-evidence/ml-004/`

## v1.3.5 — Maintenance release

Prepared on 2026-12-30 on top of `03733bf`, for the owner to review and commit. It ships the accepted SK-001 and ML-004 fixes. Compared with v1.3.4 (`3520d03`), only Sketchbook, Moonless, their file lists in `themes.js` and the version number changed. Cyberpunk, the settings models, runtime, service worker, popup logic and permissions are the same.

**Results.** Headless Chromium 159.0.8154.6 on Windows, on the release files. All 11 local suite runs passed. Most ran two at a time, with `mugetsu` and `interaction` alone. `mugetsu` had failed twice beside other browsers, once waiting for the charging stage and once for the 100 ms blackout. The suspected cause is a test that polls too slowly on a busy machine: eight holds recorded inside the page went through every stage, and the Mugetsu code is unchanged since v1.3.4.

**Upgrade from v1.3.4.** Custom settings in all three themes, plus an unknown theme record, stayed identical. All themes turned on and off cleanly after **Reload** on the extensions page. Without Reload, two browser restarts still ran the v1.3.4 service worker with the new files, so Moonless could not turn on. Chrome causes this, not the release, and `README.md` tells users to press Reload.

**Evidence:** `../cyberpunk-overlay-v1.3.5-evidence/release/`
