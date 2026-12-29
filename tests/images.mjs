// Compares rendered image pixels with and without Sketchbook. The images are
// flat color patterns, so a covered, removed or filtered picture cannot pass.
// REPORT=1 only lists differences, which helps when checking another version.
import { browser, server, tab, closePopup, until, pause, evidence } from "./interaction.mjs";
import { click, frames, ready, snapshot } from "./theme-tools.mjs";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const url = "http://127.0.0.1:9352/images.html";
const report = {};
// These pictures are partly transparent by design, so paper shows through.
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

async function colors(p, selector = ".case") {
  const boxes = await p.evaluate(selector => [...document.querySelectorAll(selector)].map(el => {
    const r = el.getBoundingClientRect();
    return [el.id, r.x, r.y];
  }), selector);
  const { data } = await p.send("Page.captureScreenshot", { format: "png" });
  return p.evaluate(samplePixels, data, boxes);
}

// Largest channel difference between two renderings of each case.
function differences(before, after) {
  return Object.fromEntries(Object.keys(after).filter(id => before[id]).map(id => [id, Math.max(...after[id].flatMap((color, i) =>
    color.map((v, c) => Math.abs(v - before[id][i][c]))))]));
}

const allowed = id => (translucent.has(id) ? 60 : 3);
function check(before, after, label) {
  const changed = Object.entries(differences(before, after)).filter(([id, value]) => value > allowed(id));
  for (const [id, value] of changed) console.log("  ", label, id.padEnd(20), value, JSON.stringify(before[id][0]), "->", JSON.stringify(after[id][0]));
  if (!process.env.REPORT) assert.deepEqual(changed, [], label);
  return changed.length;
}

async function preset(p, popup, index, name) {
  await click(popup, "#profiles button:nth-child(" + index + ")");
  await p.waitFor(name => document.documentElement.dataset.sb === name, name);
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

const marks = () => [...document.querySelectorAll("*")].flatMap(el => el.getAttributeNames()).filter(name => name.startsWith("data-sb")).length;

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
    await click(popup, "[data-theme=sketchbook]");
    await until(() => popup.e('themeId==="sketchbook" && !busy'));
    await click(popup, "#profiles button:nth-child(2)");
    await click(popup, "#toggle");
    await p.waitFor(() => document.documentElement.dataset.sb === "Graphite");
    await frames(p);
    const themed = await colors(p);
    if (!process.env.NO_CAPTURE) await snapshot(p, "images-" + scheme);
    // The lazy background is still a themed placeholder at this point.
    delete themed.lazyBackground;
    result.differences = differences(original[scheme], themed);
    result.changed = check(original[scheme], themed, "Graphite");
    console.log(scheme, "cases", Object.keys(themed).length, "changed", result.changed);
    if (process.env.REPORT) return closePopup(popup);

    // Decorations: a covering button keeps no surface, an ordinary one does.
    assert.equal(await p.evaluate(() => document.querySelector("#overButton button").hasAttribute("data-sb-surface")), false);
    assert.equal(await p.evaluate(() => document.querySelector("#button button").getAttribute("data-sb-surface")), "aged");

    for (const id of ["stickyBar", "composer"]) {
      assert.equal(await p.evaluate(id => document.getElementById(id).getAttribute("data-sb-surface"), id), "paper", id);
    }
    // Grain stays on everything that is not a visible picture.
    for (const y of [0, 60]) {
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
    const found = (await diagnostic(p)).on;
    assert.equal(found.picture.natural, "320x200");
    assert.deepEqual([found.overlapping[0].tag, found.overlapping[0].covers], ["button", "100%"]);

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
    for (const [index, name] of [[1, "Clean"], [3, "Rough"]]) {
      await preset(p, popup, index, name);
      if (name === "Rough") {
        const treated = await p.evaluate(() => [...document.querySelectorAll("[data-sb-photo]")].map(el => el.closest(".case").id));
        assert.ok(treated.includes("picture") && treated.includes("figure") && !treated.includes("plain"), treated.join());
        const toned = await colors(p, "#picture, #plain");
        const spread = Math.max(...toned.picture[0]) - Math.min(...toned.picture[0]);
        assert.ok(spread < 60, "The image treatment still removes color, spread " + spread);
        check({ plain: original[scheme].plain }, { plain: toned.plain }, "untreated image in Rough");
        await click(popup, "#images");
        await p.waitFor(() => !document.querySelector("[data-sb-photo]"));
        await frames(p);
      }
      check(original[scheme], await colors(p, ".grid:first-child .case:not(#lazyBackground), .gallery .case"), name);
    }
    await preset(p, popup, 2, "Graphite");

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
    assert.ok((await diagnostic(p)).off, "The diagnostic also describes the page without the theme");
    const restored = differences(original[scheme], await colors(p, ".grid:first-child .case:not(#lazyBackground), .gallery .case"));
    assert.ok(Object.values(restored).every(value => value === 0), JSON.stringify(restored));
    assert.equal(await p.evaluate(marks), 0);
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
  await writeFile(join(evidence, "images.json"), JSON.stringify(report, null, 2));
  browser.close();
  server.close();
  process.exit(process.exitCode || 0);
}
