import { browser, server, tab, evidence } from "./interaction.mjs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";

const p = await tab("http://127.0.0.1:9352/fracture.html");
try {
  await p.send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 820, deviceScaleFactor: 1, mobile: false });
  const source = await readFile(new URL("../moonless-fracture.js", import.meta.url), "utf8");
  await p.send("Runtime.evaluate", { expression: source });
  const result = await p.evaluate(async () => {
    const target = document.querySelector("article");
    const width = target.offsetWidth, height = target.offsetHeight;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", 0);
    svg.setAttribute("height", 0);
    document.body.append(svg);
    const update = moonlessFracture.split(svg, "split", width, height, width/2, 30);
    const filter = document.createElementNS(svg.namespaceURI, "filter");
    filter.id = "field";
    filter.setAttribute("color-interpolation-filters", "sRGB");
    filter.innerHTML = '<feFlood flood-color="#ff8080" result="base"/><feFlood width="50%" flood-color="#008080" result="left"/><feMerge><feMergeNode in="base"/><feMergeNode in="left"/></feMerge><feDisplacementMap in="SourceGraphic" scale="40" xChannelSelector="R" yChannelSelector="G"/>';
    svg.append(filter);
    const results = {};
    for (const method of ["baseline", "translate", "field", "split"]) {
      target.style.filter = ["split","field"].includes(method) ? "url(#"+method+")" : "";
      const times = [];
      let last = await new Promise(requestAnimationFrame);
      for (let i = 0; i < 70; i++) {
        const dx = Math.round(20 * Math.abs(Math.sin(i/12)));
        if (method === "translate") target.style.translate = dx + "px";
        if (method === "field") filter.lastElementChild.setAttribute("scale", dx*2);
        if (method === "split") update(dx);
        const now = await new Promise(requestAnimationFrame);
        times.push(now-last);
        last = now;
      }
      target.style.translate = "";
      results[method] = { p95: times.sort((a,b)=>a-b)[65], max: times.at(-1) };
    }
    // Only synthetic pixels are sampled. No live page pixels are read.
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    document.body.append(canvas);
    const ctx = canvas.getContext("2d");
    const markers = [120, Math.floor(width/2)-6, Math.floor(width/2)+6, width-120];
    update(20);
    ctx.filter = "url(#split)";
    ctx.fillStyle = "#fff";
    for (const x of markers) ctx.fillRect(x,10,3,30);
    const row = ctx.getImageData(0,20,width,1).data;
    const positions = [];
    for (let i = 0; i < width; i++) if (row[i*4+3] && !row[i*4-1]) positions.push(i);
    results.markers = { source: markers, positions };
    return results;
  });
  console.log(result);
  await writeFile(join(evidence,"prototype.json"),JSON.stringify(result,null,2));
  assert.deepEqual(result.markers.positions, result.markers.source.map((x,i)=>x+(i<2?-20:20)));
  assert.deepEqual(p.pageErrors, []);
} finally {
  await p.close();
  browser.close();
  server.close();
  server.closeAllConnections();
}
