(() => {
  if (globalThis.domOverlay) return globalThis.domOverlay.id === "moonless";
  const graphics = globalThis.moonlessGraphics;
  const createInput = globalThis.createMoonlessInput;
  const createSlash = globalThis.createMoonlessSlash;
  const createMugetsu = globalThis.createMugetsu;
  const createContent = globalThis.createMoonlessContent;
  delete globalThis.createMugetsu;
  delete globalThis.createMoonlessContent;
  const fracture = globalThis.moonlessFracture;
  delete globalThis.moonlessGraphics;
  delete globalThis.createMoonlessInput;
  delete globalThis.createMoonlessSlash;
  delete globalThis.moonlessFracture;
  delete globalThis.moonlessSlashArt;

  return globalThis.overlayRuntime.mount("moonless", (session, initial) => {
    const root = document.documentElement;
    const marker = root.getAttribute("data-ml");
    const markerScheme = root.getAttribute("data-ml-scheme");
    const { listen, restoreAttribute } = session;
    let cinematic = false;
    const slash = createSlash(session, graphics, fracture, (active, mode) => {
      root.toggleAttribute("data-ml-slashing", active);
      if (active) clearPreview();
      if (!mode) return;
      cinematic = active;
      for (const node of smoke) {
        for (const animation of node.getAnimations()) {
          if (active) animation.pause();
          else animation.play();
        }
      }
      if (active) {
        input.stop();
        cancelAnimationFrame(paint);
        paint = 0;
      } else requestPaint();
    }, createMugetsu);
    const input = createInput(session, graphics, slash);
    const tracked = new Map(), visible = new Set(), seeds = new WeakMap();
    const pending = new Set(), stack = [], smoke = [];
    const attributes = ["data-ml-ink", "data-ml-surface", "data-ml-source", "data-ml-backdrop", "data-ml-photo", "data-ml-logo", "data-ml-fade"];
    const marked = attributes.map(name => "[" + name + "]").join(",");
    const ignored = "head,script,style,link,meta,noscript,template,[data-ml-layer]";
    const islands = "pre,code,kbd,samp,math,svg,canvas,video,audio,iframe,object,embed,[role=img],[role=graphics-document],[data-visualization],[data-chart],[data-testid*=chart],[class*=mermaid],[class*=plotly],[class*=highcharts],[class*=katex]";
    const held = islands + ",[data-ml-source]";
    const code = "pre,code,kbd,samp,[translate=no]";
    const panel = "article,aside,section,header,nav,footer,figure,table,fieldset,dialog,blockquote,.card,.panel,[role=dialog],[role=menu],[role=region],[role=tabpanel],[role=navigation],[role=banner]";
    const control = "input,textarea,select,button,[role=button],[role=textbox],[role=combobox],[contenteditable]:not([contenteditable=false])";
    const content = createContent(root, control);
    const drawings = new Set();
    const changed = new Set(), lifted = new Set(), sunken = new WeakSet(), pictureSizes = new WeakMap();
    let batch = 0, paint = 0, serial = 0, siteTimer = 0, paintedRoot = false, lightSite = false;
    let preferences = initial, effects, sheet, preview, previewTimer;
    const visibility = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting && tracked.has(entry.target)) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      requestPaint();
    });
    const resize = new ResizeObserver(requestPaint);

    function apply(element, values, kind) {
      let record = tracked.get(element);
      if (!record) {
        if (!kind && !values.some(Boolean)) return;
        record = { originals: attributes.map(name => element.getAttribute(name)) };
        tracked.set(element, record);
      }
      attributes.forEach((attr, i) => {
        const value = values[i] ?? record.originals[i];
        if (element.getAttribute(attr) !== value) restoreAttribute(element, attr, value);
      });
      if (kind && !record.kind) {
        visibility.observe(element);
        if (!seeds.has(element)) seeds.set(element, ++serial);
      } else if (!kind && record.kind) {
        visibility.unobserve(element);
        visible.delete(element);
      }
      record.kind = kind;
      if (!kind && !values.some(Boolean)) tracked.delete(element);
    }

    function restore(element) {
      if (tracked.has(element)) apply(element, []);
    }

    // Remove theme marks from content that has become part of an island.
    function release(element) {
      for (const node of element.querySelectorAll(marked)) restore(node);
      if (!element.matches("[data-ml-source]")) restore(element);
    }

    // The site's own colors are readable whenever the root marker is absent.
    function markSite(elements = []) {
      const site = content.readSite();
      for (const element of elements) content.remember(element, getComputedStyle(element));
      paintedRoot = site.paintedRoot;
      lightSite = !content.dark(content.parse(content.site(document.body ?? root).background));
      root.setAttribute("data-ml", preferences.profile);
      restoreAttribute(root, "data-ml-scheme", site.isDark ? markerScheme : "light");
    }

    // A site can switch between light and dark while the overlay is on.
    function siteChanged() {
      clearTimeout(siteTimer);
      siteTimer = setTimeout(() => {
        const page = document.body ?? root;
        const before = content.site(page);
        root.removeAttribute("data-ml");
        content.forget();
        markSite(tracked.keys());
        const after = content.site(page);
        if (before.color === after.color && before.background === after.background) return;
        for (const element of [...tracked.keys()]) {
          if (element.matches("[data-ml-source],[data-ml-backdrop],[data-ml-logo],[data-ml-fade]")) restore(element);
        }
        queue(page);
      }, 120);
    }

    function eligiblePhoto(el) {
      if (preferences.imageMode === "original" || el.naturalWidth < 220 || el.naturalHeight < 120) return false;
      if (el.closest("header,nav,aside,button,[role=button],[role=img],[aria-hidden=true],form,pre,code") ||
          el.closest(islands)) return false;
      if (/avatar|logo|icon|graph|chart|plot|diagram|code|barcode|qr|flag|brand|map|profile|badge|sprite|math|screenshot/i.test(
        [el.className, el.alt, el.id, el.currentSrc].join(" "))) return false;
      return /\.(?:jpe?g|avif|webp)(?:[?#]|$)/i.test(el.currentSrc) ||
        (el.closest("figure") && !/\.svg(?:[?#]|$)|^data:image\/svg/i.test(el.currentSrc));
    }

    // Keep a code or graphic island in its own original contrast context.
    // Only its root receives a backdrop. Descendants retain their CSS,
    // including individual syntax colours, image filters and SVG paints.
    // Code that only follows the page's text stays in Moonless ink.
    function protect(island, writes, sources) {
      if (island.matches("[data-ml-source],[data-ml-backdrop],video,audio")) return;
      if (island.matches(code) && content.sample(island) === "readable") return;
      const media = island.matches("canvas,iframe,embed,object");
      const graphic = media || island.matches("svg,math");
      const element = media ? content.frame(island) : island;
      const parent = element?.parentElement;
      if (!parent || element.hasAttribute("data-ml-source")) return;
      const behind = content.backdrop(parent);
      const stacked = element === island && content.overPicture(island);
      if (graphic) {
        // Drawings from a dark page already suit Moonless.
        if (content.dark(behind) || (media && stacked)) return;
        const state = media ? "unreadable" : content.sample(island);
        if (state === "readable") return;
        if (state === "icon") {
          writes.push([island, [null, null, null, null, null, "light"]]);
          return;
        }
      }
      const css = getComputedStyle(element);
      content.remember(element, css);
      const { color, background, image } = content.site(element);
      const own = content.parse(background);
      const solid = content.over(own, behind);
      let back = null;
      if (!stacked) {
        // Frosted bars stay translucent while their text can still be read.
        const glass = own[3] > 0 && !graphic && !element.matches(islands) &&
          content.contrast(content.parse(color), content.over(own, [3, 3, 3, 1])) >= 4.5;
        back = own[3] === 1 || glass ? background : content.css(solid);
        // Use a contrasting backing when the site's own pair cannot be read.
        if (!own[3] && !content.isPicture(image) && content.contrast(content.parse(color), solid) < 3) {
          back = content.dark(content.parse(color)) ? "#ffffff" : "#121214";
        }
      }
      writes.push([element, [null, null, color, back]]);
      sources.add(element);
    }

    // A blend mode mixes a picture with what lies behind it, so its wrapper keeps
    // the background the site used. Black would swallow a "multiply" blend.
    function blended(element, writes, sources) {
      if (!element.matches(content.pictures) && !element.querySelector(content.pictures)) return false;
      const parent = element.parentElement;
      if (!parent || parent === document.body || parent.hasAttribute("data-ml-source") ||
          !content.brief(parent) || !content.fits(element, parent)) return false;
      content.remember(parent, getComputedStyle(parent));
      const { color, background } = content.site(parent);
      const back = content.over(content.parse(background), content.backdrop(parent.parentElement));
      writes.push([parent, [null, null, color, content.css(back)]]);
      sources.add(parent);
      return true;
    }

    // Transparent drawings may only suit a light page. Their pixels are not read,
    // so any image that can have transparency keeps the backdrop it had.
    function imageBackdrop(element) {
      if (!element.naturalWidth || !element.parentElement || /\.jpe?g(?:[?#]|$)/i.test(element.currentSrc)) return null;
      const { width, height } = element.getBoundingClientRect();
      if (width < 48 || height < 24 || !content.frame(element) || content.overPicture(element)) return null;
      if (/absolute|fixed/.test(getComputedStyle(element).position)) {
        for (let below = element.previousElementSibling; below; below = below.previousElementSibling) {
          if (below.firstElementChild || content.hasText(below)) return null;
        }
      }
      const behind = content.backdrop(element.parentElement);
      return content.dark(behind) ? null : content.css(behind);
    }

    // A picture that arrives or changes size can end up below an element that
    // was themed earlier.
    function arrived(picture) {
      const { width, height } = picture.getBoundingClientRect();
      const size = Math.round(width) + "x" + Math.round(height);
      if (pictureSizes.get(picture) === size) return;
      pictureSizes.set(picture, size);
      for (const element of content.above(picture)) {
        sunken.add(element);
        lifted.add(element);
      }
      let box = picture.parentElement;
      for (let up = 0; box && box !== document.body && up < 4; box = box.parentElement, up++) {
        const outer = box.getBoundingClientRect();
        if (outer.width * outer.height > width * height * 2.5) break;
        for (const element of box.querySelectorAll("[data-ml-surface],[data-ml-backdrop],[data-ml-ink=mask]")) {
          if (element === picture || element.contains(picture)) continue;
          // An island keeps its colors once set, so start it again from scratch.
          if (element.matches(held) && content.overPicture(element)) restore(element);
          queue(element);
        }
      }
    }

    function photo(element) {
      const logo = element.matches(".mw-logo-wordmark,.mw-logo-tagline") &&
        element.closest(".mw-logo") && (element.hasAttribute("data-ml-logo") || getComputedStyle(element).filter === "none");
      return [null, null, null, logo ? null : imageBackdrop(element),
        eligiblePhoto(element) ? preferences.imageMode : null, logo ? "light" : null];
    }

    // Returns whether the element's children still need to be themed.
    function classify(element, writes, sources) {
      if (element.localName === "img") {
        if (getComputedStyle(element).mixBlendMode !== "normal") blended(element, writes, sources);
        writes.push([element, photo(element)]);
        arrived(element);
        return false;
      }
      const css = getComputedStyle(element);
      if (changed.delete(element) && content.site(element) && element !== document.body) {
        // Lazy loading often adds the real background after the placeholder.
        // Lift the theme's own background for a moment to read the new one.
        element.removeAttribute("data-ml-surface");
        content.reread(element, css);
      }
      content.remember(element, css);
      const bitmap = content.isPicture(content.site(element).image);
      const filled = css.backgroundColor !== "rgba(0, 0, 0, 0)";
      const drawn = filled || css.backgroundImage !== "none";
      const blend = css.mixBlendMode !== "normal", frosted = css.backdropFilter !== "none";
      const raised = css.position !== "static" && (css.position !== "relative" || css.zIndex !== "auto");
      if (!bitmap && (drawn || raised || frosted || css.maskImage !== "none" || element.matches(panel + "," + control)) &&
          content.seeThrough(element) && content.brief(element) && content.overPicture(element)) {
        writes.push([element, [null, null, content.site(element).color]]);
        sources.add(element);
        return false;
      }
      if (bitmap || blend || frosted) {
        if (bitmap) {
          content.changedAround(element.parentElement);
          arrived(element);
        }
        if (!blend || !blended(element, writes, sources)) protect(element, writes, sources);
        return false;
      }
      // An empty layer over other content is a fade, a scrim or a click target. An
      // opaque surface would hide what it lies on, so it stays as it was.
      const empty = !element.firstElementChild && !content.hasText(element);
      if (empty && /absolute|fixed/.test(css.position) && content.seeThrough(element) && !element.matches("input,textarea,select") &&
          (!element.matches(control) || element.offsetWidth * element.offsetHeight > 3000)) {
        const fade = element.getAttribute("data-ml-fade") ?? (lightSite && content.pale(css) ? "self" : null);
        writes.push([element, [null, null, null, null, null, null, fade]]);
        return false;
      }
      // A masked icon is an empty element with a fill. A mask on a container
      // only fades it, and without a fill there is nothing to draw.
      if (css.maskImage !== "none" && drawn && empty) {
        writes.push([element, ["mask"]]);
        return false;
      }
      const field = element.matches("input,textarea,select,[role=textbox],[contenteditable]:not([contenteditable=false])");
      const button = element.matches("button,[role=button],input[type=submit],input[type=button]");
      const isPanel = element.matches(panel);
      const isHeading = element.matches("h1,h2,h3,[role=heading]");
      const ink = css.backgroundClip === "text" ? "clip" : element.matches("small,time,figcaption,caption,[role=note],:disabled") ? "muted" : "white";
      let surface;
      if (element === document.body) surface = paintedRoot ? "void" : null;
      else if (sunken.has(element)) surface = null;
      else if (element.localName === "main") surface = "void";
      else if (button || element.matches("th,[role=columnheader]")) surface = "ash";
      else if (field) surface = "field";
      else if (isPanel || filled || css.backgroundImage !== "none") surface = "shadow";
      let kind;
      if (element.matches("input[type=checkbox],input[type=radio],input[type=range]")) kind = null;
      else if (element.matches(control)) kind = "control";
      else if (isHeading) kind = "heading";
      else if (element.matches("hr")) kind = "divider";
      else if (element.matches("a[href],[role=link]")) kind = "link";
      else if (isPanel || (filled && element.localName === "div" && css.borderTopWidth !== "0px")) kind = "panel";
      // Once inverted, a fade no longer looks pale, so keep what was found first.
      const fade = element.getAttribute("data-ml-fade") ??
        (lightSite && css.position !== "static" ? content.paleParts(element) : null);
      writes.push([element, [ink, surface, null, null, null, null, fade], kind]);
      return true;
    }

    function requestPaint() {
      if (!paint && !cinematic && !session.signal.aborted) paint = requestAnimationFrame(draw);
    }

    function draw() {
      paint = 0;
      if (!sheet || document.hidden) return;
      const width = innerWidth, height = innerHeight;
      const ctx = sheet.getContext("2d");
      const surfaces = [], controls = [], links = [];
      let checked = 0;
      for (const element of visible) {
        if (++checked > 140) break;
        const record = tracked.get(element);
        if (!record?.kind || !element.isConnected) continue;
        const rect = element.getBoundingClientRect();
        if (rect.width < 10 || rect.height < 2 || rect.top >= height || rect.bottom <= 0 ||
          rect.right <= 0 || rect.left >= width || rect.height > height * 1.5) continue;
        const item = {x:rect.x,y:rect.y,width:rect.width,height:rect.height,kind:record.kind,seed:seeds.get(element)};
        if (record.kind === "control") {
          if (controls.length < 22) controls.push(item);
        } else if (record.kind === "link") {
          if (links.length < 10 && rect.height < 30 && rect.width < 300 && !element.childElementCount) links.push(item);
        } else if (surfaces.length < 32) surfaces.push(item);
      }
      const studies = [];
      if (effects.ink > .25) {
        for (const x of [12, width - 82, width * .66]) {
          const y = height * .7;
          if ([[x,y],[x+60,y],[x,y+60],[x+60,y+60],[x+30,y+30]].every(([px,py]) => {
            const hit = document.elementFromPoint(px,py);
            return hit === root || hit === document.body || hit?.matches("main,[role=main]");
          })) studies.push(x);
        }
      }
      ctx.clearRect(0, 0, width, height);
      graphics.edgeShading(ctx, width, height, effects);
      ctx.save();
      for (const item of controls) {
        const clip = new Path2D();
        clip.rect(0, 0, width, height);
        clip.rect(item.x - 2, item.y - 2, item.width + 4, item.height + 4);
        ctx.clip(clip, "evenodd");
      }
      for (const item of surfaces) graphics.outline(ctx, item, effects);
      for (const item of links) graphics.outline(ctx, item, effects);
      for (let i = 0; i < Math.min(studies.length, Math.ceil(effects.ink * 2)); i++) {
        graphics.study(ctx, studies[i], height * .7, 100 + i, effects.ink);
      }
      ctx.restore();
      for (const item of controls) graphics.outline(ctx, item, effects);
    }

    function ambience() {
      for (const node of smoke) node.remove();
      smoke.length = 0;
      if (!session.canMove() || !effects.smoke) return;
      for (const side of ["left", "right"]) {
        const node = graphics.layer("smoke", 320, 178);
        node.dataset.side = side;
        smoke.push(node);
        graphics.smoke(node.getContext("2d"), side === "left" ? 475 : 636, effects, side === "right");
        const opacity = .18 + effects.smoke * .7;
        session.animate(node, [
          { transform: "translate(0,0) scale(1)", opacity: opacity * .4 },
          { transform: "translate(9px,-6px) scale(1.06)", opacity },
          { transform: "translate(-5px,4px) scale(.98)", opacity: opacity * .5 },
        ], { duration: side === "left" ? 13700 : 18900, iterations: Infinity, direction: "alternate", easing: "ease-in-out" });
      }
    }

    function requestBatch() {
      if (!batch && !session.signal.aborted) batch = requestAnimationFrame(process);
    }

    function queue(element) {
      if (element?.nodeType !== Node.ELEMENT_NODE || element.matches("[data-ml-layer]")) return;
      pending.add(element);
      requestBatch();
    }

    function process() {
      batch = 0;
      if (!stack.length) {
        for (const element of pending) stack.push(element);
        pending.clear();
      }
      const writes = [], checked = new Set(), sources = new Set();
      const deadline = performance.now() + 5;
      let n = 0;
      while (stack.length && n++ < 320 && performance.now() < deadline) {
        const el = stack.pop();
        if (el.matches(ignored)) continue;
        if (!el.isConnected) restore(el);
        else {
          // New nodes can arrive inside an island, such as streamed code tokens.
          let island = el.namespaceURI !== "http://www.w3.org/1999/xhtml" || el.matches(held) ? el : null;
          for (let up = el.parentElement?.closest(held); up; up = up.parentElement?.closest(held)) island = up;
          if (island) {
            release(el);
            const later = island.matches("svg,math") ||
              (island.matches(code) && !island.hasAttribute("data-ml-source") && content.sample(island, true) === "readable");
            if (later) drawings.add(island);
            else if (!checked.has(island)) protect(island, writes, sources);
            checked.add(island);
            continue;
          }
          if (!classify(el, writes, sources)) continue;
        }
        for (let child = el.lastElementChild; child; child = child.previousElementSibling) stack.push(child);
      }
      for (const args of writes) apply(...args);
      // Drawings are judged once the text around them has its new color. Doing it
      // after the last batch keeps the extra style work to a single pass.
      if (!stack.length && !pending.size && drawings.size) {
        writes.length = 0;
        for (const element of drawings) if (element.isConnected) protect(element, writes, sources);
        drawings.clear();
        for (const args of writes) apply(...args);
      }
      for (const element of sources) release(element);
      for (const element of lifted) {
        const record = tracked.get(element);
        if (record) restoreAttribute(element, "data-ml-surface", record.originals[1]);
      }
      lifted.clear();
      content.endBatch();
      if (pending.size || stack.length) requestBatch();
      requestPaint();
    }

    const mutations = new MutationObserver(entries => {
      for (const entry of entries) {
        if (entry.target.closest?.("[data-ml-layer]")) continue;
        if (entry.type === "attributes") {
          const site = entry.target === root || entry.target === document.body;
          if (site && entry.attributeName !== "style") siteChanged();
          if (entry.target.hasAttribute("data-ml-surface")) changed.add(entry.target);
          queue(entry.target);
        } else {
          // A chart can be drawn into an SVG that is already on the page.
          if (entry.addedNodes.length && entry.target.closest?.(islands)) queue(entry.target);
          for (const node of entry.addedNodes) queue(node);
          for (const node of entry.removedNodes) queue(node);
        }
      }
    });

    function clearPreview() {
      clearTimeout(previewTimer);
      preview?.remove();
      preview = undefined;
    }

    function play(kind) {
      if (kind === "slash" || kind === "mugetsu") return slash.preview(kind);
      if (cinematic) return false;
      if (kind === "trail" || kind === "dispersion") return input.preview(kind);
      if ((!effects[kind] && kind !== "imageMode") || !session.canMove()) return false;
      clearPreview();
      preview = graphics.layer("preview", 280, 150);
      const ctx = preview.getContext("2d");
      ctx.fillStyle = "#030303";
      ctx.fillRect(0, 0, 280, 150);
      if (kind === "imageMode") {
        preview.dataset.mlPhoto = preferences.imageMode;
        graphics.landscape(ctx);
      } else if (kind === "smoke") graphics.smoke(ctx, 986, effects, false);
      else if (kind === "ink") graphics.study(ctx, 100, 31, 22, effects.ink);
      else {
        const sample = { ...effects };
        if (kind === "crimson" || kind === "violet") {
          sample.energy = 1;
          sample.crimson = kind === "crimson" ? effects.crimson : 0;
          sample.violet = kind === "violet" ? effects.violet : 0;
        }
        if (kind !== "brush") graphics.edgeShading(ctx, 280, 150, sample);
        graphics.outline(ctx, {kind:"panel",x:22,y:22,width:236,height:106,seed:31}, sample);
      }
      previewTimer = setTimeout(clearPreview, 1500);
      return true;
    }

    function update(value) {
      const imageChanged = preferences.imageMode !== value.imageMode;
      preferences = value;
      effects = Object.fromEntries(Object.entries(value.effects).map(([name, setting]) =>
        [name, setting.enabled ? setting.intensity / 100 : 0]));
      if (content.site(root)) root.setAttribute("data-ml", preferences.profile);
      else markSite();
      input.configure(value.interactions, effects);
      slash.configure(value.interactions.slash, effects, value.interactions.mugetsu);
      session.clearMotion();
      clearPreview();
      ambience();
      if (imageChanged) {
        for (const img of document.images) {
          if (!img.closest(held)) apply(img, photo(img));
        }
      }
      requestPaint();
    }

    return {
      start() {
        sheet = graphics.layer("brush");
        mutations.observe(root, { subtree:true, childList:true, attributes:true,
          attributeFilter:["class","style","role","hidden","open","src","srcset","contenteditable","aria-hidden","data-theme","data-color-mode"] });
        listen(content.darkScheme, "change", siteChanged);
        resize.observe(root);
        listen(document, "scroll", requestPaint, true);
        listen(document, "load", event => { if (event.target.localName === "img") queue(event.target); }, true);
        listen(window, "resize", () => {
          graphics.resize(sheet, innerWidth, innerHeight);
          requestPaint();
        });
        session.onAvailability(() => { slash.stop(); input.stop(); clearPreview(); ambience(); requestPaint(); });
        update(initial);
        queue(document.body);
      },
      update,
      preview: play,
      debug: () => ({ ...input.debug(), slash: slash.debug(), profile: preferences.profile, smoke: smoke.length, visible: visible.size, tracked: tracked.size }),
      disable() {
        mutations.disconnect();
        resize.disconnect();
        visibility.disconnect();
        cancelAnimationFrame(batch);
        clearTimeout(siteTimer);
        slash.stop();
        input.stop();
        cancelAnimationFrame(paint);
        clearPreview();
        sheet?.remove();
        for (const node of smoke) node.remove();
        for (const element of tracked.keys()) apply(element, []);
        restoreAttribute(root, "data-ml", marker);
        restoreAttribute(root, "data-ml-scheme", markerScheme);
        visible.clear();
        pending.clear();
        drawings.clear();
        stack.length = 0;
      },
    };
  });
})();
