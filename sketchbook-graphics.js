(() => {
  const graphite = "#393632";

  // The seed belongs to the element, not to a frame or its scroll position.
  function random(seed) {
    let state = seed >>> 0;
    return () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  function size(canvas, width, height) {
    const scale = Math.min(devicePixelRatio, 1.5, Math.sqrt(2400000 / (width * height)));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext("2d");
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    return ctx;
  }

  function layer(name) {
    const canvas = document.createElement("canvas");
    canvas.setAttribute("data-sb-layer", name);
    canvas.setAttribute("aria-hidden", "true");
    document.documentElement.append(canvas);
    return canvas;
  }

  function paperTile() {
    const side = 512;
    const tile = new OffscreenCanvas(side, side);
    const ctx = tile.getContext("2d");
    const rand = random(3489);
    const data = ctx.createImageData(side, side);
    // Interpolate a periodic, low-frequency tone field underneath the fine
    // tooth. The tile wraps without a hard edge, including at fractional zoom.
    const tone = Float32Array.from({ length: 256 }, () => rand() * 9);
    for (let y = 0; y < side; y++) {
      const row = y >> 5,
        fy = (y & 31) / 32;
      for (let x = 0; x < side; x++) {
        const col = x >> 5,
          fx = (x & 31) / 32;
        const a = row * 16,
          b = ((row + 1) & 15) * 16,
          next = (col + 1) & 15;
        const low = tone[a + col] * (1 - fx) + tone[a + next] * fx;
        const high = tone[b + col] * (1 - fx) + tone[b + next] * fx;
        const index = (y * side + x) * 4;
        const grain = (rand() + rand() - 1) * 23;
        data.data[index] = 117;
        data.data[index + 1] = 100;
        data.data[index + 2] = 78;
        data.data[index + 3] = 7 + grain + low * (1 - fy) + high * fy;
      }
    }
    ctx.putImageData(data, 0, 0);
    ctx.lineCap = "round";
    for (let i = 0; i < 2500; i++) {
      const x = rand() * side,
        y = rand() * side;
      const length = 1 + rand() * 7;
      ctx.strokeStyle = rand() < 0.35 ? "#fff9e7" : "#654d33";
      ctx.globalAlpha = 0.035 + rand() * 0.13;
      ctx.lineWidth = 0.25 + rand() * 0.55;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + length / 2, y + rand() * 3 - 1.5, x + length, y + rand() * 3 - 1.5);
      ctx.stroke();
    }
    return tile;
  }

  function paper(ctx, tile, width, height, intensity) {
    ctx.save();
    ctx.globalAlpha = intensity;
    ctx.fillStyle = ctx.createPattern(tile, "repeat");
    ctx.fillRect(0, 0, width, height);
    const edge = ctx.createRadialGradient(
      width / 2,
      height / 2,
      0,
      width / 2,
      height / 2,
      Math.hypot(width, height) / 2,
    );
    edge.addColorStop(0.5, "transparent");
    edge.addColorStop(1, "rgba(80,60,34,.10)");
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  function stroke(ctx, rand, x, y, endX, endY, roughness, opacity, width) {
    const length = Math.hypot(endX - x, endY - y);
    if (!length) return;
    const steps = Math.min(52, Math.max(2, Math.ceil(length / 13)));
    const nx = (y - endY) / length,
      ny = (endX - x) / length;
    ctx.strokeStyle = graphite;
    ctx.globalAlpha = opacity;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    let drift = 0;
    for (let i = 1; i <= steps; i++) {
      drift = drift * 0.65 + (rand() - 0.5) * roughness;
      const t = i / steps;
      ctx.lineTo(x + (endX - x) * t + nx * drift, y + (endY - y) * t + ny * drift);
    }
    ctx.stroke();
  }

  function border(ctx, rand, w, h, roughness, strength) {
    const jitter = 0.45 + roughness * 2.5;
    for (let pass = 0; pass < 2; pass++) {
      const offset = pass ? 1.1 + roughness * 1.8 : 0.8;
      const alpha = strength * (pass ? 0.31 : 0.78);
      const weight = pass ? 0.58 : 1.05;
      const extra = () => rand() * roughness * 5;
      stroke(ctx, rand, -extra(), offset, w + extra(), offset, jitter, alpha, weight);
      stroke(ctx, rand, w - offset, -extra(), w - offset, h + extra(), jitter, alpha, weight);
      stroke(ctx, rand, w + extra(), h - offset, -extra(), h - offset, jitter, alpha, weight);
      stroke(ctx, rand, offset, h + extra(), offset, -extra(), jitter, alpha, weight);
    }
  }

  function hatch(ctx, rand, x, y, w, h, intensity) {
    if (!intensity || w < 2 || h < 2) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    for (let i = -h; i < w + h; i += 3.4 + rand() * 2) {
      stroke(ctx, rand, x + i, y, x + i - h, y + h, 1.1, intensity * 0.4, 0.65);
      if (i < w * 0.7) stroke(ctx, rand, x + i, y, x + i + h, y + h, 1.3, intensity * 0.23, 0.6);
    }
    ctx.restore();
  }

  function smudge(ctx, rand, x, y, radius, opacity) {
    const shade = ctx.createRadialGradient(x, y, 0, x, y, radius);
    shade.addColorStop(0, "#514738");
    shade.addColorStop(1, "transparent");
    ctx.globalAlpha = opacity;
    ctx.fillStyle = shade;
    ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
    ctx.fillStyle = graphite;
    for (let i = 0; i < 32; i++) {
      ctx.globalAlpha = opacity * rand() * 2;
      ctx.fillRect(x + (rand() - 0.5) * radius * 2, y + (rand() - 0.5) * radius, rand() * 1.5, 0.8);
    }
  }

  function outline(ctx, item, effects) {
    const { x, y, width: w, height: h, seed, kind, inset } = item;
    const rand = random(seed);
    const { roughness, shading, headings, marks } = effects;
    ctx.save();
    ctx.translate(x, y);
    ctx.lineCap = "round";
    if (kind === "heading" || kind === "link" || kind === "divider") {
      const weight = kind === "heading" ? headings : roughness;
      if (weight) {
        const length = kind === "heading" ? Math.min(w * 0.75, 150) : w;
        const baseline = kind === "divider" ? h / 2 : kind === "link" ? h - 1 : h + 1;
        stroke(ctx, rand, 0, baseline, length, baseline + rand() * 1.5, weight * 2, 0.65 * weight, 1.2);
        stroke(
          ctx,
          rand,
          length * 0.1,
          baseline + 2,
          length * 0.84,
          baseline + 1,
          weight * 2,
          0.42 * weight,
          0.7,
        );
      }
    } else {
      if (roughness) border(ctx, rand, w, h, roughness, 0.36 + roughness * 0.58);
      if (kind === "panel" && shading) {
        const shadow = ctx.createLinearGradient(0, h - 9, 0, h);
        shadow.addColorStop(0, "transparent");
        shadow.addColorStop(1, "#493e2d");
        ctx.globalAlpha = 0.14 * shading;
        ctx.fillStyle = shadow;
        ctx.fillRect(1, h - 9, w - 2, 9);
      }
      if (kind === "panel" && shading && inset > 3) {
        const band = Math.min(12, inset - 2);
        hatch(ctx, rand, 2, h - band - 1, Math.min(96, w * 0.45), band, shading);
        hatch(ctx, rand, w - band - 1, 2, band, Math.min(72, h * 0.45), shading);
      }
      if (kind === "panel" && marks && rand() < marks) {
        const length = 10 + 24 * marks;
        stroke(ctx, rand, w - length, -2, w + 5, -2, 2, 0.28, 0.7);
        stroke(ctx, rand, w + 2, -6, w + 2, length, 1.2, 0.34, 0.75);
        smudge(ctx, rand, w - 1, 1, 7, 0.12 * marks);
      }
    }
    ctx.restore();
  }

  function margin(ctx, x, y, seed, density) {
    const rand = random(seed);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.13);
    smudge(ctx, rand, 23, 27, 21, 0.14 * density);
    ctx.globalAlpha = 0.35 * density;
    ctx.fillStyle = "#fffaf1";
    ctx.fillRect(3, 34, 24, 3);
    ctx.fillRect(1, 37, 17, 1.5);
    if (seed % 2 === 0) {
      // A second study, drawn with broken leaf contours and a graphite spine.
      stroke(ctx, rand, 4, 44, 36, 2, 1.5, density * 0.8, 0.9);
      for (let i = 0; i < 4; i++) {
        const x = 9 + i * 6,
          y = 37 - i * 8;
        const side = i % 2 ? 1 : -1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + side * 14, y - 2, x + side * 12, y - 15);
        ctx.quadraticCurveTo(x + side * 3, y - 13, x, y);
        ctx.strokeStyle = graphite;
        ctx.globalAlpha = density * 0.8;
        ctx.stroke();
        stroke(ctx, rand, x, y, x + side * 9, y - 11, 1, density * 0.6, 0.55);
      }
      ctx.restore();
      return;
    }
    // A tiny unfinished perspective study with faint construction lines.
    const edges = [
      [0, 15, 26, 12],
      [26, 12, 40, 0],
      [40, 0, 14, 3],
      [14, 3, 0, 15],
      [0, 15, 0, 40],
      [0, 40, 26, 38],
      [26, 38, 26, 12],
      [26, 38, 40, 25],
      [40, 25, 40, 0],
    ];
    for (const line of edges) stroke(ctx, rand, ...line, 1.2, 0.28 + 0.4 * density, 0.85);
    hatch(ctx, rand, 1, 17, 24, 20, density);
    stroke(ctx, rand, -6, 15, 49, 9, 1.2, 0.24 * density, 0.65);
    stroke(ctx, rand, 26, -3, 26, 46, 0.8, 0.22 * density, 0.6);
    ctx.restore();
  }

  globalThis.sketchbookGraphics = { random, size, layer, paperTile, paper, outline, margin, stroke, hatch };
})();
