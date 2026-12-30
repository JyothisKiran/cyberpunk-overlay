# Changelog

Release history of DOM Overlay. Dates are commit dates. Detailed checkpoints from v1.2.2 onward are in [docs/development-log.md](docs/development-log.md).

## 1.3.5 — 2026-12-30

Maintenance release with readability fixes for Sketchbook and Moonless. It adds no features, settings or permissions, and saved settings carry over unchanged.

- Fixed code, charts, embeds, transparent images and fading or gradient text that became unreadable in Sketchbook, mainly on dark pages (SK-001).
- Fixed images that disappeared behind grey or beige areas in Sketchbook. With Image sketch off, pictures no longer get paper grain or pencil strokes (SK-001).
- Fixed text, code, charts and images that became hidden or unreadable in Moonless, including white fading bars and white text on light code blocks (ML-004).
- Added readability and image tests for chat-style pages, and a DevTools diagnostic for missing images.
- Added shared agent instructions, a backlog, known issues, a roadmap and organized technical documentation.

## 1.3.4 — 2026-12-29

- Added opt-in Mugetsu Cinematic Mode to Moonless, with its own controls and preview. It is off in every preset.
- Added original brush lettering for the title, with a system font fallback.

## 1.3.3 — 2026-12-29

- Added Moonless Slash, a long-click effect that splits eligible page regions and restores them.
- Extended the shared long-press handling with an eligibility check and adjustable duration.

## 1.3.2 — 2026-12-29

- Added the Moonless theme with Silent, Abyss, Awakened and Custom presets, image treatments, ink trail and click effects.
- Recorded SK-001, CY-001 and CY-002 as deferred issues.

## 1.3.1 — 2026-12-28

- Added the Sketchbook theme with Clean, Graphite, Rough and Custom presets, paper texture, pencil outlines and pencil interactions.

## 1.3.0 — 2026-12-28

- Renamed the extension to DOM Overlay and added a theme registry, shared runtime and theme-first popup.
- Moved settings into a versioned record with separate preferences per theme. Older settings are imported automatically.

## 1.2.2 — 2026-12-28

- Up to 16 ripples can now overlap and combine without cancelling earlier waves.
- Added rendering diagnostics and browser test scripts.

## 1.2.0 — 2026-12-24

- Added the Cyberpunk cursor trail and click ripple that bends page content.

## 1.1.0 — 2026-12-24

- Added the popup control panel, effect presets and saved Custom settings, which use the `storage` permission.
- Added the SVG display engine that distorts rendered photos, cards and headings.

## 1.0.2 — 2026-12-23

- Added stronger color separation, content glitches and CRT interference.

## 1.0.1 — 2026-12-23

- Improved contrast with a layered palette. Added a startup sequence and handling for dynamic content.

## 1.0.0 — 2026-12-23

- First version: a toggleable neon theme for the current tab.

Versions 1.0.3 and 1.2.1 have test evidence but no commit of their own.
