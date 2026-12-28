const list = document.querySelector("#messages");
const panel = document.querySelector("main");
let count = 0;
function append() {
  const message = document.createElement("article");
  message.innerHTML = `<h2>Packet ${++count}</h2>
    <p>Markdown <strong>bold text</strong> and <em>emphasis</em> with <code>inline()</code>.</p>
    <pre><span>const</span> grid = [10, 20, 30];\n// A nested scroll container\n// Channel 07\n// Signal\n// End</pre>
    <p class="stream">Streaming </p>`;
  list.append(message);
  if (list.childElementCount > 320) list.firstElementChild.remove();
}
for (let i = 0; i < 110; i++) append();
const grid = document.createElement("figure");
grid.innerHTML = '<img src="/grid.svg" alt="Ordered reference grid">';
list.lastElementChild.prepend(grid);
panel.scrollTop = panel.scrollHeight;
let tick = 0;
setInterval(() => {
  const message = list.lastElementChild;
  message.querySelector(".stream").append(" · token " + ++tick);
  message.dataset.status = tick % 2 ? "busy" : "ready";
  if (tick % 8 === 0) message.querySelector("strong").classList.toggle("emphasis");
  if (tick % 60 === 0) append();
}, 80);
