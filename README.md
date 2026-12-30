# DOM Overlay

DOM Overlay is a Chrome extension that applies a reversible visual theme to the current tab. Version 1.3.5 includes three themes:

- **Cyberpunk:** neon contrast, CRT scanlines, glitches and click ripples that bend page content.
- **Sketchbook:** paper grain, graphite outlines and pencil trails.
- **Moonless:** black surfaces, white brushwork and drifting smoke, with two optional long-click effects, Moonless Slash and Mugetsu Cinematic Mode.

It uses Manifest V3 with plain JavaScript and CSS, and needs no build step. It requests `activeTab`, `scripting` and `storage`, makes no network requests, and never captures or sends page content.

## Install or update

1. Keep the project files together and open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and select the folder containing `manifest.json`. To update an existing installation, click **Reload** on the extension card and refresh any open test tabs. Restarting Chrome is not enough, because it can keep running the old background script, and themes may then fail to turn on.
4. Pin **DOM Overlay** in the Extensions menu for quick access.

## Use

1. Open the toolbar popup and choose a theme under **Themes**.
2. Turn on **Overlay on current tab**. The badge shows **ON**. Each tab has its own on/off state, and reloading a page turns the overlay off.
3. Open **Customize** to choose a preset or adjust individual effects. Changing any setting switches to **Custom**.
4. Open **Preview** to play an effect on the page. Previews can pause during text selection, reduced motion or another effect.
5. Press **Alt+Shift+Y** to turn the overlay on or off without the popup. **Edit shortcut** changes the keys.

Settings are saved separately for each theme and survive browser restarts. **Restore defaults** resets only the selected theme, including its Custom settings.

For Moonless Slash, hold the primary mouse button on a plain paragraph, photo or empty margin. To use Mugetsu instead, turn it on under **Customize → Signature slash**.

All motion stops when your system asks for reduced motion.

## Limitations

- Chrome does not allow extensions on its internal pages, the Chrome Web Store and some other restricted pages. The badge shows **!** there.
- Embedded frames and shadow DOM content keep their original styles.
- On dark sites, Sketchbook keeps a dark backdrop behind code, charts and transparent images that would be unreadable on paper.
- On light sites, Moonless keeps a light background behind code, charts and transparent images that would be unreadable on black.
- Cyberpunk can pause briefly at times, and its ripples respond slowly on some sites.

The full list, with evidence, is in [KNOWN-ISSUES.md](KNOWN-ISSUES.md).

## Documentation

| Topic | Document |
| --- | --- |
| Theme presets, controls and design | [Cyberpunk](CYBERPUNK.md), [Sketchbook](SKETCHBOOK.md), [Moonless](MOONLESS.md) |
| Architecture and settings | [docs/architecture.md](docs/architecture.md) |
| Tests and manual acceptance | [docs/testing.md](docs/testing.md) |
| Release history and plans | [CHANGELOG.md](CHANGELOG.md), [ROADMAP.md](ROADMAP.md) |
| Tasks and current work | [BACKLOG.md](BACKLOG.md), [DEVELOPMENT-STATUS.md](DEVELOPMENT-STATUS.md) |
| Working with coding agents | [AGENTS.md](AGENTS.md), [docs/templates.md](docs/templates.md) |
