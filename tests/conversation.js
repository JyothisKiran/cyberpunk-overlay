const root = document.documentElement;
root.classList.toggle("dark", matchMedia("(prefers-color-scheme: dark)").matches);
const dark = () => root.classList.contains("dark");

// Transparent canvases with labels that only suit the page's own background.
function chart(canvas, axes, series) {
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 320, 120);
  ctx.strokeStyle = ctx.fillStyle = dark() ? "#d9d9e3" : "#40414f";
  if (axes) {
    ctx.strokeRect(20, 10, 290, 90);
    ctx.font = "13px system-ui";
    ctx.fillText("Canvas chart", 120, 116);
  }
  if (series) {
    ctx.strokeStyle = dark() ? "#f3d27a" : "#8a5a00";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(20, 90);
    for (const [x, y] of [[110, 40], [200, 70], [300, 20]]) ctx.lineTo(x, y);
    ctx.stroke();
  }
}
function draw() {
  chart(document.querySelector("#raster"), true, true);
  const [back, front] = document.querySelectorAll("#stacked canvas");
  chart(back, true, false);
  chart(front, false, true);
}
draw();

// Highlighted tokens and bare text arrive after the code block exists.
const live = document.querySelector("#live code");
let count = 0;
const stream = setInterval(() => {
  const token = document.createElement("span");
  token.className = count % 2 ? "text" : "key";
  token.textContent = count % 2 ? '"value" ' : "token ";
  live.append(token, "plain" + count + " ");
  if (++count === 24) clearInterval(stream);
}, 120);

window.setScheme = value => {
  root.classList.toggle("dark", value === "dark");
  draw();
};
