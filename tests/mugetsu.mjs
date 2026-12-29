import { browser, server, tab, closePopup, until, pause, evidence, overlayContext } from "./interaction.mjs";
import { ready, click, isolated, timing } from "./theme-tools.mjs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";

const sites = {
  fracture: "http://127.0.0.1:9352/fracture.html",
  wikipedia: "https://en.wikipedia.org/wiki/Pencil",
  github: "https://github.com/microsoft/vscode",
  chatgpt: "https://chatgpt.com/",
};
const report = {};
const mouse = (p, type, x, y) => p.send("Input.dispatchMouseEvent", {
  type, x, y, button: "left", clickCount: 1,
});
const down = (p, x = 600, y = 270) => mouse(p, "mousePressed", x, y);
const up = (p, x = 600, y = 270) => mouse(p, "mouseReleased", x, y);
const motion = (p, value) => p.send("Emulation.setEmulatedMedia", {
  features: [{ name: "prefers-reduced-motion", value }],
});
const viewport = (p, width = 1200, deviceScaleFactor = 1) =>
  p.send("Emulation.setDeviceMetricsOverride", { width, height: 820, deviceScaleFactor, mobile: false });
const clean = () => !document.querySelector("[data-ml-cut],[data-ml-layer=filters],[data-ml-layer=slash],[data-ml-slashing]");
const save = (file, data) => writeFile(join(evidence, file), JSON.stringify(data, null, 2));

async function capture(p, name) {
  const shot = await p.send("Page.captureScreenshot", { format: "png" });
  await writeFile(join(evidence, name + ".png"), Buffer.from(shot.data, "base64"));
}

async function cinematicListeners(p) {
  const contextId = overlayContext().id;
  const { result } = await p.send("Runtime.evaluate", { expression: "document", contextId });
  const { listeners } = await p.send("DOMDebugger.getEventListeners", { objectId: result.objectId });
  await p.send("Runtime.releaseObject", { objectId: result.objectId });
  const found = [];
  const receive = message => {
    if (message.sessionId === p.sessionId && message.method === "Debugger.scriptParsed" &&
        message.params.url.endsWith("/mugetsu.js")) found.push(message.params.scriptId);
  };
  browser.listeners.push(receive);
  await p.send("Debugger.enable");
  browser.listeners.splice(browser.listeners.indexOf(receive), 1);
  await p.send("Debugger.disable");
  assert.ok(found.length);
  return listeners.filter(item => found.includes(item.scriptId)).map(item => item.type);
}

async function activate(p, fixture) {
  const popup = await ready(p);
  await click(popup, "[data-theme=moonless]");
  await until(() => popup.e('themeId==="moonless" && !busy'));
  await click(popup, "#tune-tab");
  await click(popup, "#profiles button:nth-child(2)");
  await until(() => popup.e('!busy && preferences.profile==="Abyss"'));
  await click(popup, "#toggle");
  await p.waitFor(() => document.documentElement.dataset.ml === "Abyss");
  const run = isolated(p);
  assert.equal(await run('domOverlay.preview("mugetsu")'), false);
  if (fixture) {
    assert.deepEqual(await cinematicListeners(p), []);
    await click(popup, "#signature summary");
    await popup.e('el("signature").scrollIntoView()');
    await pause(180);
    await capture(popup.c, "popup-off");
  }
  await click(popup, "#mugetsu");
  await p.waitFor(() => document.documentElement.dataset.ml === "Custom");
  await until(() => popup.e('chrome.storage.local.get("overlayConfig").then(v=>v.overlayConfig.themes.moonless.preferences.interactions.mugetsu.enabled)'));
  if (fixture) {
    await pause(180);
    await popup.e('el("signature").scrollIntoView()');
    await capture(popup.c, "popup-on");
  }
  await closePopup(popup);
  await pause(450);
  return run;
}

async function record(p) {
  const folder = join(evidence, "frames");
  await mkdir(folder, { recursive: true });
  const frames = [], writes = [];
  const receive = message => {
    if (message.sessionId !== p.sessionId || message.method !== "Page.screencastFrame") return;
    const { sessionId, data, metadata } = message.params;
    browser.send("Page.screencastFrameAck", { sessionId }, p.sessionId);
    const name = String(frames.length).padStart(4, "0") + ".jpg";
    frames.push([name, metadata.timestamp]);
    writes.push(writeFile(join(folder, name), Buffer.from(data, "base64")));
  };
  browser.listeners.push(receive);
  await p.send("Page.startScreencast", { format: "jpeg", quality: 95, everyNthFrame: 1 });
  await pause(300);
  await down(p);
  await pause(850);
  await up(p);
  await pause(3050);
  await p.send("Page.stopScreencast");
  browser.listeners.splice(browser.listeners.indexOf(receive), 1);
  await Promise.all(writes);
  await save("frames/frames.json", frames);
  return frames.length;
}

async function measure(p, run, x, y) {
  await p.evaluate(() => {
    const times = [], tasks = [];
    const observer = new PerformanceObserver(list => tasks.push(...list.getEntries().map(item => item.duration)));
    observer.observe({ type: "longtask" });
    let id = requestAnimationFrame(function tick(now) {
      times.push(now);
      id = requestAnimationFrame(tick);
    });
    window.finish = () => {
      cancelAnimationFrame(id);
      observer.disconnect();
      return { intervals: times.slice(1).map((v, i) => v - times[i]), tasks };
    };
  });
  await down(p, x, y);
  await pause(820);
  await up(p, x, y);
  const peak = await run("domOverlay.debug().slash");
  await p.waitFor(clean);
  const { intervals, tasks } = await p.evaluate(() => window.finish());
  return { ...timing(intervals), tasks, title: peak.title, coverage: peak.coverage, axis: peak.axis };
}

async function fixture(p, run, result) {
  const state = () => run("domOverlay.debug().slash");
  const wait = stage => until(async () => (await state()).stage === stage);
  const baseline = await p.evaluate(() => document.adoptedStyleSheets.length);
  await p.evaluate(() => {
    window.clicks = 0;
    document.addEventListener("click", () => clicks++);
  });
  await down(p);
  await wait("CHARGING");
  assert.ok((await cinematicListeners(p)).includes("pointerdown"));
  await pause(110);
  await up(p);
  await p.waitFor(clean);
  assert.equal(await p.evaluate(() => clicks), 1);
  assert.equal((await state()).triggered, 0);
  assert.deepEqual(await cinematicListeners(p), []);
  await down(p);
  await wait("CHARGING");
  await p.evaluate(() => getSelection().selectAllChildren(document.querySelector("p")));
  await p.waitFor(clean);
  await up(p);
  await p.evaluate(() => getSelection().removeAllRanges());
  await down(p);
  await wait("CHARGING");
  await p.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 600, y: 270, deltaY: 80, deltaX: 0 });
  await p.waitFor(() => scrollY > 0);
  await p.waitFor(clean);
  await up(p);
  await p.evaluate(() => scrollTo(0, 0));
  await pause(250);
  const button = await p.evaluate(() => {
    const rect = document.querySelector("button").getBoundingClientRect();
    return [rect.x + 5, rect.y + 5];
  });
  await down(p, ...button);
  await pause(780);
  assert.ok(await p.evaluate(clean));
  await up(p, ...button);
  await p.evaluate(() => document.activeElement.blur());
  await down(p);
  await wait("CHARGING");
  await p.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 660, y: 270, buttons: 1 });
  await up(p, 660);
  await p.waitFor(clean);
  await down(p);
  await wait("CHARGING");
  await p.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
  await p.waitFor(clean);
  await up(p);
  await motion(p, "reduce");
  await pause(100);
  assert.equal(await run('domOverlay.preview("mugetsu")'), false);
  await down(p);
  await pause(800);
  await up(p);
  assert.ok(await p.evaluate(clean));
  await motion(p, "no-preference");
  await pause(300);
  result.performance = await measure(p, run, 600, 270);
  assert.ok(result.performance.title);
  if (process.env.NO_CAPTURE === "1") return;
  result.frames = await record(p);
  await down(p);
  await wait("CHARGING");
  await pause(430);
  await capture(p, "01-charge");
  await wait("BLACKOUT");
  await capture(p, "02-blackout");
  await up(p);
  await wait("CALLOUT");
  await pause(380);
  await capture(p, "03-callout");
  await wait("COLLAPSE");
  await pause(85);
  await capture(p, "04-collapse");
  await wait("SLASH");
  await capture(p, "05-slash");
  await wait("FRACTURE");
  await until(async () => (await state()).distance === 24);
  result.peak = await state();
  await capture(p, "06-fracture");
  await wait("RECOVERY");
  await pause(310);
  await capture(p, "07-dissipation");
  await p.waitFor(clean);
  await pause(300);
  await capture(p, "08-recovery");
  assert.equal(result.peak.axis, 600);
  assert.equal(result.peak.triggered, 3);
  assert.equal(await p.evaluate(() => document.adoptedStyleSheets.length), baseline);

  // Hide only the decorative layer in the test browser and compare the grid pixels.
  await p.evaluate(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync("html[data-ml] > canvas[data-ml-layer] { visibility: hidden !important; }");
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  });
  await capture(p, "grid-before");
  await down(p);
  await wait("CALLOUT");
  await up(p);
  await until(async () => (await state()).distance === 24);
  result.split = await p.evaluate(() => [...document.querySelectorAll("[data-ml-cut]")].map(el => {
    const filter = document.getElementById(el.dataset.mlCut);
    const [left, right] = filter.querySelectorAll("feOffset");
    return { tag: el.localName, applied: getComputedStyle(el).filter.includes(filter.id),
      left: +left.getAttribute("dx"), right: +right.getAttribute("dx"),
      axis: el.getBoundingClientRect().left + +right.getAttribute("x") - +right.getAttribute("dx") };
  }));
  assert.ok(result.split.length && result.split.every(row => row.applied && row.left === -24 && row.right === 24));
  await capture(p, "grid-split");
  await p.waitFor(clean);
  await p.evaluate(() => { document.adoptedStyleSheets = document.adoptedStyleSheets.slice(0, -1); });
  await down(p);
  await wait("CALLOUT");
  await up(p);
  await down(p, 350);
  await p.waitFor(clean);
  await pause(800);
  await up(p, 350);
  assert.equal((await state()).triggered, 5);
  result.edges = [];
  for (const x of [8, 1180]) {
    await down(p, x);
    await wait("SLASH");
    assert.equal((await state()).axis, x);
    await capture(p, "edge-" + x);
    await up(p, x);
    await p.waitFor(clean);
    result.edges.push(x);
  }
  await viewport(p, 960, 1.25);
  await pause(200);
  await down(p, 470);
  await wait("CHARGING");
  await viewport(p);
  await p.waitFor(clean);
  await up(p, 470);
  const popup = await ready(p);
  for (const zoom of [.8, 1.5, 1]) {
    await popup.e("chrome.tabs.setZoom(tabId," + zoom + ")");
    await pause(350);
    const x = await p.evaluate(() => Math.round(innerWidth * .4));
    await down(p, x);
    await wait("SLASH");
    assert.equal((await state()).axis, x);
    await capture(p, "zoom-" + zoom);
    await up(p, x);
    await p.waitFor(clean);
  }
  await click(popup, "#preview-tab");
  await click(popup, "#previews button:last-child");
  await wait("CALLOUT");
  assert.equal((await state()).preview, true);
  await click(popup, "[data-theme=sketchbook]");
  await p.waitFor(() => document.documentElement.dataset.sb);
  await p.waitFor(clean);
  await until(() => popup.e('!busy'));
  await click(popup, "[data-theme=moonless]");
  await p.waitFor(() => document.documentElement.dataset.ml === "Custom");
  await closePopup(popup);
  await pause(300);
  await down(p);
  await p.waitFor(() => document.querySelector("[data-ml-layer=slash]"));
  const other = await tab(sites.fracture);
  await other.send("Page.bringToFront");
  await p.waitFor(() => document.hidden);
  await p.waitFor(clean);
  await other.close();
  await p.send("Page.bringToFront");
  await up(p);
  await pause(300);
  await down(p);
  await p.waitFor(() => document.querySelector("[data-ml-layer=slash]"));
  await isolated(p)("domOverlay.disable()");
  await p.waitFor(clean);
  await up(p);
  result.lifecycle = "passed";
}

try {
  for (const [name, url] of Object.entries(sites)) {
    if (process.env.SITES && !process.env.SITES.split(",").includes(name)) continue;
    const result = report[name] = {};
    let p;
    try {
      p = await tab(url);
      await viewport(p);
      await motion(p, "no-preference");
      result.title = await p.evaluate(() => document.title);
      if (/verification|just a moment|privacy error/i.test(result.title)) {
        result.blocked = true;
        continue;
      }
      const run = await activate(p, name === "fracture");
      if (name === "fracture") await fixture(p, run, result);
      else {
        if (name === "github") {
          await p.evaluate(() => document.querySelector("article")?.scrollIntoView({ block: "start" }));
          await pause(1200);
        }
        const point = await p.evaluate(() => {
          for (const y of [340, 450, 610, 250, 175, 740]) {
            for (const x of [600, 420, 850, 120, 1150, 35, 1170]) {
              const el = document.elementFromPoint(x, y);
              if (el && !el.closest("a,button,form,input,textarea,video,iframe,[contenteditable],[role=button],[role=grid],[role=link],[role=dialog],[tabindex]:not([tabindex='-1'])"))
                return [x, y];
            }
          }
        });
        if (point) {
          result.performance = await measure(p, run, ...point);
          assert.equal(result.performance.axis, point[0]);
          assert.ok(result.performance.title);
        }
        else result.noEligiblePoint = true;
      }
      assert.deepEqual(p.pageErrors, []);
    } catch (error) {
      result.error = error.stack;
      process.exitCode = 1;
    } finally {
      await p?.close();
      await save("mugetsu.json", report);
      console.log(name, result.title, result.error ?? result.performance ?? result.blocked);
    }
  }
} finally {
  browser.close();
  server.close();
  process.exit(process.exitCode || 0);
}
