# Development status

The live checkpoint for the current task only. Rules for keeping it are in [AGENTS.md](AGENTS.md#checkpoint-and-handover). Older checkpoints are in [docs/development-log.md](docs/development-log.md).

**Last updated:** 2026-12-29

## Baseline

- **Version:** 1.3.4 in the manifest. The last commit is `211b048` on `main`, which completes SK-001. The changes under **Unreleased** in [CHANGELOG.md](CHANGELOG.md) have no version number yet.
- **Accepted:** SK-001 only, by the owner on 2026-12-29.
- **Manual acceptance pending:** ML-001, ML-002, ML-003, SK-002, CY-003, CORE-001 and DOC-001. For QA-001, Cyberpunk and Moonless still need a check in signed-in ChatGPT.
- **Open defects:** CY-001 and CY-002 (deferred) and ML-004 (planned). See [KNOWN-ISSUES.md](KNOWN-ISSUES.md).

## Current task

None in progress. SK-001 was the last task. It is accepted and closed, and its checkpoint is in the [development log](docs/development-log.md).

**Uncommitted:** documentation changes that record the SK-001 acceptance. No application or test code changed. No browser suites were run for them.

**Blockers:** The pending acceptance checks need the owner's browser and mouse.

## Exact next action

1. Owner: commit the documentation changes.
2. Owner: run the ML-003 steps in [docs/testing.md](docs/testing.md#mugetsu-cinematic-mode-ml-003), then ML-002 and ML-001.
3. Agent, once assigned: start ML-004. Run `tests/conversation.mjs` with `THEME=moonless` to reproduce it before changing `moonless.js`, and replace this section with the new checkpoint.
