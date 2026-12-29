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
