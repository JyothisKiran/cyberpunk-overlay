// Readability of a chat-style page: Markdown, code, streaming tokens, charts,
// embeds and images. Run it in both schemes because sites pair their colors
// with their own background. THEME and SCHEMES narrow a run.
import { browser, server, tab, closePopup, until, pause, evidence } from "./interaction.mjs";
import { click, frames, ready, snapshot } from "./theme-tools.mjs";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

const url = "http://127.0.0.1:9352/conversation.html";
const theme = process.env.THEME || "sketchbook";
const marker = { sketchbook: "sb", moonless: "ml", cyberpunk: "cyberpunkDomOverlay" }[theme];
const graphics = ["vector", "adaptive", "raster", "stacked", "labelled", "embed", "photo", "drawing", "cover"];
const report = {};

// Contrast of each text element against the backgrounds that really paint
// behind it. Text over a picture is left to the pixel check.
function textContrast() {
  const pixel = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
  const parse = value => {
    pixel.clearRect(0, 0, 1, 1);
    pixel.fillStyle = value;
    pixel.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = pixel.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const over = (front, back) => front.slice(0, 3).map((v, i) => v * front[3] + back[i] * (1 - front[3])).concat(1);
  const luminance = color => {
    const [r, g, b] = color.map(v => v / 255).map(v => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4));
    return .2126 * r + .7152 * g + .0722 * b;
  };
  const results = [];
  for (const el of document.querySelectorAll("header, header *, main *")) {
    if (el.namespaceURI !== "http://www.w3.org/1999/xhtml" && el.namespaceURI !== "http://www.w3.org/1998/Math/MathML") continue;
    if (![...el.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.data.trim())) continue;
    if (el.closest("#cover")) continue;
    const css = getComputedStyle(el);
    const layers = [];
    for (let node = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.backgroundClip === "text") continue;
      const color = parse(style.backgroundColor);
      if (color[3]) layers.push(color);
      if (color[3] === 1) break;
    }
    const back = layers.reverse().reduce((under, layer) => over(layer, under), [255, 255, 255, 1]);
    const front = over(parse(css.webkitTextFillColor), back);
    const [a, b] = [luminance(front), luminance(back)];
    const owner = el.closest("[id]");
    results.push({ where: owner.id + " " + el.localName + (el.className ? "." + el.className : ""),
      text: el.textContent.trim().slice(0, 24), ratio: +((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toFixed(2) });
  }
  return results;
}

// Contrast between the most common tone and the most distinct 0.5% of pixels.
async function pixelContrast(data) {
  const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))]));
  const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
  ctx.drawImage(bitmap, 0, 0);
  const { data: px } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
  const bins = new Uint32Array(256);
  const linear = v => ((v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  // Square root spacing keeps detail in the dark range.
  for (let i = 0; i < px.length; i += 4) {
    bins[Math.round(Math.sqrt(.2126 * linear(px[i]) + .7152 * linear(px[i + 1]) + .0722 * linear(px[i + 2])) * 255)]++;
  }
  const tone = i => (i / 255) ** 2;
  const ratio = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
  const mode = bins.indexOf(Math.max(...bins));
  const share = px.length / 4 * .005;
  let low = 0, high = 255;
  for (let sum = 0; (sum += bins[low]) < share; ) low++;
  for (let sum = 0; (sum += bins[high]) < share; ) high--;
  return +Math.max(ratio(tone(mode), tone(low)), ratio(tone(mode), tone(high))).toFixed(2);
}

async function graphicContrast(p) {
  const result = {};
  for (const id of graphics) {
    const clip = await p.evaluate(id => {
      const r = document.getElementById(id).getBoundingClientRect();
      return { x: r.x + 2, y: r.y + 2, width: r.width - 4, height: r.height - 4, scale: 1 };
    }, id);
    const { data } = await p.send("Page.captureScreenshot", { format: "png", clip });
    result[id] = await p.evaluate(pixelContrast, data);
  }
  return result;
}

async function measure(p) {
  const text = await p.evaluate(textContrast);
  return { failures: text.filter(row => row.ratio < 4.5), lowest: Math.min(...text.map(row => row.ratio)),
    texts: text.length, graphics: await graphicContrast(p) };
}

// Themed text must reach 4.5:1. A graphic must stay visible if the site drew it
// for this scheme. The embed and drawing suit only dark pages.
function check(result, original, label) {
  assert.deepEqual(result.failures, [], label + " text");
  for (const [id, before] of Object.entries(original.graphics)) {
    if (before >= 3) assert.ok(result.graphics[id] >= 3, label + " " + id + " " + before + " -> " + result.graphics[id]);
  }
}

async function select(popup, p, profile) {
  await click(popup, "[data-theme=" + theme + "]");
  await until(() => popup.e('themeId==="' + theme + '" && !busy'));
  await click(popup, "#profiles button:nth-child(" + profile + ")");
}

const boxes = () => [...document.querySelectorAll("main *")].filter(el => !el.closest("#live, h2, #cover")).map(el => {
  const r = el.getBoundingClientRect();
  return [el.localName, el.id, ...[r.x, r.y, r.width, r.height].map(v => Math.round(v * 10) / 10)].join(" ");
});

async function sketchbook(p, popup, scheme, result) {
  const own = name => p.evaluate(name => [...document.querySelectorAll(name)].map(el => el.id), name);
  // Content that already adapts to ink and paper is left alone.
  const protectedIds = await own("[data-sb-source], [data-sb-backdrop]");
  for (const id of ["plain", "key", "formula", "bare", "adaptive", "icon", "light"]) {
    assert.ok(!protectedIds.includes(id), id + " should keep the paper look");
  }
  if (scheme === "light") assert.deepEqual(protectedIds.filter(id => id && id !== "cover"), []);
  const inked = "pre *, code *, svg *, [role=img] *";
  assert.equal(await p.evaluate(inked => [...document.querySelectorAll(inked)].filter(el => el.hasAttribute("data-sb-ink")).length, inked), 0,
    "Streamed tokens keep their own colors");

  // Content can arrive or change its role after activation.
  await p.evaluate(() => {
    const late = document.createElement("div");
    late.id = "late";
    late.innerHTML = '<div id="promoted"><span class="tick">Late chart</span></div><pre id="empty"></pre>';
    document.querySelector("#charts").append(late);
  });
  await p.waitFor(() => document.querySelector("#promoted .tick").hasAttribute("data-sb-ink"));
  await p.evaluate(() => {
    document.querySelector("#promoted").setAttribute("role", "img");
    document.querySelector("#empty").append("bare text ");
    const token = document.createElement("span");
    token.className = "key";
    token.textContent = "late";
    document.querySelector("#empty").append(token);
  });
  await p.waitFor(() => !document.querySelector("#promoted .tick").hasAttribute("data-sb-ink"));
  await frames(p);
  assert.deepEqual((await p.evaluate(textContrast)).filter(row => row.ratio < 4.5), [], "late content");

  // The other presets, then the site's own light and dark switch.
  for (const [profile, name] of [[1, "Clean"], [3, "Rough"], [2, "Graphite"]]) {
    await select(popup, p, profile);
    await p.waitFor(name => document.documentElement.dataset.sb === name, name);
    await frames(p);
    check(await measure(p), result.original, name);
  }
  const other = scheme === "dark" ? "light" : "dark";
  for (const next of [other, scheme]) {
    await p.evaluate(value => window.setScheme(value), next);
    await pause(500);
    const text = (await p.evaluate(textContrast)).filter(row => row.ratio < 4.5);
    assert.deepEqual(text, [], "after switching the site to " + next);
  }
  assert.deepEqual((await own("[data-sb-source], [data-sb-backdrop]")).filter(id => !/late|promoted|empty/.test(id)), protectedIds);
  await p.evaluate(() => document.querySelector("#late").remove());
  result.checks = "passed";
}

async function run(scheme) {
  const p = await tab(url, scheme);
  try {
    await p.send("Emulation.setDeviceMetricsOverride", { width: 1000, height: 2100, deviceScaleFactor: 1, mobile: false });
    // The page loads before the emulated color scheme applies.
    await p.evaluate(value => window.setScheme(value), scheme);
    const result = (report[scheme] = {});
    result.original = await measure(p);
    const layout = await p.evaluate(boxes);
    const popup = await ready(p);
    await select(popup, p, 2);
    await click(popup, "#toggle");
    await until(() => popup.e('document.querySelector("#toggle").getAttribute("aria-checked")==="true"'));
    await p.waitFor(name => document.documentElement.dataset[name], marker);
    // The stream ends after about three seconds. Let the last tokens settle.
    await p.waitFor(() => document.querySelectorAll("#live span").length === 24);
    await frames(p);
    result.themed = await measure(p);
    if (!process.env.NO_CAPTURE) await snapshot(p, theme + "-" + scheme);
    if (theme === "sketchbook") {
      check(result.themed, result.original, "Graphite");
      assert.deepEqual(await p.evaluate(boxes), layout, "The theme moved page content");
      await sketchbook(p, popup, scheme, result);
    }
    await click(popup, "#toggle");
    await until(() => popup.e('document.querySelector("#toggle").getAttribute("aria-checked")==="false"'));
    await closePopup(popup);
    if (theme === "sketchbook") {
      assert.equal(await p.evaluate(() => [...document.querySelectorAll("*")].flatMap(el => el.getAttributeNames())
        .filter(name => name.startsWith("data-sb")).length), 0);
      assert.deepEqual(await p.evaluate(boxes), layout);
    }
    assert.deepEqual(p.pageErrors, []);
  } finally {
    await p.close();
  }
}

try {
  for (const scheme of (process.env.SCHEMES || "dark,light").split(",")) {
    try {
      await run(scheme);
    } catch (error) {
      report[scheme] = { ...report[scheme], error: error.message };
      console.error(scheme, error.stack);
      process.exitCode = 1;
    }
    for (const stage of ["original", "themed"]) {
      const value = report[scheme]?.[stage];
      if (!value) continue;
      console.log(theme, scheme, stage, "texts", value.texts, "below 4.5:", value.failures.length, "graphics", JSON.stringify(value.graphics));
      for (const row of value.failures) console.log("   ", row.ratio, row.where, JSON.stringify(row.text));
    }
    await writeFile(join(evidence, theme + "-conversation.json"), JSON.stringify(report, null, 2));
  }
} finally {
  browser.close();
  server.close();
  process.exit(process.exitCode || 0);
}
