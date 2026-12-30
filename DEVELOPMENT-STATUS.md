# Development status

The live checkpoint for the current task only. Rules for keeping it are in [AGENTS.md](AGENTS.md#checkpoint-and-handover). Older checkpoints are in [docs/development-log.md](docs/development-log.md).

**Last updated:** 2026-12-30

## Baseline

- **Version:** 1.3.5 in the manifest and popup, prepared but not committed. The last commit is `03733bf` on `main`, and the last released version is 1.3.4 (`3520d03`).
- **Accepted:** SK-001 (2026-12-29) and ML-004 (2026-12-30), both closed and included in v1.3.5.
- **Manual acceptance pending:** ML-001, ML-002, ML-003, SK-002, CY-003, CORE-001 and DOC-001.
- **Validation pending:** QA-001. Moonless passed in signed-in ChatGPT except for the composer. Cyberpunk, and streaming and the composer in Sketchbook, are not confirmed.
- **Open defects:** CY-001 and CY-002 (deferred), SK-003 and CY-004 (planned). See [KNOWN-ISSUES.md](KNOWN-ISSUES.md).

## Current task

**v1.3.5 maintenance release**, followed by **CORE-004: Shared content protection** (option 2, approved by the owner on 2026-12-30).

**Status:** v1.3.5 is ready for the owner to review and commit. CORE-004 has not started and must not start until the owner confirms that commit.

### Completed

- Set the version to 1.3.5 in `manifest.json` and `popup.html`, the only application files changed. The fixes themselves are already committed (`f18742b`, `211b048`, `72abe71`).
- Updated the changelog, roadmap, README, backlog and known issues.
- Recorded the CORE-004 decision, limits and sequence in [docs/content-protection.md](docs/content-protection.md).
- Ran the release suites and the upgrade check from v1.3.4.

### Remaining

- Owner: review and commit v1.3.5.
- Then CORE-004, Moonless first.

### Files modified

- **Application:** `manifest.json`, `popup.html` (version only)
- **Documents:** `README.md`, `CHANGELOG.md`, `ROADMAP.md`, `BACKLOG.md`, `KNOWN-ISSUES.md`, `DEVELOPMENT-STATUS.md`, `docs/testing.md`, `docs/development-log.md`, `docs/content-protection.md` (new)
- No theme, runtime, worker or test code changed.

### Tests and results

Headless Chromium 159.0.8154.6 on Windows, 2026-12-30, on the release files with local fixtures.

| Check | Result |
| --- | --- |
| Syntax, matching version numbers, all loaded files present | Passed |
| `conversation` and `images` in Sketchbook and Moonless | Passed. 0 of 51 image layouts changed, on light and dark pages |
| `themes`, `sketchbook`, `moonless`, `slash`, `mugetsu`, `interaction`, `visual` | Passed |
| Upgrade from v1.3.4 with Custom settings in every theme | Settings identical. All themes turn on and off cleanly after **Reload** |

**Timing:** 16.8–17.0 ms p95 frame interval with a theme on. Single frames of 133 ms (Sketchbook, Moonless) and 267 ms (Cyberpunk) occurred with a theme on, and up to 217 ms with it off. No long tasks were recorded (see CY-001).

### Failures

- `mugetsu` failed twice while other browsers were running and passed alone. The suspected cause is the test's polling, not the theme. See [docs/testing.md](docs/testing.md#things-to-know).
- After replacing the files and only restarting the browser, Moonless could not turn on, because Chrome kept running the old service worker. **Reload** fixes it, and `README.md` now says so.

**Not run:** public pages, authenticated pages, physical mouse, headed browser, other browsers.

**Evidence:** `../cyberpunk-overlay-v1.3.5-evidence/release/`

### Decisions

- v1.3.5 also contains the CORE-004 documents, because they were not committed separately.
- The changelog date is 2026-12-30. Dates there are commit dates, so change it if the commit is made on another day.

### Blockers

- The owner's confirmation that v1.3.5 is committed.

## Exact next action

1. Owner: review the changes, commit v1.3.5 and confirm it. Tagging and publishing are the owner's choice.
2. Agent, only after that confirmation: start CORE-004 with step 1 of the [migration plan](docs/content-protection.md#migration-plan), then extract the helpers and migrate Moonless. `../cyberpunk-overlay-v1.3.4-evidence/core-004/prototype.patch` is a starting point, but review it as new code.
3. Agent: stop after Moonless passes, with results and a suggested commit message. Sketchbook needs separate approval.
4. Independent of this: the pending acceptance checks in [docs/testing.md](docs/testing.md#manual-acceptance).
