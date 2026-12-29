import { browser, server, tab, closePopup, until, pause, evidence } from "./interaction.mjs";
import { ready, click, isolated, move, press, timing } from "./theme-tools.mjs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";

const local = "http://127.0.0.1:9352/";
const sites = {
  fracture: local + "fracture.html", stream: local + "stream.html",
  wikipedia: "https://en.wikipedia.org/wiki/Pencil", github: "https://github.com/microsoft/vscode",
  chatgpt: "https://chatgpt.com/",
};
const report = {};
const input = (p, type, x, y) => p.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
const down = (p, x, y) => input(p, "mousePressed", x, y);
const up = (p, x, y) => input(p, "mouseReleased", x, y);
const motion = (p, value) => p.send("Emulation.setEmulatedMedia", {
  features: [{name:"prefers-reduced-motion",value}],
});
async function activate(p) {
  const popup = await ready(p);
  await click(popup, "[data-theme=moonless]");
  await until(() => popup.e('themeId==="moonless" && !busy'));
  await click(popup, "#tune-tab");
  await click(popup, "#profiles button:nth-child(2)");
  await until(() => popup.e('chrome.storage.local.get("overlayConfig").then(v=>v.overlayConfig.themes.moonless.preferences.profile==="Abyss")'));
  await click(popup, "#toggle");
  await p.waitFor(() => document.documentElement.dataset.ml === "Abyss");
  await closePopup(popup);
  await pause(1000);
}
async function measure(p, hold) {
  await p.evaluate(() => {
    const frames = [], clicks = [], tasks = [];
    const observer = new PerformanceObserver(list => tasks.push(...list.getEntries().map(entry => entry.duration)));
    observer.observe({type:"longtask"});
    const clicked = event => clicks.push(performance.now()-event.timeStamp);
    document.addEventListener("click", clicked, true);
    let id = requestAnimationFrame(function tick(now) {
      frames.push(now);
      id = requestAnimationFrame(tick);
    });
    window.finish = () => {
      cancelAnimationFrame(id);
      document.removeEventListener("click", clicked, true);
      observer.disconnect();
      return { frames: frames.slice(1).map((v,i)=>v-frames[i]), clicks, tasks };
    };
  });
  if (hold) {
    await down(p, 600, 270);
    await pause(1020);
    await up(p, 600, 270);
    await pause(1500);
  } else {
    const start = performance.now();
    let clicks = 0;
    while (performance.now()-start < 2500) {
      const t = performance.now()-start;
      await move(p, 600+280*Math.sin(t*.005), 250+40*Math.cos(t*.006));
      if (t >= clicks*150 && clicks < 14) {
        await press(p, 600, 270);
        clicks++;
      }
      await pause(10);
    }
  }
  const data = await p.evaluate(() => window.finish());
  return { ...timing(data.frames), clicks:data.clicks.length, eventDelay:timing(data.clicks), tasks:data.tasks };
}
async function verifySplit(p, x, y, hold = false) {
  const run = isolated(p);
  const state = () => run("domOverlay.debug().slash");
  const before = await state();
  const geometry = () => ({
    sheets: document.adoptedStyleSheets.length,
    boxes: [...document.querySelectorAll("nav,article,figure,input,button")].map(el => el.getBoundingClientRect().toJSON()),
  });
  const original = await p.evaluate(geometry);
  await down(p,x,y);
  await until(async () => (await state()).stage === "charge");
  await until(async () => (await state()).distance === 20);
  const peak = await state();
  assert.equal(peak.axis,x);
  assert.equal(peak.triggered,before.triggered+1);
  const live = await p.evaluate(() => [...document.querySelectorAll("[data-ml-cut]")].map(el => {
    const id = el.dataset.mlCut;
    const filter = document.getElementById(id);
    const [left,right] = filter.querySelectorAll("feOffset");
    return { tag:el.localName, applied:getComputedStyle(el).filter.includes(id),
      left:+left.getAttribute("dx"), right:+right.getAttribute("dx"),
      axis:el.getBoundingClientRect().x + +right.getAttribute("x") - +right.getAttribute("dx") };
  }));
  assert.ok(live.length && live.every(item => item.applied && item.left < 0 && item.right === -item.left));
  assert.ok(live.some(item => Math.abs(item.axis-x)<1) || !peak.coverage.some(item=>item.crosses));
  if (!hold) await up(p,x,y);
  await p.waitFor(() => !document.querySelector("[data-ml-layer=slash]"));
  if (hold) {
    await pause(180);
    await up(p,x,y);
  }
  assert.equal((await state()).triggered,before.triggered+1);
  assert.equal((await state()).stage,"idle");
  const after = await p.evaluate(geometry);
  assert.equal(after.sheets, original.sheets);
  if (await p.evaluate(()=>location.pathname==="/fracture.html")) assert.deepEqual(after.boxes,original.boxes);
  assert.ok(await p.evaluate(() => !document.querySelector("[data-ml-cut],[data-ml-slashing],[data-ml-layer=filters]")));
  return {x,coverage:peak.coverage,live};
}
const clear = () => !document.querySelector("[data-ml-cut],[data-ml-slashing],[data-ml-layer=filters],[data-ml-layer=slash]");
async function gestures(p) {
  const run = isolated(p);
  const count = await run("domOverlay.debug().slash.triggered");
  const begin = async () => {
    await down(p,600,270);
    await p.waitFor(() => document.querySelector("[data-ml-layer=slash]"));
  };
  await begin();
  await pause(120);
  await up(p,600,270);
  assert.equal(await run("domOverlay.debug().slash.stage"),"cancel");
  await p.waitFor(clear);
  await begin();
  await p.send("Input.dispatchMouseEvent",{type:"mouseMoved",x:650,y:270,buttons:1});
  await up(p,650,270);
  await p.waitFor(clear);
  await begin();
  await p.send("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape"});
  await up(p,600,270);
  await p.waitFor(clear);
  await begin();
  await p.send("Input.dispatchMouseEvent",{type:"mouseWheel",x:600,y:270,deltaY:90,deltaX:0});
  await p.waitFor(() => scrollY > 0);
  await up(p,600,270);
  await p.waitFor(clear);
  await p.evaluate(()=>scrollTo(0,0));
  await pause(150);
  await begin();
  await motion(p,"reduce");
  await p.waitFor(clear);
  await up(p,600,270);
  assert.equal(await run('domOverlay.preview("slash")'),false);
  await motion(p,"no-preference");
  await p.waitFor(() => document.querySelector("[data-ml-layer=smoke]"));
  await pause(250);
  await begin();
  await p.send("Emulation.setDeviceMetricsOverride",{width:980,height:730,deviceScaleFactor:1,mobile:false});
  await p.waitFor(clear);
  await up(p,600,270);
  await p.send("Emulation.setDeviceMetricsOverride",{width:1200,height:820,deviceScaleFactor:1,mobile:false});
  await pause(150);
  const center = selector => p.evaluate(selector=>{
    const rect = document.querySelector(selector).getBoundingClientRect();
    return [rect.x+rect.width/2,rect.y+rect.height/2];
  },selector);
  const button = await center("button");
  await p.evaluate(()=>{window.clicks = 0; document.querySelector("button").onclick=()=>clicks++;});
  await down(p,...button);
  await pause(900);
  await up(p,...button);
  assert.equal(await p.evaluate(()=>clicks),1);
  await press(p,...await center("input"));
  await p.send("Input.insertText",{text:"query"});
  assert.equal(await p.evaluate(()=>document.querySelector("input").value),"query");
  await p.evaluate(()=>document.activeElement.blur());
  const [x,y] = await p.evaluate(()=>{
    const range=document.createRange();
    range.selectNodeContents(document.querySelector("p"));
    const rect=range.getBoundingClientRect();
    return [Math.round(rect.x+3),Math.round(rect.y+rect.height/2)];
  });
  await move(p,x,y);
  await down(p,x,y);
  for (const offset of [5,20,80,190]) {
    await p.send("Input.dispatchMouseEvent",{type:"mouseMoved",x:x+offset,y,button:"left",buttons:1});
    await pause(20);
  }
  await up(p,x+190,y);
  if (!await p.evaluate(()=>getSelection().toString().length>0)) {
    for (const type of ["mousePressed","mouseReleased"]) {
      await p.send("Input.dispatchMouseEvent",{type,x:x+30,y,button:"left",clickCount:2});
    }
  }
  assert.ok(await p.evaluate(()=>getSelection().toString().length>0));
  await p.evaluate(()=>getSelection().removeAllRanges());
  await p.waitFor(clear);
  assert.equal(await run("domOverlay.debug().slash.triggered"),count);
  return ["early release","movement","Escape","scroll","reduced motion","resize","native click","form input","selection"];
}

async function lifecycle(p) {
  const results = [];
  for (const stage of ["charge","slash","fracture","recovery"]) {
    const run = isolated(p);
    assert.equal(await run('domOverlay.preview("slash")'),true);
    assert.equal(await run('domOverlay.preview("slash")'),false);
    await until(async()=>await run("domOverlay.debug().slash.stage")===stage);
    await run("domOverlay.disable()");
    await p.waitFor(clear);
    assert.ok(await p.evaluate(()=>!document.querySelector("[data-ml],[data-ml-layer]")));
    results.push(stage);
    await activate(p);
  }
  return results;
}

async function pageLifecycle(p) {
  await down(p,600,270);
  await p.waitFor(()=>document.querySelector("[data-ml-layer=slash]"));
  const other = await tab(local);
  try {
    await other.send("Page.bringToFront");
    await p.waitFor(()=>document.hidden);
    await p.waitFor(clear);
  } finally {
    await other.close();
    await p.send("Page.bringToFront");
    await up(p,600,270);
  }
  await p.waitFor(()=>!document.hidden && document.querySelector("[data-ml-layer=smoke]"));
  await down(p,600,270);
  await p.waitFor(()=>document.querySelector("[data-ml-cut]"));
  await p.nav(local);
  await p.waitFor(()=>location.pathname==="/" && document.readyState==="complete");
  assert.ok(await p.evaluate(()=>!document.querySelector("[data-ml],[data-ml-layer],[data-ml-cut]")));
  return ["hidden tab","navigation"];
}

async function popupTest(p) {
  const popup = await ready(p);
  await click(popup,"#tune-tab");
  const migrated = await popup.e(`(()=>{
    const old = moonlessSettings.preset("Awakened");
    old.profile="Custom";
    delete old.interactions.slash;
    old.imageMode="contrast";
    old.effects.ink.intensity=35;
    const updated=moonlessSettings.normalize(old);
    return [updated.imageMode,updated.effects.ink.intensity,updated.interactions.trail.intensity,updated.interactions.slash.duration];
  })()`);
  assert.deepEqual(migrated,["contrast",35,95,850]);
  await click(popup,"#profiles button:first-child");
  await p.waitFor(()=>document.documentElement.dataset.ml==="Silent");
  assert.equal(await popup.e('el("slash").checked'),false);
  await click(popup,"#profiles button:nth-child(3)");
  await p.waitFor(()=>document.documentElement.dataset.ml==="Awakened");
  assert.equal(await popup.e('el("slash-displacement").value'),"29");
  await click(popup,"#signature summary");
  await popup.e(`(()=>{
    for(const [name,value] of Object.entries({duration:550,energy:75,intensity:90,displacement:24,width:58,recovery:140})){
      const input=el("slash-"+name);
      input.value=value;
      input.dispatchEvent(new Event("input"));
    }
  })()`);
  await p.waitFor(()=>document.documentElement.dataset.ml==="Custom");
  await until(()=>popup.e('chrome.storage.local.get("overlayConfig").then(v=>v.overlayConfig.themes.moonless.preferences.interactions.slash.width===58)'));
  await closePopup(popup);
  const again = await ready(p);
  await click(again,"#tune-tab");
  assert.deepEqual(await again.e('Array.from(el("signature").querySelectorAll("input[id^=slash-]"),input=>+input.value)'),[550,75,90,24,58,140]);
  await click(again,"#preview-tab");
  await click(again,"#previews button:nth-child(10)");
  await p.waitFor(()=>document.querySelector("[data-ml-layer=slash]"));
  await p.waitFor(()=>document.querySelector("[data-ml-cut]"));
  await p.waitFor(clear);
  await click(again,"#tune-tab");
  await click(again,"#profiles button:nth-child(2)");
  await p.waitFor(()=>document.documentElement.dataset.ml==="Abyss");
  for (const stage of ["charge","fracture"]) {
    await down(p,600,270);
    await p.waitFor(()=>document.querySelector("[data-ml-layer=slash]"));
    if(stage==="fracture") await p.waitFor(()=>document.querySelector("[data-ml-cut]"));
    await click(again,"[data-theme=sketchbook]");
    await p.waitFor(()=>document.documentElement.dataset.sb==="Graphite");
    await up(p,600,270);
    await p.waitFor(clear);
    await until(()=>again.e('themeId==="sketchbook" && !busy'));
    await click(again,"[data-theme=moonless]");
    await p.waitFor(()=>document.documentElement.dataset.ml==="Abyss");
    await until(()=>again.e('themeId==="moonless" && !busy'));
  }
  await closePopup(again);
  return {migrated,preview:true,settings:true,switching:["charge","fracture"]};
}
async function run(name, url) {
  const p = await tab(url);
  try {
    await p.send("Emulation.setDeviceMetricsOverride", {width:1200,height:820,deviceScaleFactor:1,mobile:false});
    await motion(p,"no-preference");
    const result = report[name] = {title:await p.evaluate(()=>document.title)};
    if (/just a moment|verification/i.test(result.title)) {
      result.blocked = true;
      return;
    }
    await activate(p);
    if (name === "fracture") {
      result.ordinary = await measure(p, false);
      result.hold = await measure(p, true);
      result.split = await verifySplit(p,600,270,true);
      result.gestures = await gestures(p);
      result.positions = [];
      for (const x of [8,340,1192]) result.positions.push(await verifySplit(p,x,270));
      const popup = await ready(p);
      result.zoom = [];
      for (const scale of [.8,1.5,1]) {
        await popup.e("chrome.tabs.setZoom(tabId,"+scale+")");
        await pause(350);
        const [x,y] = await p.evaluate(()=>[Math.round(innerWidth*.4),Math.round(innerHeight*.4)]);
        result.zoom.push({scale, ...await verifySplit(p,x,y)});
      }
      await closePopup(popup);
      result.popup = await popupTest(p);
      result.disabled = await lifecycle(p);
      result.pageLifecycle = await pageLifecycle(p);
    } else {
      if (name === "github") {
        await p.evaluate(()=>document.querySelector("article")?.scrollIntoView({block:"start"}));
        await pause(1200);
      }
      const point = await p.evaluate(()=>{
        const eligible = el => el && !el.matches("[tabindex]:not([tabindex='-1'])") &&
          !el.closest("a,button,input,textarea,[contenteditable],form,[role=grid],[role=button],[role=link],[role=dialog],[data-editor]");
        const target = [...document.querySelectorAll("p,h1,h2,article,figure")].find(el=>{
          const rect=el.getBoundingClientRect();
          return rect.width>300 && rect.height>18 && rect.y>70 && rect.bottom<innerHeight-40 &&
            eligible(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
        });
        if (!target) {
          for (const x of [420,530,690,360]) {
            for (let y=160; y<innerHeight-50; y+=35) {
              const el = document.elementFromPoint(x,y);
              if (el?.closest("article") && eligible(el)) return [x,y];
            }
          }
          return null;
        }
        const rect=target.getBoundingClientRect();
        return [Math.round(rect.x+rect.width/2),Math.round(rect.y+rect.height/2)];
      });
      if (point) {
        result.point = point;
        await move(p,...point);
        await pause(250);
        result.target = await p.evaluate(([x,y])=>{
          const el = document.elementFromPoint(x,y);
          return [el.localName,el.getAttribute("tabindex"),el.getAttribute("role"),el.isContentEditable,
            document.activeElement.localName,document.getSelection().isCollapsed];
        },point);
        result.split = await verifySplit(p,...point);
      }
      else {
        result.noEligiblePoint = true;
        result.path = await p.evaluate(()=>{
          const path=[];
          for(let el=document.elementFromPoint(420,350);el;el=el.parentElement) path.push([el.localName,el.getAttribute("role"),el.getAttribute("tabindex")]);
          return path;
        });
        result.visible = await p.evaluate(()=>[...document.querySelectorAll("p,h1,h2,article,figure")].slice(0,10).map(el=>{
          const rect = el.getBoundingClientRect();
          return [el.localName,Math.round(rect.x),Math.round(rect.y), Math.round(rect.width),Math.round(rect.height)];
        }));
      }
    }
    assert.deepEqual(p.pageErrors, []);
  } finally {
    await p.close();
  }
}
try {
  for (const [name,url] of Object.entries(sites)) {
    if (process.env.SITES && !process.env.SITES.split(",").includes(name)) continue;
    try {
      await run(name,url);
    } catch (err) {
      console.error(name,err.stack);
      report[name] = {...report[name], error:err.message};
      process.exitCode = 1;
    }
    console.log(name, JSON.stringify(report[name]));
    await writeFile(join(evidence,"slash.json"),JSON.stringify(report,null,2));
  }
} finally {
  browser.close();
  server.close();
  process.exit(process.exitCode || 0);
}
