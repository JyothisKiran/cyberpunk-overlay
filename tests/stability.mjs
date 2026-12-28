import {
  browser,
  server,
  tab,
  open,
  closePopup,
  until,
  active,
  waitIdle,
  pause,
  overlayContext,
  evidence,
} from "./interaction.mjs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";

const urls = {
  chatgpt: "https://chatgpt.com/",
  wikipedia: "https://en.wikipedia.org/wiki/Cyberpunk",
  github: "https://github.com/microsoft/vscode",
  stream: "http://127.0.0.1:" + (process.env.HTTP_PORT || 9352) + "/stream.html",
  fixture: "http://127.0.0.1:" + (process.env.HTTP_PORT || 9352) + "/",
};
const report = {};
const save = async () =>
  writeFile(join(evidence, (process.env.RUN || "stability") + ".json"), JSON.stringify(report, null, 2));
const round = (x) => Math.round(x * 10) / 10;
function timing(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  const at = (q) => round(sorted[Math.floor(q * (sorted.length - 1))] || 0);
  return {
    n: values.length,
    median: at(0.5),
    p95: at(0.95),
    p99: at(0.99),
    max: at(1),
    over50: values.filter((v) => v > 50).length,
  };
}
async function setup(name) {
  const p = await tab(urls[name]);
  await p.send("Emulation.setDeviceMetricsOverride", {
    width: 1200,
    height: 820,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await p.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "no-preference" }],
  });
  if (name === "stream") await p.waitFor(() => document.querySelector("figure img")?.naturalWidth > 0);
  if (name === "chatgpt") {
    const publicState = await p.evaluate(() => ({
      editor: !!document.querySelector("textarea,[contenteditable=true]"),
      challenge: !!document.querySelector("iframe[src*=challenge],#challenge-form"),
      messages: document.querySelectorAll("[data-message-author-role]").length,
    }));
    console.log("Anonymous ChatGPT page", publicState);
    report.chatgptState = publicState;
  }
  return p;
}
async function configure(p, mode) {
  if (mode === "disabled") return;
  const popup = await open(p);
  await until(async () => await popup.e('!document.querySelector("#toggle").disabled'));
  await popup.e('document.querySelector("#restore").click()');
  const controls = {
    trail: ["ripple", "ambient"],
    ripple: ["trail", "ambient"],
    both: ["ambient"],
    ambient: ["trail", "ripple"],
    theme: ["trail", "ripple", "ambient"],
    all: [],
  };
  for (const key of controls[mode]) await popup.e('document.querySelector("#' + key + '").click()');
  if (mode === "theme")
    for (const key of ["scanlines", "hud", "activation", "chromatic", "glow"]) {
      await popup.e('document.querySelector("#' + key + '")?.click()');
    }
  await until(
    async () =>
      await popup.e(
        'chrome.storage.local.get("overlayConfig").then(({overlayConfig:c})=>c.themes.cyberpunk.preferences).then(p=>p.interactions.trail.enabled===' +
          !controls[mode].includes("trail") +
          " && p.interactions.ripple.enabled===" +
          !controls[mode].includes("ripple") +
          " && p.ambient===" +
          !controls[mode].includes("ambient") +
          ")",
      ),
  );
  await popup.e('document.querySelector("#toggle").click()');
  await until(
    async () => await popup.e('document.querySelector("#toggle").getAttribute("aria-checked")==="true"'),
  );
  await closePopup(popup);
  await p.waitFor(active);
  await p.waitFor(waitIdle);
  await pause(450);
}
function world(p) {
  const context = overlayContext();
  assert.ok(context);
  return async (expression) => {
    const r = await p.send("Runtime.evaluate", { contextId: context.id, expression, returnByValue: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
}
async function trace() {
  const stats = {};
  const frames = [];
  const longFrames = [];
  let resolve;
  const done = new Promise((r) => (resolve = r));
  const listener = (m) => {
    if (m.method === "Tracing.tracingComplete") resolve();
    if (m.method !== "Tracing.dataCollected") return;
    for (const e of m.params.value) {
      if (e.name === "FramePresented" || e.name === "Display::FrameDisplayed") frames.push(e.ts / 1000);
      if (e.name === "FireAnimationFrame" && e.dur > 50000) longFrames.push(round(e.dur / 1000));
      if (
        e.ph !== "X" ||
        !/^(FunctionCall|UpdateLayoutTree|Layout|Paint|RasterTask|CompositeLayers|DrawFrame|Display::DrawAndSwap|GpuTask|FireAnimationFrame|EventDispatch|RunTask|UpdateLayerTree|Commit|BlinkGC|V8.GC|PaintImage|Canvas|Filter|PrePaint)/.test(
          e.name,
        )
      )
        continue;
      const key =
        e.name === "FunctionCall" && e.args?.data?.url?.startsWith("chrome-extension://")
          ? "extension." + e.args.data.url.split("/").pop()
          : e.name;
      const s = (stats[key] ??= { count: 0, total: 0, max: 0 });
      s.count++;
      s.total += e.dur / 1000;
      s.max = Math.max(s.max, e.dur / 1000);
    }
  };
  browser.listeners.push(listener);
  await browser.send("Tracing.start", {
    categories: "devtools.timeline,blink,cc,viz,gpu,benchmark,disabled-by-default-devtools.timeline.frame",
    options: "record-as-much-as-possible",
  });
  return async () => {
    await browser.send("Tracing.end");
    await done;
    browser.listeners.splice(browser.listeners.indexOf(listener), 1);
    for (const s of Object.values(stats)) {
      s.total = round(s.total);
      s.max = round(s.max);
    }
    const times = [...new Set(frames)].sort((a, b) => a - b);
    return { stats, longFrames, presentation: timing(times.slice(1).map((v, i) => v - times[i])) };
  };
}
async function point(p, name) {
  return await p.evaluate((name) => {
    if (name === "stream") {
      const r = document.querySelector("figure").getBoundingClientRect();
      return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)];
    }
    if (name === "fixture") return [745, 230];
    for (let y = 240; y < 620; y += 24)
      for (let x = 320; x < 970; x += 20) {
        const el = document.elementFromPoint(x, y);
        if (
          el?.matches("p,article,section,div,td,span,img,li") &&
          !el.closest("a,button,form,input,textarea,nav,[role=button],[contenteditable]")
        )
          return [x, y];
      }
    return [500, 340];
  }, name);
}
async function input(p, origin, duration, interval = 100) {
  const start = performance.now();
  let next = 0,
    n = 0;
  while (performance.now() - start < duration) {
    const t = performance.now() - start;
    await p.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: 530 + 350 * Math.sin(t * 0.006),
      y: 310 + 120 * Math.cos(t * 0.009),
    });
    if (t >= next && n < 30) {
      const x = origin[0] + ((n % 3) - 1) * 55,
        y = origin[1] + (n % 2) * 20;
      for (const type of ["mousePressed", "mouseReleased"])
        await p.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
      n++;
      next += interval;
    }
    await pause(10);
  }
  return n;
}
async function measure(p, name, mode) {
  const origin = await point(p, name);
  const run = mode === "disabled" ? null : world(p);
  const debug = run && (await run("typeof cyberpunkOverlay.debug==='function'"));
  if (debug) await run("cyberpunkOverlay.debug(true)");
  const end = await trace();
  await p.evaluate(() => {
    const sample = (window.measurement = { times: [], long: [], clicks: 0, svg: 0, eventLatency: [] });
    const observer = new PerformanceObserver((list) =>
      sample.long.push(...list.getEntries().map((e) => e.duration)),
    );
    observer.observe({ type: "longtask" });
    const events = new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        if (entry.name === "click") sample.eventLatency.push(entry.duration);
    });
    events.observe({ type: "event", durationThreshold: 16 });
    const click = (e) => {
      if (e.isTrusted && e.button === 0) sample.clicks++;
    };
    document.addEventListener("click", click, true);
    let frame = requestAnimationFrame(function tick(t) {
      sample.times.push(t);
      if (document.querySelector("svg[data-cp-overlay=filters] feDisplacementMap")) sample.svg++;
      frame = requestAnimationFrame(tick);
    });
    window.finish = () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      events.disconnect();
      document.removeEventListener("click", click, true);
      return sample;
    };
  });
  const sent = await input(p, origin, Number(process.env.MS || 3500));
  await pause(950);
  const sample = await p.evaluate(() => window.finish());
  const result = {
    sent,
    clicks: sample.clicks,
    frames: timing(sample.times.slice(1).map((x, i) => x - sample.times[i])),
    long: timing(sample.long),
    svgFrames: sample.svg,
    trace: await end(),
  };
  result.clickEventTiming = timing(sample.eventLatency);
  if (debug) {
    result.diagnostics = await run("cyberpunkOverlay.debug()");
    result.decorative = timing(result.diagnostics.decorativeMs);
    result.displacement = timing(result.diagnostics.displacementMs);
  }
  console.log(
    name,
    mode,
    JSON.stringify([result.frames, result.long, result.diagnostics?.responses, result.trace.presentation]),
  );
  return result;
}
async function soak(p) {
  const run = world(p);
  await run("cyberpunkOverlay.debug(true)");
  await p.send("Performance.enable");
  await p.send("HeapProfiler.enable");
  await p.send("DOM.enable");
  const samples = (report.soak = []);
  const start = performance.now();
  let next = 0;
  const seconds = Number(process.env.SOAK);
  let iterations = 0;
  while (performance.now() - start < seconds * 1000) {
    assert.ok(await p.evaluate(() => !document.hidden), "The browser hid the benchmark tab");
    iterations++;
    const pointAt = await point(p, "stream");
    const origin = pointAt[1] > 80 && pointAt[1] < 700 ? pointAt : [620, 320];
    await input(p, origin, 1400, 100);
    const active = await run("cyberpunkOverlay.debug()");
    assert.ok(active.pool.used <= 16 && active.samples <= 96 && active.cells <= 288);
    await p.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 610, y: 350, deltaX: 0, deltaY: 120 });
    await pause(450);
    const t = Math.round((performance.now() - start) / 1000);
    if (t >= next) {
      await p.send("HeapProfiler.collectGarbage");
      const values = Object.fromEntries(
        (await p.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]),
      );
      const counters = await p.send("Memory.getDOMCounters");
      const detached = await p.send("DOM.getDetachedDomNodes").then(
        (r) => r.detachedNodes.length,
        () => null,
      );
      const heap = await p.send("Runtime.getHeapUsage");
      const gpu = await browser.send("SystemInfo.getInfo");
      const state = await run("cyberpunkOverlay.debug()");
      const count = await p.evaluate(() => {
        const walker = document.createTreeWalker(document, NodeFilter.SHOW_ALL);
        let nodes = 1,
          text = 0;
        while (walker.nextNode()) {
          nodes++;
          if (walker.currentNode.nodeType === Node.TEXT_NODE) text++;
        }
        return [
          document.querySelectorAll("*").length,
          document.querySelectorAll("svg[data-cp-overlay=filters] filter").length,
          document.querySelectorAll("canvas[data-cp-overlay]").length,
          document.getAnimations().length,
          nodes,
          text,
        ];
      });
      const sample = {
        t,
        heap: heap.usedSize,
        embedder: heap.embedderHeapUsedSize,
        backing: heap.backingStorageSize,
        documents: counters.documents,
        nodes: counters.nodes,
        listeners: counters.jsEventListeners,
        live: count,
        layouts: values.LayoutCount,
        styles: values.RecalcStyleCount,
        js: values.ScriptDuration,
        gpuBytes: gpu.gpu.auxAttributes?.gpuMemoryUsage,
        peak: state.peak,
        eligible: state.eligible,
        responses: state.responses,
        cancelled: state.cancelled,
        expired: state.expired,
        skipped: state.skipped,
        regions: active.regions,
        cells: active.cells,
        pool: active.pool.used,
        scheduled: state.scheduled,
      };
      samples.push({ ...sample, detached, iterations, liveNodes: count[4], liveText: count[5] });
      console.log(JSON.stringify(sample));
      await save();
      next += Number(process.env.SAMPLE_SECONDS || 30);
    }
  }
  report.elapsed = round((performance.now() - start) / 1000);
  report.iterations = iterations;
  await pause(1200);
  report.idle = await run("cyberpunkOverlay.debug()");
  await save();
  for (let i = 0; i < 4; i++) {
    const popup = await open(p);
    await until(async () => await popup.e('!document.querySelector("#toggle").disabled'));
    await popup.e('document.querySelector("#toggle").click()');
    await until(async () => await popup.e('!document.querySelector("#toggle").disabled'));
    await closePopup(popup);
    await p.waitFor(() => !document.querySelector("[data-cp-overlay],[data-cp-ink]"));
    if (i !== 3) await configure(p, "all");
  }
  await p.send("HeapProfiler.collectGarbage");
  report.cleanup = await p.send("Memory.getDOMCounters");
  report.remaining = await p.evaluate(() => [
    document.querySelectorAll("[data-cp-overlay],[data-cp-ink]").length,
    document.getAnimations().length,
  ]);
  await save();
}
try {
  if (process.env.SOAK) {
    const p = await setup("stream");
    await configure(p, "all");
    await soak(p);
    await p.close();
  } else
    for (const name of (process.env.SITES || "chatgpt,wikipedia,github,stream").split(",")) {
      const modes =
        name === "stream" ? ["disabled", "theme", "trail", "ripple", "both", "ambient", "all"] : ["all"];
      for (const mode of process.env.MODES?.split(",") || modes) {
        let p;
        try {
          p = await setup(name);
          await configure(p, mode);
          report[name + "-" + mode] = await measure(p, name, mode);
        } catch (e) {
          console.error(name, mode, e.message);
          report[name + "-" + mode] = { error: e.message };
          process.exitCode = 1;
        } finally {
          if (p) await p.close();
          await save();
        }
      }
    }
} finally {
  browser.close();
  server.close();
  process.exit(process.exitCode || 0);
}
