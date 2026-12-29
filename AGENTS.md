# DOM Overlay: agent instructions

Canonical instructions for every coding agent (Claude Code, Codex and others). `CLAUDE.md` only imports this file. Change rules here, and never keep a tool-specific copy.

## Start of every session

1. Read this file, then [DEVELOPMENT-STATUS.md](DEVELOPMENT-STATUS.md).
2. Run `git status --short`, `git diff --stat` and `git log -5 --oneline`. Uncommitted changes belong to the owner or the previous agent. Read them and keep them.
3. Open only the documents your task needs, using the table below.
4. Check the checkpoint against the code. If they disagree, trust the code and correct the checkpoint.
5. Continue from **Exact next action**. Do not repeat an investigation whose result is already recorded.

| Need | Read |
| --- | --- |
| Task list, IDs, acceptance criteria | [BACKLOG.md](BACKLOG.md) |
| Defects, evidence, suspected causes, limitations | [KNOWN-ISSUES.md](KNOWN-ISSUES.md) |
| Runtime, lifecycle, settings, rendering budgets | [docs/architecture.md](docs/architecture.md) |
| Running tests, manual acceptance | [docs/testing.md](docs/testing.md) |
| One theme's design and code map | [CYBERPUNK.md](CYBERPUNK.md), [SKETCHBOOK.md](SKETCHBOOK.md), [MOONLESS.md](MOONLESS.md) |
| Release plans, release history | [ROADMAP.md](ROADMAP.md), [CHANGELOG.md](CHANGELOG.md) |
| Prompts for common sessions | [docs/templates.md](docs/templates.md) |
| Old checkpoints (search it, do not read it whole) | [docs/development-log.md](docs/development-log.md) |

Do not load generated evidence (`../cyberpunk-overlay-v*-evidence`), screenshots, recordings, traces or `assets/**/*.png` unless the task needs a specific file.

## Project

A Manifest V3 Chrome extension that applies a reversible visual theme to the current tab. The three themes are Cyberpunk, Sketchbook and Moonless, which includes Moonless Slash and Mugetsu Cinematic Mode.

- Vanilla JavaScript and CSS. No build step, package manager, dependencies or framework. Keep it that way unless the owner approves a change.
- Permissions are `activeTab`, `scripting` and `storage`. Adding a permission, host access or web-accessible resource needs the owner's approval.
- Source files sit flat in the repository root, which is also the unpacked extension. Do not move them for tidiness.

| Files | Role |
| --- | --- |
| `manifest.json`, `service-worker.js` | Extension entry, activation, injection, the only settings writer |
| `themes.js`, `runtime.js` | Theme registry and settings normalization, shared session lifecycle |
| `popup.html`, `popup.css`, `popup.js` | Control panel, generated from each theme's settings model |
| `settings.js`, `overlay.js`, `overlay.css`, `display.js`, `interaction.js` | Cyberpunk |
| `sketchbook*.js`, `sketchbook.css` | Sketchbook |
| `moonless*.js`, `moonless.css`, `mugetsu.js`, `assets/moonless/` | Moonless |
| `tests/` | Browser test scripts and local fixtures |

## Rules for changes

**Theme isolation**
- A theme change must not alter another theme's visuals, settings or performance.
- Each theme owns its attribute prefix (`data-cp-*`, `data-sb-*`, `data-ml-*`), stylesheet, settings model, layers and storage record.
- Themes mount only through `overlayRuntime.mount`. Use the session's `listen`, `later`, `animate` and `longPress` so disposal is automatic. The renderer's `disable()` must clean up everything else: observers, animation frames, layers and changed attributes.
- `themes.js`, `runtime.js`, `service-worker.js` and `popup.*` are shared. Changing one means running the regression suites for all three themes.

**Rendering and performance**
- Never change page layout, block native events or replace the pointer.
- Move real page pixels only with local SVG `SourceGraphic` filters. Never use screen or tab capture.
- Keep work bounded: capped pools, regions and canvas sizes, batched reads before writes, and animation frames only while something is moving. Current limits are in [docs/architecture.md](docs/architecture.md#rendering-budgets).
- Targets are 20 ms p95 frame interval and 33.3 ms p95 genuine ripple response. CY-002 records where the second is missed. Report measured numbers with their conditions, including regressions.

**Accessibility**
- Reduced motion, forced colors, hidden tabs and text selection must stop or suppress motion.
- Themed text targets 4.5:1 contrast, and qualifying large text 3:1. Keep focus indicators, keyboard access and popup labels.
- Links, controls, editors and media keep their normal behavior.

**Privacy**
- No network requests, analytics, remote code or remote fonts. The only `fetch` reads a packaged image.
- Never store, log or transmit page content. Test captures use local fixtures or public pages and stay outside the repository. Never capture authenticated pages.

**Settings and migration**
- All preferences live in `chrome.storage.local` under `overlayConfig` (`version: 1`). Only the service worker writes it.
- New fields need a default, bounds and a type check in the model's `normalize()`, so older Custom profiles keep their values and gain the default.
- A change that `normalize()` cannot absorb needs a version bump, an explicit migration and a test. Preserve unknown theme records and the legacy keys.

**Easy to miss**
- The version appears in both `manifest.json` and `popup.html`.
- A theme's settings file is loaded in three places: `service-worker.js`, `popup.html` and its `renderer.scripts` entry in `themes.js`.

## Validate

Run syntax checks after every code change (PowerShell):

```powershell
git ls-files -co --exclude-standard "*.js" "*.mjs" | ForEach-Object { node --check $_ }
git diff --check
```

Then run the suites that cover your change, as listed in [docs/testing.md](docs/testing.md#choose-suites). Documentation-only changes need no browser run. Say plainly which checks ran, failed or were skipped. Automated runs never count as manual acceptance.

## Checkpoint and handover

`DEVELOPMENT-STATUS.md` describes only the current task. The next agent must be able to resume from the repository, working tree and checkpoint, without any chat history.

- Update it after each major milestone, not only at the end.
- Before stopping, fill in every field in its layout: task ID and objective, completed, remaining, files modified, decisions, code locations, tests and results, failures, evidence, blockers, exact next action.
- **Near a context or usage limit, save the checkpoint before doing anything else.**
- When a task is finished, condense its checkpoint into `docs/development-log.md` and reset the status file for the next task.

Record results as short summaries with a path to the evidence. Do not paste raw output.

| When this changes | Update |
| --- | --- |
| Task state | `BACKLOG.md` |
| A defect is found, explained or fixed | `KNOWN-ISSUES.md` |
| Lifecycle, settings, budgets | `docs/architecture.md` |
| Theme behavior or controls | That theme's document, and `README.md` if usage changes |
| Test scripts or acceptance steps | `docs/testing.md` |
| Release contents or plans | `CHANGELOG.md`, `ROADMAP.md` |

Keep each fact in one document and link to it elsewhere. Only the owner can mark a task **Accepted**. Label unproven causes as suspected.

## Git

- Never commit, push, merge, tag, stash, or switch branches. The owner does all of these.
- Never reset, restore, clean or otherwise discard changes without explicit authorization.
- Inspect existing changes before editing a file, and keep edits limited to the task.
- One agent works in this tree at a time. If files change unexpectedly while you work, stop and tell the owner.
- After implementation and validation, suggest an accurate commit message such as `fix(sketchbook): keep code blocks readable on dark pages`.
