// Render a synthetic illustration using the production artwork and filters.
// The source is a new canvas. No DOM nodes or page pixels are copied into it.
import { browser, server, tab, evidence } from "./interaction.mjs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";

const p = await tab("http://127.0.0.1:9352/fracture.html");
try {
  for (const module of ["settings","graphics","fracture","slash"]) {
    const expression = await readFile(new URL("../moonless-"+module+".js", import.meta.url), "utf8");
    await p.send("Runtime.evaluate", { expression });
  }
  await p.evaluate(async () => {
    const width = 1000, height = 680, axis = 500, y = 300;
    const settings = moonlessSettings.preset("Abyss").interactions.slash;
    const draw = moonlessSlashArt.artwork(moonlessGraphics,width,height,axis,y,settings,{crimson:.34,violet:.42});
    const make = () => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      return canvas;
    };
    const source = make(), output = make();
    const ctx = source.getContext("2d"), render = output.getContext("2d");
    const photo = new Image();
    photo.src = "/landscape";
    await photo.decode();
    ctx.fillStyle = "#121214";
    ctx.fillRect(0,0,width,height);
    ctx.fillStyle = "#f5f5f5";
    ctx.font = "bold 34px Georgia";
    ctx.fillText("Earth observation", 48, 68);
    ctx.font = "16px system-ui";
    ctx.fillText("Apollo 17     /     7 December 1972", 48, 99);
    ctx.strokeStyle = "#aaa";
    ctx.strokeRect(48,128,904,402);
    ctx.fillStyle = "#030303";
    ctx.fillRect(49,129,902,400);
    ctx.drawImage(photo,305,132,390,390);
    ctx.strokeStyle = "#5d5d60";
    for (let i = 0; i < 9; i++) {
      const row = 155 + i * 42;
      for (const left of [70,720]) {
        ctx.beginPath();
        ctx.moveTo(left,row);
        ctx.lineTo(left+210,row);
        ctx.stroke();
      }
    }
    ctx.fillStyle = "#f5f5f5";
    ctx.font = "bold 22px system-ui";
    ctx.fillText("The Blue Marble", 48, 576);
    ctx.font = "16px system-ui";
    ctx.fillText("Cloud formations over the Indian Ocean and the southern polar ice cap.",48,610);
    ctx.fillText("NASA   /   AS17-148-22727",48,638);
    ctx.fillStyle = "#e6e6e6";
    for (const x of [120,400,600,880]) ctx.fillRect(x,110,3,9);
    const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
    document.body.append(svg,output);
    const update = moonlessFracture.split(svg,"art-filter",width,height,axis,settings.displacement);
    window.art = (time, format) => {
      const state = moonlessSlashArt.pose(time,settings);
      render.fillStyle = "#030303";
      render.fillRect(0,0,width,height);
      if (state.distance) {
        update(Math.round(state.distance));
        render.filter = "url(#art-filter)";
      }
      render.drawImage(source,0,0);
      render.filter = "none";
      if (state.stage !== "idle") draw(render,state);
      return output.toDataURL(format,.96).split(",")[1];
    };
  });
  const folder = join(evidence,"ink-frames");
  await mkdir(folder,{recursive:true});
  const images = {};
  for (const [name,time] of Object.entries({
    initial:0, charging:430, charged:840, slash:868, fracture:1160, dissipation:1580, recovery:2200,
  })) {
    const data = await p.evaluate(time => art(time,"image/png"), time);
    images[name] = data;
    await writeFile(join(evidence,name+".png"),Buffer.from(data,"base64"));
  }
  assert.ok(images.initial === images.recovery, "Final artwork differs from the original");
  const frames = [];
  for (let i = 0; i < 150; i++) {
    const name = String(i).padStart(4,"0")+".jpg";
    frames.push([name,i/60]);
    const data = await p.evaluate(time => art(time,"image/jpeg"),i*1000/60);
    await writeFile(join(folder,name),Buffer.from(data,"base64"));
  }
  await writeFile(join(folder,"frames.json"),JSON.stringify(frames));
  console.log("Generated seven stages and 150 frames. Initial and recovered artwork match.");
} finally {
  await p.close();
  browser.close();
  server.close();
  server.closeAllConnections();
}
