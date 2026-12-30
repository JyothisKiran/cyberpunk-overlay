# Development status

The live checkpoint for the current task only. Rules for keeping it are in [AGENTS.md](AGENTS.md#checkpoint-and-handover). Older checkpoints are in [docs/development-log.md](docs/development-log.md).

**Last updated:** 2026-12-30

## Baseline

- **Version:** 1.3.4 in the manifest. The last commit is `c6d7c32` on `main`. The changes under **Unreleased** in [CHANGELOG.md](CHANGELOG.md) have no version number yet.
- **Accepted:** SK-001 (2026-12-29) and ML-004 (2026-12-30), both closed.
- **Manual acceptance pending:** ML-001, ML-002, ML-003, SK-002, CY-003, CORE-001 and DOC-001. For QA-001, Cyberpunk and Moonless still need a recorded result in signed-in ChatGPT.
- **Open defects:** CY-001 and CY-002 (deferred), SK-003 and CY-004 (planned). See [KNOWN-ISSUES.md](KNOWN-ISSUES.md).

## Current task

None in progress. ML-004 was the last task. It is accepted and closed, and its checkpoint is in the [development log](docs/development-log.md).

**Uncommitted:** the complete ML-004 change, which is code, tests and documents, including the new files `moonless-content.js` and `tests/sketch.svg`. Recording the acceptance changed only documents, so no browser suites were run for it.

**Blockers:** The pending acceptance checks need the owner's browser and mouse.

## Exact next action

1. Owner: commit the ML-004 change, including both new files. `themes.js` loads `moonless-content.js`, so Moonless does not work without it.
2. Owner: finish the Moonless lists in [docs/testing.md](docs/testing.md#moonless-theme-ml-001). Steps 1 to 3 remain for ML-001, along with the detailed steps for ML-002 and ML-003. If ML-004 was checked in signed-in ChatGPT, say so with the preset, and the Moonless part of QA-001 can be recorded.
3. Agent, once assigned: get the owner's decision on CORE-004 before starting SK-003 or CY-004, and replace this section with the new checkpoint.
