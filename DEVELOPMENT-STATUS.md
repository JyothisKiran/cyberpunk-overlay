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
