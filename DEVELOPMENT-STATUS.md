# Development status

The live checkpoint for the current task only. Rules for keeping it are in [AGENTS.md](AGENTS.md#checkpoint-and-handover). Older checkpoints are in [docs/development-log.md](docs/development-log.md).

**Last updated:** 2026-12-30

## Baseline

- **Version:** 1.3.4 in the manifest. The last commit is `72abe71` on `main`, which completes ML-004. The changes under **Unreleased** in [CHANGELOG.md](CHANGELOG.md) have no version number yet.
- **Accepted:** SK-001 (2026-12-29) and ML-004 (2026-12-30), both closed.
- **Manual acceptance pending:** ML-001, ML-002, ML-003, SK-002, CY-003, CORE-001 and DOC-001.
- **Validation pending:** QA-001. Moonless passed in signed-in ChatGPT except for the composer. Cyberpunk, and streaming and the composer in Sketchbook, are not confirmed.
- **Open defects:** CY-001 and CY-002 (deferred), SK-003 and CY-004 (planned). See [KNOWN-ISSUES.md](KNOWN-ISSUES.md).

## Current task

None in progress. ML-004 was the last task. It is accepted and closed, and its checkpoint is in the [development log](docs/development-log.md).

**Uncommitted:** documentation changes that record the Moonless results for QA-001. No application or test code changed, and no browser suites were run for them.

**Blockers:** The pending acceptance checks need the owner's browser and mouse.

## Exact next action

1. Owner: commit the documentation changes.
2. Owner: finish the Moonless lists in [docs/testing.md](docs/testing.md#moonless-theme-ml-001). Steps 1 to 3 remain for ML-001, along with the detailed steps for ML-002 and ML-003.
3. Owner: finish QA-001 with the steps under [Authenticated ChatGPT](docs/testing.md#authenticated-chatgpt-qa-001). Check the composer with Moonless, streaming and the composer with Sketchbook, and everything with Cyberpunk. On light pages, Cyberpunk is expected to show the CY-004 defects.
4. Agent, once assigned: get the owner's decision on CORE-004 before starting SK-003 or CY-004, and replace this section with the new checkpoint.
