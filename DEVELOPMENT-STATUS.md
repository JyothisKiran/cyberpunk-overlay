# Development status

The live checkpoint for the current task only. Rules for keeping it are in [AGENTS.md](AGENTS.md#checkpoint-and-handover). Older checkpoints are in [docs/development-log.md](docs/development-log.md).

**Last updated:** 2026-12-29

## Baseline

- **Version:** 1.3.4. The last commit is `9b39452` on `main`. The SK-001 fix is uncommitted, and the version number has not changed.
- **Not accepted yet:** manual acceptance is pending for every theme and both long-click effects.
- **Open defects:** CY-001, CY-002 and ML-004. SK-001 is fixed locally and awaits confirmation. See [KNOWN-ISSUES.md](KNOWN-ISSUES.md).

## Current task

**SK-001: Sketchbook content rendering in ChatGPT.** Make code, charts, embeds and images readable without ChatGPT-specific rules or a change to Sketchbook's look.

**Status:** Manual acceptance pending

### Completed

- Reproduced the fault on a new dark conversation fixture and confirmed the cause by restoring only the missing color.
- Fixed it in Sketchbook, with a regression test that fails on the previous version.
- Ran all local regression suites.

### Remaining

- The owner's check in a signed-in ChatGPT conversation.

### Files modified

- **New:** `sketchbook-content.js`, `tests/conversation.html`, `tests/conversation.css`, `tests/conversation.js`, `tests/conversation.mjs`, `tests/embed.html`, `tests/drawing.svg`
- **Changed:** `sketchbook.js`, `sketchbook.css`, `themes.js` (loads the new file), `tests/interaction.mjs` (serves the new fixtures and allows local frames)
- **Documents:** `README.md`, `SKETCHBOOK.md`, `KNOWN-ISSUES.md`, `BACKLOG.md`, `ROADMAP.md`, `CHANGELOG.md`, `docs/architecture.md`, `docs/testing.md`, `docs/development-log.md`

### Decisions

- Original colors return only where paper makes content unreadable. Everything already readable keeps the paper look.
- Image pixels are never read, so images that may be transparent keep a dark backdrop on dark sites.
- The check lives in its own Sketchbook file, so no other theme is affected.

### Code locations

- `sketchbook.js`: `protect()` applies the rules, `process()` finds islands through ancestors, `readSite()` and `siteChanged()` track the site's own colors, `frame()` handles stacked layers.
- `sketchbook-content.js`: `readable()` holds the contrast thresholds.

### Tests and results

Headless Chromium 159.0.8154.6 on Windows, 2026-12-29. Up to three suites ran at once, except the streaming comparison.

| Check | Result |
| --- | --- |
| Syntax and `git diff --check` | Passed |
| `conversation`, previous version | Failed as expected: 19 dark and 4 light text elements below 4.5:1 |
| `conversation`, with the fix | Passed in both schemes and all presets, including streaming, late content, scheme switching, layout and cleanup |
| `themes`, `sketchbook`, `moonless`, `slash`, `mugetsu`, `interaction`, `visual` | Passed on local fixtures |
| GitHub in dark mode, before and after | No visible difference in the first screen |
| Streaming into a page of about 9,500 elements | 16.9–17.0 ms p95 before and after, no long tasks |

**Remaining failures:** none. `interaction` again showed a 316.6 ms gap with ambient on (CY-001).

**Not run:** authenticated pages, physical mouse, headed browser, other browsers.

**Evidence:** `../cyberpunk-overlay-v1.3.4-evidence/sk-001/`

### Blockers

- The last acceptance criterion needs the owner's signed-in browser.

### Exact next action

1. Owner: reload the unpacked extension and run the Sketchbook steps under [Authenticated ChatGPT](docs/testing.md#authenticated-chatgpt-qa-001). Report the preset and color scheme for anything unreadable.
2. Owner: commit the change, and choose a version number if it will be released.
3. Agent, once assigned: if ChatGPT still shows a problem, add that structure to `tests/conversation.html` first. Otherwise start ML-004.
