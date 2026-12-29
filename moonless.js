(() => {
  if (globalThis.domOverlay) return globalThis.domOverlay.id === "moonless";
  const graphics = globalThis.moonlessGraphics;
  const createInput = globalThis.createMoonlessInput;
  const createSlash = globalThis.createMoonlessSlash;
  const createMugetsu = globalThis.createMugetsu;
  delete globalThis.createMugetsu;
  const fracture = globalThis.moonlessFracture;
  delete globalThis.moonlessGraphics;
  delete globalThis.createMoonlessInput;
  delete globalThis.createMoonlessSlash;
  delete globalThis.moonlessFracture;
  delete globalThis.moonlessSlashArt;

  return globalThis.overlayRuntime.mount("moonless", (session, initial) => {
    const root = document.documentElement;
    const marker = root.getAttribute("data-ml");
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
    const attributes = ["data-ml-ink", "data-ml-surface", "data-ml-source", "data-ml-backdrop", "data-ml-photo", "data-ml-logo"];
    const ignored = "head,script,style,link,meta,noscript,template,[data-ml-layer]";
    const islands = "pre,code,kbd,samp,math,svg,canvas,video,audio,iframe,object,embed,[role=img],[role=graphics-document],[data-visualization],[data-chart],[data-testid*=chart],[class*=mermaid],[class*=plotly],[class*=highcharts],[class*=katex]";
    const panel = "article,aside,section,header,nav,footer,figure,table,fieldset,dialog,blockquote,.card,.panel,[role=dialog],[role=menu],[role=region],[role=tabpanel],[role=navigation],[role=banner]";
    const control = "input,textarea,select,button,[role=button],[role=textbox],[role=combobox],[contenteditable]:not([contenteditable=false])";
    let batch = 0, paint = 0, serial = 0;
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
    function preserve(element, css) {
      if (element.matches("video,audio,iframe,embed,object,canvas,svg,math")) return [];
      if (tracked.has(element) && element.hasAttribute("data-ml-source")) {
        return [null, null, element.getAttribute("data-ml-source"), element.getAttribute("data-ml-backdrop")];
      }
      let bg = css.backgroundColor;
      let color = css.color;
      const parent = element.parentElement;
      const inherited = parent && getComputedStyle(parent).color === color;
      if (inherited && parent.hasAttribute("data-ml-ink")) {
        color = tracked.get(parent)?.originalColor || color;
      }
      if (bg === "rgba(0, 0, 0, 0)") {
        for (let ancestor = parent; ancestor; ancestor = ancestor.parentElement) {
          if (ancestor.hasAttribute("data-ml-surface")) {
            bg = tracked.get(ancestor)?.originalBackground || originalPaper;
            break;
          }
          const value = getComputedStyle(ancestor).backgroundColor;
          if (value !== "rgba(0, 0, 0, 0)") {
            bg = value;
            break;
          }
        }
      }
      if (bg === "rgba(0, 0, 0, 0)") bg = originalPaper;
      // Transparent islands can arrive after their parent has been themed.
      // Preserve the site's text and use a contrasting backing when needed.
      if (css.backgroundColor === "rgba(0, 0, 0, 0)" && !bitmapBackground(css)) {
        const brightness = value => {
          const [r, g, b] = value.match(/[\d.]+/g)?.map(Number) || [];
          return r * .2126 + g * .7152 + b * .0722;
        };
        if (Math.abs(brightness(color) - brightness(bg)) < 100) {
          bg = brightness(color) > 130 ? "#121214" : "#ffffff";
        }
      }
      return [null, null, color, bg];
    }

    function bitmapBackground(css) {
      return css.backgroundImage.includes("url(") || css.backgroundImage.includes("image-set(");
    }

    function photo(element) {
      const logo = element.matches(".mw-logo-wordmark,.mw-logo-tagline") &&
        element.closest(".mw-logo") && (element.hasAttribute("data-ml-logo") || getComputedStyle(element).filter === "none");
      return [null, null, null, null, eligiblePhoto(element) ? preferences.imageMode : null, logo ? "light" : null];
    }

    function classify(element, writes) {
      if (element.localName === "img") {
        writes.push([element, photo(element)]);
        return false;
      }
      const css = getComputedStyle(element);
      const bitmap = bitmapBackground(css);
      if (element.matches(islands) || bitmap || css.mixBlendMode !== "normal" || css.backdropFilter !== "none") {
        writes.push([element, preserve(element, css)]);
        return false;
      }
      if (css.maskImage !== "none") {
        writes.push([element, ["mask"]]);
        return false;
      }
      const field = element.matches("input,textarea,select,[role=textbox],[contenteditable]:not([contenteditable=false])");
      const button = element.matches("button,[role=button],input[type=submit],input[type=button]");
      const isPanel = element.matches(panel);
      const isHeading = element.matches("h1,h2,h3,[role=heading]");
      const filled = css.backgroundColor !== "rgba(0, 0, 0, 0)";
      const ink = element.matches("small,time,figcaption,caption,[role=note],:disabled") ? "muted" : "white";
      let surface;
      if (element === document.body || element.localName === "main") surface = "void";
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
      const parent = tracked.get(element.parentElement);
      const originalColor = parent && parent.originalColor && css.color === getComputedStyle(element.parentElement).color
        ? parent.originalColor : css.color;
      const originalBackground = filled ? css.backgroundColor : parent?.originalBackground;
      writes.push([element, [ink, surface], kind, originalColor, originalBackground]);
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
      const writes = [];
      const deadline = performance.now() + 5;
      let n = 0;
      while (stack.length && n++ < 320 && performance.now() < deadline) {
        const el = stack.pop();
        if (el.matches(ignored) || el.namespaceURI !== "http://www.w3.org/1999/xhtml") continue;
        if (!el.isConnected || el.parentElement?.closest(islands + ",[data-ml-source]")) {
          if (tracked.has(el)) writes.push([el, []]);
        } else if (!classify(el, writes)) {
          // A previously themed subtree can become a chart or code sample.
          // Revisit its descendants to restore their original attributes.
          if (!tracked.get(el)?.originalColor) continue;
        }
        for (let child = el.lastElementChild; child; child = child.previousElementSibling) stack.push(child);
      }
      for (const [element, values, kind, originalColor, originalBackground] of writes) {
        apply(element, values, kind);
        const record = tracked.get(element);
        if (record && originalColor && !record.originalColor) {
          record.originalColor = originalColor;
          record.originalBackground = originalBackground;
        }
      }
      if (pending.size || stack.length) requestBatch();
      requestPaint();
    }

    const mutations = new MutationObserver(entries => {
      for (const entry of entries) {
        if (entry.target.closest?.("[data-ml-layer]")) continue;
        if (entry.type === "attributes") queue(entry.target);
        else {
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
      root.setAttribute("data-ml", preferences.profile);
      input.configure(value.interactions, effects);
      slash.configure(value.interactions.slash, effects, value.interactions.mugetsu);
      session.clearMotion();
      clearPreview();
      ambience();
      if (imageChanged) {
        for (const img of document.images) {
          if (!img.closest(islands + ",[data-ml-source]")) apply(img, photo(img));
        }
      }
      requestPaint();
    }

    const originalPaper = getComputedStyle(root).colorScheme.startsWith("dark") ? "rgb(18,18,20)" : "rgb(255,255,255)";
    return {
      start() {
        sheet = graphics.layer("brush");
        mutations.observe(root, { subtree:true, childList:true, attributes:true,
          attributeFilter:["class","style","role","hidden","open","src","srcset","contenteditable","aria-hidden"] });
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
        slash.stop();
        input.stop();
        cancelAnimationFrame(paint);
        clearPreview();
        sheet?.remove();
        for (const node of smoke) node.remove();
        for (const element of tracked.keys()) apply(element, []);
        restoreAttribute(root, "data-ml", marker);
        visible.clear();
        pending.clear();
        stack.length = 0;
      },
    };
  });
})();
