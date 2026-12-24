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

  function candidates(local, random, ripple = false) {
    const chosen = [];
    let pixels = 0;
    function consider(element, hud = false) {
      if (!element || chosen.length >= (ripple ? 9 : 4) || element.matches("html, body, main, form, input, textarea, select")
        || chosen.some(other => other.contains(element) || element.contains(other))) return;
      const r = element.getBoundingClientRect();
      const area = r.width * r.height;
      if (r.width < 55 || r.height < 12 || area > 470000 || pixels + area > (ripple ? 960000 : 640000) ||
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
      for (const selector of [
        "header, nav, [role=navigation]", "figure, .card, table, [role=region]",
        "img, [role=img]", "h1, h2, [data-cp-fx-heading]",
        "aside, article, [data-cp-surface=raised], [data-cp-surface=panel]", "p, h3, li, a[href]",
      ]) {
        const matches = document.querySelectorAll(selector);
        for (let i = 0; i < Math.min(60, matches.length) && chosen.length < 9; i++) consider(matches[i]);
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
  // A click owns one world-space wave. Each filter samples the same two lobes
  // where the circle intersects its element's local horizontal or vertical strips.
  function ripple(x, y, amplitude, width, fringe) {
    stop();
    if (!window.SVGFEDisplacementMapElement) return null;
    const targets = candidates(null, null, true);
    if (!targets.length) return null;
    const regions = targets.map(el => ({ el, rect: el.getBoundingClientRect() }));
    const defs = createLibrary();
    for (const region of regions) {
      const { rect: r } = region;
      const dx = r.left - x, dy = r.top - y;
      region.near = Math.hypot(Math.max(dx, -dx - r.width, 0), Math.max(dy, -dy - r.height, 0));
      region.far = Math.hypot(Math.max(Math.abs(dx), Math.abs(dx + r.width)), Math.max(Math.abs(dy), Math.abs(dy + r.height)));
      region.id = "cp-display-" + crypto.getRandomValues(new Uint32Array(2)).join("-");
      const pad = Math.ceil(amplitude + width);
      const box = { x: -pad, y: -pad, width: r.width + pad * 2, height: r.height + pad * 2 };
      const filter = svg(defs, "filter", { id: region.id, filterUnits: "userSpaceOnUse", ...box,
        "color-interpolation-filters": "sRGB" });
      const inputs = ["neutral"];
      svg(filter, "feFlood", { ...box, "flood-color": "#808080", result: "neutral" });
      region.horizontal = r.width > r.height * 2 || (r.height < r.width * 2 &&
        Math.abs(r.left + r.width / 2 - x) > Math.abs(r.top + r.height / 2 - y));
      const along = region.horizontal ? r.height : r.width;
      region.segments = Math.min(20, Math.max(4, Math.ceil(along / 22)));
      region.tiles = [];
      for (let i = 0; i < region.segments * 4; i++) {
        const result = "segment" + i;
        region.tiles.push(svg(filter, "feFlood", { result, width: 0, height: 0 }));
        inputs.push(result);
      }
      const merge = svg(filter, "feMerge", { ...box, result: "field" });
      for (const input of inputs) svg(merge, "feMergeNode", { in: input });
      svg(filter, "feGaussianBlur", { ...box, in: "field", edgeMode: "duplicate", stdDeviation: width * .19, result: "soft" });
      const displace = result => svg(filter, "feDisplacementMap", { ...box, in: "SourceGraphic", in2: "soft",
        xChannelSelector: "R", yChannelSelector: "G", scale: 0, result });
      region.map = displace("crest");
      if (fringe) {
        region.red = displace("redShift");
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
    }
    return (radius, strength) => {
      for (const region of regions) {
        if (radius < region.near - width || radius > region.far + width * 2 || !region.el.isConnected) {
          region.animation?.cancel();
          region.animation = null;
          continue;
        }
        const { rect: r, tiles } = region;
        const horizontal = region.horizontal;
        const along = horizontal ? r.height : r.width;
        const across = horizontal ? r.width : r.height;
        const center = horizontal ? y - r.top : x - r.left;
        const origin = horizontal ? x - r.left : y - r.top;
        const step = along / region.segments;
        let index = 0;
        for (let i = 0; i < region.segments; i++) {
          const delta = (i + .5) * step - center;
          for (let lobe = 0; lobe < 2; lobe++) {
            const trailing = lobe === 0;
            const distance = trailing ? radius - width * .84 : radius;
            if (Math.abs(delta) >= distance) continue;
            const chord = Math.sqrt(distance * distance - delta * delta);
            for (let side = -1; side <= 1; side += 2) {
              const edge = origin + side * chord;
              if (edge < -width || edge > across + width) continue;
              const tile = tiles[index++];
              const span = Math.min(width * 1.55, width * .68 * distance / Math.max(1, chord));
              const sign = trailing ? -.48 : 1;
              const normal = side * chord / distance * sign, tangent = delta / distance * sign;
              const red = horizontal ? normal : tangent, green = horizontal ? tangent : normal;
              tile.setAttribute("x", horizontal ? edge - span / 2 : i * step);
              tile.setAttribute("y", horizontal ? i * step : edge - span / 2);
              tile.setAttribute("width", horizontal ? span : step + 1);
              tile.setAttribute("height", horizontal ? step + 1 : span);
              tile.setAttribute("flood-color", `rgb(${Math.round(128 - red * 127)} ${Math.round(128 - green * 127)} 128)`);
            }
          }
        }
        for (let i = index; i < region.used; i++) tiles[i].setAttribute("width", 0);
        region.used = index;
        region.map.setAttribute("scale", amplitude * 2 * strength);
        region.red?.setAttribute("scale", (amplitude + fringe) * 2 * strength);
        if (!index && region.animation) {
          region.animation.cancel();
          region.animation = null;
        } else if (!region.animation && index) {
          const filter = 'url("#' + region.id + '")';
          region.animation = region.el.animate([{ filter }, { filter }], { duration: 1, fill: "both" });
          region.animation.pause();
          if (!active.includes(region)) active.push(region);
        }
      }
    };
  }

  return {types,start,stop,ripple, level(value){for(const entry of active) entry.update(value);}};
};
