(() => {
  if (globalThis.domOverlay) return globalThis.domOverlay.id === "sketchbook";
  const graphics = globalThis.sketchbookGraphics;
  const createInput = globalThis.createSketchbookInput;
  const content = globalThis.sketchbookContent;
  delete globalThis.sketchbookGraphics;
  delete globalThis.sketchbookContent;
  delete globalThis.createSketchbookInput;

  return globalThis.overlayRuntime.mount("sketchbook", (session, initial) => {
    const root = document.documentElement;
    const previous = root.getAttribute("data-sb");
    const previousScheme = root.getAttribute("data-sb-scheme");
    const { listen, restoreAttribute } = session;
    const input = createInput(session, graphics);
    const records = new Map();
    const seeds = new WeakMap();
    const visible = new Set();
    const pending = new Set();
    const stack = [];
    const ignored = "script, style, link, meta, template, noscript, head, [data-sb-layer]";
    // Islands keep their own rendering, including everything inside them.
    const islands =
      "svg, canvas, video, audio, iframe, object, embed, math, [role=img], [role=graphics-document], pre, code, kbd, samp, [translate=no]";
    const held = islands + ", [data-sb-source]";
    const panel =
      "article, aside, figure, table, blockquote, fieldset, dialog, .card, [role=region], [role=dialog], [role=menu], [role=tabpanel]";
    const control =
      "input, textarea, select, button, [role=button], [role=textbox], [role=combobox], [contenteditable=true]";
    const attributes = [
      "data-sb-ink",
      "data-sb-surface",
      "data-sb-lettering",
      "data-sb-photo",
      "data-sb-source",
      "data-sb-backdrop",
    ];
    const marked = attributes.map((name) => "[" + name + "]").join(", ");
    const darkScheme = matchMedia("(prefers-color-scheme: dark)");
    // Colors as the site authored them, read before an element is themed.
    let authored = new WeakMap();
    let seed = 0,
      batch = 0,
      paint = 0;
    let paper, tile, outlines, sample, sampleTimer, siteTimer;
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

    // Everything the theme changes is scoped to the root marker, so the site's
    // own colors are readable whenever that marker is absent.
    function readSite() {
      const css = getComputedStyle(root);
      const scheme = css.colorScheme;
      const dark = scheme.includes("dark") && (!scheme.includes("light") || darkScheme.matches);
      const body = document.body ?? root;
      const layers = [css, getComputedStyle(body)].map((style) => content.parse(style.backgroundColor));
      const background = content.css(
        layers.reduce((under, layer) => content.over(layer, under), dark ? [18, 18, 18, 1] : [255, 255, 255, 1]),
      );
      authored.set(root, { color: css.color, background });
      authored.set(body, { color: getComputedStyle(body).color, background });
      return dark;
    }

    function markSite() {
      const dark = readSite();
      root.setAttribute("data-sb", preferences.profile);
      restoreAttribute(root, "data-sb-scheme", dark ? "dark" : previousScheme);
    }

    // A site can switch between light and dark while the overlay is on.
    function siteChanged() {
      clearTimeout(siteTimer);
      siteTimer = setTimeout(() => {
        const site = document.body ?? root;
        const before = authored.get(site);
        root.removeAttribute("data-sb");
        authored = new WeakMap();
        for (const element of records.keys()) {
          if (element === root || element === document.body) continue;
          const css = getComputedStyle(element);
          authored.set(element, { color: css.color, background: css.backgroundColor });
        }
        markSite();
        const after = authored.get(site);
        if (before.color === after.color && before.background === after.background) return;
        for (const [element] of [...records]) {
          if (element.matches("[data-sb-source], [data-sb-backdrop]")) restore(element);
        }
        queue(site);
      }, 120);
    }

    function remember(element, css) {
      if (authored.has(element)) return;
      const parent = element.parentElement;
      const outer = parent && authored.get(parent);
      const inherited = outer && css.color === getComputedStyle(parent).color;
      authored.set(element, { color: inherited ? outer.color : css.color, background: css.backgroundColor });
    }

    function backdrop(element) {
      const layers = [];
      for (let node = element; node; node = node.parentElement) {
        const color = content.parse(authored.get(node)?.background ?? getComputedStyle(node).backgroundColor);
        if (color[3]) layers.push(color);
        if (color[3] === 1) break;
      }
      return layers.reduceRight((under, layer) => content.over(layer, under), [255, 255, 255, 1]);
    }

    // Put back the text color and backdrop an island was designed for, but only
    // where the site was dark and the island cannot be read on paper.
    function protect(island, writes, sources) {
      if (island.matches("[data-sb-source], [data-sb-backdrop], video, audio")) return;
      const media = island.matches("canvas, iframe, object, embed");
      const element = media ? frame(island) : island;
      const parent = element?.parentElement;
      if (!parent || element.hasAttribute("data-sb-source")) return;
      const css = getComputedStyle(element);
      const incoming = getComputedStyle(parent).color;
      if (!content.dark(backdrop(parent))) {
        // Syntax colors picked for white can fall just short on the darker paper.
        const code = element.matches("pre, code") && content.parse(css.backgroundColor)[3] < 1;
        if (code && !content.readable(element, incoming)) {
          writes.push([element, [null, null, null, null, null, "#FAF6ED"]]);
        }
        return;
      }
      if (!media && content.readable(element, incoming)) return;
      remember(element, css);
      const { color, background } = authored.get(element);
      const own = content.parse(background);
      const covered =
        own[3] === 1 || (!media && content.readable(element, incoming, content.parse(color)));
      const back = covered ? null : content.css(content.over(own, backdrop(parent)));
      writes.push([element, [null, null, null, null, color, back]]);
      sources.add(element);
    }

    // Stacked chart canvases and filled frames sit on top of their wrapper.
    // Give the wrapper the backdrop so that no layer covers another.
    function frame(element) {
      const { position } = getComputedStyle(element);
      if (position !== "absolute" && position !== "fixed") return element;
      const parent = element.parentElement;
      if (position === "fixed" || !parent || parent === document.body || parent.matches("main, [role=main]")) return null;
      const inner = element.getBoundingClientRect();
      const outer = parent.getBoundingClientRect();
      return outer.width * outer.height <= inner.width * inner.height * 1.6 ? parent : null;
    }

    // Transparent drawings may only suit a dark page. Their pixels are not read,
    // so any image that can have transparency keeps the backdrop it had.
    function imageBackdrop(element) {
      if (element.hasAttribute("data-sb-backdrop")) return element.getAttribute("data-sb-backdrop");
      if (/\.jpe?g(?:[?#]|$)/i.test(element.currentSrc) || !element.parentElement) return null;
      const { width, height } = element.getBoundingClientRect();
      if (width < 48 || height < 24 || !frame(element)) return null;
      const behind = backdrop(element.parentElement);
      return content.dark(behind) ? content.css(behind) : null;
    }

    // A caption in light type over a picture. Page-sized pictures stay themed.
    function captioned(element) {
      if (element.getBoundingClientRect().height > innerHeight * 0.9) return false;
      const inside = element.getElementsByTagName("*");
      for (let i = -1; i < Math.min(40, inside.length); i++) {
        const node = i < 0 ? element : inside[i];
        if (content.hasText(node)) return !content.dark(content.parse(getComputedStyle(node).color));
      }
      return false;
    }

    // Remove theme marks from content that has become part of an island.
    function release(element) {
      const inside = element.querySelectorAll(marked);
      for (const node of inside) restore(node);
      if (!element.matches("[data-sb-source]")) restore(element);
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

    function classify(element, writes, sources) {
      if (element.localName === "img") {
        const filter = photo(element) ? String(effects.images) : null;
        writes.push([element, [null, null, null, filter, null, imageBackdrop(element)]]);
        return;
      }
      const css = getComputedStyle(element);
      remember(element, css);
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
        if (painted && captioned(element)) {
          writes.push([element, [null, null, null, null, authored.get(element).color]]);
          sources.add(element);
        }
        return;
      }
      let surface;
      // A masked icon is an empty element. A mask on a container only fades it.
      if (css.maskImage !== "none" && !element.firstElementChild && !content.hasText(element)) {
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
      const clipped = css.backgroundClip === "text";
      writes.push([element, [clipped ? "clip" : shade ? "soft" : "ink", surface, lettering], kind, inset]);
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
      const checked = new Set();
      const sources = new Set();
      while (stack.length && processed++ < 300 && performance.now() < deadline) {
        const element = stack.pop();
        if (!element.isConnected) restore(element);
        else {
          if (element.matches(ignored)) continue;
          // New nodes can arrive inside an island, such as streamed code tokens.
          let island = element.namespaceURI !== content.xhtml || element.matches(held) ? element : null;
          for (let up = element.parentElement?.closest(held); up; up = up.parentElement?.closest(held)) island = up;
          if (island) {
            release(element);
            if (!checked.has(island)) protect(island, writes, sources);
            checked.add(island);
            continue;
          }
          classify(element, writes, sources);
          if (sources.has(element)) continue;
        }
        for (let child = element.lastElementChild; child; child = child.previousElementSibling)
          stack.push(child);
      }
      for (const args of writes) mark(...args);
      for (const element of sources) release(element);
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
        if (entry.type === "attributes") {
          const site = entry.target === root || entry.target === document.body;
          if (site && entry.attributeName !== "style") siteChanged();
          queue(entry.target);
        } else {
          // Streamed code may add only text, which is not queued on its own.
          if (entry.addedNodes.length && entry.target.closest?.(islands)) queue(entry.target);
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
      if (authored.has(root)) root.setAttribute("data-sb", preferences.profile);
      else markSite();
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
          attributeFilter: ["class", "style", "hidden", "src", "role", "open", "disabled", "contenteditable",
            "data-theme", "data-color-mode"],
        });
        listen(darkScheme, "change", siteChanged);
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
        clearTimeout(siteTimer);
        clearSample();
        input.stop();
        paper?.remove();
        outlines?.remove();
        for (const element of records.keys()) restore(element);
        restoreAttribute(root, "data-sb", previous);
        restoreAttribute(root, "data-sb-scheme", previousScheme);
        pending.clear();
        stack.length = 0;
      },
    };
  });
})();
