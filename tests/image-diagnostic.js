// Read-only diagnostic for a picture that Sketchbook hides or changes (SK-001).
// Paste this whole file into the DevTools Console. See docs/testing.md.
// It reports tags, sizes, colors and styles. It never reads text, addresses,
// class names, ids or labels, and it changes nothing on the page.
globalThis.sbImage = (() => {
  const properties = ["display", "visibility", "opacity", "filter", "backdropFilter", "mixBlendMode", "backgroundBlendMode",
    "maskImage", "clipPath", "backgroundColor", "backgroundImage", "overflow", "position", "zIndex", "isolation", "contain",
    "contentVisibility", "transform", "pointerEvents", "colorScheme"];
  const usual = { display: "block", visibility: "visible", opacity: "1", mixBlendMode: "normal", backgroundBlendMode: "normal",
    backgroundColor: "rgba(0, 0, 0, 0)", overflow: "visible", position: "static", zIndex: "auto", isolation: "auto",
    contentVisibility: "visible", pointerEvents: "auto" };
  const islands = "svg,canvas,video,audio,iframe,object,embed,math,[role=img],[role=graphics-document],pre,code,kbd,samp,[translate=no]";
  const sites = {};
  const clean = value => value.replace(/url\([^)]*\)/g, "url(hidden)").slice(0, 160);
  const box = el => el.getBoundingClientRect();
  const isPicture = el => /^(img|video|canvas)$/.test(el.localName) || /url\(|image-set\(/.test(getComputedStyle(el).backgroundImage);

  function styles(css) {
    const result = {};
    for (const name of properties) {
      if (css[name] && css[name] !== "none" && css[name] !== usual[name]) result[name] = clean(css[name]);
    }
    return result;
  }

  function describe(el) {
    const { width, height } = box(el);
    const theme = {};
    for (const name of el.getAttributeNames()) if (name.startsWith("data-sb")) theme[name.slice(8) || "preset"] = el.getAttribute(name);
    const result = { tag: el.localName, role: el.getAttribute("role") ?? undefined, size: Math.round(width) + "x" + Math.round(height),
      theme, styles: styles(getComputedStyle(el)) };
    for (const part of ["::before", "::after"]) {
      const css = getComputedStyle(el, part);
      if (css.content !== "none" && css.content !== "normal") result[part] = styles(css);
    }
    return result;
  }

  function find(start) {
    for (let el = start, up = 0; el && up < 8; el = el.parentElement, up++) {
      if (isPicture(el)) return el;
      const inside = [...el.querySelectorAll("*")].filter(node => isPicture(node) && box(node).width >= 48 && box(node).height >= 24);
      if (inside.length) return inside.sort((a, b) => box(b).width * box(b).height - box(a).width * box(a).height)[0];
    }
  }

  function overlap(el, area) {
    const r = box(el);
    const width = Math.min(r.right, area.right) - Math.max(r.left, area.left);
    const height = Math.min(r.bottom, area.bottom) - Math.max(r.top, area.top);
    return width > 0 && height > 0 ? Math.round(100 * width * height / (area.width * area.height)) : 0;
  }

  function inspect(picture) {
    const area = box(picture);
    const ancestors = [];
    for (let el = picture.parentElement; el && ancestors.length < 12; el = el.parentElement) ancestors.push(el);
    let scope = picture;
    for (const el of ancestors) if (box(el).width * box(el).height <= area.width * area.height * 4) scope = el;
    const hits = document.elementsFromPoint(area.x + area.width / 2, area.y + area.height / 2);
    const above = hits.includes(picture) ? hits.slice(0, hits.indexOf(picture)) : hits;
    const stacked = [...scope.querySelectorAll("*")].filter(el => el !== picture && !picture.contains(el) && !el.contains(picture) &&
      el.namespaceURI === "http://www.w3.org/1999/xhtml" && overlap(el, area) >= 10).slice(0, 20);
    const island = picture.parentElement?.closest(islands + ",[data-sb-source]");
    const root = document.documentElement;
    const paper = document.querySelector("[data-sb-layer=paper]");
    let format;
    if (picture.localName === "img") {
      const source = picture.currentSrc;
      format = /^(blob|data):/.exec(source)?.[1] ?? /\.(png|jpe?g|webp|avif|gif|svg)(?:[?#]|$)/i.exec(source)?.[1] ?? (source ? "no extension" : "no source");
    }
    return {
      sketchbook: root.getAttribute("data-sb") ?? "off",
      siteScheme: root.getAttribute("data-sb-scheme") ?? getComputedStyle(root).colorScheme,
      imageTreatment: picture.getAttribute("data-sb-photo") ?? "off",
      picture: { ...describe(picture), format, loaded: picture.complete, natural: picture.naturalWidth === undefined ? undefined :
        picture.naturalWidth + "x" + picture.naturalHeight, loading: picture.loading },
      insideProtectedContent: island ? { tag: island.localName, keepsSiteColors: island.hasAttribute("data-sb-source") } : false,
      paperCutOut: paper ? /path/.test(paper.style.getPropertyValue("--sb-clear")) : "no paper layer",
      ancestors: ancestors.map(describe),
      overlapping: stacked.map(el => ({ ...describe(el), covers: overlap(el, area) + "%", hitTest: above.includes(el) ? "above the picture" : "not hit",
        children: el.childElementCount })),
    };
  }

  function flatten(value, path = "", result = {}) {
    for (const [key, item] of Object.entries(value ?? {})) {
      const name = path ? path + "." + key : key;
      if (item && typeof item === "object") flatten(item, name, result);
      else if (item !== undefined) result[name] = item;
    }
    return result;
  }

  return start => {
    const picture = start && find(start);
    if (!picture) return "No picture found near that element. Select the grey area in the Elements panel, then run sbImage($0).";
    const report = inspect(picture);
    sites[report.sketchbook === "off" ? "off" : "on"] = report;
    const covering = report.overlapping.filter(item => (item.theme.surface || item.theme.backdrop || item.theme.ink === "glyph"));
    console.log("Sketchbook " + report.sketchbook + ". Themed elements over the picture: " + covering.length);
    let differences;
    if (sites.on && sites.off) {
      const on = flatten(sites.on), off = flatten(sites.off);
      differences = Object.fromEntries([...new Set([...Object.keys(off), ...Object.keys(on)])]
        .filter(name => on[name] !== off[name]).map(name => [name, { off: off[name] ?? "-", on: on[name] ?? "-" }]));
      console.table(differences);
    }
    globalThis.sbImageReport = JSON.stringify({ ...sites, differences }, null, 2);
    return "Saved. " + (differences ? "Run copy(sbImageReport) and send the result." : "Now switch Sketchbook " +
      (sites.on ? "off" : "on") + " and run sbImage($0) again.");
  };
})();
"Ready. Select the missing picture in the Elements panel, then run sbImage($0).";
