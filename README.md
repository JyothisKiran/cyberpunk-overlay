# Cyberpunk DOM Overlay

Cyberpunk DOM Overlay applies a reversible cyberpunk theme to the current webpage. Version 1.1.0 adds a control panel for the Digital Display Engine, which fractures rendered pixels in eligible photos, cards, headings, and navigation surfaces. It runs as a Manifest V3 Chrome extension with vanilla JavaScript and CSS. It needs no build step and requests `activeTab`, `scripting`, and `storage` for local preferences.

## Install or update

1. Keep the project files together and open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and select the folder containing `manifest.json`. For an existing unpacked installation, click **Reload** on the extension card and refresh any test tabs.
4. Pin **Cyberpunk DOM Overlay** in the Extensions menu for quick access.

## Use and test

1. Open the toolbar popup and switch on **Overlay on current tab**. The popup and toolbar badge reflect the current tab. Open a second tab to try a separate toggle and reload a page to confirm activation resets.
2. Choose **Minimal**, **Balanced**, or **Overdrive**. Changing an effect, timing value, or display switch changes the profile to **Custom**. Use **Timing & display** for ambient frequency, glitch duration, activation animation, the HUD, and ambient animations. The frequency slider runs from roughly 30–55 seconds at its slow end to 8–15 seconds at its fast end.
3. Open **Preview** with the overlay on to play an effect on the page. Effects use your current settings. Reduced motion, hidden tabs, text selection, and ongoing animations can pause previews.
4. Use **Restore defaults** to return to Overdrive. Settings persist across restarts and apply to all currently enabled tabs. Tab activation is per document.
5. Press **Alt+Shift+Y** to toggle without opening the popup. Select **Edit shortcut** to reassign the command in Chrome. Chrome and system shortcuts can take precedence.

## Theme behavior

- Chrome injects and removes a packaged user stylesheet through `chrome.scripting`, including on pages that restrict DOM-injected styles with Content Security Policy.
- The engine pairs computed surfaces with semantic text roles. Ordinary themed text targets 4.5:1 contrast and qualifying large text targets 3:1. SVG artwork, media, syntax-highlighted blocks, gradients, and other complex regions retain their original rendering where feasible.
- The initial pass is batched and applies the theme once ready. A mutation observer handles added or changed subtrees. Disabling disconnects the observer, cancels queued work, and restores extension-touched attributes and inline properties.
- Scrollbars keep their existing width. Sharp cyan, magenta, and red copies sit behind major heading and HUD lettering. Active controls and primary button borders carry localized color separation. CRT scanlines and a faint phosphor pattern stay in place.
- The display renderer isolates RGB channels from SVG SourceGraphic with color matrices, offsets and recombines them, and preserves a portion of the central signal. A procedural displacement map uses neutral and tinted rectangles to select sharp horizontal offsets. Events can share a viewport-space scan row across regions. Traveling waves move the map, and localized corruption adds displaced signal trails.
- Shared settings map profile values and sliders to bounded renderer parameters. The seven intensity sliders range from 0 to 100 percent. Glitch duration ranges from 180 to 420 ms. Slider writes are debounced. The overlay reconfigures the existing effect scheduler and CSS properties without rebuilding the theme. The scheduler suspends motion in background tabs and honors reduced motion and forced colors.
- Minimal turns off ambient and activation animations. Balanced reduces the strength and frequency of effects. Overdrive is the default. The last Custom profile stays available after switching presets. Restore defaults clears that saved profile.

## Known limitations

- Chrome blocks injection on internal browser pages, the Chrome Web Store, and other restricted pages. The action shows an unavailable indicator when Chrome rejects the toggle.
- The theme is scoped to the current document's light DOM. Embedded frames and shadow DOM interiors retain their own styles. A full reload or navigation resets the theme.
- Complex image-backed panels, logo wrappers, code samples, and charts can retain lighter original surfaces to keep their content readable. CSS-only state changes, overlapping layers, and custom-drawn widgets can still need site-specific styling.
- Spatial effects are limited to visible regions. The selector skips large containers, authored filters, video players, and subtrees with positioned descendants that could move under a filter. If no eligible page surface is found or SVG setup fails, the previous canvas renderer supplies text slices. Browser top-layer elements can cover the HUD.

## Developer preview

Enable the overlay, open DevTools, and choose the Cyberpunk DOM Overlay extension context in the Console. Run `cyberpunkOverlay.preview("combined", 103)` to replay a burst. The seed fixes region and band selection for the same viewport and DOM. Choose `drift`, `tear`, `wave`, `corruption`, or `combined`. Use `canvas` to compare the previous renderer. A false return means the request was suppressed, for example during typing, an existing event, or reduced motion.

The SVG renderer limits each burst to four non-overlapping targets totaling at most 640,000 CSS pixels. Filters and their animation handles are removed after the event, on interruption, and on disable. The extension renders locally using the browser's existing page paint. It uses no screen capture API.
