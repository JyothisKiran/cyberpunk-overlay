# Cyberpunk DOM Overlay

A lightweight Manifest V3 Chrome extension that toggles a neon cyberpunk skin on the currently active webpage. It uses vanilla JavaScript and CSS, needs no build step, and requests only `activeTab` and `scripting`.

## Install in Chrome

1. Download or clone this project and keep its files together.
2. Open `chrome://extensions`.
3. Turn on **Developer mode**.
4. Choose **Load unpacked** and select this project folder (the folder containing `manifest.json`).
5. Pin **Cyberpunk DOM Overlay** from Chrome's Extensions menu if you want its icon visible in the toolbar.

## Use and test

1. Open a normal webpage and wait for it to finish loading.
2. Click the extension icon. The page receives a dark background, restrained neon link and form accents, subtle scanlines, and a small non-interactive HUD. The toolbar badge reads **ON**.
3. Click the icon again. The overlay's stylesheet, HUD, and page marker are removed, and the badge clears.
4. Click repeatedly to confirm there is only one HUD. Refresh or navigate to another page and confirm the badge clears while the new document starts unstyled.
5. Try a page with links, forms, media, and scrolling. Controls and media are not disabled or replaced. Reduced-motion settings disable the HUD entrance animation.
6. On restricted Chrome pages (such as `chrome://` pages and the Chrome Web Store), expect the extension to remain inactive and show an unavailable indicator.

## Implementation notes

- The service worker reads the active state from a unique attribute on the page's actual `<html>` element; no in-memory tab-state cache is used. A worker restart therefore does not lose the toggle state.
- The overlay is created on demand and removed on disable. Navigation clears the tab badge because a full document navigation removes the injected DOM.
- The visual treatment intentionally avoids blanket rules for generic layout containers and does not change page geometry.

## Known limitations

- Chrome restricts script injection on internal browser pages, the Chrome Web Store, and some other protected contexts. These pages cannot be themed.
- Only the active tab is granted temporary access by the toolbar click. The extension does not automatically theme new tabs, and a full page reload removes the overlay.
- Websites with highly specific colors or opaque backgrounds may retain some of their original surfaces. This conservative styling favors readability and page compatibility over a full site-wide recoloring.
- Some pages use closed shadow roots or embedded cross-origin frames; their internal content is not restyled.
