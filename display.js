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
    for (const { animation } of active) animation.cancel();
    active.length = 0;
    library?.remove();
    library = undefined;
  }

  function candidates(local, random) {
    const chosen = [];
    let pixels = 0;
    function consider(element, hud = false) {
      if (!element || chosen.length >= 4 || element.matches("html, body, main, form, input, textarea, select")
        || chosen.some(other => other.contains(element) || element.contains(other))) return;
      const r = element.getBoundingClientRect();
      const area = r.width * r.height;
      if (r.width < 55 || r.height < 12 || area > 470000 || pixels + area > 640000 ||
        r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return;
      if (!hud) {
        const css = getComputedStyle(element);
        if (css.filter !== "none" || css.transform !== "none" || css.visibility !== "visible" ||
          element.closest("form, [contenteditable=true], [aria-hidden=true], dialog, [popover]")) return;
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

  function start(type, settings, local, seed) {
    stop();
    if (!types.includes(type) || !window.SVGFEDisplacementMapElement || !CSS.supports("filter","url(#cp)")) return false;
    let state=seed>>>0;
    const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    const targets=candidates(local,random);
    if (!targets.some(el=>!el.closest("[data-cp-overlay]"))) return false;
    const rectangles = targets.map(el => el.getBoundingClientRect());
    try {
      library=svg(null,"svg",{width:0,height:0,"aria-hidden":"true","data-cp-overlay":"filters"});
      library.style.cssText="position:fixed!important;width:0!important;height:0!important;pointer-events:none!important;overflow:hidden!important";
      const defs=svg(library,"defs");
      document.documentElement.appendChild(library);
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
  return {types,start,stop, level(value){for(const entry of active) entry.update(value);}};
};
