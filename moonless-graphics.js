(() => {
  const white = "#F5F5F5";
  const voidInk = "#030303";
  const crimson = "#721B35";
  const violet = "#35203F";

  function random(seed) {
    let n = seed >>> 0;
    return () => {
      n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
      return n / 4294967296;
    };
  }

  function layer(kind, width = innerWidth, height = innerHeight) {
    const canvas = document.createElement("canvas");
    canvas.setAttribute("data-ml-layer", kind);
    canvas.setAttribute("aria-hidden", "true");
    document.documentElement.append(canvas);
    resize(canvas, width, height);
    return canvas;
  }

  function resize(canvas, width, height) {
    const ratio = Math.min(devicePixelRatio, 1.5, Math.sqrt(2100000 / (width * height)));
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    const ctx = canvas.getContext("2d");
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    ctx.lineCap = ctx.lineJoin = "round";
    return ctx;
  }

  // A brush stroke is a ragged central ribbon and a handful of broken
  // bristles. Its geometry is local to the surface, independent of scrolling.
  function brush(ctx, rand, x, y, endX, endY, weight, rough, alpha, color = white) {
    const length = Math.hypot(endX - x, endY - y);
    if (length < 3) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(endY - y, endX - x));
    const count = Math.min(40, Math.max(4, Math.ceil(length / 20)));
    const tip = Math.min(length / 4, 10);
    const ribbon = new Path2D();
    ribbon.moveTo(-tip * rand() * rough, 0);
    for (let i = 1; i < count; i++) {
      const t = i / count;
      ribbon.lineTo(t * length, (rand() - .5) * rough - weight * (.35 + rand() * .45));
    }
    ribbon.lineTo(length + tip * rand() * rough, 0);
    for (let i = count - 1; i > 0; i--) {
      ribbon.lineTo(i / count * length, (rand() - .5) * rough + weight * (.2 + rand() * .45));
    }
    ribbon.closePath();
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    ctx.fill(ribbon);
    ctx.strokeStyle = color;
    for (let i = 0; i < 4; i++) {
      const top = (i % 2 ? -1 : 1) * (weight + rand() * rough);
      const from = rand() * .42, to = Math.min(1, from + .18 + rand() * .64);
      ctx.beginPath();
      ctx.moveTo(from * length, top);
      ctx.quadraticCurveTo((from + to) * length / 2, top + (rand() - .5) * rough * 2, to * length, top * .5);
      ctx.globalAlpha = alpha * (.24 + rand() * .42);
      ctx.lineWidth = .45 + rand() * .6;
      ctx.stroke();
    }
    ctx.restore();
  }

  function splatter(ctx, rand, x, y, amount, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = white;
    for (let n = 0; n < 10; n++) {
      const angle = rand() * Math.PI * 2;
      const distance = rand() ** 2 * scale;
      const radius = .3 + rand() ** 3 * 2.8;
      ctx.globalAlpha = amount * (.25 + rand() * .65);
      ctx.beginPath();
      ctx.ellipse(Math.cos(angle) * distance, Math.sin(angle) * distance, radius, radius * .65, angle, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function energy(ctx, x, y, width, height, amount, color) {
    if (!amount) return;
    ctx.save();
    ctx.globalAlpha = amount;
    ctx.translate(x, y);
    ctx.scale(width, height);
    // Create the gradient in local coordinates after scaling.
    const local = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    local.addColorStop(0, color);
    local.addColorStop(1, "transparent");
    ctx.fillStyle = local;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  function edgeShading(ctx, w, h, effects) {
    const vignette = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
    vignette.addColorStop(.58, "transparent");
    vignette.addColorStop(1, "rgba(0,0,0,.34)");
    ctx.save();
    ctx.fillStyle = vignette;
    ctx.globalAlpha = effects.ink;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    energy(ctx, 0, h * .72, 100, 250, effects.violet * effects.energy * .75, violet);
    energy(ctx, w, h * .18, 98, 210, effects.crimson * effects.energy * .42, crimson);
  }

  function outline(ctx, item, effects) {
    const { x, y, width: w, height: h, seed, kind } = item;
    const rand = random(seed);
    const { brush: rough, ink, energy: aura, crimson: red, violet: purple } = effects;
    const weight = .8 + rough * 1.9;
    const jitter = .7 + rough * 3.1;
    const alpha = .24 + rough * .56;
    const heading = kind === "heading";
    const line = heading || kind === "divider" || kind === "link";
    ctx.save();
    ctx.translate(x, y);
    if (line) {
      const baseline = kind === "divider" ? h / 2 : h + 1;
      const length = heading ? Math.min(w * .82, 235) : w;
      if (rough) {
        brush(ctx, rand, 0, baseline, length, baseline + .5, heading ? weight * 1.55 : weight * .58, jitter, alpha);
        if (heading) brush(ctx, rand, 4, baseline + 3, length * .66, baseline + 2, .7, jitter, alpha * .65);
      }
      if (heading && ink) splatter(ctx, rand, length, baseline, ink * .7, 12);
      if (heading && aura) {
        energy(ctx, 35, baseline, 96, 9, aura * purple, violet);
        energy(ctx, length - 6, baseline, 24, 6, aura * red, crimson);
      }
    } else {
      const panel = kind === "panel";
      const strength = panel ? .68 : .88;
      if (rough) {
        brush(ctx, rand, 0, 1, w, 1, weight, jitter, alpha * strength);
        brush(ctx, rand, w - 1, 0, w - 1, h, weight * .7, jitter, alpha * .68);
        brush(ctx, rand, w, h - 1, 0, h - 1, weight, jitter, alpha * strength);
        brush(ctx, rand, 1, h, 1, 0, weight * .7, jitter, alpha * .7);
        if (panel) {
          brush(ctx, rand, 2, 3, Math.min(w * .6, 100), 3, .8, jitter, alpha * .65);
          brush(ctx, rand, w - 5, h, w - 5, h * .64, .6, jitter, alpha * .65, voidInk);
        }
      }
      if (panel && ink) {
        splatter(ctx, rand, w - 2, 1, ink * .75, 13);
        splatter(ctx, rand, 2, h - 1, ink * .48, 12);
      }
      if (aura) {
        energy(ctx, w - 1, 4, 11, 36, aura * purple, violet);
        energy(ctx, 2, h - 2, 30, 6, aura * red, crimson);
      }
    }
    ctx.restore();
  }

  function study(ctx, x, y, seed, opacity) {
    const rand = random(seed);
    ctx.save();
    ctx.translate(x, y);
    for (let i = 0; i < 9; i++) {
      ctx.strokeStyle = white;
      ctx.globalAlpha = opacity * (.26 + .15 * rand());
      ctx.lineWidth = .4 + rand() * 1.8;
      ctx.beginPath();
      ctx.arc(29, 29, 19 + rand() * 3, -1.35 + rand() * .75, 4.25 + rand() * .5);
      ctx.stroke();
    }
    brush(ctx, rand, 2, 53, 48, 36, 1.7, 2.4, opacity * .54);
    splatter(ctx, rand, 55, 11, opacity * .65, 12);
    ctx.restore();
  }

  function smoke(ctx, seed, effects, right) {
    const rand = random(seed);
    ctx.save();
    if (right) {
      ctx.translate(320, 178);
      ctx.rotate(Math.PI);
    }
    energy(ctx, 45, 140, 130, 90, effects.violet * effects.energy, violet);
    energy(ctx, 115, 164, 85, 18, effects.crimson * effects.energy, crimson);
    // Only these two small canvases animate. The soft wash is painted once.
    for (let i = 0; i < 22; i++) {
      const y = 85 + rand() * 90;
      const band = ctx.createLinearGradient(0, 0, 270, 0);
      band.addColorStop(0, "transparent");
      band.addColorStop(.23, i % 3 ? "#6b6b72" : "#38343f");
      band.addColorStop(.72, "#262629");
      band.addColorStop(1, "transparent");
      ctx.globalAlpha = .035 + rand() * .075;
      ctx.strokeStyle = band;
      ctx.lineWidth = 1 + rand() * 9;
      ctx.beginPath();
      ctx.moveTo(-8, y);
      ctx.bezierCurveTo(75, y - 130, 118, y + 28, 170, y - 35);
      ctx.quadraticCurveTo(209, y - 70, 306, y - 14);
      ctx.stroke();
    }
    for (let i = 0; i < 20; i++) {
      ctx.globalAlpha = rand() * .47;
      ctx.fillStyle = white;
      ctx.beginPath();
      ctx.arc(rand() * 220, 38 + rand() * 120, .3 + rand() * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function landscape(ctx) {
    const sky = ctx.createLinearGradient(0, 0, 0, 150);
    sky.addColorStop(0, "#365979");
    sky.addColorStop(.65, "#f49566");
    sky.addColorStop(1, "#241532");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 280, 150);
    ctx.fillStyle = "#ffeabb";
    ctx.beginPath();
    ctx.arc(202, 48, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#111627";
    ctx.beginPath();
    ctx.moveTo(0, 40);
    ctx.lineTo(96, 104);
    ctx.lineTo(155, 55);
    ctx.lineTo(280, 114);
    ctx.lineTo(280, 150);
    ctx.lineTo(0, 150);
    ctx.fill();
  }

  globalThis.moonlessGraphics = { layer, resize, random, outline, edgeShading, study, smoke, brush, splatter, landscape };
})();
