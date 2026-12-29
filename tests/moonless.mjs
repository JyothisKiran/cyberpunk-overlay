import { browser, server, tab, closePopup, until, pause, evidence } from "./interaction.mjs";
import { click, snapshot, ready, isolated, move, press, exercise, capture } from "./theme-tools.mjs";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

const local = "http://127.0.0.1:9352/";
const sites = {
  fixture: [local, "light"],
  stream: [local + "stream.html", "dark"],
  wikipedia: ["https://en.wikipedia.org/wiki/Pencil", "light"],
  githubLight: ["https://github.com/microsoft/vscode", "light"],
  githubDark: ["https://github.com/microsoft/vscode", "dark"],
  chatgpt: ["https://chatgpt.com/", "light"],
};
const report = {};
const config = popup => popup.e('chrome.storage.local.get("overlayConfig").then(x=>x.overlayConfig.themes)');
const waitProfile = (p, name) => p.waitFor(name => document.documentElement.dataset.ml === name, name);
const motion = (p, value) => p.send("Emulation.setEmulatedMedia", {
  features: [{ name: "prefers-reduced-motion", value }],
});
const clean = () => !document.querySelector(
  "[data-ml],[data-ml-layer],[data-ml-ink],[data-ml-surface],[data-ml-source],[data-ml-backdrop],[data-ml-photo],[data-ml-logo]"
);
async function select(popup, name) {
  await click(popup, "[data-theme=" + name + "]");
  await until(() => popup.e('themeId==="' + name + '" && !document.querySelector("#toggle").disabled'));
}

async function activate(p) {
  const popup = await ready(p);
  await select(popup, "moonless");
  await click(popup, "#tune-tab");
  await click(popup, "#profiles button:nth-child(2)");
  await until(async () => (await config(popup)).moonless.preferences.profile === "Abyss");
  await click(popup, "#toggle");
  await waitProfile(p, "Abyss");
  await closePopup(popup);
  await pause(1000);
}

async function interactions(p, result) {
  const run = isolated(p);
  const center = selector => p.evaluate(selector => {
    const r = document.querySelector(selector).getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  }, selector);
  await p.evaluate(() => {
    window.nativeClicks = 0;
    document.querySelector("button").onclick = () => nativeClicks++;
  });
  await press(p, ...await center("button"));
  assert.equal(await p.evaluate(() => nativeClicks), 1);
  await press(p, ...await center("input"));
  await p.send("Input.insertText", { text: "typed normally" });
  assert.equal(await p.evaluate(() => document.querySelector("input").value), "typed normally");
  await p.evaluate(() => document.activeElement.blur());
  await pause(520);
  let maxError = 0;
  for (let i = 0; i < 24; i++) {
    const x = 340 + 12 * i, y = Math.round(150 + 22 * Math.sin(i / 4));
    await move(p, x, y);
    const { tip, samples } = await run("domOverlay.debug()");
    assert.ok(samples <= 72);
    maxError = Math.max(maxError, Math.hypot(tip[0] - x, tip[1] - y));
  }
  assert.ok(maxError <= 1);
  await p.waitFor(() => document.querySelector("[data-ml-layer=ink]"));
  let peak = 0;
  for (let i = 0; i < 10; i++) {
    await press(p, 400 + i, 180);
    const state = await run("domOverlay.debug()");
    assert.deepEqual(state.origins.at(-1), [400 + i, 180]);
    peak = Math.max(peak, state.marks);
  }
  assert.ok(peak >= 2 && peak <= 12);
  result.pointer = { maxError, responses: 10, peak };
  await p.waitFor(() => !document.querySelector("[data-ml-layer=ink]"));
  if (!process.env.NO_CAPTURE) await capture(p, "ink");
}

async function controls(p, result) {
  const popup = await ready(p);
  const before = await config(popup);
  await snapshot(popup.c, "themes");
  await click(popup, "#tune-tab");
  await snapshot(popup.c, "customize");
  assert.equal(await popup.e('document.querySelectorAll("#tune input:not([hidden] input)").length'), 24);
  await click(popup, "#profiles button:first-child");
  await waitProfile(p, "Silent");
  await move(p, 360, 180);
  await move(p, 410, 180);
  await press(p, 410, 180);
  await pause(100);
  assert.equal(await p.evaluate(() => document.querySelectorAll("[data-ml-layer]").length), 1);
  if (!process.env.NO_CAPTURE) await snapshot(p, "silent");
  await click(popup, "#profiles button:nth-child(3)");
  await waitProfile(p, "Awakened");
  if (!process.env.NO_CAPTURE) await snapshot(p, "awakened");
  for (const mode of ["grayscale", "contrast", "original"]) {
    await popup.e(`(()=>{const select=el("imageMode");select.value="${mode}";select.dispatchEvent(new Event("change"))})()`);
    await until(async () => (await config(popup)).moonless.preferences.imageMode === mode);
    await p.waitFor(mode => {
      const filter = getComputedStyle(document.querySelector("img")).filter;
      return mode === "original" ? filter === "none" : filter.includes(mode);
    }, mode);
    if (!process.env.NO_CAPTURE && mode !== "original") await snapshot(p, mode);
  }
  await popup.e('(()=>{const slider=el("brush-strength");slider.value=27;slider.dispatchEvent(new Event("input"))})()');
  await click(popup, "#smoke");
  await until(async () => (await config(popup)).moonless.preferences.effects.brush.intensity === 27);
  await p.waitFor(() => !document.querySelector("[data-ml-layer=smoke]"));
  await click(popup, "#profiles button:nth-child(2)");
  await waitProfile(p, "Abyss");
  await click(popup, "#profiles button:last-child");
  await waitProfile(p, "Custom");
  await closePopup(popup);
  const reopened = await ready(p);
  await click(reopened, "#tune-tab");
  assert.deepEqual(await reopened.e('[el("brush-strength").value, el("smoke").checked]'), ["27", false]);
  await click(reopened, "#profiles button:nth-child(2)");
  await waitProfile(p, "Abyss");
  await click(reopened, "#preview-tab");
  await snapshot(reopened.c, "preview");
  const count = await reopened.e('document.querySelectorAll("#previews button:enabled").length');
  assert.equal(count, 10);
  for (let i = 1; i <= count; i++) {
    await click(reopened, "#previews button:nth-child(" + i + ")");
    await until(() => reopened.e('!busy && el("notice").textContent.includes("Preview sent")'));
    await p.waitFor(layer => document.querySelector("[data-ml-layer=" + layer + "]"), i <= 7 ? "preview" : i === 10 ? "slash" : "ink");
    if (i === 7) await p.waitFor(() => document.querySelector("[data-ml-layer=preview][data-ml-photo=original]"));
    if (!process.env.NO_CAPTURE && (i === 5 || i === 6)) await snapshot(p, i === 5 ? "crimson" : "violet");
  }
  await motion(p, "reduce");
  await p.waitFor(() => document.querySelectorAll("[data-ml-layer]").length === 1);
  await press(p, 390, 170);
  await pause(100);
  assert.equal(await p.evaluate(() => document.getAnimations().length), 0);
  await motion(p, "no-preference");
  await p.waitFor(() => document.querySelectorAll("[data-ml-layer=smoke]").length === 2);
  await select(reopened, "cyberpunk");
  await p.waitFor(() => document.documentElement.dataset.cyberpunkDomOverlay === "active");
  assert.ok(await p.evaluate(clean));
  await select(reopened, "sketchbook");
  await p.waitFor(() => document.documentElement.dataset.sb === "Graphite");
  assert.ok(await p.evaluate(() => !document.querySelector("[data-cp-overlay],[data-cp-ink]")));
  await select(reopened, "moonless");
  await waitProfile(p, "Abyss");
  assert.ok(await p.evaluate(() => !document.querySelector("[data-sb-ink],[data-sb-layer]")));
  const after = await config(reopened);
  assert.deepEqual(after.cyberpunk, before.cyberpunk);
  assert.deepEqual(after.sketchbook, before.sketchbook);
  assert.equal(after.moonless.customPreferences.effects.brush.intensity, 27);
  await closePopup(reopened);
  const other = await tab(local);
  try {
    const second = await ready(other);
    assert.equal(await second.e("status"), "off");
    await click(second, "#toggle");
    await waitProfile(other, "Abyss");
    await closePopup(second);
    const first = await ready(p);
    await click(first, "#toggle");
    await p.waitFor(clean);
    await closePopup(first);
    assert.equal(await other.evaluate(() => document.documentElement.dataset.ml), "Abyss");
    assert.equal(await p.evaluate(() => document.getAnimations().length), 0);
  } finally {
    await other.close();
  }
  result.controls = { previews: count, presets: 4, imageModes: 3, reducedMotion: true,
    isolatedSettings: true, independentTabs: true, cleanup: true };
}

function contrast() {
  function luminance(color) {
    const channels = color.match(/\d+/g).slice(0, 3).map(v => v / 255);
    const [r,g,b] = channels.map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
    return .2126 * r + .7152 * g + .0722 * b;
  }
  return Object.fromEntries([...document.querySelectorAll("textarea,h1,h2,p,a,th,td,button,input,code,pre,pre span,strong")]
    .slice(0, 40).map(el => {
      const fg = luminance(getComputedStyle(el).color);
      let bg = el;
      while (bg && getComputedStyle(bg).backgroundColor === "rgba(0, 0, 0, 0)") bg = bg.parentElement;
      const back = luminance(getComputedStyle(bg || document.documentElement).backgroundColor);
      return [el.localName + (el.matches("pre span") ? "-syntax" : ""), +((Math.max(fg,back)+.05)/(Math.min(fg,back)+.05)).toFixed(2)];
    }));
}

async function run(name, url, scheme) {
  const p = await tab(url, scheme);
  try {
    await p.send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 820, deviceScaleFactor: 1, mobile: false });
    await p.send("Emulation.setEmulatedMedia", { features: [
      { name: "prefers-reduced-motion", value: "no-preference" }, { name: "prefers-color-scheme", value: scheme },
    ] });
    const result = report[name] = {};
    const fixture = url.startsWith(local);
    if (fixture) result.disabled = await exercise(p, false);
    const geometry = () => [...document.querySelectorAll("h1,h2,article,figure,table,form,input,button,textarea")]
      .slice(0, 16).map(el => {
        const { x,y,width,height } = el.getBoundingClientRect();
        return [x,y,width,height];
      });
    const before = await p.evaluate(geometry);
    if (name === "chatgpt" && await p.evaluate(() => /just a moment|verification/i.test(document.title) ||
        !!document.querySelector("#challenge-form,iframe[src*=challenge]"))) {
      result.state = { blocked: true, title: await p.evaluate(() => document.title) };
      console.log("ChatGPT verification page, skipping activation");
      return;
    }
    await activate(p);
    result.state = await p.evaluate(() => ({
      title: document.title, ink: document.querySelectorAll("[data-ml-ink]").length,
      background: getComputedStyle(document.body).backgroundColor,
      messages: document.querySelectorAll("[data-message-author-role]").length,
      editor: !!document.querySelector("textarea,[contenteditable=true]"),
      blocked: !!document.querySelector("#challenge-form,iframe[src*=challenge]"),
    }));
    const after = await p.evaluate(geometry);
    result.changedBoxes = before.filter((box,i) => JSON.stringify(box) !== JSON.stringify(after[i])).length;
    if (!process.env.NO_CAPTURE && name !== "chatgpt" && !result.state.blocked) await snapshot(p, name);
    if (fixture) {
      if (name === "stream") {
        await p.evaluate(() => document.querySelector("main").scrollTop = document.querySelector("main").scrollHeight);
        await pause(300);
      }
      result.contrast = await p.evaluate(contrast);
      assert.ok(Object.values(result.contrast).every(ratio => ratio >= 4.5), JSON.stringify(result.contrast));
      assert.equal(await p.evaluate(() => document.querySelector("img").naturalWidth > 0), true);
      result.enabled = await exercise(p, true, 12);
      assert.equal(result.enabled.clicks, 18);
      if (name === "fixture") {
        await interactions(p, result);
        await controls(p, result);
        assert.deepEqual(await p.evaluate(geometry), before);
      } else {
        await p.waitFor(() => document.querySelector("article:last-child strong").hasAttribute("data-ml-ink"));
        assert.ok(await p.evaluate(() => !document.querySelector("pre span[data-ml-ink],img[data-ml-photo]")));
        assert.ok(await p.evaluate(() => document.querySelectorAll("article").length > 110));
        await p.evaluate(() => {
          const chart = document.createElement("div");
          chart.id = "chart";
          chart.innerHTML = '<span>Reference</span><svg width="40" height="40"><rect fill="red" width="40" height="40"/></svg>';
          document.querySelector("article:last-child").append(chart);
        });
        await p.waitFor(() => document.querySelector("#chart span[data-ml-ink]"));
        await p.evaluate(() => document.querySelector("#chart").setAttribute("role", "img"));
        await p.waitFor(() => document.querySelector("#chart[data-ml-source]") && !document.querySelector("#chart span[data-ml-ink]"));
        assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector("#chart rect")).fill), "rgb(255, 0, 0)");
        await p.evaluate(() => document.querySelector("#chart").remove());
        await p.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 660, y: 420, deltaY: 350, deltaX: 0 });
        await p.waitFor(() => document.querySelector("main").scrollTop > 0);
        result.dynamic = true;
      }
      assert.deepEqual(p.pageErrors, []);
    }
    console.log(name, JSON.stringify(result));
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
    await writeFile(join(evidence, "moonless.json"), JSON.stringify(report, null, 2));
  }
} finally {
  browser.close();
  server.close();
  process.exit(process.exitCode || 0);
}
