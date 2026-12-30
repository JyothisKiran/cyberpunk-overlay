# Roadmap

The proposed order of work after v1.3.5. The owner sets version numbers, dates and final priorities, and nothing below is a commitment. Task details are in [BACKLOG.md](BACKLOG.md).

## Now: finish acceptance

v1.3.5 ships the accepted SK-001 and ML-004 fixes. Finish manual acceptance of the rest before adding features.

- Mugetsu, Moonless Slash and the Moonless theme: ML-003, ML-002, ML-001
- Sketchbook and Cyberpunk: SK-002, CY-003
- Settings upgrade: CORE-001
- Authenticated ChatGPT check: QA-001. Cyberpunk remains, plus a few items for Sketchbook and Moonless.

## Next: stabilization

1. **CORE-004**, approved on 2026-12-30: one shared copy of the content helpers in Sketchbook and Moonless, with no visible change. It starts once v1.3.5 is committed. See the [design](docs/content-protection.md).
2. **SK-003 and CY-004**, smaller readability problems, after CORE-004.
3. **CY-001 and CY-002** together, starting with measurement changes. Neither has a confirmed cause yet.
4. **CORE-002**, a small manifest text fix that suits any release.

## Later

- Browser compatibility and a declared minimum Chrome version: QA-002, CORE-003

## Feature ideas

None are recorded. Add an idea here only when the owner requests it, then create a backlog task before starting work.
