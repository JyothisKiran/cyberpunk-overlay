# Development status

The live checkpoint for the current task only. Rules for keeping it are in [AGENTS.md](AGENTS.md#checkpoint-and-handover). Older checkpoints are in [docs/development-log.md](docs/development-log.md).

**Last updated:** 2026-12-29

## Baseline

- **Version:** 1.3.4, unchanged. The last commit is `f18742b` on `main`, the first SK-001 fix. The image fix below is uncommitted.
- **Not accepted yet:** manual acceptance is pending for every theme and both long-click effects.
- **Open defects:** CY-001, CY-002 and ML-004. SK-001 is fixed locally and awaits a new check. See [KNOWN-ISSUES.md](KNOWN-ISSUES.md).

## Current task

**SK-001: Sketchbook content rendering in ChatGPT.** The owner confirmed that text and charts are now readable, but images were still invisible with grey areas (ChatGPT dark, Graphite, image transformation off).

**Status:** Manual acceptance pending

### Completed

- Reproduced lost images on a new fixture: 25 of 51 layouts on a dark page, 19 on a light one.
- **Confirmed cause:** the images are intact. Sketchbook gave an opaque background to see-through elements lying on them. The first SK-001 fix added one more variant, a dark backdrop on transparent or unloaded layers.
- Fixed it without site-specific rules. Pictures now also stay free of paper grain and pencil strokes when Image sketch is off.
- Added a pixel-based regression test that fails on `f18742b`, and a read-only DevTools diagnostic.

### Remaining

- The owner's image check in a signed-in ChatGPT conversation. It is not known which of the confirmed layouts ChatGPT uses.

### Files modified

- **New:** `tests/images.html`, `tests/images.css`, `tests/images.js`, `tests/images.mjs`, `tests/images/` (5 pattern images), `tests/image-diagnostic.js`
- **Changed:** `sketchbook.js`, `sketchbook.css`, `tests/interaction.mjs` (serves the fixtures), `tests/theme-tools.mjs` (`frames` helper), `tests/conversation.mjs` (waits for frames)
- **Documents:** `KNOWN-ISSUES.md`, `BACKLOG.md`, `SKETCHBOOK.md`, `CHANGELOG.md`, `docs/architecture.md`, `docs/testing.md`

### Decisions

- An overlay on a picture keeps the site's own look, including its contents. Sticky bars and separately scrolling content are excluded, or their look would change while scrolling.
- The paper now sits on the root and the body is transparent, so pictures behind the content stay visible.
- Paper grain is cut out around visible pictures instead of being moved below the page. Hit tests run only at rest, because running them on every scroll frame raised p95 from 17 to 33 ms.
- Test waits count rendered frames, because the first page in a new browser can stall for half a second.

### Code locations

In `sketchbook.js`: `overPicture()` and `brief()` find overlays, `classify()` and `protect()` apply the rule, `imageBackdrop()` and `blended()` handle transparent and blended pictures, `uncover()` handles negative z-index, `arrived()` handles late pictures, and `shownArea()`, `coverAt()`, `settle()` and `keepClear()` keep grain and strokes off pictures.

### Tests and results

Headless Chromium 159.0.8154.6 on Windows, 2026-12-29. Suites ran up to three at once. Timing comparisons ran alone.

| Check | Result |
| --- | --- |
| Syntax and `git diff --check` | Passed |
| `images` on `f18742b` | Failed as expected: 25 dark and 19 light layouts lose their picture |
| `images` with the fix | Passed: all 51 layouts in both schemes, late and lazy images, carousel, all presets, Image sketch on and off, site switching, exact restoration |
| `conversation`, `sketchbook`, `themes` | Passed |
| `moonless`, `slash`, `mugetsu`, `interaction`, `visual` | Passed |
| GitHub dark and Wikipedia, first screen | Same look, with cleaner photos |
| Scrolling past 300 pictures | 16.8 ms p95 (16.9 before), 33.4 ms p99 (17.2 before) |
| Streaming into about 9,500 elements | 17.0 ms p95 (16.8 before), no long tasks while on |

**Remaining failures:** none.

**Not run:** authenticated pages, physical mouse, headed browser, other browsers.

**Evidence:** `../cyberpunk-overlay-v1.3.4-evidence/sk-001/images-before/`, `images-after/` and `images-regression/`

### Blockers

- The last acceptance criterion needs the owner's signed-in browser.

### Exact next action

1. Owner: reload the unpacked extension, refresh ChatGPT, and run the image steps under [Authenticated ChatGPT](docs/testing.md#authenticated-chatgpt-qa-001).
2. If an image is still missing: run the [image diagnostic](docs/testing.md#image-diagnostic) and paste the result into the task. Agent: rebuild that structure in `tests/images.html` before changing any code.
3. If images are correct: the owner marks SK-001 Accepted and commits. Then start ML-004 or continue acceptance.
