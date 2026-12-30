import { readFile, writeFile, mkdir } from "node:fs/promises";
import http from "node:http";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
const standalone = process.argv[1] === fileURLToPath(import.meta.url);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const pageHtml = await readFile(new URL("./fixture.html", import.meta.url));
const fixtureCss = await readFile(new URL("./fixture.css", import.meta.url));
const photo = process.env.PHOTO
  ? await readFile(process.env.PHOTO)
  : Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="500" height="250"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="#286783"/><stop offset="1" stop-color="#ff9565"/></linearGradient></defs><rect width="500" height="250" fill="url(#s)"/><path d="M0 70L175 190L290 90L500 198V250H0Z" fill="#09203d"/><circle cx="400" cy="75" r="42" fill="#ffefac"/></svg>',
    );
const assets = new Map();
for (const [name, type] of [
  ["fracture.html", "text/html"],
  ["fracture.css", "text/css"],
  ["stream.html", "text/html"],
  ["stream.css", "text/css"],
  ["grid.svg", "image/svg+xml"],
  ["stream.js", "text/javascript"],
  ["conversation.html", "text/html"],
  ["conversation.css", "text/css"],
  ["conversation.js", "text/javascript"],
  ["embed.html", "text/html"],
  ["drawing.svg", "image/svg+xml"],
  ["sketch.svg", "image/svg+xml"],
  ["images.html", "text/html"],
  ["images.css", "text/css"],
  ["images.js", "text/javascript"],
  ["images/opaque.png", "image/png"],
  ["images/alpha.png", "image/png"],
  ["images/clear.png", "image/png"],
  ["images/opaque.webp", "image/webp"],
  ["images/alpha.webp", "image/webp"],
]) {
  assets.set("/" + name, { type, data: await readFile(new URL("./" + name, import.meta.url)) });
}
const server = http.createServer((req, res) => {
  const path = req.url.split("?")[0];
  if (assets.has(path)) {
    const { type, data } = assets.get(path);
    res.writeHead(200, {
      "Content-Type": type,
      "Content-Security-Policy": "default-src 'none'; style-src 'self'; img-src 'self'; script-src 'self'; frame-src 'self'",
    });
    res.end(data);
    return;
  }
  if (req.url === "/fixture.css") {
    res.writeHead(200, { "Content-Type": "text/css" });
    res.end(fixtureCss);
    return;
  }
  if (req.url === "/landscape") {
    res.writeHead(200, { "Content-Type": process.env.PHOTO ? "image/jpeg" : "image/svg+xml" });
    res.end(photo);
    return;
  }
  res.writeHead(200, {
    "Content-Type": "text/html",
    "Content-Security-Policy": "default-src 'none'; style-src 'self'; img-src 'self'",
  });
  res.end(pageHtml);
});
await new Promise((r) => server.listen(Number(process.env.HTTP_PORT || 9352), "127.0.0.1", r));
const base = "http://127.0.0.1:" + (process.env.CDP_PORT || 9351);
const browserInfo = await (await fetch(base + "/json/version")).json();

const id = process.env.EXTENSION_ID;
assert.ok(id, "Set EXTENSION_ID to the unpacked extension ID from chrome://extensions");
class CDP {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.open = new Promise((res, rej) => {
      this.ws.onopen = res;
      this.ws.onerror = rej;
    });
    this.counter = 0;
    this.pending = new Map();
    this.listeners = [];
    this.ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (!m.id) {
        this.listeners.forEach((f) => f(m));
        return;
      }
      const p = this.pending.get(m.id);
      if (!p) return;
      this.pending.delete(m.id);
      if (m.error) p.reject(new Error(m.error.message));
      else p.resolve(m.result);
    };
  }
  async send(method, params = {}, sessionId) {
    await this.open;
    const id = ++this.counter;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }
  close() {
    this.ws.close();
  }
}
const browser = new CDP(browserInfo.webSocketDebuggerUrl);
const contexts = [];
const overlayContext = () => contexts.findLast((c) => c.name === "DOM Overlay" || c.name.includes("Cyberpunk"));
browser.listeners.push((m) => {
  if (m.method === "Runtime.executionContextCreated") contexts.push(m.params.context);
});

async function tab(url, scheme = "light") {
  const { targetId } = await browser.send("Target.createTarget", { url, forTab: true });
  const { sessionId: tabSession } = await browser.send("Target.attachToTarget", { targetId, flatten: true });
  const pageSession = new Promise((resolve) =>
    browser.listeners.push((m) => {
      if (
        m.sessionId === tabSession &&
        m.method === "Target.attachedToTarget" &&
        m.params.targetInfo.type === "page"
      )
        resolve(m.params);
    }),
  );
  await browser.send(
    "Target.setAutoAttach",
    { autoAttach: true, waitForDebuggerOnStart: false, flatten: true, filter: [{ type: "page" }] },
    tabSession,
  );
  const { sessionId, targetInfo } = await pageSession;
  const send = (m, p) => browser.send(m, p, sessionId);
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Emulation.setEmulatedMedia", {
    features: [
      { name: "prefers-color-scheme", value: scheme },
      { name: "prefers-reduced-motion", value: "reduce" },
    ],
  });
  const pageErrors = [];
  const listen = (m) => {
    if (
      m.sessionId === sessionId &&
      (m.method === "Runtime.exceptionThrown" ||
        (m.method === "Log.entryAdded" && /cyberpunk|violat.*style-src/i.test(m.params.entry.text)))
    )
      pageErrors.push(m.params);
  };
  browser.listeners.push(listen);
  const nav = async (url) => send("Page.navigate", { url });
  const evaluate = async (fn, ...args) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", {
      expression: `(${fn})(${args.map(JSON.stringify).join(",")})`,
      returnByValue: true,
      awaitPromise: true,
      userGesture: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const waitFor = async (fn, ...args) => {
    let result;
    for (let i = 0; i < 600; i++) {
      result = await evaluate(fn, ...args).catch(() => false);
      if (result) return result;
      await pause(20);
    }
    throw new Error("Timed out: " + fn);
  };
  const toggle = () => browser.send("Extensions.triggerAction", { id, targetId });
  const close = () => browser.send("Target.closeTarget", { targetId: targetInfo.targetId });
  const response = targetInfo;
  await waitFor(() => location.href !== "about:blank" && document.readyState === "complete");
  return { targetId, send, evaluate, waitFor, toggle, close, nav, response, pageErrors, sessionId };
}

import { join } from "node:path";
const evidence = process.env.OUTPUT || join(process.cwd(), "results");
await mkdir(evidence, { recursive: true });

const popupURL = "chrome-extension://" + id + "/popup.html";
async function open(p) {
  await p.send("Page.bringToFront");
  await pause(400);
  await p.toggle();
  for (let i = 0; i < 35; i++) {
    const t = (await (await fetch(base + "/json/list")).json()).find((x) => x.url === popupURL);
    if (t) {
      const c = new CDP(t.webSocketDebuggerUrl);
      const e = async (expression) => {
        const x = await c.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
        if (x.exceptionDetails) throw Error(JSON.stringify(x.exceptionDetails));
        return x.result.value;
      };
      await until(async () => await e('!!document.querySelector("#toggle")'));
      return { c, e, t };
    }
    await pause(50);
  }
  throw Error("Missing toolbar popup");
}
async function until(fn) {
  for (let i = 0; i < 100; i++) {
    if (await fn()) return;
    await pause(35);
  }
  throw Error("wait " + fn);
}
const closePopup = async (p) => {
  await p.e("setTimeout(()=>window.close(),30);true");
  await until(async () => !(await (await fetch(base + "/json/list")).json()).some((t) => t.id === p.t.id));
  p.c.close();
};
const active = () => document.documentElement.getAttribute("data-cyberpunk-dom-overlay") === "active";

const waitIdle = () => !document.querySelector("[data-cp-effect-phase], [data-cp-overlay=interaction]");
async function selectCyberpunk(popup) {
  await until(async () => await popup.e('!document.querySelector("#toggle").disabled'));
  if (await popup.e('typeof themeId !== "undefined" && themeId !== "cyberpunk"')) {
    await popup.e('document.querySelector("[data-theme=cyberpunk]").click()');
    await until(async () => await popup.e('themeId === "cyberpunk" && !document.querySelector("#toggle").disabled'));
  }
}
async function enable(p, profile = "Overdrive") {
  const popup = await open(p);
  await selectCyberpunk(popup);
  await popup.e(
    'document.querySelector("#profiles button:nth-child(' + (profile === "Overdrive" ? 3 : 2) + ')").click()',
  );
  await popup.e('document.querySelector("#toggle").click()');
  await until(async () => await popup.e('!document.querySelector("#toggle").disabled'));
  await closePopup(popup);
  await p.waitFor(active);
  await p.waitFor(waitIdle);
  await pause(350);
}

async function instrument(p) {
  const context = overlayContext();
  assert.ok(context, "Extension isolated world not available");
  const run = async (expression) => {
    const r = await p.send("Runtime.evaluate", { contextId: context.id, expression, returnByValue: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.text);
    return r.result.value;
  };
  // Test-only instrumentation in the isolated world. Count the first painted
  // radial gradient for each unique click origin, including lightweight waves.
  await run(`(()=>{
    if (cyberpunkOverlay.debug) cyberpunkOverlay.debug(true);
    const proto=CanvasRenderingContext2D.prototype, radial=proto.createRadialGradient;

    window.sample={clicks:[],frames:[],long:[],maxConcurrent:0,current:0};
    const record = e=>{
      if(e.isTrusted && e.button===0 && e.pointerType==="mouse")
        sample.clicks.push({x:e.clientX,y:e.clientY,time:performance.now()});
    };
    document.addEventListener("click",record,true);
    proto.createRadialGradient=function(...args){
      if(this.canvas.dataset.cpOverlay==="interaction"){
        sample.current++;
        const c=sample.clicks.find(c=>c.x===args[0]&&c.y===args[1]&&c.latency===undefined);
        if(c){c.latency=performance.now()-c.time;c.frame=sample.frames.length;}

      }
      return radial.apply(this,args);
    };
    window.observer=new PerformanceObserver(list=>sample.long.push(...list.getEntries().map(e=>e.duration)));
    observer.observe({type:"longtask"});
    window.loop=requestAnimationFrame(function tick(t){
      sample.frames.push(t);
      sample.maxConcurrent=Math.max(sample.maxConcurrent,sample.current);
      sample.current=0;
      window.loop=requestAnimationFrame(tick);
    });
    window.finishSample=()=>{
      cancelAnimationFrame(loop);
      observer.disconnect();
      document.removeEventListener("click",record,true);
      proto.createRadialGradient=radial;
      sample.displacement=cyberpunkOverlay.debug?.();
      return sample;
    };
    return true;
  })()`);
  return run;
}

function stats({ frames, clicks, long, maxConcurrent, displacement }) {
  const durations = frames
    .slice(1)
    .map((v, i) => v - frames[i])
    .sort((a, b) => a - b);
  const latency = clicks.flatMap((c) => (c.latency === undefined ? [] : [c.latency])).sort((a, b) => a - b);
  const percentile = (values, q) => Number((values[Math.floor((values.length - 1) * q)] ?? 0).toFixed(2));
  return {
    frames: durations.length,
    median: percentile(durations, 0.5),
    p95: percentile(durations, 0.95),
    p99: percentile(durations, 0.99),
    slowest: percentile(durations, 1),
    overBudget: durations.filter((v) => v > 16.75).length,
    over33: durations.filter((v) => v > 33.3).length,
    longTasks: long,
    clicks: clicks.length,
    decorative: latency.length,
    responses: displacement?.responses ?? null,
    eligible: displacement?.eligible ?? null,
    peakDisplacement: displacement?.peak ?? null,
    skipped: displacement?.skipped ?? null,
    cancelled: displacement?.cancelled ?? null,
    expired: displacement?.expired ?? null,
    displacementP95: displacement
      ? percentile(
          displacement.displacementMs.sort((a, b) => a - b),
          0.95,
        )
      : null,
    medianLatency: percentile(latency, 0.5),
    p95Latency: percentile(latency, 0.95),
    maxConcurrent,
  };
}

async function exercise(p, name, ambient) {
  const move = (x, y) => p.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  const click = async (x, y) => {
    for (const type of ["mousePressed", "mouseReleased"]) {
      await p.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    }
  };
  const points = await p.evaluate(() => {
    const safe = [];
    for (let y = 192; y < innerHeight - 40; y += 6)
      for (let x = 5; x < innerWidth - 30; x += 7) {
        const el = document.elementFromPoint(x, y);
        if (
          el &&
          el.matches("main,body,div,section,article,p,span,figure,img,td,th,h1,h2,h3") &&
          !el.closest(
            "a,button,form,input,select,textarea,[role=button],[role=link],[contenteditable],summary,nav,header",
          )
        )
          safe.push([x, y]);
      }
    return safe;
  });
  assert.ok(points.length >= 30);
  const run = await instrument(p);
  const start = performance.now();
  let next = 0,
    n = 0;
  while (performance.now() - start < 10000) {
    const t = performance.now() - start;
    const speed = t < 2500 ? 0.001 : t < 5000 ? 0.004 : 0.009;
    await move(525 + 360 * Math.sin(t * speed), 280 + 110 * Math.cos(t * 0.006));
    if (t >= next && n < 30) {
      const [x, y] = points[Math.floor(((n + 1) * points.length) / 32)];
      await click(x, y);
      n++;
      next = n < 10 ? 200 * n : 2000 + 100 * (n - 10);
    }
    await pause(10);
  }
  await pause(950);
  await p.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 510, y: 412, deltaY: 180, deltaX: 0 });
  await pause(350);
  const raw = await run("finishSample()");
  const result = stats(raw);
  console.log(name, ambient, JSON.stringify(result));
  if (!process.env.BASELINE) {
    assert.equal(result.decorative, result.clicks, "Unmatched decorative origins");
    assert.ok(result.peakDisplacement >= 3, "Expected overlapping DOM displacement");
  }
  assert.ok(!p.pageErrors.length, JSON.stringify(p.pageErrors).slice(0, 500));
  return result;
}

async function exerciseProfiles(p) {
  const popup = await open(p);
  await until(async () => await popup.e('!document.querySelector("#toggle").disabled'));
  const select = async (index, profile) => {
    await popup.e('document.querySelector("#profiles button:nth-child(' + index + ')").click()');
    await p.waitFor((name) => document.documentElement.dataset.cpFxPreset === name, profile);
  };
  await select(1, "Minimal");
  assert.equal(
    await popup.e('document.querySelector("#trail").checked || document.querySelector("#ripple").checked'),
    false,
  );
  await select(2, "Balanced");
  assert.equal(await popup.e('document.querySelector("#ripple-intensity").value'), "45");
  await popup.e('document.querySelector("#ripple").click()');
  await p.waitFor(() => document.documentElement.dataset.cpFxPreset === "Custom");
  await popup.e('document.querySelector("#restore").click()');
  await p.waitFor(() => document.documentElement.dataset.cpFxPreset === "Overdrive");
  await closePopup(popup);
  await p.waitFor(waitIdle);
  await p.evaluate(() => window.scrollTo(0, 180));
  await p.waitFor(() => scrollY === 180);
  await pause(100);
  const click = async () => {
    for (const type of ["mousePressed", "mouseReleased"]) {
      await p.send("Input.dispatchMouseEvent", { type, x: 325, y: 255, button: "left", clickCount: 1 });
    }
  };
  // Same-origin clicks need a different probe from the unique-origin benchmark.
  // Count simultaneous rings, then interrupt the active sequence by scrolling.
  const run = await instrument(p);
  for (let i = 0; i < 6; i++) {
    await click();
    await pause(75);
  }
  await p.waitFor(() => !!document.querySelector("svg[data-cp-overlay=filters]"));
  const peak = await run("finishSample().displacement");
  assert.equal(peak.responses, 6, "Repeated clicks at the same point should displace content");
  assert.ok(peak.peak >= 3, "At least three overlapping displacement vectors");
  assert.equal(peak.cancelled, 0);
  await p.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 510, y: 412, deltaY: -180, deltaX: 0 });
  await p.waitFor(
    () =>
      scrollY === 0 && !document.querySelector("[data-cp-overlay=interaction],svg[data-cp-overlay=filters]"),
  );
  await p.send("Emulation.setDeviceMetricsOverride", {
    width: 1050,
    height: 720,
    deviceScaleFactor: 2,
    mobile: false,
  });
  await p.waitFor(() => innerWidth === 1050 && Math.abs(devicePixelRatio - 2) < 0.001);
  await pause(100);
  await click();
  await p.waitFor(() => document.querySelector("[data-cp-overlay=interaction]")?.width === 1575);
  await p.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });
  await p.waitFor(
    () => !document.querySelector("[data-cp-overlay=interaction],svg[data-cp-overlay=filters]"),
  );
  await click();
  await pause(100);
  assert.ok(await p.evaluate(waitIdle));
  const shortcut = async () => {
    for (const type of ["rawKeyDown", "keyUp"]) {
      await p.send("Input.dispatchKeyEvent", {
        type,
        key: "Y",
        code: "KeyY",
        modifiers: 9,
        windowsVirtualKeyCode: 89,
        nativeVirtualKeyCode: 89,
      });
    }
  };
  for (let i = 0; i < 5; i++) await shortcut();
  await p.waitFor(() => !document.querySelector("[data-cp-overlay]"));
  await pause(500);
  assert.deepEqual(
    await p.evaluate(() => [
      document.querySelectorAll("[data-cp-overlay],[data-cp-ink]").length,
      document.getAnimations().length,
    ]),
    [0, 0],
  );
  assert.ok(!p.pageErrors.length);
  console.log("PASS profiles, same-origin clicks, scrolling, resize, DPR, reduced motion and rapid toggles");
}

async function capture(p) {
  const directory = join(evidence, "frames");
  await mkdir(directory, { recursive: true });
  const writes = [];
  browser.listeners.push((m) => {
    if (m.method !== "Page.screencastFrame") return;
    browser.send("Page.screencastFrameAck", { sessionId: m.params.sessionId }, m.sessionId);
    const file = String(writes.length + 1).padStart(4, "0") + ".jpg";
    writes.push(writeFile(join(directory, file), Buffer.from(m.params.data, "base64")));
  });
  await p.send("Page.startScreencast", { format: "jpeg", quality: 93, everyNthFrame: 1 });
  const started = performance.now();
  const clicks = [
    [325, 265],
    [530, 355],
    [769, 225],
  ];
  let next = 0;
  while (performance.now() - started < 1400) {
    const t = performance.now() - started;
    await p.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: 550 + 440 * Math.sin(t * 0.005),
      y: 310 + 160 * Math.cos(t * 0.009),
    });
    if (next < clicks.length && t > 350 + next * 120) {
      const [x, y] = clicks[next++];
      for (const type of ["mousePressed", "mouseReleased"]) {
        await p.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
      }
    }
    await pause(10);
  }
  await p.send("Page.stopScreencast");
  await Promise.all(writes);
}

export { browser, server, tab, open, closePopup, until, enable, selectCyberpunk, active, waitIdle, pause, overlayContext, evidence };
const report = {};
try {
  if (standalone)
    for (const [name, url, scheme] of [
      ["fixture", "http://127.0.0.1:9352/", "light"],
      ["wikipedia", "https://en.wikipedia.org/wiki/Cyberpunk", "light"],
      ["github", "https://github.com/microsoft/vscode", "dark"],
    ]) {
      if (process.env.SITE && name !== process.env.SITE) continue;
      for (const ambient of name === "fixture" ? [true, false] : [true]) {
        const p = await tab(url, scheme);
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
        await enable(p);
        if (process.env.CAPTURE && name === "fixture" && ambient) {
          await capture(p);
          await p.close();
          break;
        }
        if (!ambient) {
          const a = await open(p);
          await until(async () => await a.e('!document.querySelector("#toggle").disabled'));
          await a.e('document.querySelector("#ambient").click()');
          await p.waitFor(() => document.documentElement.getAttribute("data-cp-fx-preset") === "Custom");
          await closePopup(a);
        }
        report[name + (ambient ? "" : "-quiet")] = await exercise(p, name, ambient);
        const output = join(evidence, (process.env.RUN || "benchmark") + ".json");
        const previous = process.env.SITE ? await readFile(output, "utf8").then(JSON.parse, () => ({})) : {};
        await writeFile(output, JSON.stringify({ ...previous, ...report }, null, 2));
        if (name === "fixture" && !ambient && !process.env.BASELINE) await exerciseProfiles(p);
        await p.close();
      }
    }
} catch (e) {
  console.error(e.stack);
  process.exitCode = 1;
} finally {
  if (standalone) {
    browser.close();
    server.close();
    process.exit(process.exitCode ?? 0);
  }
}
