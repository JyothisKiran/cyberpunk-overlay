# Moonless and Mugetsu

## Controls

Open **Themes → Moonless**, activate the overlay, then expand **Customize → Signature slash**. The Mugetsu switch selects the cinematic sequence. Turning it off restores the saved standard controls. All presets start with Mugetsu off. Silent also disables the standard slash. The Custom profile stores both sets of values through the existing version 1 `overlayConfig` record in `chrome.storage.local`.

| Mugetsu control | Abyss default | Range or behavior |
| --- | --- | --- |
| Charge duration | 700 ms | 500–1,500 ms |
| Calligraphy duration | 1,000 ms | 500–2,000 ms |
| Darkness collapse speed | 100% | 50–150% of the default speed, 250 ms at 100% |
| Spiritual energy | 62% | 0–100% for crimson and violet accents |
| Slash intensity | 72% | 10–100% for ink size and travel |
| Fracture displacement | 24 px | 12–30 CSS pixels per side |
| Void width | 48 px | 25–70 CSS pixels before edge texture |
| Recovery speed | 100% | 65–160% of the default speed, 840 ms at 100% |
| Micro-shake | Off | Vertical movement of the ink and smoke during the blade release |

Awakened starts with 95% energy, 100% intensity and a 66 px void. The standard slash retains its own 850 ms Abyss charge and 20 px displacement.

## Replacing the title

1. Prepare a PNG with white brush lettering, 無月 above MUGETSU. Use a transparent or pure black background. The original image is 1536 × 1024 px. Use that size or a similar 3:2 aspect ratio and leave space around the strokes.
2. Replace `assets/moonless/mugetsu-text.png` in the extension directory. The renderer fits the entire image and uses screen blending over the smoke.
3. Reload the unpacked extension at `chrome://extensions`, reload the test page and activate Moonless again. Enable Mugetsu and run **Preview → Mugetsu Cinematic Sequence**.

The worker reads the packaged PNG on demand. The isolated renderer decodes it into an ImageBitmap and closes it after the sequence. Missing, invalid or late images fall back to local system text. Japanese glyph coverage depends on installed fonts. The title path requires no web-accessible resources, remote fonts or host permissions.

## Renderer and coverage

`moonless-slash.js` routes the shared primary-mouse hold to one renderer. `mugetsu.js` owns the stage clock, ink paths, smoke, title and temporary cancellation listeners. `moonless.js` pauses the ambient smoke and brush redraws and clears the trail. A single fixed, non-interactive canvas uses the original clientX throughout. The stage clock follows IDLE → CHARGING → BLACKOUT → CALLOUT → COLLAPSE → SLASH → FRACTURE → RECOVERY → IDLE. A short hold fades over 140 ms. The blackout lasts about 100 ms. The blade takes 150 ms, followed by 360 ms of recoil and the adjustable recovery.

`moonless-fracture.js` samples visible surfaces once at charge start. It applies a saturation matrix and two clipped SVG offsets to each selected SourceGraphic. The targets retain their layout boxes. The canvas masks the opening and adds the energy, while the SVGs move the actual pixels. The maximum is 12 disjoint surfaces and the smaller of 1.3 viewport areas or 1.7 million CSS square pixels. The canvas backing store is capped at about 2.1 million pixels.

Coverage varies with the page. The fixture included its heading, grid article, photograph, caption and borders. Wikipedia included a heading and two divs. The GitHub test selected one heading entirely to the left of the cut. An eligible region on one side moves as a unit. Oversized or interactive regions, editors, frames, media, scroll containers, fixed or sticky targets and elements with existing filters or transforms are skipped. A nested safe surface can qualify independently. A page with few eligible surfaces can show the full blade and void with little content motion. Browser scrollbars and top-layer UI can remain visible.

## Manual acceptance

1. On a page with a wide photograph, leave Mugetsu OFF. Hold on the image until standard Moonless Slash fires. Confirm a short click still works.
2. Turn Mugetsu ON, reopen the popup and verify the setting. Play its preview. Check the title, the inward collapse and the split at the center. Repeat with an off-center hold. Compare recognizable features on each side before and after recovery.
3. Release early, drag, scroll and select text during separate charges. Try a link, button and editable field. Check that the browser still performs its normal action.
4. Keep the pointer down past recovery and confirm one activation. Release it and hold again. Press Escape or click during the callout. Switch tabs, switch themes and disable the overlay during separate runs.
5. Test 80%, 100% and 150% browser zoom. Resize during a charge. Enable reduced motion and verify that the theme stays visible and cinematic playback stops.
6. Turn the switch OFF and recheck standard slash settings. Select Silent and confirm both hold effects are disabled.

For automated evidence, follow the disposable Chrome profile instructions in [README.md](README.md) and run `node tests/mugetsu.mjs`. Use `SITES=fracture` for local testing. The external test harness records timestamped JPEG frames, stage PNGs, grid images with canvases hidden and a JSON report. The extension itself does not capture or transmit page content.
