// A pair of clipped offsets shares the same source graphic. The cut is
// expressed in CSS pixels relative to each surface, including scrolled ones.
globalThis.moonlessFracture = (() => {
  const ns = "http://www.w3.org/2000/svg";
  function node(parent, name, attrs) {
    const el = document.createElementNS(ns, name);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    parent.append(el);
    return el;
  }

  function split(svg, id, width, height, axis, limit, cinematic) {
    const filter = node(svg, "filter", {
      id, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse",
      x: -limit, y: 0, width: width + 2 * limit, height, "color-interpolation-filters": "sRGB",
    });
    const cut = Math.max(0, Math.min(width, axis));
    const color = cinematic && node(filter, "feColorMatrix", {
      in: "SourceGraphic", type: "saturate", values: 1, result: "ink",
    });
    const source = cinematic ? "ink" : "SourceGraphic";
    const left = node(filter, "feOffset", { in: source, result: "left", x: -limit, y: 0, height });
    const right = node(filter, "feOffset", { in: source, result: "right", y: 0, height });
    const merge = node(filter, "feMerge", {});
    node(merge, "feMergeNode", { in: "left" });
    node(merge, "feMergeNode", { in: "right" });
    return (distance, desaturation) => {
      if (color && color.getAttribute("values") !== String(1 - desaturation)) {
        color.setAttribute("values", 1 - desaturation);
      }
      left.setAttribute("dx", -distance);
      left.setAttribute("width", cut + limit - distance);
      right.setAttribute("dx", distance);
      right.setAttribute("x", cut + distance);
      right.setAttribute("width", width - cut + limit - distance);
    };
  }

  const excluded = "a[href],button,input,textarea,select,form,summary,label,iframe,video,audio,canvas,object,embed," +
    "[contenteditable]:not([contenteditable=false]),[role=button],[role=link],[role=textbox]," +
    "[role=dialog],[role=menu],[role=slider],[role=combobox],[role=grid],.monaco-editor,.cm-editor,.CodeMirror";
  const surface = "article,section,figure,aside,blockquote,table,div,p,pre,h1,h2,h3,h4,li,img";
  const focusable = "[tabindex]:not([tabindex='-1'])";

  function regions(axis) {
    const candidates = new Set();
    const viewport = innerWidth * innerHeight;
    const limit = Math.min(1700000, viewport * 1.3);
    for (const x of [axis, innerWidth * .25, innerWidth * .75, innerWidth * .07, innerWidth * .93]) {
      for (let row = 0; row < 12; row++) {
        let el = document.elementFromPoint(x, innerHeight * (row + .5) / 12);
        for (let depth = 0; el && depth < 6; depth++, el = el.parentElement) {
          if (el.matches(surface)) candidates.add(el);
        }
      }
    }
    const eligible = [];
    for (const el of candidates) {
      const rect = el.getBoundingClientRect();
      const area = rect.width * rect.height;
      if (area < 500 || area > limit || rect.width > innerWidth * 1.05 || rect.height > innerHeight ||
          rect.width < 35 || rect.height < 12 || el.closest(excluded) || el.matches(focusable) ||
          el.querySelector(excluded + "," + focusable)) continue;
      const css = getComputedStyle(el);
      if (css.filter !== "none" || css.transform !== "none" || css.translate !== "none" ||
          css.position === "fixed" || css.position === "sticky" || css.display === "inline" ||
          css.overflowX === "auto" || css.overflowY === "auto" || css.overflowY === "scroll") continue;
      const crosses = rect.left < axis && rect.right > axis;
      eligible.push({ el, rect, area, crosses });
    }
    eligible.sort((a, b) => Number(b.crosses) - Number(a.crosses) || b.area - a.area);
    const selected = [];
    let budget = limit;
    for (const region of eligible) {
      if (region.area > budget || selected.some(({el}) => el.contains(region.el) || region.el.contains(el))) continue;
      selected.push(region);
      budget -= region.area;
      if (selected.length === 12) break;
    }
    return selected;
  }

  function begin(axis, limit, cinematic = false) {
    const targets = regions(axis);
    const svg = node(document.documentElement, "svg", { "data-ml-layer": "filters", "aria-hidden": "true" });
    const sheet = new CSSStyleSheet();
    const key = "ml-" + Math.random().toString(36).slice(2);
    const updates = [];
    const rules = [];
    for (const [i, { el, rect }] of targets.entries()) {
      const id = key + "-" + i;
      updates.push(split(svg, id, rect.width, rect.height, axis - rect.left, limit, cinematic));
      rules.push('[data-ml-cut="' + id + '"] { filter: url(#' + id + ') !important; }');
      targets[i].original = el.getAttribute("data-ml-cut");
      el.setAttribute("data-ml-cut", id);
    }
    sheet.replaceSync(rules.join("\n"));
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    return {
      coverage: targets.map(({el, rect, crosses}) => ({
        tag: el.localName, x: rect.x, width: rect.width, height: rect.height, crosses,
      })),
      update(distance, desaturation = 0) {
        for (const apply of updates) apply(distance, desaturation);
      },
      dispose() {
        document.adoptedStyleSheets = document.adoptedStyleSheets.filter(item => item !== sheet);
        for (const {el, original} of targets) {
          if (original === null) el.removeAttribute("data-ml-cut");
          else el.setAttribute("data-ml-cut", original);
        }
        svg.remove();
      },
    };
  }

  return { split, begin };
})();
