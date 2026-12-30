# Backlog

The task list for all agents. Defect evidence is in [KNOWN-ISSUES.md](KNOWN-ISSUES.md), acceptance steps are in [docs/testing.md](docs/testing.md#manual-acceptance), and the current checkpoint is in [DEVELOPMENT-STATUS.md](DEVELOPMENT-STATUS.md).

**IDs:** `CY` Cyberpunk, `SK` Sketchbook, `ML` Moonless, `CORE` shared runtime, popup and manifest, `QA` cross-theme validation, `DOC` documentation. Use the next free number and never reuse one.

**Statuses:** Planned, In progress, Implemented, Validation pending, Manual acceptance pending, Blocked, Accepted, Deferred. Only the owner can set **Accepted**. An accepted task with no work left is also marked closed and listed last.

**Priorities:** P1 affects readability or blocks release acceptance. P2 is a visible quality or compatibility problem. P3 is minor.

## Index

| ID | Title | Priority | Status |
| --- | --- | --- | --- |
| [ML-003](#ml-003-mugetsu-cinematic-mode-acceptance) | Mugetsu Cinematic Mode acceptance | P1 | Manual acceptance pending |
| [ML-002](#ml-002-moonless-slash-acceptance) | Moonless Slash acceptance | P1 | Manual acceptance pending |
| [ML-001](#ml-001-moonless-theme-acceptance) | Moonless theme acceptance | P1 | Manual acceptance pending |
| [QA-001](#qa-001-authenticated-chatgpt-compatibility) | Authenticated ChatGPT compatibility | P1 | Validation pending |
| [SK-002](#sk-002-sketchbook-acceptance) | Sketchbook acceptance | P2 | Manual acceptance pending |
| [CY-003](#cy-003-cyberpunk-acceptance) | Cyberpunk acceptance | P2 | Manual acceptance pending |
| [CORE-001](#core-001-settings-upgrade-acceptance) | Settings upgrade acceptance | P2 | Manual acceptance pending |
| [CY-001](#cy-001-intermittent-rendering-stalls) | Intermittent rendering stalls | P2 | Deferred |
| [CY-002](#cy-002-dom-ripple-latency) | DOM ripple latency | P2 | Deferred |
| [SK-003](#sk-003-sketchbook-hidden-text-and-icons) | Sketchbook hidden text and icons | P2 | Planned |
| [CY-004](#cy-004-cyberpunk-light-page-content) | Cyberpunk light-page content | P2 | Planned |
| [QA-002](#qa-002-browser-compatibility) | Browser compatibility | P3 | Planned |
| [CORE-002](#core-002-outdated-names-in-the-manifest) | Outdated names in the manifest | P3 | Planned |
| [CORE-003](#core-003-minimum-chrome-version) | Minimum Chrome version | P3 | Planned |
| [CORE-004](#core-004-shared-content-protection) | Shared content protection | P3 | Planned |
| [DOC-001](#doc-001-cross-agent-repository-preparation) | Cross-agent repository preparation | P1 | Manual acceptance pending |
| [SK-001](#sk-001-sketchbook-content-rendering-in-chatgpt) | Sketchbook content rendering in ChatGPT | P1 | Accepted, closed |
| [ML-004](#ml-004-moonless-hard-to-read-content) | Moonless hard-to-read content | P2 | Accepted, closed |

## Moonless

### ML-003: Mugetsu Cinematic Mode acceptance

- **Scope:** Confirm the opt-in cinematic hold and preview with a physical mouse.
- **Acceptance criteria:** Every Mugetsu step in the manual acceptance list passes, and the owner confirms.
- **Files:** `mugetsu.js`, `moonless-slash.js`, `moonless-fracture.js`, `moonless-settings.js`
- **Dependencies:** Owner with a physical mouse.
- **Validation:** Implemented in v1.3.4. The full `tests/mugetsu.mjs` fixture run passed on 2026-12-29. The owner reported Mugetsu working during the ML-004 check on 2026-12-30. The individual steps are not confirmed.

### ML-002: Moonless Slash acceptance

- **Scope:** Confirm the standard long-click slash with a physical mouse.
- **Acceptance criteria:** Every Slash step in the manual acceptance list passes, and the owner confirms.
- **Files:** `moonless-slash.js`, `moonless-fracture.js`, `moonless-input.js`, `runtime.js`
- **Dependencies:** Owner with a physical mouse.
- **Validation:** Implemented in v1.3.3. `tests/slash.mjs` passed on both fixtures on 2026-12-29. The owner reported the standard slash working during the ML-004 check on 2026-12-30. The individual steps are not confirmed.

### ML-001: Moonless theme acceptance

- **Scope:** Confirm presets, image treatments, readability and pointer effects on real pages.
- **Acceptance criteria:** Every Moonless theme step in the manual acceptance list passes, and the owner confirms.
- **Files:** `moonless.js`, `moonless.css`, `moonless-graphics.js`, `moonless-input.js`
- **Dependencies:** The ChatGPT step needs QA-001 access.
- **Validation:** Implemented in v1.3.2. `tests/moonless.mjs` passed on both fixtures on 2026-12-29. The readability step passed under ML-004 on 2026-12-30, with Abyss. Presets, ink marks and image treatments are not confirmed.

### ML-004: Moonless hard-to-read content

- **Scope:** Find and fix content that Moonless hides: fading areas, Markdown, syntax colors, visualizations, images and overlays. Check whether Cyberpunk has the same problems.
- **Acceptance criteria:** `tests/conversation.mjs` and `tests/images.mjs` pass with `THEME=moonless` in both schemes, using the same text and chart thresholds as Sketchbook. Moonless looks the same elsewhere. The slash and Mugetsu suites pass. The owner confirms on real pages.
- **Files:** `moonless.js`, `moonless-content.js`, `moonless.css`, `themes.js`, `tests/conversation.*`, `tests/images.mjs`
- **Dependencies:** None.
- **Validation:** **Accepted by the owner on 2026-12-30 and closed.** All 12 manual checks passed, with no remaining failures reported. Both tests fail on `c6d7c32` and pass with the fix, and all regression suites passed on 2026-12-29. The Cyberpunk findings are in CY-004. Accepted limitations are in [KNOWN-ISSUES.md](KNOWN-ISSUES.md#platform-and-design-limitations).

## Sketchbook

### SK-001: Sketchbook content rendering in ChatGPT

- **Scope:** Reproduce, explain and fix invisible or incorrect Markdown, visualizations and images.
- **Acceptance criteria:** A local fixture reproduces the fault and passes after the fix. Text in code blocks and beside protected content meets 4.5:1. Charts and images stay visible. With image transformation off, pictures match their original pixels. The owner confirms in a signed-in conversation.
- **Files:** `sketchbook.js`, `sketchbook-content.js`, `sketchbook.css`, `tests/conversation.*`, `tests/images.*`, `tests/image-diagnostic.js`
- **Dependencies:** None.
- **Validation:** **Accepted by the owner on 2026-12-29 and closed.** All eight image checks passed in signed-in ChatGPT, and text and charts were confirmed earlier. `tests/conversation.mjs`, `tests/images.mjs` and all regression suites passed on the same day. Fixed in `f18742b` and `211b048`. Accepted limitations are in [KNOWN-ISSUES.md](KNOWN-ISSUES.md#platform-and-design-limitations).

### SK-002: Sketchbook acceptance

- **Scope:** Confirm Sketchbook with a physical mouse on a conversation and a Google results page, and review which photos Image sketch selects.
- **Acceptance criteria:** Every Sketchbook step in the manual acceptance list passes, and the owner confirms.
- **Files:** `sketchbook*.js`, `sketchbook.css`
- **Dependencies:** None.
- **Validation:** Implemented in v1.3.1. `tests/sketchbook.mjs` passed on both fixtures on 2026-12-29. The owner accepted content rendering in ChatGPT under SK-001. The other Sketchbook steps are not confirmed.

### SK-003: Sketchbook hidden text and icons

- **Scope:** Fix text hidden below click layers and scrims, dark fade bars, icons with a fixed fill, and code contrast after class changes.
- **Acceptance criteria:** The Sketchbook exceptions marked SK-003 in `tests/conversation.mjs` are removed and the suite passes. `tests/images.mjs` still passes.
- **Files:** `sketchbook.js`, `sketchbook-content.js`, `sketchbook.css`, `tests/conversation.mjs`
- **Dependencies:** None. ML-004 has working solutions to follow. CORE-004 comes first, because both change `sketchbook.js`.
- **Validation:** Confirmed on the fixture on 2026-12-29. The causes of the icon and code-block faults were confirmed on 2026-12-30. Not started.

## Cyberpunk

### CY-001: Intermittent rendering stalls

- **Scope:** Separate test warm-up from real stalls, find the cause, then fix it.
- **Acceptance criteria:** The cause is supported by a trace. Repeated fixture runs in both orders show no gap above 50 ms caused by the extension. Ripple responses stay at 30/30.
- **Files:** `overlay.js`, `display.js`, `interaction.js`, `tests/interaction.mjs`, `tests/stability.mjs`
- **Dependencies:** None for the first step. Later steps may need traces from the affected hardware.
- **Validation:** Reproduced again on 2026-12-29 with a 416.6 ms gap in the ambient run and 17.1 ms in the quiet run.

### CY-002: DOM ripple latency

- **Scope:** Separate wave travel time from rendering delay, then reduce whichever misses the target or correct the metric.
- **Acceptance criteria:** Latency is reported with click-to-region distance. Rendering delay meets 33.3 ms p95 on the fixture, GitHub and Wikipedia, or the owner approves a revised target.
- **Files:** `interaction.js`, `display.js`, `tests/interaction.mjs`, `tests/stability.mjs`
- **Dependencies:** Best done with CY-001, since both use the same harness.
- **Validation:** Fixture p95 was 91.0 ms with ambient on and 80.3 ms with it off on 2026-12-29.

### CY-003: Cyberpunk acceptance

- **Scope:** Physical mouse acceptance outstanding since v1.2.2.
- **Acceptance criteria:** Every Cyberpunk step in the manual acceptance list passes, and the owner confirms.
- **Files:** `overlay.js`, `overlay.css`, `display.js`, `interaction.js`
- **Dependencies:** CY-001 and CY-002 may affect the result.
- **Validation:** `tests/interaction.mjs` and `tests/visual.mjs` passed on the fixtures on 2026-12-29.

### CY-004: Cyberpunk light-page content

- **Scope:** Keep charts, dark drawings and icons visible on light pages, and stop white fade bars. Measure image layouts too.
- **Acceptance criteria:** `tests/conversation.mjs` asserts `THEME=cyberpunk` in both schemes with the shared thresholds, and passes. Cyberpunk looks the same elsewhere.
- **Files:** `overlay.js`, `overlay.css`, `tests/conversation.mjs`, `tests/images.mjs`
- **Dependencies:** None.
- **Validation:** Confirmed on the fixture on 2026-12-29. Not started.

## Shared runtime and validation

### QA-001: Authenticated ChatGPT compatibility

- **Scope:** Check all three themes in a signed-in conversation with streaming Markdown, code, images, visualizations and the composer.
- **Acceptance criteria:** Each theme's result is recorded with its preset, color scheme and any defects.
- **Files:** None unless a defect is found.
- **Dependencies:** Needs the owner's signed-in browser. Agents must not capture or store conversation content.
- **Validation:** Incomplete. Owner results are in the [acceptance record](docs/testing.md#acceptance-record).
  - **Moonless:** passed on 2026-12-30 with Abyss in light and dark mode, with no defects reported. The composer is pending.
  - **Sketchbook:** text, charts and images passed on 2026-12-29 with Graphite, starting in dark mode (SK-001). Streaming and the composer were not named in the report and are pending.
  - **Cyberpunk:** not checked.

### CORE-001: Settings upgrade acceptance

- **Scope:** Update an installation that has an older Custom profile and confirm that its settings survive.
- **Acceptance criteria:** Saved values, the selected theme and separate theme records are intact after a reload and browser restart.
- **Files:** `themes.js`, `service-worker.js`, the three settings models
- **Dependencies:** An existing installation with saved settings.
- **Validation:** `tests/themes.mjs` passed the legacy migration on 2026-12-29. A real upgrade is untested.

### QA-002: Browser compatibility

- **Scope:** Test current Chrome and at least one other Chromium browser, such as Edge or Brave.
- **Acceptance criteria:** Activation, all themes, settings, slash and Mugetsu work, or differences are recorded.
- **Files:** None unless a defect is found.
- **Dependencies:** Informs CORE-003.
- **Validation:** Not started. Only Chromium 159 on Windows has been tested.

### CORE-002: Outdated names in the manifest

- **Scope:** `default_title` and the shortcut description in `manifest.json` still say "Cyberpunk Overlay".
- **Acceptance criteria:** Both describe DOM Overlay, and the shortcut still works.
- **Files:** `manifest.json`
- **Dependencies:** None.
- **Validation:** Not started. Found during the DOC-001 audit.

### CORE-003: Minimum Chrome version

- **Scope:** Decide on and declare `minimum_chrome_version`.
- **Acceptance criteria:** The oldest supported version is tested, declared and listed in the README.
- **Files:** `manifest.json`, `README.md`
- **Dependencies:** QA-002.
- **Validation:** Not started. Found during the DOC-001 audit.

### CORE-004: Shared content protection

- **Scope:** Move the read-only helpers that Sketchbook and Moonless share into one file. Protection rules, marks, scheduling, cleanup and visual effects stay in the themes. Cyberpunk, SK-003 and CY-004 are not part of it. The approved design and sequence are in [docs/content-protection.md](docs/content-protection.md).
- **Acceptance criteria:** Both themes use one copy of the helpers. With fixed batches, no element state or screenshot changes, and all suites pass. Existing discrepancies are documented, not fixed. The owner reviews Moonless before Sketchbook is migrated, and confirms both themes on a light and a dark page.
- **Files:** `content-tools.js` (new), `sketchbook.js`, `sketchbook-content.js`, `moonless.js`, `moonless-content.js`, `themes.js`, `tests/trace.mjs` (new)
- **Dependencies:** The owner's confirmation that v1.3.5 is committed.
- **Validation:** Option 2 approved by the owner on 2026-12-30, after the investigation. A prototype outside the repository matched the current output and passed all suites. No production code changed.

## Documentation

### DOC-001: Cross-agent repository preparation

- **Scope:** Shared agent instructions, task system, handover protocol and organized documentation. No application changes.
- **Acceptance criteria:** Either agent can resume from the repository alone, and the owner approves the documents.
- **Files:** Root and `docs/` Markdown files
- **Dependencies:** None.
- **Validation:** Links and facts checked against the code. All local suites passed on 2026-12-29. Owner review pending.
