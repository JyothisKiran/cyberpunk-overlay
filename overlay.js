(() => {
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
      || css.mixBlendMode !== "normal" || css.filter !== "none" || css.backdropFilter !== "none"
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
    if (ready) root.setAttribute(active, "pending");
    try {
      const dark = getComputedStyle(root).colorScheme.startsWith("dark");
      const pageCanvas = dark ? [18, 18, 18, 1] : [255, 255, 255, 1];
      const initial = { original: pageCanvas, themed: pageCanvas };
      const deadline = performance.now() + 9;
      do {
        const element = stack.pop();
        if (element.namespaceURI !== "http://www.w3.org/1999/xhtml" || element.matches(ignored)) continue;
        const connected = element.isConnected && element.ownerDocument === document;
        const parent = state.get(element.parentElement) ?? initial;
        result.push([element, connected ? inspect(element, parent) : []]);
        for (let child = element.lastElementChild; child; child = child.previousElementSibling) stack.push(child);
      } while (stack.length && result.length < 800 && (result.length < 100 || performance.now() < deadline));

      for (const [element, values] of result) apply(element, values);
      // Ignore our inline custom property writes. No page script runs during this batch.
      observer.takeRecords();
    } finally {
      if (!ready && !stack.length) {
        ready = true;
        effects.start();
      }
      if (revealed) root.setAttribute(active, "active");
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
  } catch (error) {
    globalThis.cyberpunkOverlay.disable();
    throw error;
  }

  function createEffects(root, revealTheme) {
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const forcedColors = matchMedia("(forced-colors: active)");
    const animations = new Set();
    const timers = new Set();
    const phase = "data-cp-effect-phase";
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
      if (online) return;
      online = true;
      setStatus("ONLINE");
      revealTheme();
    }

    function clearMotion() {
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      for (const animation of animations) animation.cancel();
      animations.clear();
      screen.removeAttribute(phase);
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

    function fragment(duration, delay, strength, bounds) {
      bands.forEach((band, index) => {
        const height = bounds ? random(1.5, 5) : random(2, 13);
        const top = bounds
          ? `${bounds.top + bounds.height * (index + random(0, 0.65)) / bands.length}px`
          : `${(index + random(0.12, 0.84)) * 100 / bands.length}%`;
        band.style.top = top;
        band.style.height = `${height}px`;
        band.style.left = bounds ? `${bounds.left}px` : "-48px";
        band.style.width = bounds ? `${bounds.width}px` : "calc(100% + 96px)";
        band.style.setProperty("--cp-fx-break", `${random(12, 38)}%`);
        const direction = index % 2 ? -1 : 1;
        distort(band, direction * settings.displacement * strength * random(0.45, 1),
          duration * random(0.68, 0.87), delay + duration * random(0, 0.12), bounds ? 0.45 : 0.52);
      });

      if (bounds) return;
      slices.forEach((slice, index) => {
        const top = index * 33 + random(0, 11);
        slice.style.clipPath = `inset(${top}% -32px ${100 - top - random(10, 20)}% -32px)`;
        distort(slice, (index % 2 ? -1 : 1) * settings.displacement * strength * random(0.30, 0.63),
          duration * random(0.75, 0.9), delay + duration * random(0, 0.08), 0.78);
      });
    }

    function sweep(duration, delay) {
      animate(scanner, [
        { transform: "translateY(0)", opacity: 0 },
        { opacity: 1, offset: 0.16 },
        { opacity: 1, offset: 0.77 },
        { transform: "translateY(calc(100dvh + 48px))", opacity: 0 },
      ], { duration, delay });
    }

    function burst(bounds) {
      if (!canMove() || screen.hasAttribute(phase)) return false;
      screen.setAttribute(phase, bounds ? "hover" : "burst");
      fragment(settings.burstMs, 0, bounds ? 0.6 : 1, bounds);
      later(() => screen.removeAttribute(phase), settings.burstMs);
      return true;
    }

    function scheduleAmbient() {
      if (!canMove()) return;
      later(() => {
        if (!canMove()) return;
        if (burst()) {
          if (sweepNext) sweep(settings.sweepMs, 0);
          sweepNext = !sweepNext;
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
      if (!canMove() || event.pointerType !== "mouse" || performance.now() - lastHover < settings.hoverCooldownMs) return;
      const link = event.target.closest?.("a[href]");
      const heading = link?.closest("[data-cp-fx-heading]");
      if (!heading || (event.relatedTarget instanceof Node && link.contains(event.relatedTarget))) return;
      const bounds = link.getBoundingClientRect();
      if (bounds.height > 0 && bounds.height <= 110 && bounds.width > 30 && burst(bounds)) {
        lastHover = performance.now();
      }
    }

    return {
      start() {
        const css = getComputedStyle(root);
        const read = (name) => parseFloat(css.getPropertyValue("--cp-fx-" + name));
        settings = {
          displacement: read("displacement"),
          bootMs: read("boot-ms"),
          revealPoint: read("reveal-point"),
          burstMs: read("burst-ms"),
          sweepMs: read("sweep-ms"),
          ambientMinMs: read("ambient-min-ms"),
          ambientMaxMs: read("ambient-max-ms"),
          hoverCooldownMs: read("hover-cooldown-ms"),
        };
        for (const element of [screen, hud]) element.setAttribute("data-cp-effect-visible", "");
        document.addEventListener("visibilitychange", handleAvailability);
        document.addEventListener("pointerover", handleHeadingHover, { passive: true });
        reducedMotion.addEventListener("change", handleAvailability);
        forcedColors.addEventListener("change", handleAvailability);
        if (!canMove()) {
          reveal();
          return;
        }

        setStatus("SYNC..");
        screen.setAttribute(phase, "boot");
        fragment(settings.burstMs, settings.bootMs * 0.16, 1.35);
        sweep(settings.bootMs * 0.75, settings.bootMs * 0.22);
        later(reveal, settings.bootMs * settings.revealPoint);
        later(() => {
          screen.removeAttribute(phase);
          scheduleAmbient();
        }, settings.bootMs);
      },
      disable() {
        clearMotion();
        document.removeEventListener("visibilitychange", handleAvailability);
        document.removeEventListener("pointerover", handleHeadingHover);
        reducedMotion.removeEventListener("change", handleAvailability);
        forcedColors.removeEventListener("change", handleAvailability);
        screen.remove();
        hud.remove();
      },
    };
  }
})();
