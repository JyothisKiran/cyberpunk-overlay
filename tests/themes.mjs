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
  selectCyberpunk,
  evidence,
} from "./interaction.mjs";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

const url = "http://127.0.0.1:9352/";
const ready = async (p) => {
  const popup = await open(p);
  await until(() => popup.e('!document.querySelector("#toggle").disabled'));
  return popup;
};
const click = (popup, selector) =>
  popup.e("document.querySelector(" + JSON.stringify(selector) + ").click()");
const config = (popup) => popup.e("chrome.storage.local.get('overlayConfig').then(v=>v.overlayConfig)");
const screenshot = async (popup, name) => {
  await pause(180);
  const result = await popup.c.send("Page.captureScreenshot", { format: "png" });
  await writeFile(join(evidence, name + ".png"), Buffer.from(result.data, "base64"));
};

async function migration(p) {
  const popup = await ready(p);
  await selectCyberpunk(popup);
  const { e } = popup;
  assert.equal(await e('document.querySelector("[role=tab][aria-selected=true]").textContent'), "Themes");
  assert.equal(await e('document.querySelectorAll(".theme-card:disabled").length'), 1);
  assert.equal(
    await e('document.querySelector("#tune").hidden && document.querySelector("#preview").hidden'),
    true,
  );
  assert.equal(await e('document.querySelector("button.theme-card").getAttribute("aria-pressed")'), "true");
  const saved = await e(`(()=>{
    const custom=cyberpunkSettings.preset("Balanced");
    custom.profile="Custom";
    custom.effects.chromatic.intensity=0;
    custom.effects.signal.enabled=false;
    custom.interactions.trail.speed=190;
    custom.interactions.ripple.fringe=0;
    custom.interactions.ripple.duration=990;
    custom.hud=false;
    custom.ambient=false;
    custom.duration=284;
    return {preferences:cyberpunkSettings.preset("Minimal"),customPreferences:custom};
  })()`);
  await e(
    "chrome.storage.local.set(" +
      JSON.stringify(saved) +
      ").then(()=>chrome.storage.local.remove('overlayConfig'))",
  );
  await e('chrome.runtime.sendMessage({type:"status",tabId})');
  const migrated = await config(popup);
  assert.equal(migrated.version, 1);
  assert.equal(migrated.selectedTheme, "cyberpunk");
  assert.deepEqual(migrated.themes.cyberpunk, saved);
  const checked = await e(`(()=>{
    const invalid = {version:1,selectedTheme:"moonless",themes:{cyberpunk:{
      preferences:{profile:"Custom",duration:10000,interactions:{trail:{speed:-1},ripple:{width:0}}}
    }}};
    const value=overlayThemes.normalize(invalid);
    const prefs=value.themes.cyberpunk.preferences;
    return [value.selectedTheme,prefs.duration,prefs.interactions.trail.speed,prefs.interactions.ripple.width];
  })()`);
  assert.deepEqual(checked, ["cyberpunk", 420, 20, 36]);
  assert.equal(
    await e('chrome.runtime.sendMessage({type:"select",tabId,themeId:"moonless"}).then(v=>v.error)'),
    true,
  );
  await click(popup, ".theme-card");
  await until(() => e('!document.querySelector("#toggle").disabled'));
  assert.equal(await p.evaluate(active), false);
  await click(popup, "#tune-tab");
  await click(popup, "#profiles button:last-child");
  await until(async () => (await config(popup)).themes.cyberpunk.preferences.profile === "Custom");
  assert.deepEqual((await config(popup)).themes.cyberpunk.preferences, saved.customPreferences);
  await click(popup, "#profiles button:nth-child(3)");
  await until(async () => (await config(popup)).themes.cyberpunk.preferences.profile === "Overdrive");
  await closePopup(popup);
  console.log("PASS migration, saved Custom, inactive selection, unavailable themes");
}

async function views(p) {
  const popup = await ready(p);
  const { e } = popup;
  assert.equal(await e('document.querySelector("[role=tab][aria-selected=true]").textContent'), "Themes");
  await screenshot(popup, "themes");
  await click(popup, "#toggle");
  await until(() => e('document.querySelector("#toggle").getAttribute("aria-checked")==="true"'));
  await p.waitFor(active);
  await p.waitFor(waitIdle);
  assert.equal(await e("chrome.action.getBadgeText({tabId})"), "ON");
  assert.equal(await e('document.querySelectorAll("button.theme-card:enabled").length'), 2);
  await e('document.querySelector("#themes-tab").focus()');
  await popup.c.send("Input.dispatchKeyEvent", {
    type: "rawKeyDown",
    key: "ArrowRight",
    code: "ArrowRight",
    windowsVirtualKeyCode: 39,
  });
  assert.equal(await e("document.activeElement.id"), "tune-tab");
  await screenshot(popup, "customize");
  await e('document.querySelector("#preview-tab").focus()');
  await click(popup, "#preview-tab");
  await screenshot(popup, "preview");
  assert.equal(await e('document.querySelectorAll("#previews button:enabled").length'), 7);
  await click(popup, "#previews button:last-child");
  await until(() => e('document.querySelector("#notice").textContent.includes("paused")'));
  await click(popup, "#toggle");
  await p.waitFor(() => !document.querySelector("[data-cp-overlay]"));
  await closePopup(popup);
  console.log("PASS tabs, keyboard, status, badge, reduced motion and screenshots");
}

async function restrictedPage() {
  const p = await tab("chrome://version/");
  const popup = await open(p);
  await until(() => popup.e('document.querySelector("#status").textContent==="Unavailable on this page"'));
  assert.equal(await popup.e('document.querySelector("#toggle").disabled'), true);
  assert.equal(await popup.e("chrome.action.getBadgeText({tabId})"), "!");
  assert.equal(await p.evaluate(() => document.querySelector("[data-cp-overlay]") === null), true);
  await closePopup(popup);
  await p.close();
  console.log("PASS restricted Chrome page");
}

async function hold(p) {
  // Mount a test-only renderer from the isolated world, with no production
  // theme changes or interception of native mouse events.
  const contextId = overlayContext().id;
  const run = async (expression) => {
    const result = await p.send("Runtime.evaluate", { contextId, expression, returnByValue: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description);
    return result.result.value;
  };
  await p.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "no-preference" }],
  });
  await run(`(()=>{
    window.holdStats={charges:0,activations:0,cancellations:0};
    overlayRuntime.mount("cyberpunk",session=>({
      start(){session.longPress({duration:130,onCharge:()=>holdStats.charges++,onActivate:()=>holdStats.activations++,onCancel:()=>holdStats.cancellations++})},
      update(){},disable(){}
    }));
  })()`);
  const mouse = (type) =>
    p.send("Input.dispatchMouseEvent", { type, x: 680, y: 242, button: "left", clickCount: 1 });
  await p.evaluate(() => {
    window.nativeClicks = 0;
    document.addEventListener("click", () => nativeClicks++);
  });
  await mouse("mousePressed");
  await pause(320);
  await mouse("mouseReleased");
  assert.equal(await run("holdStats.activations"), 1);
  assert.equal(await p.evaluate(() => window.nativeClicks), 1);
  await mouse("mousePressed");
  await mouse("mouseReleased");
  await mouse("mousePressed");
  await p.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 722, y: 245, buttons: 1 });
  await mouse("mouseReleased");
  await mouse("mousePressed");
  await p.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 680, y: 242, deltaY: 180, deltaX: 0 });
  await pause(240);
  await mouse("mouseReleased");
  assert.equal(await run("holdStats.activations"), 1);
  await mouse("mousePressed");
  await run("domOverlay.disable()");
  await pause(220);
  await mouse("mouseReleased");
  const stats = await run("holdStats");
  assert.equal(stats.activations, 1);
  assert.ok(stats.charges > 1 && stats.cancellations >= 3);
  console.log("PASS hold, early release, movement, scrolling and disposal", stats);
}

async function switching(p) {
  // Register the fixture only in the test worker. Its model shares the preset
  // schema but its storage record, renderer and resources are independent.
  const popup = await ready(p);
  const { targetInfos } = await browser.send("Target.getTargets");
  const worker = targetInfos.find(
    (t) =>
      t.type === "service_worker" &&
      t.url.endsWith("/service-worker.js") &&
      t.url.startsWith("chrome-extension://" + process.env.EXTENSION_ID + "/"),
  );
  const { sessionId } = await browser.send("Target.attachToTarget", {
    targetId: worker.targetId,
    flatten: true,
  });
  const registration = `overlayThemes.registry.fixture = {
    ...overlayThemes.registry.cyberpunk, id:"fixture", name:"Fixture",
    renderer:{styles:["tests/fixture.css"], scripts:["settings.js"], entry:"tests/theme-fixture.js"}
  }`;
  await browser.send("Runtime.evaluate", { expression: registration }, sessionId);
  await popup.e(registration);
  const select = (id) => popup.e('chrome.runtime.sendMessage({tabId,type:"select",themeId:"' + id + '"})');
  const previous = await config(popup);
  try {
    const result = await select("fixture");
    assert.equal(result.status, "off");
    assert.equal((await config(popup)).selectedTheme, "fixture");
    assert.equal(
      await p.evaluate(() => document.documentElement.hasAttribute("data-fixture-profile")),
      false,
    );
    const record = { preferences: { profile: "Balanced" }, customPreferences: null };
    await popup.e(
      'chrome.runtime.sendMessage({type:"save",themeId:"fixture",record:' + JSON.stringify(record) + "})",
    );
    await click(popup, "#toggle");
    await p.waitFor(() => document.documentElement.dataset.fixtureProfile === "Balanced");
    await p.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 245, y: 275 });
    await p.waitFor(() => document.documentElement.hasAttribute("data-fixture-motion"));
    assert.equal((await select("cyberpunk")).themeId, "cyberpunk");
    await p.waitFor(active);
    await p.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 260, y: 275 });
    await pause(550);
    assert.equal(
      await p.evaluate(() =>
        document.querySelector("[data-fixture-profile],[data-fixture-motion],[data-fixture-timer]"),
      ),
      null,
    );
    assert.equal(await p.evaluate(() => document.querySelectorAll("[data-cp-overlay=hud]").length), 1);
    assert.equal((await select("fixture")).themeId, "fixture");
    await p.waitFor(() => document.documentElement.dataset.fixtureProfile === "Balanced");
    assert.equal(
      await p.evaluate(() => document.querySelectorAll("[data-cp-overlay],[data-cp-ink]").length),
      0,
    );
    assert.equal(await p.evaluate(() => document.getAnimations().length), 0);
    await select("cyberpunk");
    await p.waitFor(active);
    const saved = await config(popup);
    assert.deepEqual(saved.themes.cyberpunk, previous.themes.cyberpunk);
    assert.equal(saved.themes.fixture.preferences.profile, "Balanced");
    await until(() => popup.e('themeId==="cyberpunk"'));
    await click(popup, "#tune-tab");
    await click(popup, "#restore");
    await until(async () => (await config(popup)).themes.cyberpunk.customPreferences === null);
    assert.deepEqual((await config(popup)).themes.fixture, saved.themes.fixture);
    await click(popup, "#toggle");
    await p.waitFor(() => !document.querySelector("[data-cp-overlay]"));
    console.log("PASS inactive selection, active replacement, isolated presets, scoped defaults and cleanup");
  } finally {
    await browser.send(
      "Runtime.evaluate",
      { expression: "delete overlayThemes.registry.fixture" },
      sessionId,
    );
    await browser.send("Target.detachFromTarget", { sessionId });
    await popup.e("chrome.storage.local.set({overlayConfig:" + JSON.stringify(previous) + "})");
    await closePopup(popup);
  }
}

try {
  const p = await tab(url);
  await migration(p);
  await views(p);
  await hold(p);
  await switching(p);
  assert.deepEqual(p.pageErrors, []);
  await p.close();
  await restrictedPage();
} catch (error) {
  console.error(error.stack);
  process.exitCode = 1;
} finally {
  browser.close();
  server.close();
  process.exit(process.exitCode || 0);
}
