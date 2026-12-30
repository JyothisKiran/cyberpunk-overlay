# Shared content protection (CORE-004)

**Status:** Option 2 approved by the owner on 2026-12-30. Not started. Work begins only after the owner confirms that v1.3.5 is committed.
**Based on:** `03733bf`, measured on 2026-12-30.

"Content protection" is the work that keeps code, charts, images and embeds readable under a theme. It was built for Sketchbook in SK-001 and again for Moonless in ML-004.

## Approved design

**Option 2: extract only the common helpers.** Move the read-only helpers that Sketchbook and Moonless already share into one new file, `content-tools.js`. Each theme keeps every decision about what to protect and how it looks. Cyberpunk does not change.

A prototype in a scratch copy shows that this works without a visible change. The results are under [Evidence](#evidence).

**What it does not do:** it fixes no open defect. The causes of SK-003 and CY-004 lie in each theme's decisions and batch handling, not in the shared helpers. The gain is that a fault in the helpers is fixed once, and that later fixes have one place to build on.

## How the three themes compare

| Area | Sketchbook and Moonless | Cyberpunk | Verdict |
| --- | --- | --- | --- |
| Original colors | Read each element's own colors while classifying it, and keep them in a `WeakMap` | Suspends its root marker during each batch, so it always reads the site's own colors | Share between the first two. Cyberpunk needs no record |
| Contrast pairing | Same formulas. Restore the site's text color and background as a pair | Same formulas. Chooses a role for each element, and restores a pair on some protected content | Share the formulas, not the choice |
| Images, charts, embeds | Same size and position checks. Opposite color rules: one protects content from dark sites, the other from light sites | Leaves media alone with no backdrop, and never inspects SVG (CY-004) | Share the checks, not the rules |
| Transparent overlays | Same `overPicture()` test. Moonless also leaves empty layers alone | Protects translucent fixed or absolute layers. No picture test | Share the test |
| Gradients, masks, fades | Same mask rule. Only Moonless inverts pale fades | Keeps gradients. Recognizes icon masks by name or inside buttons | Theme-specific |
| Streaming and late content | Same approach: a protected block is judged as a whole when tokens arrive | Queues the surrounding `pre` | Theme-specific |
| Modern CSS colors | Identical code | Own version with slightly different results | Share between the first two |
| Mutation processing | Similar loop, different limits, attributes and timing. Moonless judges drawings after the last batch | Own scheduler | Theme-specific |
| Restoration, cleanup | Same idea with different attributes and side effects | Also restores inline styles | Theme-specific |

### How similar the code really is

Similarity of code tokens between Sketchbook and Moonless, weighted by length:

| Kind of code | Functions | Similarity |
| --- | --- | --- |
| Read-only helpers: colors, original styles, picture geometry | 18 | 85% |
| Writing marks, scheduling, cleanup | 8 | 65% |
| Decisions: `classify`, `protect`, readability, photo choice | 4 | 44% |

The line between mechanism and policy therefore already exists in the code. The proposal follows it.

### What stays in the themes

- `classify()` and `protect()`, surfaces, inks, palettes and stylesheets
- Marks, restoration, batching and mutation observers
- The readability checks, `readable()` in Sketchbook and `sample()` in Moonless. They look alike but differ in 74 of 1,600 generated cases: empty code blocks waiting for text, and invisible fills on plain lines. Merging them now would change accepted Sketchbook behavior.
- Fade handling (`pale()`, `paleParts()`), which only Moonless has
- Cyberpunk's color functions. On 1,308 computed colors, Sketchbook and Moonless gave identical results. Cyberpunk differed by up to 1.2 color levels after blending, and treats an unknown color as black instead of transparent.

## Options

| | 1. Keep separate | 2. Common helpers | 3. Shared engine |
| --- | --- | --- | --- |
| Maintainability | Every fix is made two or three times. ML-004 repeated most of SK-001 | One copy of the helpers. Decisions stay readable in each theme | One engine, but each theme's rules become options and callbacks |
| Code size | No change | 151 fewer lines of code (1,692 to 1,541) in the affected files | Not measured. At least a dozen differing rules would need an option |
| Performance | No change | No measurable change: the same style reads within 1%, and streaming stays near 17 ms p95 | Unknown. Moonless's judging step already had to be moved once for speed |
| Compatibility | No change | One more script per activation. No change to settings, permissions or the manifest | Same, and Cyberpunk needs a new way to track colors |
| Complexity | None | Low: one new file and edits to five others | High: rewrites the core of two accepted themes, or three |
| Regression risk | None now, but copies drift apart | Low, and testable by exact comparison | High. All owner checks for SK-001 and ML-004 would have to be repeated |
| Theme isolation | Full | Slightly weaker: a change to the helpers affects two themes | Weak: one change can alter every theme |

**Why not option 1:** it is safe, and a reasonable choice if no further work on content protection is planned. SK-003 and CY-004 are planned, though, and both start from this code.

**Why not option 3:** the themes give different answers to the same questions. A shared engine would hide those answers in configuration without removing them.

## Design

### Interface

`content-tools.js` defines `globalThis.createContentTools(root, { control, darkCanvas })`. Each theme calls it once when it mounts and deletes the global, as with the other helper scripts. The instance belongs to that session, so nothing is shared between themes or activations.

| Group | Members |
| --- | --- |
| Colors | `parse`, `over`, `css`, `luminance`, `contrast`, `dark` |
| Elements | `hasText`, `isPicture`, `floats`, `pictures`, `unpainted` |
| Original styles | `readSite`, `remember`, `reread`, `site`, `seeThrough`, `backdrop`, `forget`, `darkScheme` |
| Pictures | `overPicture`, `boxesIn`, `brief`, `frame`, `fits`, `pictureGround`, `above` |
| Batches | `endBatch`, `changedAround` |

- `control` is the theme's own selector for controls, because the two differ.
- `darkCanvas` is the color assumed behind a dark page without a background. The themes use slightly different values today (`18, 18, 18` and `18, 18, 20`), so it stays an option.

**Rules for the module**
1. It only reads the page. It never writes an attribute, style or rule.
2. It contains no theme name, palette or `data-*` prefix.
3. `readSite()` runs only while the theme's root marker is absent, and `endBatch()` runs after every batch.
4. Something moves in only when a second theme needs it and both give identical results.

### Files

| File | Change |
| --- | --- |
| `content-tools.js` | New, 201 lines. Mostly moved from `moonless-content.js` |
| `moonless-content.js` | Keeps `sample()`, `pale()` and `paleParts()`. 268 to 89 lines |
| `moonless.js` | Creates the tools. `imageBackdrop()` uses `pictureGround()` |
| `sketchbook-content.js` | Keeps `readable()`. 96 to 49 lines |
| `sketchbook.js` | Uses the tools instead of its own copies. 981 to 841 lines |
| `themes.js` | Loads the new file for both themes |

## Migration plan

The sequence set by the owner. Moonless and Sketchbook are separate commits, so either can be reverted alone.

1. **Baseline.** The owner commits v1.3.5 and confirms it. Then add the comparison test listed below and record the output of the release commit.
2. **Extract the helpers.** Add `content-tools.js`. In the same change, list it as a shared file in `AGENTS.md`, `docs/architecture.md` and `docs/testing.md`, so that changing it requires the suites of every theme that loads it.
3. **Migrate Moonless.** It moves the least code.
4. **Validate** that Moonless behaves the same, and run the regressions.
5. **Stop.** Give the owner the results and a suggested commit message, and wait for approval.
6. **Migrate Sketchbook**, only after that approval.
7. **Validate** that Sketchbook behaves the same, and run the regressions for all three themes. Then stop for the owner's review and a short look at a light and a dark page in both themes.

**Limits set by the owner**
- Protection rules, DOM marks, scheduling, cleanup and visual effects stay separate in each theme.
- Cyberpunk is not migrated, and SK-003 and CY-004 are not fixed here.
- Behavior the owner has accepted must not change. Document any existing discrepancy in `KNOWN-ISSUES.md` instead of fixing it along the way.

**Differences between the two copies to settle in step 6**
- Sketchbook remembers which containers scroll a picture until the picture changes size. Moonless reads them every time. The prototype used Moonless's version for both. All tests gave the same result, but it could differ when a page changes a container's scrolling later. Keep Sketchbook's behavior, or ask the owner.
- The assumed dark page color differs slightly, so it stays an option (`darkCanvas`).

**Afterwards, as separate tasks**
- **SK-003:** Decide then whether Sketchbook can use Moonless's readability check. Its code-block fault has a small, known cause and does not depend on this work.
- **CY-004:** Cyberpunk needs a readability check for drawings and fade handling. Share those two when it needs them, with the ground and ink colors as inputs. Keep Cyberpunk's own color functions unless a comparison shows no visible change.

## Required tests

| Test | Purpose |
| --- | --- |
| New `tests/trace.mjs` | Records every element's marks and computed styles on the fixtures, in both schemes, all presets, after class changes, late content, site switching and cleanup. Compares two versions |
| The same with fixed batches of 17 elements | Removes timing, so any difference is real. Expected result: none |
| `conversation` and `images`, both themes | Rendered readability and picture pixels |
| `sketchbook`, `moonless`, `slash`, `mugetsu`, `themes` | Theme regressions, switching and cleanup |
| `interaction`, `visual` | Cyberpunk, because `themes.js` changes |
| Theming time and streaming on a long page | Performance against the previous version |

## Evidence

Headless Chromium 159.0.8154.6 on Windows, 2026-12-30, at most two browsers at once. "Current" is `03733bf`.

| Check | Result |
| --- | --- |
| Element states, normal batches | 3 of 37,492 differ, all in Sketchbook. Moonless: none |
| Element states, batches fixed at 17 | 0 of 10,988 differ |
| Screenshots, 16 compared pixel by pixel | Identical. Two runs of the current version differ from each other by up to 1 of 255 levels |
| All 11 suite runs on the prototype | Passed |
| Number of marks written on a long page | Identical in both themes |
| Style reads on a long image page | Sketchbook 9,479 and 9,555. Moonless 11,149 and 11,153 |
| Streaming | 16.8–17.0 ms p95 in both versions, no long tasks |

**The three differences are not caused by the prototype.** They are two cases from SK-003 whose result depends on where a batch ends. The current version gives both results as well:
- The code block kept its lighter paper in 12 of 20 runs with the current version, and in 17 of 20 with the prototype.
- The icon is wrong at normal batch size and right in 10 of 10 runs when batches are cut to 3 elements, in both versions.

**Limits.** Only local fixtures were used, with no public or signed-in pages. Wall-clock theming times varied too much on this machine to compare, so reads and script time were compared instead.

**Files:** `../cyberpunk-overlay-v1.3.4-evidence/core-004/` holds the results, the test scripts and `prototype.patch`. The patch applies to `03733bf` with `git apply`. It is a starting point for the migration, not a reviewed change.

## Decision

On 2026-12-30 the owner approved option 2, with v1.3.5 released first and a review between the two themes.
