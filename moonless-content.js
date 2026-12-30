// What the site looked like before Moonless, and whether content that keeps its
// own rendering can still be read on black.
globalThis.createMoonlessContent = (root, control) => {
  const svg = "http://www.w3.org/2000/svg";
  const white = [245, 245, 245, 1];
  const shadow = [18, 18, 20, 1];
  const pictures = "img, video, canvas";
  const unpainted = "defs, clipPath, mask, marker, pattern, symbol, script, style";
  const darkScheme = matchMedia("(prefers-color-scheme: dark)");
  const colors = new Map();
  let authored = new WeakMap();
  let nearby = new Map();
  let pixel;

  // Computed colors can use any CSS color space, so let the browser convert them.
  function parse(value) {
    let color = colors.get(value);
    if (!color) {
      pixel ??= new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
      pixel.clearRect(0, 0, 1, 1);
      pixel.fillStyle = "transparent";
      pixel.fillStyle = value;
      pixel.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = pixel.getImageData(0, 0, 1, 1).data;
      color = [r, g, b, a / 255];
      if (colors.size > 400) colors.clear();
      colors.set(value, color);
    }
    return color;
  }

  const over = (front, back) => [0, 1, 2].map(i => front[i] * front[3] + back[i] * (1 - front[3])).concat(1);
  const css = color => "rgb(" + color.slice(0, 3).map(Math.round).join(", ") + ")";
  const isPicture = image => /\b(?:url|image-set|cross-fade)\(/.test(image ?? "");
  const floats = element => /fixed|sticky/.test(getComputedStyle(element).position);

  function luminance(color) {
    const [r, g, b] = color.map(v => (v / 255 <= .04045 ? v / 255 / 12.92 : ((v / 255 + .055) / 1.055) ** 2.4));
    return .2126 * r + .7152 * g + .0722 * b;
  }
  function contrast(front, back) {
    const a = luminance(over(front, back)), b = luminance(back);
    return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
  }
  // White reads better than black on these backgrounds.
  const dark = color => luminance(color) < .18;

  function hasText(node) {
    for (let child = node.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === Node.TEXT_NODE && child.data.trim()) return true;
    }
    return false;
  }

  // Call while the root marker is absent, when nothing on the page is themed.
  // Returns whether the root paints its own background.
  function readSite() {
    const page = getComputedStyle(root);
    const body = document.body ?? root;
    const scheme = page.colorScheme;
    const isDark = scheme.includes("dark") && (!scheme.includes("light") || darkScheme.matches);
    const inner = getComputedStyle(body);
    const background = css([page, inner].reduce((under, layer) => over(parse(layer.backgroundColor), under),
      isDark ? [18, 18, 20, 1] : [255, 255, 255, 1]));
    const image = inner.backgroundImage;
    authored.set(root, { color: page.color, background, image: page.backgroundImage });
    authored.set(body, { color: inner.color, background, image });
    return { isDark, paintedRoot: parse(page.backgroundColor)[3] > 0 || page.backgroundImage !== "none" };
  }

  // Record an element's own colors while it is being classified. Marks reach the
  // page only at the end of a batch, so attributes cannot tell what is themed.
  function remember(element, style) {
    if (authored.has(element)) return;
    const parent = element.parentElement;
    const outer = parent && authored.get(parent);
    const inherited = outer && style.color === getComputedStyle(parent).color;
    authored.set(element, { color: inherited ? outer.color : style.color,
      background: style.backgroundColor, image: style.backgroundImage });
  }

  const site = element => authored.get(element);
  const seeThrough = element => parse(site(element)?.background ?? "transparent")[3] < 1;

  // The solid color the site showed behind an element.
  function backdrop(element) {
    const layers = [];
    for (let node = element; node; node = node.parentElement) {
      const color = parse(site(node)?.background ?? getComputedStyle(node).backgroundColor);
      if (color[3]) layers.push(color);
      if (color[3] === 1) break;
    }
    return layers.reduceRight((under, layer) => over(layer, under), [255, 255, 255, 1]);
  }

  // Whether a layer paints only light greys or white, like a fade into a light
  // page. Inverted, it fades into black with the same shape.
  function pale(style) {
    const paints = [style.backgroundColor];
    if (style.backgroundImage !== "none") {
      if (isPicture(style.backgroundImage)) return false;
      paints.push(...style.backgroundImage.match(/\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^)]*\)/g) ?? []);
    }
    const visible = paints.map(parse).filter(color => color[3] > .05);
    return visible.length > 0 && style.filter === "none" && visible.every(color =>
      Math.max(...color.slice(0, 3)) - Math.min(...color.slice(0, 3)) <= 24 && luminance(color) > .5);
  }

  // Fades are often drawn by a pseudo-element, which cannot be marked itself.
  // A light gloss on a picture is part of the picture and stays.
  function paleParts(element) {
    const parts = ["before", "after"].filter(part => {
      const style = getComputedStyle(element, "::" + part);
      return style.content === '""' && pale(style);
    });
    if (!parts.length) return null;
    const { width, height } = element.getBoundingClientRect();
    const mostlyPicture = isPicture(site(element)?.image) || boxesIn(element).slice(0, 12).some(picture => {
      const rect = picture.getBoundingClientRect();
      return rect.width * rect.height >= width * height * .5;
    });
    return mostlyPicture ? null : parts.join(" ");
  }

  // Shapes have a black fill unless the site says otherwise, even plain lines
  // with nothing inside them to fill.
  function hasArea(shape) {
    const { x, y, width, height } = shape.getBBox();
    // Uneven offsets keep the points off the lines themselves.
    for (let i = 0; i < 36; i++) {
      const point = new DOMPoint(x + width * (i % 6 + .37) / 6, y + height * (Math.floor(i / 6) + .41) / 6);
      if (shape.isPointInFill(point)) return true;
    }
    return false;
  }

  // Sample a drawing or code on a black panel, after the text around it has turned
  // white. Paint that follows the text is then white too, while a fixed color that
  // matches the text is not. Returns "icon" for a small, dark, colorless drawing
  // that can simply be inverted. `early` runs before the text has changed and
  // gives matching colors the benefit of the doubt.
  function sample(element, early = false) {
    const incoming = getComputedStyle(element.parentElement).color;
    const before = site(element.parentElement)?.color;
    const { width, height } = element.getBoundingClientRect();
    const small = element.namespaceURI === svg && Math.min(width, height) < 40;
    const grounds = new Map();
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_ELEMENT, node =>
      node.matches(unpainted) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT);
    let readable = true, plain = small;
    for (let node = element, n = 0; node && n < 120; node = walker.nextNode(), n++) {
      if (node.matches("canvas, iframe")) return "unreadable";
      const style = getComputedStyle(node);
      const under = grounds.get(node.parentElement) ?? shadow;
      const ground = node.namespaceURI === svg ? under : over(parse(style.backgroundColor), under);
      grounds.set(node, ground);
      const text = node.namespaceURI !== svg ? hasText(node) : node instanceof SVGTextContentElement;
      if (!text && !(node instanceof SVGGeometryElement)) continue;
      for (const value of node.namespaceURI === svg ? [style.fill, style.stroke] : [style.color]) {
        if (value === "none" || value.startsWith("url(")) continue;
        // A transition still reports the old color for a moment.
        const follows = value === incoming || (value === before && (early || /[1-9]/.test(style.transitionDuration)));
        const color = follows ? white : parse(value);
        if (!color[3]) continue;
        const visible = contrast(color, ground) >= (small ? 1.6 : text ? 4.5 : 3);
        if (!visible && !text && value === style.fill && style.stroke !== "none" && !hasArea(node)) continue;
        if (!visible) readable = false;
        const [r, g, b] = color;
        if (follows || Math.max(r, g, b) - Math.min(r, g, b) > 24 || !dark(color)) plain = false;
      }
    }
    return readable ? "readable" : plain ? "icon" : "unreadable";
  }

  function boxesIn(box) {
    let list = nearby.get(box);
    if (!list) {
      list = [...box.querySelectorAll(pictures)];
      for (const child of box.children) if (isPicture(site(child)?.image)) list.push(child);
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
    let shared = 0;
    const covers = picture => {
      if (picture === element || element.contains(picture)) return false;
      const rect = picture.getBoundingClientRect();
      const size = rect.width * rect.height;
      if (size < 576 || shared > size * 4) return false;
      const width = Math.min(own.right, rect.right) - Math.max(own.left, rect.left);
      const height = Math.min(own.bottom, rect.bottom) - Math.max(own.top, rect.top);
      if (width <= 0 || height <= 0) return false;
      if (width * height < (isControl ? size * .5 : Math.min(area, size) * .6)) return false;
      for (let up = picture.parentElement; up && up !== document.body; up = up.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(up);
        if (/auto|scroll/.test(overflowX + overflowY) && !up.contains(element)) return false;
      }
      return true;
    };
    let box = element.parentElement;
    for (let up = 0; box && box !== document.body && up < 6; box = box.parentElement, up++) {
      const outer = box.getBoundingClientRect();
      shared = outer.width * outer.height;
      if (isPicture(site(box)?.image) && covers(box)) return true;
      const list = boxesIn(box);
      // Past a gallery or a whole page of pictures there is nothing to learn.
      if (list.length > 24) return false;
      if (list.some(covers)) return true;
      if (floats(box)) return false;
    }
    return false;
  }

  // Long content over a page-sized picture is a page, not a picture overlay.
  const brief = element => element.getElementsByTagName("*").length <= 120 && element.textContent.length <= 400;

  // Stacked layers sit on top of their wrapper. Give the wrapper the backdrop so
  // that no layer covers another.
  function frame(element) {
    const { position } = getComputedStyle(element);
    if (position !== "absolute" && position !== "fixed") return element;
    const parent = element.parentElement;
    if (position === "fixed" || !parent || parent === document.body || parent.matches("main,[role=main]")) return null;
    return fits(element, parent) ? parent : null;
  }
  function fits(element, wrapper) {
    const inner = element.getBoundingClientRect(), outer = wrapper.getBoundingClientRect();
    return outer.width * outer.height <= inner.width * inner.height * 1.6;
  }

  // Ancestors whose background is painted above a picture with a negative z-index.
  function above(picture) {
    const list = [];
    if (!(parseInt(getComputedStyle(picture).zIndex) < 0)) return list;
    for (let up = picture.parentElement; up && up !== document.body; up = up.parentElement) {
      const style = getComputedStyle(up);
      const layered = [style.transform, style.filter, style.backdropFilter, style.perspective, style.clipPath, style.maskImage];
      if (style.zIndex !== "auto" || style.isolation === "isolate" || floats(up) || style.opacity !== "1" ||
          style.mixBlendMode !== "normal" || layered.some(value => value !== "none") ||
          /paint|layout|strict|content/.test(style.contain)) break;
      if (seeThrough(up)) list.push(up);
    }
    return list;
  }

  return {
    parse, over, css, contrast, dark, hasText, isPicture, readSite, remember, site, seeThrough, backdrop, sample,
    pale, paleParts, overPicture, brief, frame, fits, above, pictures, darkScheme,
    // Read an element again after the theme's own background has been lifted.
    reread(element, style) {
      Object.assign(site(element), { background: style.backgroundColor, image: style.backgroundImage });
    },
    forget() { authored = new WeakMap(); },
    endBatch() { nearby = new Map(); },
    changedAround(element) { nearby.delete(element); },
  };
};
