import {
  browser,
  server,
  tab,
  open,
  closePopup,
  until,
  pause,
  overlayContext,
  evidence,
} from "./interaction.mjs";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const sites = {
  fixture: ["http://127.0.0.1:9352/", "light"],
  stream: ["http://127.0.0.1:9352/stream.html", "dark"],
  wikipedia: ["https://en.wikipedia.org/wiki/Pencil", "light"],
  githubLight: ["https://github.com/microsoft/vscode", "light"],
  githubDark: ["https://github.com/microsoft/vscode", "dark"],
  chatgpt: ["https://chatgpt.com/", "light"],
  google: ["https://www.google.com/search?q=graphite+pencil", "light"],
};
const report = {};
const save = () => writeFile(join(evidence, "sketchbook.json"), JSON.stringify(report, null, 2));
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
async function activate(p) {
  const popup = await ready(p);
  await click(popup, "[data-theme=sketchbook]");
  await until(() => popup.e('themeId==="sketchbook" && !document.querySelector("#toggle").disabled'));
  await click(popup, "#tune-tab");
  await click(popup, "#profiles button:nth-child(2)");
  await click(popup, "#toggle");
  await until(() => popup.e('document.querySelector("#toggle").getAttribute("aria-checked")==="true"'));
  await closePopup(popup);
  await p.waitFor(() => document.documentElement.dataset.sb === "Graphite");
  await pause(850);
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
async function exercise(p, enabled) {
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
    assert.ok(peak >= 2 && peak <= 10);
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
async function capture(p) {
  const folder = join(evidence, "pencil-frames");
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
async function checkControls(p) {
  const popup = await ready(p);
  const cyberpunk = () =>
    popup.e('chrome.storage.local.get("overlayConfig").then(x=>x.overlayConfig.themes.cyberpunk)');
  const original = await cyberpunk();
  await snapshot(popup.c, "themes");
  await click(popup, "#tune-tab");
  await snapshot(popup.c, "customize");
  assert.equal(await popup.e('document.querySelectorAll("#tune input").length'), 16);
  await click(popup, "#tune-tab");
  await popup.e(
    '(()=>{const i=document.querySelector("#roughness-strength");i.value=25;i.dispatchEvent(new Event("input"));i.dispatchEvent(new Event("change"))})()',
  );
  await p.waitFor(() => document.documentElement.dataset.sb === "Custom");
  await until(() =>
    popup.e(
      'chrome.storage.local.get("overlayConfig").then(x=>x.overlayConfig.themes.sketchbook.preferences.effects.roughness.intensity===25)',
    ),
  );
  await click(popup, "#profiles button:first-child");
  await p.waitFor(() => document.documentElement.dataset.sb === "Clean");
  await move(p, 550, 220);
  await move(p, 600, 240);
  await press(p, 690, 240);
  await pause(80);
  assert.equal(await p.evaluate(() => !!document.querySelector("[data-sb-layer=pencil]")), false);
  await click(popup, "#profiles button:nth-child(3)");
  await p.waitFor(() => document.documentElement.dataset.sb === "Rough");
  await pause(350);
  await snapshot(p, "rough");
  const filter = await p.evaluate(() => getComputedStyle(document.querySelector("img")).filter);
  console.log("Photo filter", filter);
  if (process.env.PHOTO) assert.match(filter, /grayscale/);
  await click(popup, "#images");
  await p.waitFor(() => !document.querySelector("[data-sb-photo]"));
  await click(popup, "#paper");
  await p.waitFor(() => !document.querySelector("[data-sb-layer=paper]"));
  await click(popup, "#paper");
  await click(popup, "#profiles button:nth-child(2)");
  await p.waitFor(() => document.documentElement.dataset.sb === "Graphite");
  await click(popup, "#profiles button:last-child");
  await p.waitFor(() => document.documentElement.dataset.sb === "Custom");
  assert.equal(await popup.e('document.querySelector("#images").checked'), false);
  await click(popup, "#profiles button:nth-child(2)");
  await p.waitFor(() => document.documentElement.dataset.sb === "Graphite");
  await click(popup, "#preview-tab");
  await snapshot(popup.c, "preview");
  await click(popup, "#previews button:first-child");
  await p.waitFor(() => !!document.querySelector("[data-sb-layer=sample]"));
  await click(popup, "#previews button:last-child");
  await p.waitFor(() => !!document.querySelector("[data-sb-layer=pencil]"));
  await p.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });
  await p.waitFor(() => !document.querySelector("[data-sb-layer=pencil]"));
  await press(p, 620, 200);
  await pause(100);
  assert.equal(await p.evaluate(() => !!document.querySelector("[data-sb-layer=pencil]")), false);
  await p.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "no-preference" }],
  });
  await click(popup, "[data-theme=cyberpunk]");
  await p.waitFor(() => document.documentElement.dataset.cyberpunkDomOverlay === "active");
  await until(() => popup.e('themeId==="cyberpunk" && !document.querySelector("#toggle").disabled'));
  assert.equal(await p.evaluate(() => document.querySelectorAll("[data-sb-layer],[data-sb-ink]").length), 0);
  await click(popup, "[data-theme=sketchbook]");
  await p.waitFor(() => document.documentElement.dataset.sb === "Graphite");
  await until(() => popup.e('themeId==="sketchbook" && !document.querySelector("#toggle").disabled'));
  assert.deepEqual(await cyberpunk(), original);
  assert.equal(
    await p.evaluate(() => document.querySelectorAll("[data-cp-overlay],[data-cp-ink]").length),
    0,
  );
  await click(popup, "#toggle");
  await p.waitFor(() => !document.documentElement.hasAttribute("data-sb"));
  await until(() => popup.e('document.querySelector("#toggle").getAttribute("aria-checked")==="false"'));
  await closePopup(popup);
  assert.equal(
    await p.evaluate(
      () =>
        document.querySelectorAll(
          "[data-sb-layer],[data-sb-ink],[data-sb-lettering],[data-sb-photo],[data-sb-surface]",
        ).length,
    ),
    0,
  );
  console.log("PASS presets, previews, reduced motion, switching and cleanup");
}

async function run(name, url, scheme) {
  const p = await tab(url, scheme);
  try {
    await p.send("Emulation.setDeviceMetricsOverride", {
      width: 1200,
      height: 820,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await p.send("Emulation.setEmulatedMedia", {
      features: [
        { name: "prefers-reduced-motion", value: "no-preference" },
        { name: "prefers-color-scheme", value: scheme },
      ],
    });
    const fixture = name === "fixture" || name === "stream";
    const result = (report[name] = {});
    if (fixture) result.disabled = await exercise(p, false);
    const geometry = () =>
      Array.from(document.querySelectorAll("h1,h2,article,figure,table,form,input,button,textarea"))
        .slice(0, 16)
        .map((el) => {
          const r = el.getBoundingClientRect();
          return [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 10) / 10);
        });
    const before = await p.evaluate(geometry);
    await activate(p);
    result.geometry = await p.evaluate(geometry);
    result.changedBoxes = before.filter(
      (box, i) => JSON.stringify(box) !== JSON.stringify(result.geometry[i]),
    ).length;
    result.state = await p.evaluate(() => ({
      ink: document.querySelectorAll("[data-sb-ink]").length,
      headings: document.querySelectorAll("[data-sb-lettering]").length,
      panels: document.querySelectorAll("[data-sb-surface]").length,
      editor: !!document.querySelector("textarea,[contenteditable=true]"),
      messages: document.querySelectorAll("[data-message-author-role]").length,
      blocked:
        location.pathname.startsWith("/sorry") ||
        !!document.querySelector("#challenge-form,iframe[src*=challenge]"),
      results: document.querySelectorAll("h3").length,
      background: getComputedStyle(document.body).backgroundColor,
    }));
    if (!result.state.blocked && name !== "chatgpt") await snapshot(p, name);
    if (fixture) {
      result.enabled = await exercise(p, true);
      if (name === "fixture") {
        await p.evaluate(() => {
          const button = document.querySelector("button");
          window.nativeClicks = 0;
          button.addEventListener("click", () => window.nativeClicks++);
        });
        const center = (selector) =>
          p.evaluate((selector) => {
            const r = document.querySelector(selector).getBoundingClientRect();
            return [r.left + r.width / 2, r.top + r.height / 2];
          }, selector);
        await press(p, ...(await center("button")));
        assert.equal(await p.evaluate(() => window.nativeClicks), 1);
        await press(p, ...(await center("input")));
        await p.send("Input.insertText", { text: "typed normally" });
        assert.equal(await p.evaluate(() => document.querySelector("input").value), "typed normally");
        await p.evaluate(() => document.activeElement.blur());
        await pause(500);
        await capture(p);
        await checkControls(p);
        assert.deepEqual(await p.evaluate(geometry), before);
      }
      assert.deepEqual(p.pageErrors, []);
    }
    console.log(
      name,
      JSON.stringify({
        state: result.state,
        changedBoxes: result.changedBoxes,
        disabled: result.disabled,
        enabled: result.enabled,
      }),
    );
  } finally {
    await p.close();
  }
}
try {
  for (const [name, [url, scheme]] of Object.entries(sites)) {
    if (process.env.SITES && !process.env.SITES.split(",").includes(name)) continue;
    try {
      await run(name, url, scheme);
    } catch (error) {
      console.error(name, error.stack);
      report[name] = { ...report[name], error: error.message };
      process.exitCode = 1;
    }
    await save();
  }
} finally {
  browser.close();
  server.close();
  process.exit(process.exitCode || 0);
}
