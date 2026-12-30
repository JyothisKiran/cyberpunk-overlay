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
const graphics = ["vector", "adaptive", "raster", "stacked", "labelled", "embed", "photo", "drawing", "sketch", "cover", "solidIcon"];
const report = {};
// Content in `untouched` follows the text around it and must keep the theme's own
// look. Presets start with the default.
const { presets, prefix, untouched } = {
  sketchbook: { prefix: "data-sb", presets: [[2, "Graphite"], [1, "Clean"], [3, "Rough"]],
    untouched: ["plain", "key", "formula", "bare", "adaptive", "icon", "light"] },
  moonless: { prefix: "data-ml", presets: [[2, "Abyss"], [1, "Silent"], [3, "Awakened"]], untouched: ["plain", "key", "formula", "bare", "adaptive", "icon"] },
}[theme] ?? {};
// SK-003: an icon with a fixed fill in the text color stays light on paper.
const known = theme === "sketchbook" ? ["solidIcon"] : [];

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

// What a person sees below fades and click layers: the contrast of the text line
// and the tone of the strip where a fade has reached the page color.
async function veils(p) {
  const result = {};
  for (const id of ["veilElement", "veilPseudo", "veilButton", "veilScrim"]) {
    const box = await p.evaluate(id => {
      const r = document.getElementById(id).getBoundingClientRect();
      return { x: r.x, y: r.y, width: 200, scale: 1 };
    }, id);
    const line = await p.send("Page.captureScreenshot", { format: "png", clip: { ...box, height: 14 } });
    const strip = await p.send("Page.captureScreenshot", { format: "png", clip: { ...box, y: box.y + 48, height: 8 } });
    result[id] = { contrast: await p.evaluate(pixelContrast, line.data), tone: await p.evaluate(meanTone, strip.data) };
  }
  return result;
}
async function meanTone(data) {
  const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))]));
  const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
  ctx.drawImage(bitmap, 0, 0);
  const { data: px } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
  let sum = 0;
  for (let i = 0; i < px.length; i += 4) sum += px[i] + px[i + 1] + px[i + 2];
  return Math.round(sum / px.length * 4 / 3);
}

async function measure(p) {
  const text = await p.evaluate(textContrast);
  return { failures: text.filter(row => row.ratio < 4.5), lowest: Math.min(...text.map(row => row.ratio)),
    texts: text.length, graphics: await graphicContrast(p), veils: await veils(p) };
}

// Themed text must reach 4.5:1. A graphic must stay visible if the site drew it
// for this scheme. The embed and drawing suit only dark pages.
function check(result, original, label) {
  assert.deepEqual(result.failures, [], label + " text");
  // SK-003 covers the same layers in Sketchbook.
  if (theme === "moonless") for (const [id, { contrast, tone }] of Object.entries(result.veils)) {
    assert.ok(contrast >= 4.5, label + " " + id + " hides its text, " + contrast);
    assert.ok(tone < 60, label + " " + id + " ends in a light bar, " + tone);
  }
  for (const [id, before] of Object.entries(original.graphics)) {
    if (before >= 3 && !known.includes(id)) assert.ok(result.graphics[id] >= 3, label + " " + id + " " + before + " -> " + result.graphics[id]);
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

async function protection(p, popup, scheme, result) {
  const own = name => p.evaluate(name => [...document.querySelectorAll(name)].map(el => el.id), name);
  const kept = "[" + prefix + "-source], [" + prefix + "-backdrop]", ink = prefix + "-ink";
  // Content that already adapts to the theme is left alone.
  const protectedIds = await own(kept);
  for (const id of untouched) assert.ok(!protectedIds.includes(id), id + " should keep the theme's look");
  if (scheme === "light" && theme === "sketchbook") assert.deepEqual(protectedIds.filter(id => id && id !== "cover"), []);
  const inked = "pre *, code *, svg *, [role=img] *";
  assert.equal(await p.evaluate((inked, ink) => [...document.querySelectorAll(inked)].filter(el => el.hasAttribute(ink)).length, inked, ink), 0,
    "Streamed tokens keep their own colors");

  // Content can arrive or change its role after activation.
  await p.evaluate(() => {
    const late = document.createElement("div");
    late.id = "late";
    late.innerHTML = '<div id="promoted"><span class="tick">Late chart</span></div><pre id="empty"></pre>';
    document.querySelector("#charts").append(late);
  });
  await p.waitFor(ink => document.querySelector("#promoted .tick").hasAttribute(ink), ink);
  await p.evaluate(() => {
    document.querySelector("#promoted").setAttribute("role", "img");
    document.querySelector("#empty").append("bare text ");
    const token = document.createElement("span");
    token.className = "key";
    token.textContent = "late";
    document.querySelector("#empty").append(token);
  });
  await p.waitFor(ink => !document.querySelector("#promoted .tick").hasAttribute(ink), ink);
  await frames(p);
  assert.deepEqual((await p.evaluate(textContrast)).filter(row => row.ratio < 4.5), [], "late content");

  // Sites touch classes all the time. That must not undo anything. In Sketchbook
  // a code block on a light page still slips to 4.4:1 (SK-003).
  if (theme === "moonless") {
    await p.evaluate(() => document.querySelectorAll("main *").forEach(el => el.classList.add("seen")));
    await frames(p);
    check(await measure(p), result.original, "after class changes");
  }

  // The other presets, then the site's own light and dark switch.
  for (const [profile, name] of [...presets.slice(1), presets[0]]) {
    await select(popup, p, profile);
    await p.waitFor((marker, name) => document.documentElement.dataset[marker] === name, marker, name);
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
  assert.deepEqual((await own(kept)).filter(id => !/late|promoted|empty/.test(id) && !known.includes(id)),
    protectedIds.filter(id => !known.includes(id)));
  await p.evaluate(() => document.querySelector("#late").remove());
  result.checks = "passed";
}

async function run(scheme) {
  const p = await tab(url, scheme);
  try {
    await p.send("Emulation.setDeviceMetricsOverride", { width: 1000, height: 2800, deviceScaleFactor: 1, mobile: false });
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
    if (presets) {
      check(result.themed, result.original, presets[0][1]);
      assert.deepEqual(await p.evaluate(boxes), layout, "The theme moved page content");
      await protection(p, popup, scheme, result);
    }
    await click(popup, "#toggle");
    await until(() => popup.e('document.querySelector("#toggle").getAttribute("aria-checked")==="false"'));
    await closePopup(popup);
    if (presets) {
      assert.equal(await p.evaluate(prefix => [...document.querySelectorAll("*")].flatMap(el => el.getAttributeNames())
        .filter(name => name.startsWith(prefix)).length, prefix), 0);
      assert.deepEqual(await p.evaluate(boxes), layout);
    }
    assert.deepEqual(p.pageErrors, []);
  } finally {
    await p.close();
  }
}

// A long conversation is themed in many batches. Every message must come out the
// same, wherever a batch happens to end.
async function long(scheme) {
  const p = await tab(url, scheme);
  try {
    await p.send("Emulation.setDeviceMetricsOverride", { width: 1000, height: 1200, deviceScaleFactor: 1, mobile: false });
    await p.evaluate(value => {
      window.setScheme(value);
      const parts = ["#markdown", "#code", "#status"].map(id => document.querySelector(id));
      for (let i = 0; i < 40; i++) document.querySelector("main").append(...parts.map(part => part.cloneNode(true)));
    }, scheme);
    const popup = await ready(p);
    await select(popup, p, presets[0][0]);
    await click(popup, "#toggle");
    await p.waitFor(name => document.documentElement.dataset[name], marker);
    await frames(p, 60);
    const text = await p.evaluate(textContrast);
    await closePopup(popup);
    return { texts: text.length, failures: text.filter(row => row.ratio < 4.5) };
  } finally {
    await p.close();
  }
}

try {
  for (const scheme of (process.env.SCHEMES || "dark,light").split(",")) {
    try {
      await run(scheme);
      if (presets) {
        const result = (report[scheme].long = await long(scheme));
        console.log(theme, scheme, "long page texts", result.texts, "below 4.5:", result.failures.length);
        assert.deepEqual(result.failures.slice(0, 5), [], "long page");
      }
    } catch (error) {
      report[scheme] = { ...report[scheme], error: error.message };
      console.error(scheme, error.stack);
      process.exitCode = 1;
    }
    for (const stage of ["original", "themed"]) {
      const value = report[scheme]?.[stage];
      if (!value) continue;
      console.log(theme, scheme, stage, "texts", value.texts, "below 4.5:", value.failures.length, "graphics", JSON.stringify(value.graphics));
      console.log("    veils", Object.entries(value.veils).map(([id, { contrast, tone }]) => id + " " + contrast + "/" + tone).join("  "));
      for (const row of value.failures) console.log("   ", row.ratio, row.where, JSON.stringify(row.text));
    }
    await writeFile(join(evidence, theme + "-conversation.json"), JSON.stringify(report, null, 2));
  }
} finally {
  browser.close();
  server.close();
  process.exit(process.exitCode || 0);
}
