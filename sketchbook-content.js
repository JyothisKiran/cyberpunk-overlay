// Code, charts and embeds keep their own rendering. This module decides whether
// that rendering still reads on paper, or needs the site's own colors back.
globalThis.sketchbookContent = (() => {
  const xhtml = "http://www.w3.org/1999/xhtml";
  const svg = "http://www.w3.org/2000/svg";
  const ink = [36, 35, 33, 1];
  const paper = [243, 235, 221, 1];
  const opaqueMedia = "canvas, iframe, object, embed";
  const unpainted = "defs, clipPath, mask, marker, pattern, symbol, script, style";
  const sampleLimit = 120;
  const cache = new Map();
  let pixel;

  // Computed colors can use any CSS color space, so let the browser convert them.
  function parse(value) {
    let color = cache.get(value);
    if (!color) {
      pixel ??= new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
      pixel.clearRect(0, 0, 1, 1);
      pixel.fillStyle = "transparent";
      pixel.fillStyle = value;
      pixel.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = pixel.getImageData(0, 0, 1, 1).data;
      color = [r, g, b, a / 255];
      if (cache.size > 400) cache.clear();
      cache.set(value, color);
    }
    return color;
  }

  function over(front, back) {
    const alpha = front[3];
    return [0, 1, 2].map((i) => front[i] * alpha + back[i] * (1 - alpha)).concat(1);
  }

  function luminance(color) {
    const [r, g, b] = color.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function contrast(front, back) {
    const a = luminance(over(front, back)),
      b = luminance(back);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }

  // White reads better than black on these backgrounds.
  const dark = (color) => luminance(color) < 0.18;
  const css = (color) => "rgb(" + color.slice(0, 3).map(Math.round).join(", ") + ")";

  function hasText(node) {
    for (let child = node.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === Node.TEXT_NODE && child.data.trim()) return true;
    }
    return false;
  }

  // Sample the content as it would appear on paper. Text that takes its color
  // from outside (`incoming`) is measured in `inherited`, which is normally ink.
  function readable(element, incoming, inherited = ink) {
    const paint = (value) => (value === incoming ? inherited : parse(value));
    const grounds = new Map();
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_ELEMENT, (node) =>
      node.matches(unpainted) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    );
    let shape;
    for (let node = element, n = 0; node && n < sampleLimit; node = walker.nextNode(), n++) {
      if (node.matches(opaqueMedia)) return false;
      const style = getComputedStyle(node);
      const under = grounds.get(node.parentElement) ?? paper;
      if (node.namespaceURI !== svg) {
        const ground = over(parse(style.backgroundColor), under);
        grounds.set(node, ground);
        const waiting = !node.firstElementChild && (node === element || node.matches("pre, code"));
        if ((hasText(node) || waiting) && contrast(paint(style.color), ground) < 4.5) return false;
        continue;
      }
      grounds.set(node, under);
      const text = node instanceof SVGTextContentElement;
      if (!text && !(node instanceof SVGGeometryElement)) continue;
      if (!shape) {
        // A faint toolbar icon is better than a dark tile. Charts need 3:1.
        const { width, height } = (node.ownerSVGElement ?? node).getBoundingClientRect();
        shape = Math.min(width, height) < 40 ? 1.6 : 3;
      }
      for (const value of [style.fill, style.stroke]) {
        if (value === "none" || value.startsWith("url(")) continue;
        const color = paint(value);
        if (color[3] && contrast(color, under) < (text && shape === 3 ? 4.5 : shape)) return false;
      }
    }
    return true;
  }

  return { xhtml, parse, over, dark, css, hasText, readable };
})();
