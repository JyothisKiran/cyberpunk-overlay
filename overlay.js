(async () => {
  function dependenciesReady() {
    return typeof globalThis.cyberpunkSettings?.normalize === "function" &&
      typeof globalThis.createCyberpunkDisplay === "function" &&
      typeof globalThis.createCyberpunkInteraction === "function";
  }

  if (globalThis.cyberpunkOverlay) return true;
  if (!dependenciesReady()) {
    try {
      const loaded = await globalThis.chrome?.runtime?.sendMessage({ type: "overlay-dependencies" });
      if (!loaded) return false;
    } catch {
      // A tab can outlive the extension context when the unpacked build is reloaded.
      return false;
    }
    if (globalThis.cyberpunkOverlay) return true;
    if (!dependenciesReady()) {
      console.warn("Cyberpunk Overlay could not load its scripts. Reload the extension and refresh this tab.");
      return false;
    }
  }
  const root = document.documentElement;
  const active = "data-cyberpunk-dom-overlay";
  const originalMarker = root.getAttribute(active);
  const attributes = ["data-cp-surface", "data-cp-ink", "data-cp-control", "data-cp-edge", "data-cp-icon", "data-cp-fx-heading"];
  const palette = {};
  const state = new WeakMap();
  const changes = new Map();
  const pending = new Set();
  const stack = [];
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  const colorCache = new Map();
  let canvas;
  let frame = 0;
  let ready = false;
  let revealed = false;
  let lastMutation = -Infinity;

  const ignored = "head, script, style, link, meta, noscript, template, [data-cp-overlay], [data-cp-effect-part]";
  const media = "img, picture, video, audio, canvas, iframe, object, embed, math, [role='img'], [contenteditable]:not([contenteditable='false'])";
  const floating = "dialog, [popover], [role='dialog'], [role='alertdialog'], [role='menu'], [role='listbox'], [role='tooltip']";
  const panels = "main, article, nav, aside, header, footer, fieldset, table, blockquote, pre, [role='banner'], [role='navigation'], [role='complementary'], [role='region'], [role='table'], [role='grid'], [role='tabpanel']";
  const tableHeads = "thead, th, [role='columnheader'], [role='rowheader']";
  const fields = "textarea, select, option, input:not([type='hidden'], [type='image'], [type='color'], [type='button'], [type='submit'], [type='reset'], [type='checkbox'], [type='radio'], [type='range'], [type='file'])";
  const buttons = "button, [role='button'], input:is([type='button'], [type='submit'], [type='reset'])";
  const choices = "input:is([type='checkbox'], [type='radio'], [type='range'])";
  const activeItem = "[aria-current]:not([aria-current='false']), [role='tab'][aria-selected='true'], [role='menuitem'][aria-selected='true']";
  const status = /(?:^|[\s_-])(success|positive|warning|caution|danger|error|destructive)(?=$|[\s_-])/i;
  const glyph = /(?:^|[\s_-])(icon|glyph)(?=$|[\s_-])/i;
  const brand = /(?:^|[\s_-])(wordmark|logo)(?=$|[\s_-])/i;

  function color(value) {
    if (colorCache.has(value)) return colorCache.get(value);

    let rgba;
    if (/^rgba?\([\d.]+, [\d.]+, [\d.]+(?:, [\d.]+)?\)$/.test(value)) {
      const channels = value.match(/[\d.]+/g).map(Number);
      rgba = [channels[0], channels[1], channels[2], channels[3] ?? 1];
    } else {
      // The canvas converts computed color() and other wide-gamut formats to sRGB.
      canvas ??= new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = "#000";
      canvas.fillStyle = value;
      canvas.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
      rgba = [r, g, b, a / 255];
    }
    if (colorCache.size >= 512) colorCache.clear();
    colorCache.set(value, rgba);
    return rgba;
  }

  function composite(front, back) {
    if (front[3] === 0) return back;
    if (front[3] === 1) return front;
    const alpha = front[3];
    return back.slice(0, 3).map((channel, i) => channel + (front[i] - channel) * alpha).concat(1);
  }

  function luminance(rgb) {
    const [r, g, b] = rgb.slice(0, 3).map((value) => {
      const srgb = value / 255;
      return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function contrast(ink, backdrop) {
    const a = luminance(composite(ink, backdrop));
    const b = luminance(backdrop);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }

  function identity(element) {
    return [element.getAttribute("class"), element.getAttribute("data-variant")].filter(Boolean).join(" ");
  }

  function controlFor(element) {
    if (element.matches(choices)) return "choice";
    if (element.matches(fields)) return "field";
    if (element.matches(buttons)) return "button";
    return null;
  }

  function iconFor(element, css, control, labels) {
    if (!glyph.test(labels) && control !== "button") return null;
    const parts = [];
    if (css.maskImage.startsWith("url(")) parts.push("self");
    for (const part of ["before", "after"]) {
      const pseudo = getComputedStyle(element, "::" + part);
      if (pseudo.content !== "none" && pseudo.maskImage.startsWith("url(")) parts.push(part);
    }
    return parts.join(" ") || null;
  }

  function inkFor(element, css, parent, surface, control, labels, foreground, backdrop, heading) {
    if (element.matches(":disabled, [aria-disabled='true']")) return "muted";
    if (control === "field") return "text";
    if (surface === "primary") return "dark";
    if (element.matches(activeItem)) return "active";
    if (parent.group) return "inherit";

    const severity = labels.match(status)?.[1].toLowerCase();
    if (severity) {
      if (/success|positive/.test(severity)) return "success";
      if (/warning|caution/.test(severity)) return "warning";
      return "error";
    }
    if (control === "button") return "cyan";

    const size = parseFloat(css.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(css.fontWeight) >= 700);
    if (heading === 1) return "title";
    if (heading === 2) return "section";
    if (heading === 3) {
      return contrast(palette.violet, backdrop) >= (large ? 3 : 4.6) ? "violet" : "section";
    }
    if (heading >= 4) return "text";
    if (element.matches("a[href], [role='link']")) return "link";
    if (element.matches("small, time, figcaption, caption, [role='note']")
      || /(?:^|[\s_-])(muted|description|metadata|byline|subtitle)(?=$|[\s_-])/i.test(labels)) return "muted";

    // Keep intentional status and syntax colors that already meet the contrast target.
    const chroma = Math.max(...foreground.slice(0, 3)) - Math.min(...foreground.slice(0, 3));
    if (contrast(foreground, backdrop) >= (large ? 3 : 4.5)) {
      if (chroma >= 30) return "original";
      if (!surface && foreground[3] < 1) return "original";
    }
    return "text";
  }

  function inspect(element, parent) {
    if (parent.protected) {
      state.set(element, parent);
      return [];
    }

    const css = getComputedStyle(element);
    const foreground = color(css.color);
    const background = color(css.backgroundColor);
    const original = composite(background, parent.original);
    const labels = identity(element);
    const control = controlFor(element);
    const icon = iconFor(element, css, control, labels);
    if (icon?.split(" ").includes("self")) {
      state.set(element, parent);
      return [null, "inherit", null, null, icon];
    }
    const floatingLayer = element.matches(floating);
    const translucent = background[3] > 0 && background[3] < 0.95;
    const overlayLayer = css.position === "fixed" || css.position === "absolute";
    const tint = Math.max(...background.slice(0, 3)) - Math.min(...background.slice(0, 3));
    const keepBackdrop = css.backgroundImage !== "none" || (background[3] >= 0.95 && tint >= 65 && !control);
    const wordmark = brand.test(labels) && element.matches("a, span")
      && luminance(parent.original) > 0.5 && luminance(parent.themed) < 0.1
      && element.querySelector(":scope > img, :scope > picture");
    const isolated = keepBackdrop || wordmark || element.matches(media)
      || (element.localName === "pre" && element.querySelector("span"))
      || css.mixBlendMode !== "normal" || (css.filter !== "none" && !css.filter.includes("#cp-display-")) || css.backdropFilter !== "none"
      || Number(css.opacity) < 1 || (translucent && overlayLayer && !floatingLayer && !control);

    if (isolated) {
      state.set(element, { ...parent, original, protected: true });
      if (element.matches("img, picture, video, audio, canvas, iframe, object, embed, math")) return [];
      const fallback = background[3] < 0.95 && parent.original !== parent.themed
        && !overlayLayer && css.mixBlendMode === "normal" && css.backdropFilter === "none"
        ? cssRgb(original) : null;
      return [fallback ? "original" : null, "original", null, null, null, null, css.color, fallback];
    }

    const isPage = element === root || element === document.body;
    let surface = null;
    if (isPage) surface = "base";
    else if (control === "field" || element.matches(":disabled, [aria-disabled='true']") && control === "button") surface = "panel";
    else if (control === "button" && !status.test(labels)
      && (element.matches("input[type='submit'], button[type='submit']")
        || /(?:^|[\s_-])(primary|cta)(?=$|[\s_-])/i.test(labels))) surface = "primary";
    else if (floatingLayer || element.matches(tableHeads)) surface = "raised";
    else if (control === "button" && background[3] > 0) surface = "panel";
    else if (control !== "choice" && (background[3] >= 0.95
      || translucent && contrast(palette.text, composite(background, parent.themed)) < 4.5)) {
      surface = parent.themed === palette.panel ? "raised" : "panel";
    } else if (background[3] === 0 && parent.themed === palette.base
      && (element.matches(panels) || /(?:^|[\s_-])(card|panel)(?=$|[\s_-])/i.test(labels))) surface = "panel";

    const themed = palette[surface] ?? composite(background, parent.themed);
    const heading = Number(/^H([1-6])$/.exec(element.tagName)?.[1]
      ?? (element.getAttribute("role") === "heading" ? element.getAttribute("aria-level") || 2 : 0));
    const ink = inkFor(element, css, parent, surface, control, labels, foreground, themed, heading);
    const majorHeading = (heading === 1 || heading === 2) && parseFloat(css.fontSize) >= 18
      && (ink === "title" || ink === "section") ? "true" : null;
    const group = heading > 0 || control === "button" || ink === "link" || /^(active|success|warning|error)$/.test(ink)
      || parent.group && ink === "inherit";
    state.set(element, { original, themed, group });

    // Keep existing border widths and styles. Cover individual cell borders as well.
    const border = css.borderTopStyle !== "none" || css.borderBottomStyle !== "none"
      || css.borderLeftStyle !== "none" || css.borderRightStyle !== "none";
    const customChoice = control === "choice" && css.appearance === "none"
      && element.matches("input:is([type='checkbox'], [type='radio'])");
    const edge = customChoice && border ? "choice" : control && control !== "choice" ? "control"
      : border && (surface || element.matches("td, th, tr, [role='cell']")) ? "surface" : null;
    return [surface, ink, control, edge, icon, majorHeading, ink === "original" ? css.color : null];
  }

  function cssRgb(channels) {
    return "rgb(" + channels.slice(0, 3).map(Math.round).join(", ") + ")";
  }

  function restoreAttribute(element, name, value) {
    if (value === null) element.removeAttribute(name);
    else element.setAttribute(name, value);
  }

  function apply(element, values) {
    let record = changes.get(element);
    if (!record && !values.some(Boolean)) return;
    if (!record) {
      record = { attributes: attributes.map((name) => element.getAttribute(name)) };
      changes.set(element, record);
    }

    attributes.forEach((name, index) => {
      const value = values[index] ?? record.attributes[index];
      if (element.getAttribute(name) !== value) restoreAttribute(element, name, value);
    });

    const properties = ["--cp-original-color", "--cp-original-background"];
    const styleValues = values.slice(attributes.length);
    if (record.style && element.getAttribute("style") === record.style.applied) {
      if (record.style.values[0] === styleValues[0] && record.style.values[1] === styleValues[1]) return;
      restoreAttribute(element, "style", record.style.original);
      delete record.style;
    } else if (record.style) {
      // Keep site edits made while the overlay was active.
      properties.forEach((name, index) => {
        if (element.style.getPropertyValue(name) !== record.style.values[index]) return;
        const [value, priority] = record.style.previous[index];
        if (value) element.style.setProperty(name, value, priority);
        else element.style.removeProperty(name);
      });
      delete record.style;
    }

    if (styleValues.some(Boolean)) {
      const original = element.getAttribute("style");
      const previous = properties.map((name) => [element.style.getPropertyValue(name), element.style.getPropertyPriority(name)]);
      properties.forEach((name, index) => {
        if (styleValues[index]) element.style.setProperty(name, styleValues[index]);
      });
      record.style = { original, previous, values: styleValues, applied: element.getAttribute("style") };
    } else if (!values.some(Boolean)) {
      changes.delete(element);
    }
  }

  function queue(element) {
    if (element?.namespaceURI !== "http://www.w3.org/1999/xhtml" || element.matches(ignored)) return;
    pending.add(element);
  }

  function collect(records) {
    for (const record of records) {
      if (record.target.closest?.("[data-cp-overlay], [data-cp-effect-part]")) continue;
      if (record.type === "childList" && [...record.addedNodes, ...record.removedNodes].every(node =>
        node.nodeType !== Node.ELEMENT_NODE || node.matches?.(ignored))) continue;
      lastMutation = performance.now();
      effects.changed(record.target);
      if (record.type === "attributes") queue(record.target);
      else {
        for (const node of record.addedNodes) queue(node);
        for (const node of record.removedNodes) queue(node);
        queue(record.target.closest?.("pre"));
      }
    }
  }

  function schedule() {
    if (!frame && (stack.length || pending.size)) frame = requestAnimationFrame(processBatch);
  }

  function processBatch() {
    frame = 0;
    collect(observer.takeRecords());
    if (!stack.length) {
      for (const element of pending) {
        let ancestor = element.parentElement;
        while (ancestor && !pending.has(ancestor)) ancestor = ancestor.parentElement;
        if (!ancestor) stack.push(element);
      }
      pending.clear();
    }
    if (!stack.length) return;

    const result = [];
    // Keep the first pass unstyled. Later work suspends the overlay only during
    // the synchronous reads, then restores it before the next paint.
    // A small live update only needs its own original attributes restored.
    // Switching the document marker would invalidate every themed descendant.
    const target = stack.length === 1 && stack[0];
    const local = ready && target && target.isConnected && target.childElementCount === 0 && changes.get(target);
    if (local) attributes.forEach((name, i) => restoreAttribute(target, name, local.attributes[i]));
    const suspend = ready && !local && stack.some(element => changes.has(element) && element.isConnected);
    if (suspend) root.setAttribute(active, "pending");
    try {
      const dark = getComputedStyle(root).colorScheme.startsWith("dark");
      const pageCanvas = dark ? [18, 18, 18, 1] : [255, 255, 255, 1];
      const initial = { original: pageCanvas, themed: pageCanvas };
      const deadline = performance.now() + (ready ? 4 : 9);
      do {
        const element = stack.pop();
        if (element.namespaceURI !== "http://www.w3.org/1999/xhtml" || element.matches(ignored)) continue;
        const connected = element.isConnected && element.ownerDocument === document;
        const parent = state.get(element.parentElement) ?? initial;
        result.push([element, connected ? inspect(element, parent) : []]);
        for (let child = element.lastElementChild; child; child = child.previousElementSibling) stack.push(child);
      } while (stack.length && result.length < 800 && (result.length < (ready ? 12 : 100) || performance.now() < deadline));

      for (const [element, values] of result) apply(element, values);
      // Ignore our inline custom property writes. No page script runs during this batch.
      observer.takeRecords();
    } finally {
      if (!ready && !stack.length) {
        ready = true;
        effects.start();
      }
      if (suspend && revealed) root.setAttribute(active, "active");
      schedule();
    }
  }

  const observer = new MutationObserver((records) => {
    collect(records);
    schedule();
  });
  const effects = createEffects(root, () => {
    revealed = true;
    root.setAttribute(active, "active");
  });

  function refresh() {
    queue(root);
    schedule();
  }

  globalThis.cyberpunkOverlay = {
    preview: effects.preview,
    debug: effects.debug,
    disable() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      scheme.removeEventListener("change", refresh);
      effects.disable();
      restoreAttribute(root, active, originalMarker);
      for (const element of changes.keys()) apply(element, []);
      stack.length = 0;
      pending.clear();
      delete globalThis.cyberpunkOverlay;
    },
  };

  observer.observe(root, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["class", "id", "style", "role", "type", "open", "popover", "disabled", "contenteditable",
      "aria-current", "aria-selected", "aria-disabled", "aria-expanded", "aria-level", "data-variant", "data-theme",
      "data-color-mode", "hidden"],
  });
  scheme.addEventListener("change", refresh);
  root.setAttribute(active, "pending");
  queue(root);
  try {
    const css = getComputedStyle(root);
    for (const name of ["base", "panel", "raised", "yellow", "violet", "text"]) {
      palette[name] = color(css.getPropertyValue("--cp-" + name).trim());
    }
    palette.primary = palette.yellow;
    processBatch();
    return true;
  } catch (error) {
    globalThis.cyberpunkOverlay.disable();
    throw error;
  }

  function createEffects(root, revealTheme) {
    const config = globalThis.cyberpunkSettings;
    let preferences = config.normalize(globalThis.cyberpunkInitialPreferences);
    delete globalThis.cyberpunkInitialPreferences;
    const originalProperties = new Map();
    let originalRootStyle;
    let appliedRootStyle;
    let pageEditedRootStyle = false;
    const spatial = globalThis.createCyberpunkDisplay();
    delete globalThis.createCyberpunkDisplay;
    const interactions = globalThis.createCyberpunkInteraction(spatial, canMove,
      () => online && !screen.hasAttribute(phase) && !animations.size);
    delete globalThis.createCyberpunkInteraction;
    let nextType = Math.floor(Math.random() * spatial.types.length);
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const forcedColors = matchMedia("(forced-colors: active)");
    const listeners = new AbortController();
    const animations = new Set();
    const timers = new Set();
    const contentSlices = [];
    const phase = "data-cp-effect-phase";
    const preset = "data-cp-fx-preset";
    const originalPreset = root.getAttribute(preset);
    const sensitive = "iframe, input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox'], [role='combobox'], [role='spinbutton']";
    const excluded = sensitive + ", form, pre, code, script, style, [aria-hidden='true'], [data-cp-overlay]";
    const screen = layer("screen");
    const hud = layer("hud");
    const scanner = part(screen, "scanner");
    const bands = Array.from({ length: 6 }, () => part(screen, "band"));
    const label = part(hud, "label");
    const text = part(label, "text");
    const slices = Array.from({ length: 3 }, () => part(label, "slice"));
    let settings;
    let online = false;
    let lastHover = -Infinity;
    let lastInput = -Infinity;
    let sweepNext = true;

    function layer(name) {
      const element = document.createElement("div");
      element.setAttribute("data-cp-overlay", name);
      element.setAttribute("aria-hidden", "true");
      root.appendChild(element);
      return element;
    }

    function part(parent, name) {
      const element = document.createElement("cyberpunk-effect-part");
      element.setAttribute("data-cp-effect-part", name);
      parent.appendChild(element);
      return element;
    }

    function setStatus(status) {
      for (const element of [text, ...slices]) element.textContent = "CYBERPUNK / " + status;
    }

    function canMove() {
      return !document.hidden && !reducedMotion.matches && !forcedColors.matches;
    }

    function canGlitch() {
      return canMove() && !interactions.active && !document.activeElement?.closest(sensitive)
        && document.getSelection()?.isCollapsed !== false
        && performance.now() - lastInput >= settings.inputQuietMs;
    }

    function later(callback, delay) {
      const timer = setTimeout(() => {
        timers.delete(timer);
        callback();
      }, delay);
      timers.add(timer);
    }

    function animate(element, frames, options) {
      const animation = element.animate(frames, options);
      animations.add(animation);
      animation.onfinish = () => animations.delete(animation);
    }

    function random(min, max) {
      return min + Math.random() * (max - min);
    }

    function reveal() {
      setStatus("ONLINE");
      if (online) return;
      online = true;
      revealTheme();
    }

    function clearMotion(preservePress = false) {
      if (!preservePress) interactions.stop();
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      for (const animation of animations) animation.cancel();
      animations.clear();
      clearSlices();
      screen.removeAttribute(phase);
    }

    function clearSlices() {
      spatial.stop();
      for (const slice of contentSlices) slice.remove();
      contentSlices.length = 0;
    }

    function distort(element, distance, duration, delay, opacity) {
      animate(element, [
        { transform: "translateX(0)", opacity: 0, offset: 0 },
        { transform: `translateX(${distance}px)`, opacity, offset: 0.14, easing: "steps(1, end)" },
        { transform: `translateX(${-distance * 0.55}px)`, opacity: opacity * 0.7, offset: 0.47, easing: "steps(1, end)" },
        { transform: `translateX(${distance * 0.32}px)`, opacity: opacity * 0.48, offset: 0.72 },
        { transform: "translateX(0)", opacity: 0, offset: 1 },
      ], { duration, delay });
    }

    function fragment(duration, delay, localHeading, type) {
      const distanceMax = Math.max(["tear", "combined", "canvas"].includes(type) ? settings.displacementMax : 0,
        type === "wave" || type === "combined" ? settings.signal * 24 : 0,
        type === "corruption" || type === "combined" ? settings.noise * 19 : 0);
      const distanceMin = Math.min(settings.displacementMin, distanceMax * .5);
      const regions = readContentRegions(localHeading, excluded);
      const sliceRows = [];
      regions.forEach((region, index) => {
        const total = localHeading ? Math.min(6, settings.sliceCount) : settings.sliceCount;
        const count = Math.floor(total / regions.length) + Number(index < total % regions.length);
        const source = renderContentRegion(region, settings);
        if (!source) return;
        for (let part = 0; part < count; part++) {
          const interval = region.height / count;
          const y = Math.floor(interval * (part + random(0, 0.23)));
          const height = Math.min(region.height - y, Math.max(1, Math.floor(interval * random(0.62, 0.94))));
          const direction = (part + index) % 2 === 0 ? 1 : -1;
          const distance = direction * random(distanceMin, distanceMax * (localHeading ? 0.66 : 1));
          const clip = document.createElement("canvas");
          const scale = source.width / region.width;
          clip.width = source.width;
          clip.height = Math.max(1, Math.round(height * scale));
          const context = clip.getContext("2d");
          if (!context) continue;
          context.drawImage(source, 0, Math.round(y * scale), source.width, clip.height, 0, 0, clip.width, clip.height);
          if (settings.noise > 0 && ["combined", "canvas", "corruption"].includes(type)) corruptSlice(context, settings, direction);
          clip.setAttribute("data-cp-effect-part", "content-slice");
          clip.setAttribute("data-cp-effect-source", region.kind);
          Object.assign(clip.style, {
            left: region.x + "px", top: (region.y + y) + "px",
            width: region.width + "px", height: height + "px",
          });
          contentSlices.push(clip);
          screen.appendChild(clip);
          sliceRows.push(region.y + y);
          distort(clip, distance, duration * random(0.76, 0.91), delay + duration * random(0, 0.08), 0.97);
        }
      });
      if (localHeading) return;

      if (settings.noise && ["combined", "canvas", "corruption"].includes(type)) bands.forEach((band, index) => {
        band.style.top = index % 2 === 0 && sliceRows[index] !== undefined
          ? `${sliceRows[index] + random(-2, 4)}px`
          : `${(index + random(0.12, 0.84)) * 100 / bands.length}%`;
        band.style.height = `${random(2, 12)}px`;
        band.style.left = `${random(-8, 22)}%`;
        band.style.width = `${random(48, 102)}%`;
        band.style.setProperty("--cp-fx-break", `${random(12, 38)}%`);
        const direction = index % 2 ? -1 : 1;
        distort(band, direction * random(distanceMin, distanceMax),
          duration * random(0.68, 0.87), delay + duration * random(0, 0.12), settings.noise);
      });

      if (!preferences.hud || !distanceMax) return;
      slices.forEach((slice, index) => {
        const top = index * 33 + random(0, 11);
        slice.style.clipPath = `inset(${top}% -32px ${100 - top - random(10, 20)}% -32px)`;
        distort(slice, (index % 2 ? -1 : 1) * distanceMax * random(0.30, 0.63),
          duration * random(0.75, 0.9), delay + duration * random(0, 0.08), 0.78);
      });
    }

    function corruptSlice(context, settings, direction) {
      const { width, height } = context.canvas;
      const colors = [settings.cyan, settings.magenta, settings.red];
      for (let index = 0; index < settings.noise * 16; index++) {
        context.globalAlpha = random(0.18, 0.52) * settings.noise;
        context.fillStyle = colors[index % colors.length];
        const x = random(0, width);
        const length = random(2, index % 4 === 0 ? 68 : 22);
        context.fillRect(x - (direction < 0 ? length : 0), random(0, height), length, random(1, 3));
      }
      context.globalAlpha = settings.noise * 0.24;
      context.fillStyle = "#080812";
      for (let y = 2; y < height; y += 4) context.fillRect(random(0, width * 0.3), y, width, 1);
    }

    function sweep(duration, delay) {
      animate(scanner, [
        { transform: "translateY(0)", opacity: 0 },
        { opacity: 1, offset: 0.16 },
        { opacity: 1, offset: 0.77 },
        { transform: "translateY(calc(100dvh + 48px))", opacity: 0 },
      ], { duration, delay });
    }

    function render(type, duration, heading, seed, boot = false) {
      if (!spatial.start(type, settings, heading, seed)) {
        fragment(duration, 0, heading, type);
        return;
      }
      spatial.level(boot ? .18 : .85);
      later(() => spatial.level(1), duration * (boot ? .20 : .12));
      later(() => spatial.level(type === "wave" ? -.7 : -.42), duration * .55);
      later(() => spatial.level(.16), duration * .79);
      later(spatial.stop, duration);
    }

    function burst(heading, type = spatial.types[nextType], seed = Math.random()*0xffffffff) {
      if (!canGlitch() || screen.hasAttribute(phase) || animations.size) return false;
      if (!hasSignal(type)) return false;
      screen.setAttribute(phase, heading ? "hover" : "burst");
      const duration = heading ? settings.burstMs * 0.78 : settings.burstMs;
      render(type, duration, heading, seed);
      later(() => {
        clearSlices();
        screen.removeAttribute(phase);
      }, duration);
      return true;
    }

    function scheduleAmbient() {
      if (!canMove() || !preferences.ambient) return;
      later(() => {
        if (!canMove()) return;
        if (interactions.busy || performance.now() - lastMutation < 350) return scheduleAmbient();
        const available = spatial.types.filter(hasSignal);
        if (available.length && burst(null, available[nextType % available.length])) {
          nextType += available.length > 1 ? 1 + Math.floor(Math.random() * (available.length - 1)) : 1;
          if (sweepNext && settings.scanner) sweep(settings.sweepMs, 0);
          sweepNext = !sweepNext;
        } else if (!available.length && settings.scanner && canGlitch() && !animations.size) {
          sweep(settings.sweepMs, 0);
        }
        scheduleAmbient();
      }, random(settings.ambientMinMs, settings.ambientMaxMs));
    }

    function handleAvailability() {
      clearMotion();
      reveal();
      scheduleAmbient();
    }

    function handleHeadingHover(event) {
      if (!preferences.ambient || !canMove() || interactions.busy || performance.now() - lastMutation < 350 ||
        event.pointerType !== "mouse" || performance.now() - lastHover < settings.hoverCooldownMs) return;
      const heading = event.target.closest?.("[data-cp-fx-heading]");
      if (!heading || (event.relatedTarget instanceof Node && heading.contains(event.relatedTarget))) return;
      if (burst(heading, "combined")) lastHover = performance.now();
    }

    function interrupt(event) {
      if (event.type === "selectionchange" && document.getSelection()?.isCollapsed !== false) return;
      if (event.type === "focusin" && !event.target.closest?.(sensitive)) return;
      lastInput = performance.now();
      if (event.type === "scroll" || event.type === "resize") interactions.invalidate();
      else if (event.type !== "pointerdown") interactions.stop();
      if (!animations.size && !screen.hasAttribute(phase)) return;
      clearMotion(event.type === "pointerdown");
      reveal();
      scheduleAmbient();
    }

    function hasSignal(type) {
      if (type === "drift") return settings.aberration > 0;
      if (type === "tear") return settings.displacementMax > 0;
      if (type === "wave") return settings.signal > 0;
      if (type === "corruption") return settings.noise > 0;
      return Boolean(settings.aberration || settings.displacementMax || settings.signal || settings.noise);
    }

    function applyPreferences() {
        interactions.configure(preferences.interactions);
        const strength = name => preferences.effects[name].enabled ? preferences.effects[name].intensity / 100 : 0;
        const chromatic = strength("chromatic");
        const fracture = strength("fracture");
        const scannerStrength = strength("scanner");
        const css = getComputedStyle(root);
        const [ambientMinMs, ambientMaxMs] = config.interval(preferences.frequency);
        settings = {
          displacementMin: Math.min(5, 35 * fracture),
          displacementMax: 35 * fracture,
          aberration: 7.5 * chromatic,
          sliceCount: 10,
          signal: strength("signal"),
          noise: .82 * strength("pixels"),
          scanner: scannerStrength,
          bootMs: 1100,
          revealPoint: .59,
          burstMs: preferences.duration,
          sweepMs: 850,
          ambientMinMs,
          ambientMaxMs,
          hoverCooldownMs: 3200,
          inputQuietMs: 1000,
          cyan: css.getPropertyValue("--cp-cyan").trim(),
          magenta: css.getPropertyValue("--cp-magenta").trim(),
          red: css.getPropertyValue("--cp-error").trim(),
        };
        const properties = {
          aberration: 1.15 * chromatic, "burst-aberration": settings.aberration,
          "channel-opacity": (72 * chromatic) + "%", "scanline-opacity": .072 * strength("scanlines"),
          "beam-opacity": .31 * scannerStrength, glow: (20 * strength("glow")) + "%",
        };
        collect(observer.takeRecords());
        if (!originalProperties.size) originalRootStyle = root.getAttribute("style");
        else if (root.getAttribute("style") !== appliedRootStyle) pageEditedRootStyle = true;
        root.setAttribute(preset, preferences.profile);
        for (const [name, value] of Object.entries(properties)) {
          const property = "--cp-fx-" + name;
          if (!originalProperties.has(property)) originalProperties.set(property,
            [root.style.getPropertyValue(property), root.style.getPropertyPriority(property)]);
          root.style.setProperty(property, value);
        }
        appliedRootStyle = root.getAttribute("style");
        observer.takeRecords();
        schedule();
        screen.setAttribute("data-cp-effect-visible", "");
        hud.toggleAttribute("data-cp-effect-visible", preferences.hud);
    }

    function boot(seed) {
      setStatus("SYNC..");
      screen.setAttribute(phase, "boot");
      if (hasSignal("combined")) render("combined", settings.bootMs * .84, null, seed, true);
      if (settings.scanner) sweep(settings.bootMs * .71, settings.bootMs * .25);
      later(reveal, settings.bootMs * settings.revealPoint);
      later(() => {
        clearSlices();
        screen.removeAttribute(phase);
        scheduleAmbient();
      }, settings.bootMs);
    }

    function storageChanged(changes, area) {
      if (area !== "local" || !Object.hasOwn(changes, config.key)) return;
      const next = config.normalize(changes[config.key].newValue);
      if (JSON.stringify(next) === JSON.stringify(preferences)) return;
      preferences = next;
      if (!settings) return;
      clearMotion();
      applyPreferences();
      reveal();
      scheduleAmbient();
    }

    chrome.storage.onChanged.addListener(storageChanged);
    return {
      debug: interactions.debug,
      changed: interactions.changed,
      preview(type = "combined", seed = 103) {
        if (!online || !canGlitch()) return false;
        if (type === "ripple") return interactions.preview();
        if (type === "activation") {
          if (screen.hasAttribute(phase) || animations.size) return false;
          if (!hasSignal("combined") && !settings.scanner) return false;
          clearMotion();
          boot(seed);
          return true;
        }
        return [...spatial.types, "canvas"].includes(type) && burst(null, type, seed);
      },
      start() {
        applyPreferences();
        // A popup edit can land between the worker's initial read and script injection.
        const initial = preferences;
        chrome.storage.local.get(config.key).then(values => {
          if (!listeners.signal.aborted && initial === preferences) {
            storageChanged({ [config.key]: { newValue: values[config.key] } }, "local");
          }
        }).catch(() => {});
        const options = { passive: true, signal: listeners.signal };
        document.addEventListener("visibilitychange", handleAvailability, options);
        document.addEventListener("pointerover", handleHeadingHover, options);
        for (const event of ["pointerdown", "keydown", "focusin", "selectionchange", "scroll"]) {
          document.addEventListener(event, interrupt, { ...options, capture: true });
        }
        window.addEventListener("resize", interrupt, options);
        reducedMotion.addEventListener("change", handleAvailability, options);
        forcedColors.addEventListener("change", handleAvailability, options);
        if (!preferences.activation || !canGlitch() || (!hasSignal("combined") && !settings.scanner)) {
          reveal();
          scheduleAmbient();
          return;
        }

        boot(Math.random()*0xffffffff);
      },
      disable() {
        clearMotion();
        interactions.disable();
        listeners.abort();
        chrome.storage.onChanged.removeListener(storageChanged);
        if (originalProperties.size && !pageEditedRootStyle && root.getAttribute("style") === appliedRootStyle) {
          restoreAttribute(root, "style", originalRootStyle);
        } else {
          for (const [property, [value, priority]] of originalProperties) {
            if (value) root.style.setProperty(property, value, priority);
            else root.style.removeProperty(property);
          }
        }
        restoreAttribute(root, preset, originalPreset);
        screen.remove();
        hud.remove();
      },
    };
  }

  function readContentRegions(heading, excluded) {
    const viewport = { width: root.clientWidth, height: root.clientHeight };
    const range = document.createRange();
    const defaultBackground = getComputedStyle(root).colorScheme.startsWith("dark")
      ? [18, 18, 18, 1] : [255, 255, 255, 1];

    function backdrop(element) {
      const layers = [];
      for (let node = element; node; node = node.parentElement) {
        const background = color(getComputedStyle(node).backgroundColor);
        if (background[3]) layers.push(background);
        if (background[3] === 1) break;
      }
      return cssRgb(layers.reduceRight((behind, layer) => composite(layer, behind), defaultBackground));
    }

    function readRegion(element, kind) {
      if (element.closest(excluded)) return null;
      const bounds = element.getBoundingClientRect();
      const x = Math.max(0, Math.floor(bounds.left) - 14);
      const y = Math.max(0, Math.floor(bounds.top) - 3);
      const right = Math.min(viewport.width, Math.ceil(bounds.right) + 14, x + 620);
      const bottom = Math.min(viewport.height, Math.ceil(bounds.bottom) + 3, y + 126);
      if (right - x < 55 || bottom - y < 16 || kind === "panel" && bounds.top < -24) return null;

      const runs = [];
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let visited = 0, node; visited < 64 && runs.length < 12 && (node = walker.nextNode()); visited++) {
        const text = node.data.trim();
        const parent = node.parentElement;
        if (!text || text.length > 100 || !parent || parent.closest(excluded)) continue;
        range.setStart(node, node.data.search(/\S/));
        range.setEnd(node, node.data.trimEnd().length);
        const rects = range.getClientRects();
        if (rects.length !== 1) continue;
        const rect = rects[0];
        if (rect.width < 4 || rect.height < 10 || rect.left < x || rect.right > right
          || rect.top < y || rect.bottom > bottom) continue;
        const css = getComputedStyle(parent);
        if (css.visibility !== "visible" || css.direction !== "ltr" || css.writingMode !== "horizontal-tb"
          || css.transform !== "none" || Number(css.opacity) !== 1 || css.backgroundImage !== "none"
          || color(css.color)[3] === 0) continue;
        const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        if (!hit || !parent.contains(hit) || hit.closest(excluded)) continue;
        runs.push({
          text: text.replace(/\s+/g, " "),
          x: rect.left, y: rect.top, width: rect.width, height: rect.height,
          font: [css.fontStyle, css.fontWeight, css.fontSize, css.fontFamily].join(" "),
          color: css.color, background: backdrop(parent),
          spacing: css.letterSpacing === "normal" ? "0px" : css.letterSpacing,
        });
      }
      if (!runs.length) return null;
      const left = Math.max(x, Math.floor(Math.min(...runs.map((run) => run.x))) - 14);
      const top = Math.max(y, Math.floor(Math.min(...runs.map((run) => run.y))) - 2);
      return {
        element, kind, runs, x: left, y: top,
        width: Math.min(right, Math.ceil(Math.max(...runs.map((run) => run.x + run.width))) + 16) - left,
        height: Math.min(bottom, Math.ceil(Math.max(...runs.map((run) => run.y + run.height))) + 3) - top,
      };
    }

    if (heading) return [readRegion(heading, "heading")].filter(Boolean);

    function findRegion(selector, kind, other) {
      let attempts = 0;
      for (const element of document.querySelectorAll(selector)) {
        if (attempts++ === 60) break;
        if (other && (element.contains(other.element) || other.element.contains(element))) continue;
        const region = readRegion(element, kind);
        if (region) return region;
      }
      return null;
    }

    const title = findRegion("[data-cp-fx-heading][data-cp-ink='title']", "heading")
      ?? findRegion("[data-cp-fx-heading]", "heading")
      ?? findRegion("h1, h2, [role='heading']", "heading");
    const panel = findRegion("aside, table, [role='region'], :is([data-cp-surface='raised'], [data-cp-surface='panel']):not(header, nav, footer)", "panel", title)
      ?? findRegion("nav, [role='navigation']", "panel", title);
    return [title, panel].filter(Boolean);
  }

  function renderContentRegion(region, settings) {
    // Draw only the selected, already visible text. No page screenshots or cloned controls.
    const surface = document.createElement("canvas");
    const scale = Math.min(2, Math.max(1, Math.ceil(devicePixelRatio)));
    surface.width = region.width * scale;
    surface.height = region.height * scale;
    const context = surface.getContext("2d");
    if (!context) return null;
    context.scale(scale, scale);
    for (const run of region.runs) {
      const x = run.x - region.x;
      const y = run.y - region.y;
      context.fillStyle = run.background;
      context.fillRect(x - 10, y, run.width + 20, run.height);
    }
    for (const run of region.runs) {
      const x = run.x - region.x;
      const y = run.y - region.y;
      context.font = run.font;
      context.letterSpacing = run.spacing;
      const metrics = context.measureText(run.text);
      const baseline = y + (run.height + metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;
      if (settings.aberration) {
        context.globalAlpha = 0.8;
        context.fillStyle = settings.cyan;
        context.fillText(run.text, x - settings.aberration, baseline, run.width);
        context.fillStyle = settings.red;
        context.fillText(run.text, x + settings.aberration * 0.55, baseline + 1, run.width);
        context.fillStyle = settings.magenta;
        context.fillText(run.text, x + settings.aberration, baseline, run.width);
        context.globalAlpha = 1;
      }
      context.fillStyle = run.color;
      context.fillText(run.text, x, baseline, run.width);
    }
    return surface;
  }
})();
