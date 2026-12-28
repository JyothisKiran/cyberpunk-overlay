import { browser, server, tab, pause, evidence } from "./interaction.mjs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
const p = await tab("http://127.0.0.1:9352/stream.html");
await p.send("Emulation.setDeviceMetricsOverride", {
  width: 1200,
  height: 820,
  deviceScaleFactor: 1,
  mobile: false,
});
await p.waitFor(() => document.querySelector("figure img")?.naturalWidth > 0);
const r = await p.evaluate(() => {
  const f = document.querySelector("figure");
  return f.getBoundingClientRect().toJSON();
});
console.log(r);
for (const variant of ["original", "image", "use", "data", "flood", "css"]) {
  const info = await p.evaluate(async (variant) => {
    const rect = document.querySelector("figure");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "1200");
    svg.setAttribute("height", "820");
    svg.style.cssText = "position:fixed;top:-1200px;left:0;pointer-events:none";
    const block =
      '<rect width="760" height="290" fill="#808080"/><rect x="20" y="20" width="410" height="170" fill="#ff8080"/>';
    let source = '<feImage href="#field" width="760" height="290"/>';
    if (variant === "data")
      source =
        '<feImage href="data:image/svg+xml,' +
        encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" width="760" height="290">' + block + "</svg>",
        ) +
        '" width="760" height="290"/>';
    if (variant === "flood")
      source =
        '<feFlood flood-color="#808080" result="neutral"/><feFlood x="20" y="20" width="410" height="170" flood-color="#ff8080" result="tile"/><feMerge><feMergeNode in="neutral"/><feMergeNode in="tile"/></feMerge>';
    svg.innerHTML =
      '<defs><g id="field">' +
      (variant === "use" ? '<use href="#base"/>' : block) +
      '</g><g id="base">' +
      block +
      '</g><filter id="proto" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB" x="0" y="0" width="760" height="290">' +
      source +
      '<feDisplacementMap in="SourceGraphic" scale="40" xChannelSelector="R" yChannelSelector="G"/></filter></defs>';
    svg.append(svg.querySelector("#field"), svg.querySelector("#base"));
    document.documentElement.append(svg);
    rect.style.filter = variant === "css" ? "blur(1px)" : variant === "original" ? "none" : "url(#proto)";
    await new Promise((resolve) => setTimeout(resolve, 150));
    const times = [];
    let prev = performance.now();
    for (let i = 0; i < 50; i++) {
      const now = await new Promise(requestAnimationFrame);
      times.push(now - prev);
      prev = now;
      if (variant === "css") rect.style.transform = "translateX(" + (i % 5) + "px)";
      if (variant === "flood") svg.querySelector("feFlood:nth-child(2)").setAttribute("x", 20 + i);
      if (variant === "use" || variant === "image")
        svg.querySelector("#field").setAttribute("transform", "translate(" + i + " 0)");
    }
    window.proto = svg;
    return times.sort((a, b) => a - b)[47];
  }, variant);
  const image = await p.send("Page.captureScreenshot", {
    format: "png",
    clip: { x: r.x, y: r.y, width: r.width, height: r.height, scale: 1 },
  });
  await writeFile(join(evidence, variant + ".png"), Buffer.from(image.data, "base64"));
  await p.evaluate(() => {
    window.proto.remove();
    document.querySelector("figure").removeAttribute("style");
  });
  console.log(variant, info, p.pageErrors.length);
}
await p.close();
browser.close();
server.close();
process.exit(0);
