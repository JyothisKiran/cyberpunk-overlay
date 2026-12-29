const root = document.documentElement;
window.setScheme = value => root.classList.toggle("dark", value === "dark");
window.setScheme(matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");

function arrive(img) {
  const done = () => img.classList.add("loaded");
  if (img.complete) done();
  else img.addEventListener("load", done);
}
document.querySelectorAll(".arriving").forEach(arrive);

// Add images the way a streaming reply does: a placeholder first, then the
// picture fades in, and a click layer lands on top.
window.addLate = async () => {
  const late = document.querySelector("#late");
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const make = id => {
    const box = document.createElement("div");
    box.className = "case";
    box.id = id;
    late.append(box);
    return box;
  };
  const simple = make("lateImage");
  simple.innerHTML = '<img alt="Late" src="/images/opaque.webp?late">';
  const staged = make("lateStaged");
  staged.innerHTML = '<div class="skeleton cover"></div>';
  await wait(150);
  const img = new Image();
  img.className = "cover arriving";
  img.alt = "Staged";
  arrive(img);
  staged.append(img);
  await wait(100);
  img.src = "/images/opaque.png?staged";
  await wait(150);
  const open = document.createElement("button");
  open.type = "button";
  open.className = "bare cover";
  open.setAttribute("aria-label", "Open image");
  staged.append(open);
  const swapped = make("lateSource");
  swapped.innerHTML = '<img alt="Swapped" src="/images/alpha.png">';
  await wait(150);
  swapped.firstChild.src = "/images/opaque.png?swapped";
  await wait(300);
};
