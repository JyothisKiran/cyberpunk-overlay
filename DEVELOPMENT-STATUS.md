# Development status

The live checkpoint for the current task only. Rules for keeping it are in [AGENTS.md](AGENTS.md#checkpoint-and-handover). Older checkpoints are in [docs/development-log.md](docs/development-log.md).

**Last updated:** 2026-12-29

## Baseline

- **Version:** 1.3.4 at commit `3520d03` on `main`. Cyberpunk, Sketchbook and Moonless are implemented, including Moonless Slash and opt-in Mugetsu Cinematic Mode.
- **Not accepted yet:** manual acceptance is pending for every theme and for both long-click effects. No theme has been validated in an authenticated ChatGPT conversation.
- **Open defects:** CY-001, CY-002 and SK-001, all deferred with no confirmed cause. See [KNOWN-ISSUES.md](KNOWN-ISSUES.md).

## Current task

**DOC-001: Cross-agent repository preparation.** Prepare the repository so Claude Code and Codex can each continue the other's work from files alone. Documentation only.

**Status:** Manual acceptance pending (owner review)

### Completed

- Audited the source, tests, git history and evidence.
- Added shared instructions, the backlog, known issues, roadmap, changelog, architecture, testing, templates and theme documents.
- Moved the old checkpoints word for word into `docs/development-log.md`, and moved technical detail out of the README into the topic documents.
- Corrected the documented Mugetsu void width for Awakened: 48 px, not 66 px.

### Remaining

- Owner review of the documents.

### Files modified

- **New:** `AGENTS.md`, `CLAUDE.md`, `BACKLOG.md`, `KNOWN-ISSUES.md`, `ROADMAP.md`, `CHANGELOG.md`, `CYBERPUNK.md`, `SKETCHBOOK.md`, `docs/architecture.md`, `docs/testing.md`, `docs/templates.md`, `docs/development-log.md`
- **Rewritten:** `README.md`, `MOONLESS.md`, `DEVELOPMENT-STATUS.md`
- **Application and test code:** none

All changes are uncommitted.

### Decisions

- `AGENTS.md` is the only instruction file. `CLAUDE.md` just imports it.
- Theme documents stay in the root beside the existing `MOONLESS.md`. Other technical documents are in `docs/`.
- Manual acceptance steps are only in `docs/testing.md`. Defect evidence is only in `KNOWN-ISSUES.md`.

### Code locations

None in progress. Starting points for SK-001 are `classify()` and `process()` in `sketchbook.js`, and `preserve()` in `moonless.js` for comparison.

### Tests and results

Headless Chromium 159.0.8154.6 on Windows, local fixtures only, 2026-12-29. Up to three suites ran at once in separate browsers, so do not use these timings as a baseline.

| Suite | Result |
| --- | --- |
| Syntax and `git diff --check` | Passed |
| `themes` | Passed |
| `interaction` (`SITE=fixture`) | Passed, 30/30 responses in both runs. Largest gap 416.6 ms with ambient on, 17.1 ms off |
| `visual` | Passed |
| `sketchbook` (`fixture,stream`) | Passed |
| `moonless` (`fixture,stream`) | Passed |
| `slash` (`fracture`, `stream`) | Passed |
| `mugetsu` (`fracture`, full run) | Passed |

**Remaining failures:** none in the suites. The 416.6 ms gap matches CY-001.

**Not run:** public websites, authenticated pages, headed or physical mouse tests, and the zoom and memory options.

**Evidence:** `../cyberpunk-overlay-v1.3.4-evidence/handover/`

### Blockers

- Manual acceptance and QA-001 need the owner's browser and mouse.

### Exact next action

1. Owner: review these documents, then commit them.
2. Owner: run the ML-003 steps in [docs/testing.md](docs/testing.md#mugetsu-cinematic-mode-ml-003), then ML-002 and ML-001.
3. Agent, once assigned: start SK-001 by adding a local dark fixture with transparent code blocks, an inline SVG chart and images. Run Sketchbook on it and measure text contrast **before** changing `sketchbook.js`.
