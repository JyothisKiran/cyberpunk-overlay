# Session templates

Prompts for any coding agent. Replace the `<…>` parts. Agents already follow [AGENTS.md](../AGENTS.md), so the prompts do not repeat its rules.

## Start a new task

```text
Read AGENTS.md and DEVELOPMENT-STATUS.md, then start task <ID> from BACKLOG.md.

Goal: <one sentence>
In scope: <files or behavior>
Out of scope: <what must not change>
Done when: <acceptance criteria, or "as listed in BACKLOG.md">

Before editing, tell me your plan and any existing uncommitted changes.
Set the task to In progress and reset DEVELOPMENT-STATUS.md for it.
```

## Resume interrupted work

```text
Read AGENTS.md and DEVELOPMENT-STATUS.md. Another agent may have stopped partway through.

Check git status and the full diff against the checkpoint. Tell me in a few lines
what is finished, what is partial and whether the checkpoint matches the code.
Then continue from "Exact next action". Keep all existing changes.
```

## Independent code review

```text
Read AGENTS.md, then review <the uncommitted changes | commit range> for task <ID>.
Do not edit any files.

Check: correctness, theme isolation, cleanup in disable(), bounded rendering work,
reduced motion and contrast, settings compatibility, privacy, and missing tests.
List findings by severity with file and line, the failing scenario and a suggested fix.
Separate confirmed problems from suspicions. Say which checks you ran.
```

## Browser validation

```text
Read AGENTS.md and docs/testing.md. Validate <change or task ID>. Do not change source files.

Run the suites listed for the changed files, using local fixtures only.
Save output to ../cyberpunk-overlay-v<version>-evidence/<topic>/.
Report each suite as passed, failed or skipped, with key numbers and conditions.
Record the results in DEVELOPMENT-STATUS.md, and new defects in KNOWN-ISSUES.md.
```

## Release acceptance summary

```text
Read AGENTS.md, BACKLOG.md and KNOWN-ISSUES.md. Prepare the acceptance summary for v<version>.
Do not mark anything Accepted, commit or tag.
```

Use this layout for the summary:

```markdown
# v<version> acceptance summary

**Recommendation:** <ready | ready with known issues | not ready>, because <reason>

## Changes
- <user-visible change> (<task ID>)

## Automated validation
| Suite | Result | Notes |
| --- | --- | --- |

## Manual acceptance
| Section | Result | Browser, page and preset | Confirmed by owner |
| --- | --- | --- | --- |

## Known issues in this release
- <ID>: <impact>

## Before release
- [ ] Version matches in `manifest.json` and `popup.html`
- [ ] `CHANGELOG.md`, `ROADMAP.md` and `README.md` are current
- [ ] Owner has accepted the listed tasks

**Suggested commit message:** `<type>(<scope>): <summary>`
```
