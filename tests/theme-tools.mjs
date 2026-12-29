import { browser, open, until, pause, overlayContext, evidence } from "./interaction.mjs";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const click = (popup, selector) =>
  popup.e("document.querySelector(" + JSON.stringify(selector) + ").click()");
const snapshot = async (p, name) => {
  await pause(160);
  const image = await p.send("Page.captureScreenshot", { format: "png" });
  await writeFile(join(evidence, name + ".png"), Buffer.from(image.data, "base64"));
};
async function ready(p) {
  const popup = await open(p);
  await until(() => popup.e('!document.querySelector("#toggle").disabled'));
  return popup;
}
function isolated(p) {
  const contextId = overlayContext().id;
  return async (expression) => {
    const result = await p.send("Runtime.evaluate", { contextId, expression, returnByValue: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description);
    return result.result.value;
  };
}
function timing(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  const percentile = (q) => Number((sorted[Math.floor(q * (sorted.length - 1))] || 0).toFixed(1));
  return {
    frames: sorted.length,
    median: percentile(0.5),
    p95: percentile(0.95),
    p99: percentile(0.99),
    max: percentile(1),
    over50: sorted.filter((x) => x > 50).length,
  };
}
async function move(p, x, y) {
  await p.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
}
async function press(p, x, y) {
  for (const type of ["mousePressed", "mouseReleased"])
    await p.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
}
async function exercise(p, enabled, limit = 10) {
  await p.evaluate(() => {
    window.samples = { frames: [], tasks: [], clicks: 0 };
    const observer = new PerformanceObserver((list) =>
      samples.tasks.push(...list.getEntries().map((e) => e.duration)),
    );
    observer.observe({ type: "longtask" });
    const clicked = () => samples.clicks++;
    document.addEventListener("click", clicked, true);
    let frame = requestAnimationFrame(function tick(now) {
      samples.frames.push(now);
      frame = requestAnimationFrame(tick);
    });
    window.finish = () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("click", clicked, true);
      return samples;
    };
  });
  const start = performance.now();
  let clicks = 0,
    peak = 0;
  const run = enabled && isolated(p);
  while (performance.now() - start < 3200) {
    const t = performance.now() - start;
    await move(p, 520 + 280 * Math.sin(t * 0.004), 250 + 100 * Math.cos(t * 0.007));
    if (t > clicks * 130 && clicks < 18) {
      await press(p, 620 + (clicks % 4) * 22, 260);
      clicks++;
      if (enabled) peak = Math.max(peak, await run("domOverlay.debug().marks"));
    }
    await pause(10);
  }
  await p.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 650, y: 350, deltaY: 130, deltaX: 0 });
  await pause(550);
  const result = await p.evaluate(() => window.finish());
  if (enabled) {
    assert.ok(peak >= 2 && peak <= limit);
    assert.equal(await run("domOverlay.debug().scheduled"), false);
  }
  await p.evaluate(() => {
    window.scrollTo(0, 0);
    document.querySelector("main")?.scrollTo(0, 0);
  });
  await pause(250);
  return {
    ...timing(result.frames.slice(1).map((v, i) => v - result.frames[i])),
    longTasks: result.tasks,
    clicks: result.clicks,
    peak,
  };
}
// The first page a browser opens can stall for half a second, so count frames.
const frames = (p, count = 30) => p.evaluate(count => new Promise(resolve => {
  let n = 0;
  requestAnimationFrame(function next() { if (++n < count) requestAnimationFrame(next); else resolve(true); });
}), count);

async function capture(p, name = "pencil") {
  const folder = join(evidence, name + "-frames");
  await mkdir(folder, { recursive: true });
  const frames = [],
    writes = [];
  const record = (m) => {
    if (m.method !== "Page.screencastFrame" || m.sessionId !== p.sessionId) return;
    browser.send("Page.screencastFrameAck", { sessionId: m.params.sessionId }, p.sessionId);
    const filename = String(frames.length).padStart(4, "0") + ".jpg";
    frames.push([filename, m.params.metadata.timestamp]);
    writes.push(writeFile(join(folder, filename), Buffer.from(m.params.data, "base64")));
  };
  browser.listeners.push(record);
  await p.send("Page.startScreencast", { format: "jpeg", quality: 95, everyNthFrame: 1 });
  await pause(300);
  const start = performance.now();
  let clicks = 0;
  while (performance.now() - start < 2400) {
    const t = performance.now() - start;
    const x = 560 + 320 * Math.sin(t * 0.0033),
      y = 500 + 92 * Math.cos(t * 0.006);
    await move(p, x, y);
    if (clicks < 4 && t >= 350 + clicks * 480) {
      await press(p, x, y);
      clicks++;
    }
    await pause(11);
  }
  await pause(650);
  await p.send("Page.stopScreencast");
  browser.listeners.splice(browser.listeners.indexOf(record), 1);
  await Promise.all(writes);
  await writeFile(join(folder, "frames.json"), JSON.stringify(frames));
  console.log("Recorded", frames.length, "local fixture frames");
}
export { click, frames, snapshot, ready, isolated, move, press, exercise, capture, timing };
