# Architecture

How the shared parts of DOM Overlay work. Theme-specific design is in [CYBERPUNK.md](../CYBERPUNK.md), [SKETCHBOOK.md](../SKETCHBOOK.md) and [MOONLESS.md](../MOONLESS.md).

## Overview

```text
popup.js ── messages ──► service-worker.js ── scripting API ──► page (isolated world)
   │                          │                                   themes.js, runtime.js
   │ reads                    │ only writer                       theme scripts + entry
   └────► chrome.storage.local "overlayConfig" ◄── live updates ──┘
```

- **Popup** (`popup.js`) builds its controls from the selected theme's settings model. It sends `status`, `toggle`, `select`, `preview` and `save` messages.
- **Service worker** (`service-worker.js`) runs actions one at a time per tab, injects theme files and writes settings. It accepts control messages only from the popup's URL.
- **Registry** (`themes.js`) is loaded by the popup, the worker and the page. It lists each theme's metadata, model and renderer files.
- **Runtime** (`runtime.js`) gives the active renderer a session that owns listeners, timers and animations.

## Activation and switching

1. `inspect()` reads `domOverlay.id` in the page and the `documentId`. Later steps target that document, so a navigation cannot receive a stale injection.
2. `activate()` inserts the theme's CSS with `USER` origin, then injects `renderer.scripts`, `themes.js` and `runtime.js`.
3. The worker sets `globalThis.domOverlayInitial` to the saved preferences and injects `renderer.entry`. The entry must return `true`.
4. A failure removes the CSS and reports an error.
5. Toggling off, or selecting another theme on an active tab, calls `domOverlay.disable()` and removes the CSS first. Selecting a theme on an inactive tab only saves the choice.

Activation belongs to the document, so a reload or navigation turns the overlay off. User-origin CSS works on pages with a strict Content Security Policy.

`overlay.js` can also ask the worker to inject missing dependencies through the `overlay-dependencies` message. This recovers from a partial injection. The other two entries do not use it.

## Renderer contract

An entry calls `overlayRuntime.mount(id, factory)`. The factory receives `(session, preferences)` and returns:

| Member | Purpose |
| --- | --- |
| `start()` | Attach observers, listeners and layers |
| `update(preferences)` | Apply normalized settings that have changed |
| `preview(kind)` | Play a sample. Returns `true` only if it started |
| `disable()` | Remove everything the renderer added and restore original attributes |
| `debug()` | Optional diagnostics |

`mount()` subscribes to storage changes, skips updates that change nothing, and always disposes the session, even if `disable()` throws. Each document has at most one `globalThis.domOverlay`.

### Session API

| Member | Behavior |
| --- | --- |
| `signal`, `listen(target, type, fn, capture)` | Passive listeners removed on disposal |
| `later(fn, ms)`, `animate(element, frames, options)` | Tracked timers and Web Animations |
| `clearMotion()` | Cancels active holds, timers and animations |
| `canMove()` | False when disposed, hidden, reduced motion or forced colors |
| `onAvailability(fn)` | Clears motion and calls back when any of those conditions change |
| `longPress(options)` | One tracked hold with `onCharge`, `onActivate` and `onCancel` |
| `restoreAttribute(element, name, value)` | Restores or removes an attribute |

`longPress` cancels on early release, movement beyond `tolerance` (6 px), drag, context menu, scroll, keydown, selection, window blur or a focus change. `allowTargetFocus` permits the focus change a native press causes on the pressed element or its wrapper. `duration` may be a function read at press time, and `eligible(event)` can refuse a press. Listeners are passive, so native clicks still run.

## Settings

`chrome.storage.local` holds one record:

```text
overlayConfig = {
  version: 1,
  selectedTheme: "cyberpunk" | "sketchbook" | "moonless",
  themes: { <id>: { preferences, customPreferences | null } }
}
```

- `configuration()` in the worker serializes every read, migration and write.
- `normalize()` in `themes.js` validates the record on each read. An unknown `selectedTheme` becomes Cyberpunk. Records for unregistered themes are kept, so a downgrade cannot erase them.
- Without a version 1 record, the pre-1.3.0 `preferences` and `customPreferences` keys are imported into `themes.cyberpunk`. The old keys stay as a backup.
- The worker refuses to touch a record with a newer `version`.
- Saves replace only the named theme's record. Slider writes are debounced by 90 ms in the popup.
- Named presets are stored by profile name and rebuilt from code. Only **Custom** stores individual values, which are clamped and filled with defaults for missing fields.

### Settings model

Each `*-settings.js` file exports `defaultProfile`, `profiles`, `effects`, `interactions`, `options`, `previews`, `preset(name)` and `normalize(value)`. `choices` is optional and creates select menus. Cyberpunk also exports `interval()` for ambient timing.

The popup handles two names specially: `interactions.slash` and `interactions.mugetsu` appear under **Signature slash**, and Mugetsu has its own switch and shake checkbox.

## Rendering engines

| | Cyberpunk | Sketchbook | Moonless |
| --- | --- | --- | --- |
| Theming | Computed contrast roles | Paper and ink roles | Black, ash and white roles |
| Excluded content | Media, gradients and syntax blocks keep original paint | Keeps original colors where paper would make it unreadable | Keeps original colors on a contrasting backdrop |
| Page pixels moved | SVG displacement field | Never | SVG offsets during a slash only |
| Decorative layers | HUD, scanlines, interaction canvas | Paper and outline canvases | Brush canvas, two smoke layers |
| Pointer effects | Trail and ripples | Pencil trail and marks | Ink trail and dispersion |

All three walk the DOM in batches, collect values before writing attributes, and use a `MutationObserver` for later changes.

### Rendering budgets

These are the limits in the current code. Change them deliberately and record the reason.

| Limit | Value | Location |
| --- | --- | --- |
| Cyberpunk DOM batch | 9 ms first pass, 4 ms live, 800 elements | `overlay.js` `processBatch` |
| Cyberpunk glitch burst | 4 regions, 640,000 CSS px² | `display.js` `candidates` |
| Cyberpunk ripple field | 6 regions, 540,000 CSS px², about 36 cells each | `display.js` `candidates`, `makeRegion` |
| Cyberpunk waves and trail | 16 waves, 96 pointer samples | `interaction.js` |
| Cyberpunk interaction canvas | 3.0 M backing pixels | `interaction.js` |
| Sketchbook DOM batch | 5 ms, 300 elements | `sketchbook.js` `process` |
| Sketchbook content check | 120 elements per island | `sketchbook-content.js` `readable` |
| Sketchbook picture check | 6 ancestors, 24 pictures each, overlays up to 120 elements and 400 characters | `sketchbook.js` `overPicture`, `brief` |
| Sketchbook picture cut-outs | 200 pictures, hit tests only at rest | `sketchbook.js` `shownArea`, `settle` |
| Sketchbook outlines | 36 surfaces, 12 links | `sketchbook.js` `draw` |
| Sketchbook pointer | 80 samples, 10 marks | `sketchbook-input.js` |
| Sketchbook canvases | 2.4 M backing pixels each | `sketchbook-graphics.js` `size` |
| Moonless DOM batch | 5 ms, 320 elements | `moonless.js` `process` |
| Moonless content check | 120 elements per drawing or code block, 6 ancestors and 24 pictures per overlay | `moonless-content.js` `sample`, `overPicture` |
| Moonless outlines | 140 checked, 32 surfaces, 22 controls, 10 links | `moonless.js` `draw` |
| Moonless pointer | 72 samples, 12 dispersions | `moonless-input.js` |
| Moonless canvases | 2.1 M backing pixels each | `moonless-graphics.js` `resize` |
| Slash and Mugetsu regions | 12 regions, the smaller of 1.7 M CSS px² or 1.3 viewports | `moonless-fracture.js` `regions` |

Interaction canvases scale by at most 1.5 device pixels per CSS pixel. Trail, click and slash loops stop when nothing is active.

## Adding a theme

1. Create a settings model, stylesheet, entry and any helper scripts. Choose an unused `data-*` prefix.
2. Register the theme in `themes.js`. It becomes selectable once it has both `model` and `renderer`.
3. Load the settings file in `service-worker.js`, `popup.html` and the theme's `renderer.scripts`.
4. Add popup thumbnail styles for the `preview` class in `popup.css`.
5. Add a test suite, run the regressions for all themes, and document the theme.
