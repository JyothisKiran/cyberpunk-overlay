(() => {
  if (globalThis.domOverlay) return globalThis.domOverlay.id === "sketchbook";
  const graphics = globalThis.sketchbookGraphics;
  const createInput = globalThis.createSketchbookInput;
  delete globalThis.sketchbookGraphics;
  delete globalThis.createSketchbookInput;

  return globalThis.overlayRuntime.mount("sketchbook", (session, initial) => {
    const root = document.documentElement;
    const previous = root.getAttribute("data-sb");
    const { listen, restoreAttribute } = session;
    const input = createInput(session, graphics);
    const records = new Map();
    const seeds = new WeakMap();
    const visible = new Set();
    const pending = new Set();
    const stack = [];
    const excluded =
      "script, style, link, meta, template, noscript, head, [data-sb-layer], svg, canvas, video, audio, iframe, object, embed, math, [role=img], [role=graphics-document], pre, code, kbd, samp, [translate=no]";
    const panel =
      "article, aside, figure, table, blockquote, fieldset, dialog, .card, [role=region], [role=dialog], [role=menu], [role=tabpanel]";
    const control =
      "input, textarea, select, button, [role=button], [role=textbox], [role=combobox], [contenteditable=true]";
    const attributes = ["data-sb-ink", "data-sb-surface", "data-sb-lettering", "data-sb-photo"];
    let seed = 0,
      batch = 0,
      paint = 0;
    let paper, tile, outlines, sample, sampleTimer;
    let preferences = initial,
      effects;

    const observe = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && records.has(entry.target)) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      schedulePaint();
    });
    const resize = new ResizeObserver(schedulePaint);

    function mark(element, values, kind, inset) {
      let record = records.get(element);
      if (!record) {
        if (!values.some(Boolean) && !kind) return;
        record = { originals: attributes.map((name) => element.getAttribute(name)) };
        records.set(element, record);
      }
      attributes.forEach((name, index) => {
        const value = values[index] ?? record.originals[index];
        if (element.getAttribute(name) !== value) restoreAttribute(element, name, value);
      });
      if (kind && !record.kind) {
        observe.observe(element);
        if (!seeds.has(element)) seeds.set(element, ++seed);
      } else if (!kind && record.kind) {
        observe.unobserve(element);
        visible.delete(element);
      }
      record.kind = kind;
      record.inset = inset;
      if (!kind && !values.some(Boolean)) records.delete(element);
    }

    function restore(element) {
      const record = records.get(element);
      if (!record) return;
      if (record.kind) observe.unobserve(element);
      visible.delete(element);
      attributes.forEach((name, i) => restoreAttribute(element, name, record.originals[i]));
      records.delete(element);
    }

    function photo(element) {
      if (!effects.images || element.naturalWidth < 200 || element.naturalHeight < 120) return false;
      if (element.closest("header, nav, aside, button, [role=button], [role=img], [aria-hidden=true]"))
        return false;
      if (
        /logo|avatar|icon|chart|graph|plot|diagram|code|qr|barcode|badge|map|profile|flag|sprite|math/i.test(
          [element.alt, element.className, element.id, element.currentSrc].join(" "),
        )
      )
        return false;
      return (
        /\.(?:jpe?g|webp|avif)(?:[?#]|$)/i.test(element.currentSrc) ||
        (element.closest("figure") && !/\.svg(?:[?#]|$)/i.test(element.currentSrc))
      );
    }

    function classify(element, writes) {
      if (element.localName === "img") {
        writes.push([element, [null, null, null, photo(element) ? String(effects.images) : null]]);
        return;
      }
      const css = getComputedStyle(element);
      const isControl = element.matches(control);
      const isPanel = element.matches(panel);
      const heading = element.matches("h1, h2, h3, [role=heading]");
      const link = element.matches("a[href], [role=link]");
      const divider = element.localName === "hr";
      const shade = element.matches("small, time, figcaption, caption, [role=note], :disabled");
      const bg = css.backgroundColor;
      const filled = bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent";
      const painted = css.backgroundImage !== "none" && !css.backgroundImage.includes("gradient(");
      if (painted || css.mixBlendMode !== "normal") {
        restore(element);
        return;
      }
      let surface;
      if (css.maskImage !== "none") {
        mark(element, ["glyph"]);
        return;
      }
      if (isControl || element.matches("td, th"))
        surface = element.matches("button, [role=button], th") ? "aged" : "light";
      else if (isPanel) surface = "light";
      else if (element.matches("header, nav, footer, [role=banner]")) surface = "aged";
      else if (filled || css.backgroundImage !== "none") surface = "paper";
      const inset = Math.min(parseFloat(css.paddingBottom), parseFloat(css.paddingRight));
      let lettering;
      // Intrinsically sized headings can push a neighbouring button sideways
      // when the lettering changes. Keep their original face and draw the rule.
      const simpleHeading =
        heading &&
        ["block", "flow-root"].includes(css.display) &&
        (!element.childElementCount ||
          (element.childElementCount === 1 && element.firstElementChild.matches("span")));
      if (
        simpleHeading &&
        effects.headings &&
        /^[\p{Script=Latin}\p{N}\p{P}\p{Zs}]+$/u.test(element.textContent.trim())
      ) {
        const line = parseFloat(css.lineHeight) || parseFloat(css.fontSize) * 1.2;
        const rect = element.getBoundingClientRect();
        const height =
          rect.height -
          parseFloat(css.paddingTop) -
          parseFloat(css.paddingBottom) -
          parseFloat(css.borderTopWidth) -
          parseFloat(css.borderBottomWidth);
        if (
          height > 0 &&
          height < line * 1.55 &&
          element.textContent.length <= 62 &&
          element.textContent.length * parseFloat(css.fontSize) * 0.86 < rect.width
        ) {
          lettering = height + "px";
        }
      }
      const kind = element.matches("input[type=radio], input[type=checkbox], input[type=range]")
        ? null
        : isControl
          ? "control"
          : isPanel
            ? "panel"
            : heading
              ? "heading"
              : divider
                ? "divider"
                : link
                  ? "link"
                  : null;
      writes.push([element, [shade ? "soft" : "ink", surface, lettering], kind, inset]);
    }

    function schedulePaint() {
      if (!paint && !session.signal.aborted) paint = requestAnimationFrame(draw);
    }

    function draw() {
      paint = 0;
      if (document.hidden || !outlines) return;
      const w = innerWidth,
        h = innerHeight;
      const items = [];
      const links = [];
      const controls = [];
      for (const element of visible) {
        const record = records.get(element);
        if (!record?.kind || !element.isConnected) continue;
        const rect = element.getBoundingClientRect();
        if (
          rect.width < 15 ||
          rect.height < 3 ||
          rect.top >= h ||
          rect.bottom < 0 ||
          rect.left >= w ||
          rect.right < 0 ||
          rect.width > w * 1.4 ||
          rect.height > h * 1.5
        )
          continue;
        if (record.kind === "link" && (rect.height > 34 || rect.width > 300 || element.childElementCount))
          continue;
        const item = {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          seed: seeds.get(element),
          kind: record.kind,
          inset: record.inset,
        };
        if (record.kind === "control") controls.push(item);
        if (record.kind === "link") {
          if (links.length < 12) links.push(item);
        } else if (items.length < 36) items.push(item);
        if (links.length === 12 && items.length === 36) break;
      }
      const empty = [];
      if (effects.marks) {
        // Only draw a margin study when its full footprint is clear of content.
        for (const x of [12, w - 70, w * 0.66]) {
          for (const y of [h * 0.23, h * 0.68]) {
            const corners = [
              [x, y],
              [x + 50, y],
              [x + 50, y + 50],
              [x, y + 50],
              [x + 25, y + 25],
            ];
            if (
              corners.every(([a, b]) => {
                const element = document.elementFromPoint(a, b);
                return element === root || element === document.body || element?.matches("main, [role=main]");
              })
            )
              empty.push([x, y]);
          }
        }
      }
      const ctx = outlines.getContext("2d");
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      for (const box of controls) {
        const clip = new Path2D();
        clip.rect(0, 0, w, h);
        clip.rect(box.x - 2, box.y - 2, box.width + 4, box.height + 4);
        ctx.clip(clip, "evenodd");
      }
      for (const item of items) if (item.kind !== "control") graphics.outline(ctx, item, effects);
      for (const item of links) graphics.outline(ctx, item, effects);
      for (let i = 0; i < Math.ceil(empty.length * effects.marks); i++) {
        graphics.margin(ctx, empty[i][0], empty[i][1], 847 + i, effects.marks);
      }
      ctx.restore();
      for (const item of controls) graphics.outline(ctx, item, effects);
    }

    function repaint() {
      const width = innerWidth,
        height = innerHeight;
      if (effects.paper) {
        tile ??= graphics.paperTile();
        paper ??= graphics.layer("paper");
        graphics.paper(graphics.size(paper, width, height), tile, width, height, effects.paper);
      } else {
        paper?.remove();
        paper = undefined;
      }
      if (effects.roughness || effects.shading || effects.marks || effects.headings) {
        outlines ??= graphics.layer("outlines");
        graphics.size(outlines, width, height);
        schedulePaint();
      } else {
        outlines?.remove();
        outlines = undefined;
      }
    }

    function scheduleBatch() {
      if (!batch && !session.signal.aborted) batch = requestAnimationFrame(process);
    }

    function process() {
      batch = 0;
      if (!stack.length) {
        for (const element of pending) stack.push(element);
        pending.clear();
      }
      const deadline = performance.now() + 5;
      let processed = 0;
      const writes = [];
      while (stack.length && processed++ < 300 && performance.now() < deadline) {
        const element = stack.pop();
        const skip =
          !element.isConnected ||
          element.namespaceURI !== "http://www.w3.org/1999/xhtml" ||
          element.matches(excluded);
        if (skip) {
          restore(element);
          if (element.isConnected) continue;
        } else classify(element, writes);
        for (let child = element.lastElementChild; child; child = child.previousElementSibling)
          stack.push(child);
      }
      for (const args of writes) mark(...args);
      if (stack.length || pending.size) scheduleBatch();
      schedulePaint();
    }

    function queue(element) {
      if (!element || element.nodeType !== Node.ELEMENT_NODE || element.matches("[data-sb-layer]")) return;
      pending.add(element);
      scheduleBatch();
    }

    const changes = new MutationObserver((entries) => {
      for (const entry of entries) {
        if (entry.target.closest?.("[data-sb-layer]")) continue;
        if (entry.type === "attributes") queue(entry.target);
        else {
          for (const element of entry.addedNodes) queue(element);
          for (const element of entry.removedNodes) queue(element);
        }
      }
    });

    function update(value) {
      preferences = value;
      effects = Object.fromEntries(
        Object.entries(preferences.effects).map(([name, setting]) => [
          name,
          setting.enabled ? setting.intensity / 100 : 0,
        ]),
      );
      root.setAttribute("data-sb", preferences.profile);
      input.configure(preferences.interactions);
      clearSample();
      repaint();
      queue(document.body);
    }

    function clearSample() {
      clearTimeout(sampleTimer);
      sample?.remove();
      sample = undefined;
    }

    function preview(kind) {
      if (kind === "pencil" || kind === "trail") return input.preview(kind);
      if (!effects[kind] || matchMedia("(forced-colors: active)").matches) return false;
      clearSample();
      sample = graphics.layer("sample");
      sample.width = 600;
      sample.height = 300;
      const ctx = sample.getContext("2d");
      ctx.scale(2, 2);
      ctx.fillStyle = "#F3EBDD";
      ctx.fillRect(0, 0, 300, 150);
      graphics.paper(ctx, (tile ??= graphics.paperTile()), 300, 150, effects.paper);
      const sampleEffects = { ...effects, roughness: kind === "paper" ? 0 : effects.roughness };
      if (kind === "marks") graphics.margin(ctx, 122, 52, 54, effects.marks);
      else if (kind === "shading") graphics.hatch(ctx, graphics.random(17), 60, 39, 180, 72, effects.shading);
      else if (kind === "images") {
        // An original drawing is used in the preview. No webpage media is read.
        ctx.filter = "grayscale(" + effects.images + ") contrast(1.25)";
        ctx.fillStyle = "#86a5b3";
        ctx.fillRect(48, 28, 204, 94);
        ctx.fillStyle = "#53755c";
        ctx.beginPath();
        ctx.moveTo(48, 122);
        ctx.lineTo(118, 43);
        ctx.lineTo(160, 87);
        ctx.lineTo(194, 62);
        ctx.lineTo(252, 122);
        ctx.fill();
        ctx.filter = "none";
      } else if (kind === "headings") {
        ctx.font = 'bold 25px "Segoe Print", "Bradley Hand", cursive';
        ctx.fillStyle = "#242321";
        ctx.textAlign = "center";
        ctx.fillText("Sketchbook", 150, 82);
      }
      graphics.outline(
        ctx,
        { x: 15, y: 15, width: 270, height: 120, kind: "panel", seed: 35, inset: 9 },
        sampleEffects,
      );
      sampleTimer = setTimeout(clearSample, 1600);
      return true;
    }

    return {
      start() {
        changes.observe(root, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ["class", "style", "hidden", "src", "role", "open", "disabled", "contenteditable"],
        });
        resize.observe(root);
        listen(document, "scroll", schedulePaint, true);
        listen(
          document,
          "load",
          (event) => {
            if (event.target.localName === "img") queue(event.target);
          },
          true,
        );
        listen(window, "resize", repaint);
        session.onAvailability(() => {
          input.stop();
          clearSample();
          schedulePaint();
        });
        update(initial);
      },
      update,
      preview,
      debug: () => ({
        ...input.debug(),
        profile: preferences.profile,
        visible: visible.size,
        tracked: records.size,
      }),
      disable() {
        changes.disconnect();
        observe.disconnect();
        resize.disconnect();
        cancelAnimationFrame(batch);
        cancelAnimationFrame(paint);
        clearSample();
        input.stop();
        paper?.remove();
        outlines?.remove();
        for (const element of records.keys()) restore(element);
        restoreAttribute(root, "data-sb", previous);
        pending.clear();
        stack.length = 0;
      },
    };
  });
})();
