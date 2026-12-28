import {
  browser,
  server,
  tab,
  open,
  closePopup,
  until,
  enable,
  pause,
  contexts,
  evidence,
} from "./interaction.mjs";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";

const root = join(evidence, "grid");
await mkdir(root, { recursive: true });
const p = await tab("http://127.0.0.1:9352/stream.html");
await p.send("Emulation.setDeviceMetricsOverride", {
  width: 1200,
  height: 820,
  deviceScaleFactor: 1,
  mobile: false,
});
await p.send("Emulation.setEmulatedMedia", {
  features: [{ name: "prefers-reduced-motion", value: "no-preference" }],
});
await p.waitFor(() => document.querySelector("figure img")?.naturalWidth > 0);
await enable(p);
const contextId = contexts.findLast((c) => c.name.includes("Cyberpunk")).id;
async function run(expression) {
  const result = await p.send("Runtime.evaluate", { expression, contextId, returnByValue: true });
  if (result.exceptionDetails) throw Error(result.exceptionDetails.exception.description);
  return result.result.value;
}
const click = async (x, y) => {
  for (const type of ["mousePressed", "mouseReleased"])
    await p.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
};
async function visual() {
  const rect = await p.evaluate(() => {
    const grid = document.querySelector("figure");
    const r = grid.getBoundingClientRect();
    return [r.x, r.y, r.width, r.height];
  });
  const [left, top, width, height] = rect;
  const y = Math.round(top + height / 2);
  const xs = [left + 55, left + 270, left + 505].map(Math.round);
  const writes = [];
  const frames = [];
  await run(`cyberpunkOverlay.debug(true);
    window.fieldFrames=[];
    window.fieldLoop=requestAnimationFrame(function trace(t){
      const state=cyberpunkOverlay.debug();
      if(state.waves.length) fieldFrames.push({time:performance.timeOrigin+t, waves:state.waves,regions:state.regions});
      window.fieldLoop=requestAnimationFrame(trace);
    })`);
  // Only the local fixture is recorded. Hide the canvas in the fixture so
  // the image can only show the underlying content displacement.
  const popup = await open(p);
  await until(async () => await popup.e('!document.querySelector("#toggle").disabled'));
  const rule =
    "html[data-cyberpunk-dom-overlay] > canvas[data-cp-overlay=interaction] { display: none !important }";
  await popup.e(
    'chrome.scripting.insertCSS({target:{tabId},origin:"USER",css:' + JSON.stringify(rule) + "})",
  );
  await closePopup(popup);
  await p.evaluate(() => window.scrollTo(0, 0));
  browser.listeners.push((m) => {
    if (m.method !== "Page.screencastFrame" || m.sessionId !== p.sessionId) return;
    browser.send("Page.screencastFrameAck", { sessionId: m.params.sessionId }, m.sessionId);
    const name = "frame-" + String(frames.length).padStart(3, "0") + ".png";
    frames.push({ name, time: m.params.metadata.timestamp * 1000 });
    writes.push(writeFile(join(root, name), Buffer.from(m.params.data, "base64")));
  });
  await p.send("Page.startScreencast", { format: "png", everyNthFrame: 1 });
  await pause(150);
  for (const x of xs) {
    await click(x, y);
    await pause(150);
  }
  assert.equal(
    await p.evaluate(
      () => getComputedStyle(document.querySelector("canvas[data-cp-overlay=interaction]")).display,
    ),
    "none",
  );
  await pause(850);
  await p.send("Page.stopScreencast");
  await Promise.all(writes);
  const states = await run("cancelAnimationFrame(fieldLoop);fieldFrames");
  const state = await run("cyberpunkOverlay.debug()");
  const sample = states.find((s) => s.waves.filter((w) => w.contributing).length === 3);
  assert.ok(sample, "Three independent displacement vectors required");
  assert.equal(state.responses, 3);
  assert.equal(state.cancelled, 0);
  for (const wave of sample.waves) {
    const earlier = states.find((s) => s.waves.some((w) => w.id === wave.id));
    assert.ok(wave.radius > earlier.waves.find((w) => w.id === wave.id).radius);
  }
  assert.ok(
    states.some((s) => s.waves.length === 3 && s.waves.every((w) => w.contributing && w.radius > 50)),
  );
  // Match a presented fixture frame to the independently tracked radii.
  // Compare only the grid, excluding the live message text and the HUD.
  const overlaps = frames.filter((frame) =>
    states.some((s) => Math.abs(s.time - frame.time) < 12 &&
      s.waves.length === 3 && s.waves.every((w) => w.contributing && w.radius > 50)),
  );
  assert.ok(overlaps.length, "No presented frame matched three active waves");
  const [reference, displaced] = await Promise.all(
    [frames[0], overlaps[0]].map((frame) => readFile(join(root, frame.name), "base64")),
  );
  const changedPixels = await p.evaluate(async (a, b, rect) => {
    async function grid(png) {
      const bytes = Uint8Array.from(atob(png), (char) => char.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const scale = bitmap.width / innerWidth;
      const [x, y, width, height] = rect.map((v) => Math.round(v * scale));
      const canvas = new OffscreenCanvas(width, height);
      const ctx = canvas.getContext("2d");
      ctx.drawImage(bitmap, x, y, width, height, 0, 0, width, height);
      bitmap.close();
      return ctx.getImageData(0, 0, width, height).data;
    }
    const [before, after] = await Promise.all([grid(a), grid(b)]);
    let changed = 0;
    for (let i = 0; i < before.length; i += 4) {
      if (Math.abs(before[i] - after[i]) > 40) changed++;
    }
    return changed;
  }, reference, displaced, rect);
  assert.ok(changedPixels > 1000, "Reference grid stayed static");
  console.log("Three vectors", sample.waves, "frames", frames.length);
  console.log("Grid pixel changes", changedPixels, overlaps[0].name);
  await writeFile(join(root, "states.json"), JSON.stringify({ rect, frames, states, state, overlaps, changedPixels }, null, 2));
}
async function zoom() {
  const results = [];
  await run("cyberpunkOverlay.debug(true)");
  const popup = await open(p);
  await until(async () => await popup.e('!document.querySelector("#toggle").disabled'));
  for (const device of [1, 2]) {
    await p.send("Emulation.setDeviceMetricsOverride", {
      width: 1200,
      height: 820,
      deviceScaleFactor: device,
      mobile: false,
    });
    for (const factor of [0.8, 1, 1.25, 1.5, 2]) {
      await popup.e("chrome.tabs.setZoom(tabId," + factor + ")");
      await pause(180);
      const zoom = await popup.e("chrome.tabs.getZoom(tabId)");
      const metrics = await p.evaluate(() => [
        innerWidth,
        innerHeight,
        devicePixelRatio,
        visualViewport.scale,
      ]);
      await pause(120);
      const [width, height, dpr] = metrics;
      assert.ok(Math.abs(dpr - device * factor) < 0.01);
      const [x, y] = await p.evaluate(() => {
        const r = document.querySelector("figure").getBoundingClientRect();
        return [
          Math.round(r.x + r.width / 2),
          Math.round(Math.max(80, Math.min(innerHeight - 120, r.top + r.height / 2))),
        ];
      });
      await p.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x - 20, y });
      await p.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
      await click(x, y);
      await p.waitFor(() => document.querySelector("canvas[data-cp-overlay=interaction]") !== null);
      let state = await run("cyberpunkOverlay.debug()");
      const wave = state.waves.at(-1);
      assert.ok(Math.abs(wave.x - x) < 1 && Math.abs(wave.y - y) < 1);
      assert.ok(Math.abs(state.tip.x - x) < 1 && Math.abs(state.tip.y - y) < 1);
      for (let i = 0; i < 15 && !state.activeGenuine; i++) {
        await pause(15);
        state = await run("cyberpunkOverlay.debug()");
      }
      assert.ok(state.activeGenuine, "Expected DOM displacement at browser zoom " + factor);
      const canvas = await p.evaluate(() => {
        const c = document.querySelector("canvas[data-cp-overlay=interaction]");
        const r = c.getBoundingClientRect();
        return [c.width, c.height, r.width, r.height];
      });
      assert.ok(Math.abs(canvas[2] - width) < 1 && Math.abs(canvas[3] - height) < 1);
      assert.ok(canvas[0] * canvas[1] < 3010000);
      results.push({
        device,
        factor,
        zoom,
        metrics,
        canvas,
        origin: [x, y],
        wave: [wave.x, wave.y],
        tip: state.tip,
        genuine: state.activeGenuine > 0,
      });
      await writeFile(join(evidence, "zoom.json"), JSON.stringify(results, null, 2));
    }
  }
  await popup.e("chrome.tabs.setZoom(tabId,1)");
  await closePopup(popup);
  console.log(results);
  await writeFile(join(evidence, "zoom.json"), JSON.stringify(results, null, 2));
}
try {
  if (process.env.ZOOM) await zoom();
  else await visual();
} catch (e) {
  console.error(e.stack);
  process.exitCode = 1;
} finally {
  await p.close();
  browser.close();
  server.close();
  process.exit(process.exitCode ?? 0);
}
