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
    const pictures = "img, video, canvas";
    const isPicture = (image) => /\b(?:url|image-set|cross-fade)\(/.test(image);
    const changed = new Set();
    const sunken = new WeakSet();
    const lifted = new Set();
    const pictureSizes = new WeakMap();
    const clippers = new WeakMap();
    let nearby = new Map();
    let paintedRoot = false;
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
    // Pictures are followed even inside islands, so grain and strokes stay off them.
    const shown = new Set();
    // What can lie over a picture, and whether each one is really on top.
    const covers = new Map();
    const settled = new Map();
    let settleTimer = 0;
    let scrolledAt = 0;
    let exact = false;
    const look = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) {
        if (isIntersecting) shown.add(target);
        else {
          shown.delete(target);
          settled.delete(target);
        }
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
      paintedRoot = content.parse(css.backgroundColor)[3] > 0 || css.backgroundImage !== "none";
      const layers = [css, getComputedStyle(body)].map((style) => content.parse(style.backgroundColor));
      const background = content.css(
        layers.reduce((under, layer) => content.over(layer, under), dark ? [18, 18, 18, 1] : [255, 255, 255, 1]),
      );
      authored.set(root, { color: css.color, background, image: css.backgroundImage });
      const { color, backgroundImage } = getComputedStyle(body);
      authored.set(body, { color, background, image: backgroundImage });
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
          authored.set(element, { color: css.color, background: css.backgroundColor, image: css.backgroundImage });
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
      const known = authored.get(element);
      if (known) {
        // Lazy loading often adds the real background after the placeholder.
        // Lift the theme's own background for a moment to read the new one.
        if (!changed.delete(element) || element === root || element === document.body) return;
        for (const name of ["data-sb-surface", "data-sb-backdrop"]) element.removeAttribute(name);
        known.background = css.backgroundColor;
        known.image = css.backgroundImage;
        return;
      }
      const parent = element.parentElement;
      const outer = parent && authored.get(parent);
      const inherited = outer && css.color === getComputedStyle(parent).color;
      authored.set(element, {
        color: inherited ? outer.color : css.color,
        background: css.backgroundColor,
        image: css.backgroundImage,
      });
    }

    const floats = (element) => /fixed|sticky/.test(getComputedStyle(element).position);

    function pictureBoxes(box) {
      let list = nearby.get(box);
      if (!list) {
        list = [...box.querySelectorAll(pictures)];
        for (const child of box.children) if (isPicture(authored.get(child)?.image ?? "")) list.push(child);
        nearby.set(box, list);
      }
      return list;
    }

    // Whether an element lies on top of a picture, like a click layer, tint,
    // caption or second image. An opaque background there would hide the picture.
    // Small buttons only cover a corner and can keep their own surface. Sticky and
    // separately scrolling content only passes over a picture for a while.
    function overPicture(element) {
      if (floats(element)) return false;
      const own = element.getBoundingClientRect();
      const area = own.width * own.height;
      if (area < 64) return false;
      const isControl = element.matches(control);
      const covers = (picture) => {
        if (picture === element || element.contains(picture)) return false;
        const rect = picture.getBoundingClientRect();
        const size = rect.width * rect.height;
        if (size < 576 || shared > size * 4) return false;
        const width = Math.min(own.right, rect.right) - Math.max(own.left, rect.left);
        const height = Math.min(own.bottom, rect.bottom) - Math.max(own.top, rect.top);
        if (width <= 0 || height <= 0) return false;
        if (width * height < (isControl ? size * 0.5 : Math.min(area, size) * 0.6)) return false;
        return clipping(picture).every(([node, scrolls]) => !scrolls || node.contains(element));
      };
      let shared = 0;
      let box = element.parentElement;
      for (let up = 0; box && box !== document.body && up < 6; box = box.parentElement, up++) {
        const outer = box.getBoundingClientRect();
        shared = outer.width * outer.height;
        if (isPicture(authored.get(box)?.image ?? "") && covers(box)) return true;
        const list = pictureBoxes(box);
        // Past a gallery or a whole page of pictures there is nothing to learn.
        if (list.length > 24) return false;
        if (list.some(covers)) return true;
        if (floats(box)) return false;
      }
      return false;
    }

    // Ancestors that cut a picture off, and whether they scroll.
    function clipping(picture) {
      let list = clippers.get(picture);
      if (!list) {
        list = [];
        for (let up = picture.parentElement; up && up !== document.body; up = up.parentElement) {
          const { overflowX, overflowY } = getComputedStyle(up);
          if (overflowX !== "visible") list.push([up, /auto|scroll/.test(overflowX + overflowY)]);
        }
        clippers.set(picture, list);
      }
      return list;
    }

    // Long content over a page-sized picture is a page, not a picture overlay.
    function brief(element) {
      return element.getElementsByTagName("*").length <= 120 && element.textContent.length <= 400;
    }

    // A picture with a negative z-index is painted below the backgrounds of its
    // ancestors, up to the nearest stacking context.
    function uncover(picture) {
      if (!(parseInt(getComputedStyle(picture).zIndex) < 0)) return;
      for (let up = picture.parentElement; up && up !== document.body; up = up.parentElement) {
        const css = getComputedStyle(up);
        const layered = [css.transform, css.filter, css.backdropFilter, css.perspective, css.clipPath, css.maskImage];
        if (
          css.zIndex !== "auto" ||
          css.isolation === "isolate" ||
          css.position === "fixed" ||
          css.position === "sticky" ||
          css.opacity !== "1" ||
          css.mixBlendMode !== "normal" ||
          layered.some((value) => value !== "none") ||
          /paint|layout|strict|content/.test(css.contain)
        )
          return;
        if (sunken.has(up) || !seeThrough(up)) continue;
        sunken.add(up);
        lifted.add(up);
      }
    }

    function seeThrough(element) {
      return content.parse(authored.get(element)?.background ?? "transparent")[3] < 1;
    }

    // A picture that arrives or changes size can end up below an element that
    // was themed earlier.
    function arrived(picture) {
      const { width, height } = picture.getBoundingClientRect();
      const size = Math.round(width) + "x" + Math.round(height);
      if (pictureSizes.get(picture) === size) return;
      pictureSizes.set(picture, size);
      clippers.delete(picture);
      uncover(picture);
      let box = picture.parentElement;
      for (let up = 0; box && box !== document.body && up < 4; box = box.parentElement, up++) {
        const outer = box.getBoundingClientRect();
        if (outer.width * outer.height > width * height * 2.5) break;
        for (const element of box.querySelectorAll("[data-sb-surface], [data-sb-backdrop], [data-sb-ink=glyph]")) {
          if (element === picture || element.contains(picture)) continue;
          // An island keeps its colors once set, so start it again from scratch.
          if (element.matches(held) && overPicture(element)) restore(element);
          queue(element);
        }
      }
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
      if (isPicture(css.backgroundImage)) {
        look.observe(element);
        return;
      }
      const incoming = getComputedStyle(parent).color;
      if (!content.dark(backdrop(parent))) {
        // Syntax colors picked for white can fall just short on the darker paper.
        const code = element.matches("pre, code") && content.parse(css.backgroundColor)[3] < 1;
        if (code && !content.readable(element, incoming) && !overPicture(element)) {
          writes.push([element, [null, null, null, null, null, "#FAF6ED"]]);
        }
        return;
      }
      if (!media && content.readable(element, incoming)) return;
      const stacked = overPicture(island);
      if (media && stacked && element === island) return;
      remember(element, css);
      const { color, background } = authored.get(element);
      const own = content.parse(background);
      const covered =
        (stacked && element === island) || own[3] === 1 || (!media && content.readable(element, incoming, content.parse(color)));
      const back = covered ? null : content.css(content.over(own, backdrop(parent)));
      writes.push([element, [null, null, null, null, color, back]]);
      sources.add(element);
    }

    // A blend mode mixes a picture with what lies behind it, so its wrapper keeps
    // the background the site used. Paper would wash out a "screen" blend.
    function blended(element, writes, sources) {
      if (!element.matches(pictures) && !element.querySelector(pictures)) return;
      const parent = element.parentElement;
      if (!parent || parent === document.body || parent.hasAttribute("data-sb-source") || !brief(parent)) return;
      const inner = element.getBoundingClientRect();
      const outer = parent.getBoundingClientRect();
      if (outer.width * outer.height > inner.width * inner.height * 1.6) return;
      remember(parent, getComputedStyle(parent));
      const { color, background } = authored.get(parent);
      const own = content.parse(background);
      const back = own[3] === 1 ? null : content.css(content.over(own, backdrop(parent.parentElement)));
      writes.push([parent, [null, null, null, null, color, back]]);
      sources.add(parent);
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
    // An image that has not loaded, or that lies over other content, gets none.
    function imageBackdrop(element) {
      if (!element.naturalWidth || !element.parentElement) return null;
      if (/\.jpe?g(?:[?#]|$)/i.test(element.currentSrc)) return null;
      const { width, height } = element.getBoundingClientRect();
      if (width < 48 || height < 24 || !frame(element) || overPicture(element)) return null;
      if (/absolute|fixed/.test(getComputedStyle(element).position)) {
        for (let below = element.previousElementSibling; below; below = below.previousElementSibling) {
          if (below.firstElementChild || content.hasText(below)) return null;
        }
      }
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
      if (element.localName === "img") look.observe(element);
      for (const image of element.getElementsByTagName("img")) look.observe(image);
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
        if (getComputedStyle(element).mixBlendMode !== "normal") blended(element, writes, sources);
        const filter = photo(element) ? String(effects.images) : null;
        writes.push([element, [null, null, null, filter, null, imageBackdrop(element)]]);
        if (filter) {
          look.unobserve(element);
          shown.delete(element);
        } else look.observe(element);
        arrived(element);
        return;
      }
      const css = getComputedStyle(element);
      remember(element, css);
      if (/fixed|sticky/.test(css.position) && !covers.has(element)) covers.set(element, true);
      const isControl = element.matches(control);
      const isPanel = element.matches(panel);
      const heading = element.matches("h1, h2, h3, [role=heading]");
      const link = element.matches("a[href], [role=link]");
      const divider = element.localName === "hr";
      const shade = element.matches("small, time, figcaption, caption, [role=note], :disabled");
      const bg = css.backgroundColor;
      const filled = bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent";
      // A gradient can be layered over a real picture, so look for the picture.
      const painted = isPicture(authored.get(element).image);
      if (painted || css.mixBlendMode !== "normal") {
        restore(element);
        if (css.mixBlendMode !== "normal") blended(element, writes, sources);
        if (painted) {
          nearby.delete(element.parentElement);
          // A picture as large as the window is a page background and keeps its grain.
          if (element.getBoundingClientRect().height <= innerHeight * 0.9) look.observe(element);
          if (captioned(element)) {
            writes.push([element, [null, null, null, null, authored.get(element).color]]);
            sources.add(element);
          }
          arrived(element);
        }
        return;
      }
      const drawn = filled || css.backgroundImage !== "none";
      const bar = element.matches("header, nav, footer, [role=banner]");
      const raised = css.position !== "static" && (css.position !== "relative" || css.zIndex !== "auto");
      if (
        (drawn || bar || raised || isControl || isPanel || css.maskImage !== "none") &&
        seeThrough(element) &&
        brief(element) &&
        overPicture(element)
      ) {
        writes.push([element, [null, null, null, null, authored.get(element).color]]);
        sources.add(element);
        return;
      }
      let surface;
      // A masked icon is an empty element with a fill. A mask on a container
      // only fades it, and without a fill there is nothing to draw.
      if (css.maskImage !== "none" && drawn && !element.firstElementChild && !content.hasText(element)) {
        mark(element, ["glyph"]);
        return;
      }
      if (isControl || element.matches("td, th"))
        surface = element.matches("button, [role=button], th") ? "aged" : "light";
      else if (isPanel) surface = "light";
      else if (bar) surface = "aged";
      else if (drawn) surface = "paper";
      if (element === document.body) surface = paintedRoot ? "paper" : null;
      else if (sunken.has(element)) surface = null;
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
      if (document.hidden || (!outlines && !paper)) return;
      const w = innerWidth,
        h = innerHeight;
      const items = [];
      const links = [];
      const controls = [];
      const clear = [];
      for (const picture of shown) {
        const area = clear.length < 200 && shownArea(picture, w, h);
        if (area) clear.push(area);
      }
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
      }
      const holes = keepClear(clear, w, h);
      if (!exact && shown.size) settle();
      if (!outlines) return;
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
      // Leave a thin rim so that a frame around a picture keeps its pencil line.
      if (holes.length) {
        const clip = new Path2D();
        clip.rect(0, 0, w, h);
        for (const [left, top, right, bottom] of holes) {
          clip.rect(left + 3, top + 3, Math.max(0, right - left - 6), Math.max(0, bottom - top - 6));
        }
        ctx.clip(clip, "evenodd");
      }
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
      ctx.restore();
    }

    // The part of a picture a person can see: not scrolled or clipped away,
    // not hidden, and not below a bar, menu or dialog. Hit tests are accurate
    // but slow, so they run at rest. Scrolling reuses the covers found then.
    function shownArea(picture, width, height) {
      const check = exact || !settled.has(picture);
      if (check) settled.set(picture, picture.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
      if (!settled.get(picture)) return null;
      const area = [0, 0, width, height];
      for (const node of [picture, ...clipping(picture).map(([up]) => up)]) {
        const rect = node.getBoundingClientRect();
        area[0] = Math.max(area[0], rect.left);
        area[1] = Math.max(area[1], rect.top);
        area[2] = Math.min(area[2], rect.right);
        area[3] = Math.min(area[3], rect.bottom);
        if (tooSmall(area)) return null;
      }
      for (const [cover, onTop] of covers) {
        if (onTop && !cover.contains(picture)) trim(area, cover.getBoundingClientRect());
      }
      for (const [x, y] of check ? [[0.5, 0], [0.5, 1], [0, 0.5], [0.5, 0.5], [1, 0.5]] : []) {
        if (tooSmall(area)) return null;
        const [left, top, right, bottom] = area;
        const cover = coverAt(picture, left + 4 + (right - left - 8) * x, top + 4 + (bottom - top - 8) * y);
        if (!cover) continue;
        covers.set(cover, true);
        trim(area, cover.getBoundingClientRect());
      }
      return tooSmall(area) ? null : area;
    }

    const tooSmall = (area) => area[2] - area[0] < 9 || area[3] - area[1] < 9;

    // Cut away the covered side that leaves the most of the picture.
    function trim(area, rect) {
      const [left, top, right, bottom] = area;
      if (rect.left >= right || rect.right <= left || rect.top >= bottom || rect.bottom <= top) return;
      const rest = [
        [left, rect.bottom, right, bottom],
        [left, top, right, rect.top],
        [rect.right, top, right, bottom],
        [left, top, rect.left, bottom],
      ];
      const size = (box) => Math.max(0, box[2] - box[0]) * Math.max(0, box[3] - box[1]);
      const best = rest.reduce((a, b) => (size(b) > size(a) ? b : a));
      area.splice(0, 4, ...(size(best) ? best : [0, 0, 0, 0]));
    }

    // Forget covers that closed, and ignore ones that lie behind the page.
    function checkCovers() {
      for (const cover of covers.keys()) {
        const { left, top, width, height } = cover.getBoundingClientRect();
        if (!cover.isConnected || !width) covers.delete(cover);
        else covers.set(cover, cover.contains(document.elementFromPoint(left + width / 2, top + height / 2)));
      }
    }

    function settle() {
      settleTimer ||= setTimeout(() => {
        settleTimer = 0;
        if (performance.now() - scrolledAt < 120) return settle();
        cancelAnimationFrame(paint);
        exact = true;
        checkCovers();
        draw();
        exact = false;
      }, 160);
    }

    // Something from another part of the page that lies over a picture. Tints
    // and buttons that belong to the picture share a small wrapper with it.
    function coverAt(picture, x, y) {
      const hit = document.elementFromPoint(x, y);
      if (!hit || hit === picture || hit.contains(picture)) return null;
      let cover = hit;
      let separate = clipping(picture).some(([node, scrolls]) => scrolls && !node.contains(hit));
      for (let up = hit; up && !up.contains(picture); up = up.parentElement) {
        cover = up;
        separate ||= floats(up);
      }
      const { width, height } = picture.getBoundingClientRect();
      for (let up = picture.parentElement; !separate && up && up !== document.body; up = up.parentElement) {
        const outer = up.getBoundingClientRect();
        if (outer.width * outer.height > width * height * 4) break;
        if (up.contains(hit)) return null;
      }
      return cover;
    }

    // Cut pictures out of the paper grain, which lies over the whole window.
    // Stacked pictures count once, or their holes would cancel out.
    function keepClear(areas, width, height) {
      const holes = areas.filter(
        (a, i) =>
          !areas.some(
            (b, j) =>
              i !== j &&
              b[0] <= a[0] &&
              b[1] <= a[1] &&
              b[2] >= a[2] &&
              b[3] >= a[3] &&
              (j < i || b.some((value, side) => value !== a[side])),
          ),
      );
      const path = holes.map(([left, top, right, bottom]) => `M${left} ${top}H${right}V${bottom}H${left}Z`).join("");
      const clip = path ? `path(evenodd, "M0 0H${width}V${height}H0Z${path}")` : "none";
      if (paper && paper.style.getPropertyValue("--sb-clear") !== clip) paper.style.setProperty("--sb-clear", clip);
      return holes;
    }

    function repaint() {
      const width = innerWidth,
        height = innerHeight;
      if (effects.paper) {
        tile ??= graphics.paperTile();
        paper ??= graphics.layer("paper");
        graphics.paper(graphics.size(paper, width, height), tile, width, height, effects.paper);
        schedulePaint();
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
      for (const element of lifted) {
        const record = records.get(element);
        if (record) restoreAttribute(element, "data-sb-surface", record.originals[1]);
      }
      lifted.clear();
      nearby = new Map();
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
          if (entry.target.hasAttribute("data-sb-surface")) changed.add(entry.target);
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
        listen(
          document,
          "scroll",
          () => {
            scrolledAt = performance.now();
            schedulePaint();
          },
          true,
        );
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
        look.disconnect();
        shown.clear();
        covers.clear();
        settled.clear();
        resize.disconnect();
        cancelAnimationFrame(batch);
        cancelAnimationFrame(paint);
        clearTimeout(siteTimer);
        clearTimeout(settleTimer);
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
