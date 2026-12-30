// Compares rendered image pixels with and without a theme. The images are flat
// color patterns, so a covered, removed or filtered picture cannot pass.
// THEME is sketchbook (default) or moonless.
// REPORT=1 only lists differences, which helps when checking another version.
import { browser, server, tab, closePopup, until, pause, evidence } from "./interaction.mjs";
import { click, frames, ready, snapshot } from "./theme-tools.mjs";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const url = "http://127.0.0.1:9352/images.html";
const report = {};
const theme = process.env.THEME || "sketchbook";
// The root attribute, then preset positions in the popup. The default comes first.
const { key, presets: [base, ...others], surface, strongest } = {
  sketchbook: { key: "sb", presets: [[2, "Graphite"], [1, "Clean"], [3, "Rough"]], surface: ["aged", "paper"], strongest: "Rough" },
  moonless: { key: "ml", presets: [[2, "Abyss"], [1, "Silent"], [3, "Awakened"]], surface: ["ash", "shadow"], strongest: "Awakened" },
}[theme];
const moonless = theme === "moonless";
// These pictures are partly transparent by design, so the theme shows through.
const translucent = new Set(["opacity", "masked", "maskedImage"]);

// Average 9 × 9 pixels in the middle of each color quadrant.
async function samplePixels(data, boxes) {
  const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))]));
  const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
  ctx.drawImage(bitmap, 0, 0);
  return Object.fromEntries(boxes.map(([id, x, y]) => [id, [[38, 23], [122, 23], [38, 77], [122, 77]].map(([dx, dy]) => {
    const { data: px } = ctx.getImageData(Math.round(x + dx) - 4, Math.round(y + dy) - 4, 9, 9);
    const sum = [0, 0, 0];
    for (let i = 0; i < px.length; i++) if (i % 4 < 3) sum[i % 4] += px[i];
    return sum.map(v => Math.round(v / 81));
  })]));
}

// Moonless shades the window edges with ink on purpose. Lift those layers to
// compare the pictures themselves. `ambient` keeps them.
const lift = up => {
  const layers = window.lifted ??= [];
  if (up) for (const node of document.querySelectorAll("html > [data-ml-layer=brush], html > [data-ml-layer=smoke]")) layers.push(node), node.remove();
  else for (const node of layers.splice(0)) document.documentElement.append(node);
};

async function colors(p, selector = ".case", ambient = false) {
  if (moonless && !ambient) await p.evaluate(lift, true);
  const boxes = await p.evaluate(selector => [...document.querySelectorAll(selector)].map(el => {
    const r = el.getBoundingClientRect();
    return [el.id, r.x, r.y];
  }), selector);
  const { data } = await p.send("Page.captureScreenshot", { format: "png" });
  if (moonless && !ambient) await p.evaluate(lift, false);
  return p.evaluate(samplePixels, data, boxes);
}

// Largest channel difference between two renderings of each case.
function differences(before, after) {
  return Object.fromEntries(Object.keys(after).filter(id => before[id]).map(id => [id, Math.max(...after[id].flatMap((color, i) =>
    color.map((v, c) => Math.abs(v - before[id][i][c]))))]));
}

// Pictures fade into paper or into black, which differ by more on a light page.
const allowed = id => (translucent.has(id) ? (moonless ? 80 : 60) : 3);
function check(before, after, label, limit = allowed) {
  const changed = Object.entries(differences(before, after)).filter(([id, value]) => value > limit(id));
  for (const [id, value] of changed) console.log("  ", label, id.padEnd(20), value, JSON.stringify(before[id][0]), "->", JSON.stringify(after[id][0]));
  if (!process.env.REPORT) assert.deepEqual(changed, [], label);
  return changed.length;
}

async function preset(p, popup, index, name) {
  await click(popup, "#profiles button:nth-child(" + index + ")");
  await p.waitFor((key, name) => document.documentElement.dataset[key] === name, key, name);
  await frames(p);
}

// The DevTools diagnostic must find the cover and must not collect private data.
async function diagnostic(p) {
  const { result } = await p.send("Runtime.evaluate", { returnByValue: true, expression:
    (await readFile(new URL("./image-diagnostic.js", import.meta.url), "utf8")) +
    ';sbImage(document.querySelector("#overButton button"));sbImageReport' });
  assert.ok(result.value, "The diagnostic returned nothing");
  assert.doesNotMatch(result.value, /images\/|127\.0\.0\.1|opaque|Under a button|Open image|overButton|\bcase\b|bare/);
  return JSON.parse(result.value);
}

// Where the paper grain is cut out, as [left, top, right, bottom].
const cutOuts = () => [...document.querySelector("[data-sb-layer=paper]").style.getPropertyValue("--sb-clear")
  .matchAll(/M([\d.]+) ([\d.]+)H([\d.]+)V([\d.]+)/g)].slice(1).map(match => match.slice(1).map(Number));
const box = id => {
  const r = document.getElementById(id).getBoundingClientRect();
  return [r.left, r.top, r.right, r.bottom];
};
const touch = (a, b) => a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1;

const marks = key => [...document.querySelectorAll("*")].flatMap(el => el.getAttributeNames()).filter(name => name.startsWith("data-" + key)).length;

// Turn the optional image treatment on or off in the popup.
async function treatment(p, popup, on) {
  if (moonless) {
    await popup.e('(()=>{const s=document.querySelector("#imageMode");s.value="' + (on ? "grayscale" : "original") + '";s.dispatchEvent(new Event("change"))})()');
  } else if (await popup.e('document.querySelector("#images").checked') !== on) await click(popup, "#images");
  await p.waitFor((key, on) => Boolean(document.querySelector("[data-" + key + "-photo]")) === on, key, on);
  await frames(p);
}

async function run(scheme) {
  const p = await tab(url, scheme);
  try {
    await p.send("Emulation.setDeviceMetricsOverride", { width: 1000, height: 2100, deviceScaleFactor: 1, mobile: false });
    const result = (report[scheme] = {});
    const other = scheme === "dark" ? "light" : "dark";
    const original = {};
    for (const value of [other, scheme]) {
      await p.evaluate(value => window.setScheme(value), value);
      await pause(300);
      original[value] = await colors(p);
    }
    const popup = await ready(p);
    await click(popup, "[data-theme=" + theme + "]");
    await until(() => popup.e('themeId==="' + theme + '" && !busy'));
    await click(popup, "#toggle");
    await preset(p, popup, ...base);
    const themed = await colors(p);
    if (!process.env.NO_CAPTURE) await snapshot(p, theme + "-images-" + scheme);
    // The lazy background is still a themed placeholder at this point.
    delete themed.lazyBackground;
    result.differences = differences(original[scheme], themed);
    result.changed = check(original[scheme], themed, base[1]);
    console.log(scheme, "cases", Object.keys(themed).length, "changed", result.changed);
    if (process.env.REPORT) return closePopup(popup);
    // The ink shading may darken pictures near the edge, but never hide them.
    if (moonless) check(original[scheme], await colors(p, ".grid:first-child .case:not(#lazyBackground)", true), "with ink shading",
      id => (translucent.has(id) ? 110 : 60));

    // Decorations: a covering button keeps no surface, an ordinary one does.
    const surfaceOf = selector => p.evaluate((selector, key) => document.querySelector(selector).getAttribute("data-" + key + "-surface"), selector, key);
    assert.equal(await surfaceOf("#overButton button"), null);
    assert.equal(await surfaceOf("#button button"), surface[0]);

    for (const id of ["stickyBar", "composer"]) {
      assert.equal(await surfaceOf("#" + id), surface[1], id);
    }
    // Paper grain stays on everything that is not a visible picture.
    for (const y of moonless ? [] : [0, 60]) {
      await p.evaluate(y => { document.querySelector(".feed").scrollTop = y; }, y);
      await frames(p);
      const holes = await p.evaluate(cutOuts);
      assert.ok(holes.length > 45, "Pictures are kept clear");
      for (const id of ["stickyBar", "composer", "unseen"]) {
        const area = await p.evaluate(box, id);
        assert.ok(!holes.some(hole => touch(hole, area)), "Grain is missing on " + id);
      }
      const scene = await p.evaluate(box, "scene");
      assert.ok(holes.some(hole => touch(hole, scene)), "The scrolled picture is kept clear");
    }
    if (moonless) await p.evaluate(() => document.querySelector(".feed").scrollTo({ top: 60, behavior: "instant" }));
    const found = moonless ? null : (await diagnostic(p)).on;
    if (found) {
    assert.equal(found.picture.natural, "320x200");
    assert.deepEqual([found.overlapping[0].tag, found.overlapping[0].covers], ["button", "100%"]);
    }

    // Pictures that arrive after activation, in the steps a page really uses.
    await p.evaluate(() => window.addLate());
    await p.evaluate(() => document.querySelector("#pendingBackground").classList.remove("pending"));
    await frames(p);
    const late = await colors(p, "#lateImage, #lateStaged, #lateSource, #lazyBackground");
    const expected = Object.fromEntries(Object.keys(late).map(id => [id, original[scheme].plain]));
    check(expected, late, "late");
    result.late = late;

    // Scrolling a carousel moves pictures below the fixed paper layer.
    await p.evaluate(() => document.querySelector(".track").scrollTo({ left: 172, behavior: "instant" }));
    await frames(p);
    check({ slide2: original[scheme].slide2 }, await colors(p, "#slide2"), "carousel");
    await p.evaluate(() => document.querySelector(".track").scrollTo({ left: 0, behavior: "instant" }));

    // Every preset with the image treatment off, then on, then off again.
    for (const [index, name] of others) {
      await preset(p, popup, index, name);
      if (name === strongest) {
        await treatment(p, popup, true);
        const treated = await p.evaluate(key => [...document.querySelectorAll("[data-" + key + "-photo]")].map(el => el.closest(".case").id), key);
        assert.ok(treated.includes("picture") && treated.includes("figure") && !treated.includes("plain"), treated.join());
        const toned = await colors(p, "#picture, #plain");
        const spread = Math.max(...toned.picture[0]) - Math.min(...toned.picture[0]);
        assert.ok(spread < 60, "The image treatment still removes color, spread " + spread);
        check({ plain: original[scheme].plain }, { plain: toned.plain }, "untreated image in " + name);
        await treatment(p, popup, false);
      }
      check(original[scheme], await colors(p, ".grid:first-child .case:not(#lazyBackground), .gallery .case"), name);
    }
    await preset(p, popup, ...base);

    // The site changes between light and dark while the overlay is on.
    for (const value of [other, scheme]) {
      await p.evaluate(value => window.setScheme(value), value);
      await pause(600);
      check(original[value], await colors(p, ".grid:first-child .case:not(#lazyBackground), .gallery .case"), "site switched to " + value);
    }

    // Turning the overlay off restores the exact original.
    await click(popup, "#toggle");
    await until(() => popup.e('document.querySelector("#toggle").getAttribute("aria-checked")==="false"'));
    await closePopup(popup);
    await pause(200);
    if (!moonless) assert.ok((await diagnostic(p)).off, "The diagnostic also describes the page without the theme");
    const restored = differences(original[scheme], await colors(p, ".grid:first-child .case:not(#lazyBackground), .gallery .case"));
    assert.ok(Object.values(restored).every(value => value === 0), JSON.stringify(restored));
    assert.equal(await p.evaluate(marks, key), 0);
    assert.deepEqual(p.pageErrors, []);
    result.checks = "passed";
    console.log("PASS", scheme, "late images, carousel, presets, treatment on and off, site switching and restoration");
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
  }
} finally {
  await writeFile(join(evidence, theme + "-images.json"), JSON.stringify(report, null, 2));
  browser.close();
  server.close();
  process.exit(process.exitCode || 0);
}
