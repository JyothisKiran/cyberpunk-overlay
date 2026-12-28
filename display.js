/* Loaded into the extension's isolated world immediately before overlay.js. */
globalThis.createCyberpunkDisplay = function () {
  const ns = "http://www.w3.org/2000/svg";
  const types = ["drift", "tear", "wave", "corruption", "combined"];
  let library;
  const active = [];

  function svg(parent, name, attributes = {}) {
    const node = document.createElementNS(ns, name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    parent?.appendChild(node);
    return node;
  }

  function stop() {
    for (const { animation } of active) animation?.cancel();
    active.length = 0;
    library?.remove();
    library = undefined;
  }

  function candidates(local, random, ripple = false, origin) {
    const chosen = [];
    let pixels = 0;
    function consider(element, hud = false) {
      if (!element || chosen.length >= (ripple ? 6 : 4) || element.matches("html, body, main, form, input, textarea, select")
        || chosen.some(other => other.contains(element) || element.contains(other))) return;
      const r = element.getBoundingClientRect();
      const area = r.width * r.height;
      if (r.width < 55 || r.height < 12 || area > 470000 || pixels + area > (ripple ? 540000 : 640000) ||
        r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return;
      if (!hud) {
        const css = getComputedStyle(element);
        if (css.filter !== "none" || css.transform !== "none" || css.visibility !== "visible" ||
          (ripple && (css.position === "fixed" || css.position === "sticky")) ||
          element.closest("form, [contenteditable=true], [aria-hidden=true], dialog, [popover]")) return;
        if (ripple && element.closest("[data-cp-overlay]")) return;
        const hit = document.elementFromPoint(Math.min(innerWidth-1, Math.max(0,r.left+r.width/2)),
          Math.min(innerHeight-1, Math.max(0,r.top+r.height/2)));
        if (!hit || !element.contains(hit)) return;
        // A filter establishes a containing block. Reject subtrees whose positioned
        // descendants or authored overlays could depend on their previous ancestor.
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_ELEMENT);
        for (let i = 0, child; (child = walker.nextNode()); i++) {
          if (i >= 90 || child.matches("iframe, video, dialog, [popover], input, textarea, select, [contenteditable]") ||
            ["absolute","fixed","sticky"].includes(getComputedStyle(child).position)) return;
        }
      }
      chosen.push(element);
      pixels += area;
    }

    function pick(selector, vary) {
      const matches = document.querySelectorAll(selector);
      const visible = [];
      for (let i=0; i<Math.min(100,matches.length); i++) {
        const el = matches[i], rect = el.getBoundingClientRect();
        if (rect.width >= 55 && rect.height >= 12 && rect.top < innerHeight && rect.bottom > 0) visible.push(el);
        if (visible.length === 8) break;
      }
      const start = vary ? Math.floor(random()*visible.length) : 0;
      const count = chosen.length;
      for (let i=0; i<visible.length && chosen.length===count; i++) consider(visible[(start+i)%visible.length]);
    }
    if (local) { consider(local); return chosen; }
    if (ripple) {
      const selector = "figure, img, article, section, .card, table, pre, h1, h2, h3, p, li, [role=region], [data-cp-ink=title], [data-cp-ink=section]";
      const seen = new Set();
      function tryTarget(el) {
        if (!el || seen.has(el)) return;
        seen.add(el);
        consider(el);
      }
      // Hit-test the viewport, including the current click, instead of scanning
      // the first messages in a potentially very long conversation.
      function pickAt(x, y) {
        const target = document.elementFromPoint(x, y);
        if (!target || target.closest("input, textarea, select, [contenteditable=true], [role=textbox]")) return;
        const el = target.closest(selector);
        tryTarget(el);
        // A panel may contain a composer or positioned controls. Its visible
        // heading or text leaf can still be a safe independent surface.
        if (!chosen.includes(el)) tryTarget(target.closest("span, a, div, button"));
      }
      pickAt(origin.x, origin.y);
      // Sparse application shells often place a single heading between grid
      // samples. Check a bounded number of headings before filling the budget.
      for (const tag of ["h1", "h2"]) {
        const headings = document.getElementsByTagName(tag);
        for (let i = 0; i < 4 && headings[i]; i++) tryTarget(headings[i]);
      }
      for (let y = 1; y < 8 && chosen.length < 6; y += 2) {
        for (let x = 1; x < 10 && chosen.length < 6; x += 2) {
          pickAt(innerWidth * x / 10, innerHeight * y / 8);
        }
      }
      return chosen;
    }
    pick("figure, .card, [role=region], [role=tablist], table, nav", true);
    pick("img, svg[role=img], [role=img]", true);
    const beforeHeading = chosen.length;
    pick("[data-cp-fx-heading], h1, h2", false);
    if (chosen.length === beforeHeading) pick("nav a, [role=tab]", true);
    consider(document.querySelector('[data-cp-effect-part="label"]'), true);
    return chosen;
  }

  function makeFilter(defs, id, rect, type, settings, random, screenBand) {
    const {width:w, height:h} = rect;
    const tear = type === "tear" || type === "combined" ? settings.displacementMax : 0;
    const wave = type === "wave" || type === "combined" ? settings.signal : 0;
    const pixels = type === "corruption" || type === "combined" ? settings.noise : 0;
    const distance = Math.max(tear, wave * 24, pixels * 19);
    const pad = Math.ceil(distance + settings.aberration + 4);
    const box = {x:-pad,y:-pad,width:w+2*pad,height:h+2*pad};
    const filter = svg(defs,"filter",{id, filterUnits:"userSpaceOnUse", primitiveUnits:"userSpaceOnUse",
      ...box,"color-interpolation-filters":"sRGB"});
    const primitive = (name,attrs) => svg(filter,name,attrs);
    let image = "SourceGraphic";
    let displacement;
    const movingBands = [];
    if (distance) {
      const mergeInputs = [];
      function field(name, region, horizontal, moving = false) {
        const channel = n => Math.round(127.5 + n * 127.5);
        const flood = primitive("feFlood",{...region,"flood-color":`rgb(${channel(horizontal)} 128 128)`,result:name});
        if (moving) movingBands.push([flood, region.y]);
        mergeInputs.push(name);
      }
      field("neutral",box,0);
      const count=settings.sliceCount;
      for(let i=0;i<count;i++) {
        if (tear) {
          const wide = i % 3 === 0;
          const width = wide ? w+2*pad : w*(.42+random()*.57);
          field("band"+i, {x:wide?-pad:random()*(w-width), y:h*(i+random()*.35)/count, width,
            height:Math.max(2,h/count*(.35+.57*random()))}, (i%2?-1:1)*(.32+.66*random())*tear/distance);
        }
        if (wave && (!tear || i % 3 === 1)) {
          field("wave"+i, {x:-pad, y:h*(.18+i*.55/count), width:w+2*pad, height:Math.max(2,h/count*.8)},
            Math.sin(i/count*Math.PI*2)*wave*19/distance, true);
        }
        if (pixels && (!tear || i % 3 === 2)) {
          const width = w*(.09+random()*.32)*pixels;
          field("pixel"+i, {x:random()*(w-width), y:h*(i+random()*.5)/count, width,
            height:Math.max(2,h/count*.55*pixels)}, (i%2?-1:1)*pixels*18/distance);
        }
      }
      if (tear) {
        // A common viewport-space scan row crosses independently filtered neighbors.
        field("sync",{x:-pad,y:screenBand-rect.top,width:w+2*pad,height:Math.max(4,innerHeight*.018)},-.8*tear/distance);
      }
      const merge=primitive("feMerge",{result:"map",...box});
      for(const input of mergeInputs) svg(merge,"feMergeNode",{in:input});
      displacement=primitive("feDisplacementMap",{in:"SourceGraphic",in2:"map",
        scale:0,xChannelSelector:"R",yChannelSelector:"G",result:"fracture",...box});
      image="fracture";
      if (pixels) {
        primitive("feOffset",{in:image, dx:pixels*16,dy:0,result:"trail",...box});
        primitive("feComposite",{in:"trail",in2:tear?"pixel2":"pixel0",operator:"in",result:"brokenTrail",...box});
        primitive("feComposite",{in:"brokenTrail",in2:image,operator:"over",result:"signal",...box});
        image="signal";
      }
    }
    const offsets=[];
    // Isolate actual rendered channels, offset each one, then recombine them.
    if (settings.aberration) for(let i=0;i<3;i++) {
      const matrix=Array(20).fill(0); matrix[i*6]=1; matrix[18]=1;
      primitive("feColorMatrix",{in:image,type:"matrix",values:matrix.join(" "),result:"channel"+i});
      offsets.push(primitive("feOffset",{in:"channel"+i,dx:0,dy:0,result:"offset"+i,...box}));
    }
    if (offsets.length) {
      primitive("feBlend",{in:"offset0",in2:"offset1",mode:"screen",result:"rg"});
      primitive("feBlend",{in:"rg",in2:"offset2",mode:"screen",result:"rgb"});
      primitive("feComposite",{in:"rgb",in2:image,operator:"arithmetic",k2:.82,k3:.18,...box});
    }
    return strength => {
      const split=settings.aberration*strength*(type==="tear"?.32:1);
      offsets[0]?.setAttribute("dx",split);
      offsets[1]?.setAttribute("dx",-split*.83);
      offsets[2]?.setAttribute("dx",-split*.35);
      offsets[2]?.setAttribute("dy",split*.22);
      displacement?.setAttribute("scale",String(distance*2*strength));
      for (const [band, y] of movingBands) band.setAttribute("y",y+(1-strength)*h*.19*wave);
    };
  }

  function createLibrary() {
    library = svg(null, "svg", { width: 0, height: 0, "aria-hidden": "true", "data-cp-overlay": "filters" });
    library.style.cssText = "position:fixed!important;width:0!important;height:0!important;pointer-events:none!important;overflow:hidden!important";
    const defs = svg(library, "defs");
    document.documentElement.appendChild(library);
    return defs;
  }

  function start(type, settings, local, seed) {
    stop();
    if (!types.includes(type) || !window.SVGFEDisplacementMapElement || !CSS.supports("filter","url(#cp)")) return false;
    let state=seed>>>0;
    const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    const targets=candidates(local,random);
    if (!targets.some(el=>!el.closest("[data-cp-overlay]"))) return false;
    const rectangles = targets.map(el => el.getBoundingClientRect());
    try {
      const defs = createLibrary();
      const primary=rectangles[0];
      const row=Math.max(0,primary.top)+Math.min(primary.height,innerHeight)*(.3+random()*.4);
      for(const [index, el] of targets.entries()) {
        const id="cp-display-"+crypto.getRandomValues(new Uint32Array(2)).join("-");
        const update=makeFilter(defs,id,rectangles[index],type,settings,random,row);
        const reference='url("#'+id+'")';
        const animation=el.animate([{filter:reference},{filter:reference}],{duration:1,fill:"both"});
        animation.pause();
        active.push({animation,update});
      }
      return true;
    } catch {
      stop();
      return false;
    }
  }
  // Fixed cells are shared by the entire sequence. Only their colours change.
  // The browser interpolates the field before displacing the actual SourceGraphic.
  function makeRegion(defs, region, amplitude, width, fringe) {
    const r = region.rect;
    const id = "cp-display-" + crypto.getRandomValues(new Uint32Array(2)).join("-");
    const pad = Math.ceil(amplitude + fringe);
    const box = { x: -pad, y: -pad, width: r.width + pad * 2, height: r.height + pad * 2 };
    const filter = svg(defs, "filter", { id, filterUnits: "userSpaceOnUse", ...box,
      "color-interpolation-filters": "sRGB" });
    const cols = Math.min(10, Math.max(2, Math.ceil(r.width / width)));
    const rows = Math.min(Math.max(2, Math.floor(36 / cols)), Math.max(1, Math.ceil(r.height / width)));
    const w = box.width / cols, h = box.height / rows;
    const tiles = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const left = x * w - pad, top = y * h - pad;
        const node = svg(filter, "feFlood", { x: left, y: top, width: w + .5, height: h + .5,
          result: "cell" + tiles.length, "flood-color": "#808080" });
        tiles.push({ node, x: r.left + left + w / 2, y: r.top + top + h / 2, colour: 32896 });
      }
    }
    const merge = svg(filter, "feMerge", { ...box, result: "field" });
    for (let i = 0; i < tiles.length; i++) svg(merge, "feMergeNode", { in: "cell" + i });
    svg(filter, "feGaussianBlur", { ...box, in: "field", edgeMode: "duplicate",
      stdDeviation: Math.min(width * .38, Math.min(w, h) * .4), result: "soft" });
    function displace(result, amount) {
      svg(filter, "feDisplacementMap", { ...box, in: "SourceGraphic", in2: "soft",
        xChannelSelector: "R", yChannelSelector: "G", scale: amount * 2, result });
    }
    displace("crest", amplitude);
    if (fringe) {
      displace("redShift", amplitude + fringe);
      const isolate = (input, result, channels) => {
        const matrix = Array(20).fill(0);
        for (const channel of channels) matrix[channel * 6] = 1;
        matrix[18] = 1;
        svg(filter, "feColorMatrix", { in: input, result, type: "matrix", values: matrix.join(" ") });
      };
      isolate("redShift", "red", [0]);
      isolate("crest", "cyan", [1, 2]);
      svg(filter, "feBlend", { in: "cyan", in2: "red", mode: "screen" });
    }
    region.filter = filter;
    region.tiles = tiles;
    region.reference = 'url("#' + id + '")';
    region.amplitude = amplitude;
    region.footprint = Math.hypot(w, h) / 2;
    region.blend = new Set();
  }

  function updateField(region, waves) {
    let visible = false;
    region.blend.clear();
    for (const tile of region.tiles) {
      let vx = 0, vy = 0;
      for (const wave of waves) {
        const dx = tile.x - wave.x, dy = tile.y - wave.y;
        const distance = Math.hypot(dx, dy);
        // Integrate a crest and reverse trough over the cell footprint.
        const width = Math.max(wave.width, region.footprint);
        const offset = (distance - wave.radius) / width;
        if (offset < -1.65 || offset > .8 || !distance) continue;
        const crest = Math.max(0, 1 - Math.abs(offset) / .8);
        const trough = Math.max(0, 1 - Math.abs(offset + .85) / .8);
        const strength = (crest - trough * .48) * wave.strength * wave.amplitude / region.amplitude;
        if (Math.abs(strength) < .008) continue;
        vx += strength * dx / distance;
        vy += strength * dy / distance;
        region.blend.add(wave);
      }
      // Limit the vector length, preserving its direction at intersections.
      const scale = 127 / Math.max(1, Math.hypot(vx, vy));
      const red = Math.round(128 - vx * scale), green = Math.round(128 - vy * scale);
      const colour = red * 256 + green;
      if (colour !== 32896) visible = true;
      if (colour !== tile.colour) {
        tile.node.setAttribute("flood-color", `rgb(${red} ${green} 128)`);
        tile.colour = colour;
      }
    }
    if (visible) for (const wave of region.blend) wave.contributing = true;
    return visible;
  }

  function ripple(amplitude, width, fringe, origin) {
    stop();
    if (!window.SVGFEDisplacementMapElement) return null;
    const regions = candidates(null, null, true, origin).map(el => ({
      el, rect: el.getBoundingClientRect(), waves: [],
    }));
    if (!regions.length) return null;
    const defs = createLibrary();
    const draw = (waves, diagnostics) => {
      let count = 0;
      for (const region of regions) {
        const { rect: r, el, waves: nearby } = region;
        nearby.length = 0;
        if (el.isConnected) for (const wave of waves) {
          const dx = r.left - wave.x, dy = r.top - wave.y;
          const near = Math.hypot(Math.max(dx, -dx - r.width, 0), Math.max(dy, -dy - r.height, 0));
          const far = Math.hypot(Math.max(Math.abs(dx), Math.abs(dx + r.width)), Math.max(Math.abs(dy), Math.abs(dy + r.height)));
          if (wave.radius >= near - wave.width && wave.radius <= far + wave.width * 2) nearby.push(wave);
        }
        if (nearby.length && !region.tiles) makeRegion(defs, region, amplitude, width, fringe);
        const visible = nearby.length && updateField(region, nearby);
        if (!visible && region.animation) {
          region.animation.cancel();
          region.animation = null;
        } else if (visible && !region.animation) {
          const filter = region.reference;
          region.animation = el.animate([{ filter }, { filter }], { duration: 1, fill: "both" });
          region.animation.pause();
          if (!active.includes(region)) active.push(region);
        }
        if (visible) count++;
      }
      if (diagnostics) {
        diagnostics.regions = count;
        diagnostics.cells = regions.reduce((sum, region) => sum + (region.tiles?.length || 0), 0);
        diagnostics.targets = regions.map(({ el, rect, animation }) => ({
          tag: el.localName, x: rect.x, y: rect.y, width: rect.width, height: rect.height, active: !!animation,
        }));
      }
      return count;
    };
    // Only remeasure surfaces touched by a layout change, before any writes.
    // Retire obsolete targets without cancelling the other waves or surfaces.
    draw.refresh = () => {
      const stale = [];
      for (const region of regions) {
        const { el, rect } = region;
        const current = el.isConnected && el.getBoundingClientRect();
        if (!current || current.width !== rect.width || current.height !== rect.height ||
          Math.abs(current.left - rect.left) > .5 || Math.abs(current.top - rect.top) > .5) stale.push(region);
      }
      for (const region of stale) {
        region.animation?.cancel();
        region.filter?.remove();
        regions.splice(regions.indexOf(region), 1);
        const index = active.indexOf(region);
        if (index >= 0) active.splice(index, 1);
      }
      return regions.length;
    };
    draw.touches = target => regions.some(({ el }) =>
      !el.isConnected || el.contains(target) || target.contains(el));
    return draw;
  }

  return {types,start,stop,ripple, level(value){for(const entry of active) entry.update(value);}};
};
