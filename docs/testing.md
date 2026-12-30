# Testing

Syntax checks run after every code change. Browser suites run in a disposable Chromium. Manual acceptance is the owner's decision and is never replaced by an automated run.

## Syntax checks

```powershell
git ls-files -co --exclude-standard "*.js" "*.mjs" | ForEach-Object { node --check $_ }
git diff --check
```

No output means both passed.

## Browser suites

You need Node.js 22 or later and a Chromium or Chrome for Testing build. Regular Chrome releases ignore `--load-extension`. If Playwright is installed, look in `%LOCALAPPDATA%\ms-playwright\chromium-*\chrome-win64\chrome.exe`. The recorded results use Chromium 159.0.8154.6.

Run this from the repository root. It starts a fresh profile, finds the extension ID, runs one suite and cleans up.

```powershell
$chrome = "C:\path\to\chrome.exe"
$suite = "themes"
$env:CDP_PORT = "9361"
$env:OUTPUT = Join-Path $env:TEMP "dom-overlay-results\$suite"
$env:SITES = ""   # Set from the table below
$env:SITE = ""

$profileDir = Join-Path $env:TEMP ("cp-test-" + [guid]::NewGuid())
$browser = Start-Process $chrome -PassThru -ArgumentList "--headless=new", "--remote-debugging-port=$env:CDP_PORT", "--user-data-dir=$profileDir", "--load-extension=$PWD", "--disable-extensions-except=$PWD", "about:blank"
$env:EXTENSION_ID = ""
for ($i = 0; $i -lt 40 -and -not $env:EXTENSION_ID; $i++) {
  Start-Sleep -Milliseconds 250
  try { $targets = Invoke-RestMethod "http://127.0.0.1:$env:CDP_PORT/json/list" } catch { continue }
  $worker = $targets | Where-Object { $_.url -like "chrome-extension://*/service-worker.js" } | Select-Object -First 1
  if ($worker) { $env:EXTENSION_ID = ([uri]$worker.url).Host }
}
node "tests/$suite.mjs"
"Exit code: $LASTEXITCODE"
taskkill /PID $browser.Id /T /F | Out-Null
Start-Sleep -Seconds 1
Remove-Item -Recurse -Force $profileDir
```

To watch a run, remove `--headless=new` and keep the window visible. A hidden window suspends animation and stalls the test.

### Choose suites

| Suite | Local setting | Covers | Time |
| --- | --- | --- | --- |
| `themes` | none | Settings migration, popup, long press, theme switching, restricted pages | 10 s |
| `interaction` | `SITE=fixture` | Cyberpunk trail, ripples, presets, reduced motion, timing | 35 s |
| `visual` | none | Cyberpunk ripple displacement on a grid. `ZOOM=1` checks zoom instead | 10 s |
| `sketchbook` | `SITES=fixture,stream` | Presets, previews, layout stability, cleanup, timing | 30 s |
| `conversation` | none, and `THEME=moonless` | Readability of Markdown, streaming code, charts, embeds, images, fades and click layers on light and dark pages, plus a long page. Asserts Sketchbook (default) and Moonless. `THEME=cyberpunk` only reports | 35 s each |
| `images` | none, and `THEME=moonless` | Picture pixels against the original in 51 layouts, late and lazy images, carousels, all presets, image treatment on and off, cleanup. `REPORT=1` only lists differences | 35 s each |
| `moonless` | `SITES=fixture,stream` | Contrast, protected content, image modes, isolation, cleanup | 30 s |
| `slash` | `SITES=fracture,stream` | Standard slash gestures, cancellation, zoom, cleanup | 55 s |
| `mugetsu` | `SITES=fracture` | Cinematic stages, edges, zoom, lifecycle | 45 s |

| Change | Run |
| --- | --- |
| `themes.js`, `runtime.js`, `service-worker.js`, `popup.*` | All suites |
| `manifest.json` | `themes`, or all suites if permissions or scripts change |
| `settings.js`, `overlay.*`, `display.js`, `interaction.js` | `themes`, `interaction`, `visual` |
| `sketchbook*` | `themes`, `sketchbook`, `conversation`, `images` |
| `moonless.js`, `moonless-content.js`, `moonless.css`, `moonless-graphics.js`, `moonless-input.js`, `moonless-settings.js` | `themes`, `moonless`, `slash`, `mugetsu`, and `conversation` and `images` with `THEME=moonless` |
| `moonless-slash.js`, `moonless-fracture.js`, `mugetsu.js` | `slash`, `mugetsu`, `moonless` |
| Documentation only | None |

### Things to know

- **Run one suite at a time.** Most scripts load fixtures from the fixed port 9352, and each run starts its own server there. `mugetsu` can also fail when another browser is busy, probably because it polls for stages as short as 100 ms. Repeat a failed run alone before treating it as a defect.
- **Set the local option.** Without it, most suites also visit Wikipedia, GitHub and ChatGPT. `interaction` uses `SITE`, and the others use `SITES`.
- **Do not edit extension files while a suite runs.** The browser reads them at every activation.
- **Set `OUTPUT` outside the repository.** The default is a `results` folder inside it.
- **Change `CDP_PORT` if a port is busy.** Older instructions used 9351, and a browser left over from an earlier session may still hold it. Do not stop a browser you did not start.
- **`NO_CAPTURE=1`** skips screenshots in `moonless`. In `mugetsu` it also ends the fixture run before the split, edge, zoom and lifecycle checks, so leave it unset for a full run.
- `themes` replaces the profile's settings with demo data. Always use a disposable profile.
- `sketchbook` does not check text contrast. Use `conversation` for that.
- The emulated color scheme applies only after a page has loaded, so a fixture script must set its scheme explicitly, as `conversation` does.

### Investigation scripts

| Script | Use |
| --- | --- |
| `tests/stability.mjs` | Cyberpunk timing and trace summaries. `SITES=stream` for local. `MODES` picks configurations. `SOAK=900` runs a 15-minute memory test in headless mode |
| `tests/prototype.mjs` | Compares SVG and CSS displacement techniques |
| `tests/fracture-prototype.mjs` | Compares ways to split a panel |
| `tests/slash-art.mjs` | Renders slash artwork from a generated scene. Set `PHOTO` to a local JPEG |

Other options: `RUN` names the output of `interaction` and `stability`. `CAPTURE=1` with `SITE=fixture` records Cyberpunk interactions. `PHOTO` replaces the fixture image. `BASELINE=1` compares against an older build.

### Image diagnostic

Use this when Sketchbook hides or changes a picture on a page that agents cannot open. It is read-only. It reports sizes, colors and styles, and never text, addresses, class names or labels.

1. With Sketchbook **on**, right-click the missing picture and choose **Inspect**. Any element on or around the grey area works.
2. Open the **Console**, paste the contents of `tests/image-diagnostic.js` and press Enter. Chrome may ask you to type `allow pasting` first.
3. Run `sbImage($0)`.
4. Turn Sketchbook **off** in the popup. Do not reload the page. Run `sbImage($0)` again. A table shows every difference between off and on.
5. Run `copy(sbImageReport)` and paste the result into the task.

| Result | Meaning |
| --- | --- |
| `Themed elements over the picture` above 0 | Something on top was given a background. See `overlapping` for its tag, `theme` and `backgroundColor` |
| `picture.loaded` is false or `natural` is `0x0` | The picture has not loaded, so the theme is not the cause |
| `picture.styles` differs between off and on | The picture itself is being changed |
| `ancestors.…` differs in `opacity`, `filter`, `maskImage` or `mixBlendMode` | A container is hiding or altering it |
| No differences | The cause is outside these styles. Report this too |

### Reading the results

Timings are `requestAnimationFrame` intervals from short runs with synthetic input. They are useful for comparing builds on one machine, not as proof of physical latency. In the first page a browser opens, one long gap can appear even with no theme active (see CY-001).

## Evidence

Store results next to the repository in `../cyberpunk-overlay-vX.Y.Z-evidence/<topic>/`, never inside it. In the documents, record a one-line summary and the path. Never capture authenticated pages or personal content.

## Manual acceptance

Use a physical mouse and the unpacked extension in a normal browser. Reload the extension and the test page first. Record the browser version, page, preset and result for each section. A section passes only when the owner confirms it.

### Acceptance record

| Date | Task | Checked | Result |
| --- | --- | --- | --- |
| 2026-12-29 | SK-001 | Sketchbook in signed-in ChatGPT: text, charts and eight image checks, including image grids, carousels, hover states, full-size viewing, light/dark switching and dynamically loaded images | Passed, accepted by the owner. Browser version not recorded |
| 2026-12-30 | ML-004 | Moonless, 12 checks: Markdown, code blocks, charts, images, galleries, interactive visualizations, streaming content, light/dark switching, Wikipedia fades, GitHub README content, the standard slash, Mugetsu and overlay cleanup | Passed, accepted by the owner. Preset: Abyss. Browser version not recorded |
| 2026-12-30 | QA-001, Moonless part | Signed-in ChatGPT with Abyss, in light and dark mode: Markdown, code blocks, charts, images, galleries, interactive visualizations, streaming content and light/dark switching. Checked as part of ML-004 | Passed, no defects reported. The composer was not reported. Browser version and image treatment not recorded |

### Every theme

1. Activate the theme on Wikipedia and a GitHub repository. Check headings, navigation, links, photos, code and form fields.
2. Switch presets, change a setting, and reopen the popup. The preset should read **Custom**.
3. Click links and buttons, type in a field, select text and scroll a nested panel. All should work normally.
4. Turn on reduced motion. The static styling should stay and all motion should stop.
5. Switch themes, then turn the overlay off. The page should return to its original look.
6. Open a second tab. It should have its own on/off state.

### Cyberpunk (CY-003)

1. With Overdrive on a long article, draw slow circles and fast zigzags with the mouse, then with a trackpad, at 100% and 150% zoom. The trail should follow the pointer and fade.
2. Click several spots quickly. The ripples should overlap and bend text and panel edges.
3. Scroll during a ripple. It should clear, and the next click should line up with the pointer.
4. Note any pause, with the page and what you were doing (CY-001).

### Sketchbook (SK-002)

1. Check that outlines stay with their elements while scrolling and that headings do not push neighboring content.
2. Open a Google results page and check links, images and the search field.
3. Turn on **Image sketch** and check which images it changes. Logos, charts and diagrams should be left alone.

### Moonless theme (ML-001)

1. Compare Silent, Abyss and Awakened on the same page.
2. Click several times in one spot. Each ink mark should fade independently, and the page should stay still.
3. Try each image treatment and compare it with **Original**.
4. Readability, with Abyss and **Original** images. This step passed under ML-004 and is now a regression check. Repeat it after changing `moonless.js`, `moonless-content.js` or `moonless.css`. Try a light site first, because most of these problems only showed there:
   - On Wikipedia, wait a second after turning the overlay on. The bottom edges of both side menus should fade into black, with no white bars. Check photos, diagrams, formulas and the logo.
   - On a long GitHub README, check code blocks, inline code, badges and pictures from top to bottom.
   - Point at pictures that show buttons or captions, and open a gallery or carousel. No picture should turn black or grey.
   - Open a menu and a dialog. The page behind a dialog should be dimmed, not hidden.
   - Repeat one page in dark mode, then briefly with Silent and Awakened.
   - Try Moonless Slash and Mugetsu once on a page with photos.

### Moonless Slash (ML-002)

1. Turn Mugetsu off. Hold near the center of a wide photo or grid. Both sides should move apart, a void should open, and the image should return exactly.
2. Try a short click, an early release, a drag and Escape. None should trigger the slash.
3. Hold again after recovery. It should fire once per hold.
4. Hold on a link, button and text field. They should behave normally.
5. Switch themes during recovery. No effect should remain.
6. Choose **Silent**. Neither long-click effect should run.

### Mugetsu Cinematic Mode (ML-003)

1. Turn Mugetsu on and reopen the popup to confirm it was saved. Play the preview and check the title, the inward collapse and the centered split.
2. Hold off-center. The blade should appear at the pointer, and features on both sides should line up again after recovery.
3. During separate charges, release early, drag, scroll and select text. Each should cancel. Try a link, a button and an editable field.
4. Keep holding past recovery. It should fire only once.
5. Press Escape or click during the title. Switch tabs, switch themes and turn the overlay off during separate runs. No effect should remain.
6. Repeat at 80%, 100% and 150% zoom, and resize during a charge.
7. Turn Mugetsu off. The standard slash should have its previous values.

### Settings upgrade (CORE-001)

1. On an installation with a saved Custom profile, note its values and update the extension files.
2. Reload the extension and open the popup. The values should match, and any new controls should show defaults.
3. Restart the browser and check again.

### Authenticated ChatGPT (QA-001)

1. In a signed-in conversation, activate each theme and check streaming Markdown, code blocks, tables, images, visualizations and the composer, in light and dark mode.
2. For Sketchbook, start in dark mode with Graphite. These steps passed under SK-001 and are now a regression check. Repeat them after changing `sketchbook.js`, `sketchbook-content.js` or `sketchbook.css`:
   - Turn the overlay on **before** asking for a long code sample, and read the code while it streams.
   - Check inline code, a table, a chart or other visualization.
   - **Images, with Image sketch off:** check an uploaded photo, a generated image, a transparent image and an image gallery or carousel. Open an image full size and close it. Point at an image so its buttons appear. Generate or upload one image while the overlay is on. Each should look the same as with the overlay off.
   - If an image is missing, run the [image diagnostic](#image-diagnostic).
   - Watch the "thinking" text and the fading edges of scrolling areas.
   - Switch ChatGPT between dark and light mode with the overlay on. Everything should stay readable.
   - Repeat briefly with Clean and Rough. Note the preset and color scheme for anything missing or unreadable.
3. For Moonless, start in **light** mode with Abyss. These steps passed under ML-004 and are now a regression check, but the composer in step 1 is still pending. Turn the overlay on in a long conversation, then scroll through all of it and check every code block. Repeat the streaming, chart, image, "thinking" text and light/dark checks above, with image treatment on **Original**.
4. Record results in words only. Do not save screenshots of the conversation.
