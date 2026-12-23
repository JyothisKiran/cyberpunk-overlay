# Cyberpunk DOM Overlay

Cyberpunk DOM Overlay applies a reversible cyberpunk theme to the current webpage. Version 1.0.1 uses three dark surface tones, yellow page titles, magenta section headings and active tabs, violet accents, cyan links, and muted silver metadata. It runs as a Manifest V3 Chrome extension with vanilla JavaScript and CSS. It needs no build step and requests only `activeTab` and `scripting`.

## Install or update

1. Keep the project files together and open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and select the folder containing `manifest.json`. For an existing unpacked installation, click **Reload** on the extension card and refresh any test tabs.
4. Pin **Cyberpunk DOM Overlay** in the Extensions menu for quick access.

## Use and test

1. Click the toolbar icon on a normal webpage. Once the initial theme pass completes, an 800 ms boot sequence splits the HUD into horizontal fragments, sweeps a scanner beam down the viewport, and reveals the theme. The HUD settles on **CYBERPUNK / ONLINE** and the toolbar badge reads **ON**.
2. Check Wikipedia in light mode and a GitHub repository in both light and dark mode. Look at the page title, nested panels, navigation, and links.
3. Try Google search with **Dark theme** enabled, then open YouTube, expand a menu, and play a video. On a page with forms and tables, use **Tab** to check keyboard focus and inspect inputs, placeholders, disabled controls, and nested scrolling.
4. Open a menu or load additional content after enabling the overlay. Verify that new content receives the theme and remains usable.
5. Leave the tab visible for up to a minute to see an ambient glitch. Hover a linked page title to see a brief local glitch. Switch Chrome DevTools' **Emulate CSS media feature prefers-reduced-motion** to **reduce** and toggle again to check that the theme appears immediately with static scanlines.
6. Click the icon again, including once during the boot sequence. The page restores its original styling and the HUD and badge clear. Repeat several times, then reload the page with the overlay on to confirm a full navigation resets it.

## Theme behavior

- Chrome injects and removes a packaged user stylesheet through `chrome.scripting`, including on pages that restrict DOM-injected styles with Content Security Policy.
- The engine pairs computed surfaces with semantic text roles. Ordinary themed text targets 4.5:1 contrast and qualifying large text targets 3:1. SVG artwork, media, syntax-highlighted blocks, gradients, and other complex regions retain their original rendering where feasible.
- The initial pass is batched and applies the theme once ready. A mutation observer handles added or changed subtrees. Disabling disconnects the observer, cancels queued work, and restores extension-touched attributes and inline properties.
- Scrollbars use a muted violet thumb and dark track while keeping the page's scrollbar width. Major headings, selected masked icons, active controls, and the HUD use subtle cyan, magenta, and red separation. CRT scanlines stay in place while the scanner and glitch layers animate above the page.
- Ambient bursts occur at randomized intervals of 25–60 seconds on visible tabs. The extension cancels animations and timers while hidden and honors reduced-motion and forced-colors preferences. Effects settings live in the `--cp-fx-*` CSS custom properties.

## Known limitations

- Chrome blocks injection on internal browser pages, the Chrome Web Store, and other restricted pages. The action shows an unavailable indicator when Chrome rejects the toggle.
- The theme is scoped to the current document's light DOM. Embedded frames and shadow DOM interiors retain their own styles. A full reload or navigation resets the theme.
- Complex image-backed panels, logo wrappers, code samples, and charts can retain lighter original surfaces to keep their content readable. CSS-only state changes, overlapping layers, and custom-drawn widgets can still need site-specific styling.
- Horizontal displacement is confined to decorative bands and duplicate HUD lettering. The original text, controls, and media stay in place. Browser top-layer elements, such as modal dialogs and fullscreen video, can cover the overlay.
