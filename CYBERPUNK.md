# Cyberpunk

Neon contrast, CRT scanlines, glitches and ripples that bend page content. Open defects: [CY-001 and CY-002](KNOWN-ISSUES.md#open-defects). Shared lifecycle and limits: [docs/architecture.md](docs/architecture.md).

## Presets

| Preset | Behavior |
| --- | --- |
| Minimal | Reduced theme effects. No ambient effects, startup animation, trail or ripple |
| Balanced | Moderate effects and interactions |
| Overdrive (default) | Everything at full strength |
| Custom | Last edited values |

## Controls

- **Effects:** chromatic aberration, fractured displacement, CRT scanlines, signal distortion, pixel corruption, neon glow and scanner beam, each 0–100%.
- **Timing & display:** ambient frequency (about every 30–55 seconds at the slow end and 8–15 at the fast end), glitch duration 180–420 ms, startup animation, floating HUD and ambient animations.
- **Cursor trail:** intensity, length 100–500 ms and color speed.
- **DOM ripple:** displacement up to 18 px, duration 600–1,000 ms, wavefront width 36–84 px and color fringe up to 3 px.

## Code map

| File | Responsibility |
| --- | --- |
| `settings.js` | Presets, bounds, `normalize()` and ambient intervals |
| `overlay.js` | Entry, contrast roles, DOM batches, effect scheduling, HUD and canvas fallback |
| `display.js` | SVG glitch filters, region selection and the ripple displacement field |
| `interaction.js` | Trail, wave pool, shared animation loop and diagnostics |
| `overlay.css` | Palette, roles, HUD, scanlines and forced-colors handling |

## How it works

**Theming.** `overlay.js` computes contrast for each element and assigns surface and ink roles through `data-cp-*` attributes. Media, gradients and syntax-highlighted blocks keep their original paint where possible.

**Glitches.** `display.js` selects up to four visible regions and applies a temporary SVG filter. A procedural displacement map shifts horizontal bands, and color matrices separate the red, green and blue channels. If no region qualifies or SVG setup fails, `overlay.js` draws text slices on a canvas instead.

**Ripples.** Each click adds a wave with its own origin, radius and lifetime, up to 16 at once. The renderer adds the wave vectors in fixed SVG cells for up to six regions and limits their length, so overlapping waves combine. A separate canvas draws the decorative ring.

**Under load.** After sustained slow frames, the displacement field updates less often. The trail and new clicks still draw every frame, and older waves are never dropped to save time. Scrolling or resizing ends the current sequence.

**Suppression.** Ambient effects wait for a break in pointer movement and ripples. Typing, scrolling, dragging, text selection, hidden tabs, forced colors and reduced motion interrupt or prevent effects.

## Diagnostics

Turn on Cyberpunk, open DevTools and select the DOM Overlay context in the Console.

| Command | Result |
| --- | --- |
| `cyberpunkOverlay.preview("combined", 103)` | Replays a glitch. The seed fixes the region and band choice for the same page and viewport |
| `cyberpunkOverlay.preview("ripple")` | Starts a ripple at the center |
| `cyberpunkOverlay.debug(true)` | Starts recording diagnostics |
| `cyberpunkOverlay.debug()` | Returns a snapshot |
| `cyberpunkOverlay.debug(false)` | Stops recording |

Glitch types are `drift`, `tear`, `wave`, `corruption`, `combined` and `canvas` (the fallback renderer). A preview returns `false` when it is suppressed.

In a snapshot, `responses` and `peak` count waves that moved page content, while `decorative` counts rings. `displacementMs` is the CY-002 latency and keeps the last 128 values.
