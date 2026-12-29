(() => {
  const clamp = t => Math.max(0, Math.min(1, t));
  const ease = t => clamp(t) ** 2 * (3 - 2 * clamp(t));
  const black = "#000000";
  const white = "#ffffff";
  const colors = ["#5c0a14", "#2a0a3b", "#8a0303"];

  async function loadTitle() {
    const data = await chrome.runtime.sendMessage({ type: "mugetsu-title" });
    if (!data) return;
    const bytes = Uint8Array.fromBase64(data);
    return createImageBitmap(new Blob([bytes], { type: "image/png" }));
  }

  function artwork(ctx, graphics, x, y, settings) {
    const w = innerWidth, h = innerHeight;
    const random = graphics.random(924 + Math.round(x));
    const energy = settings.energy / 100;
    const force = settings.intensity / 100;
    const size = Math.min(w * .75, h * 1.04);
    const vignette = ctx.createRadialGradient(x, y, 0, x, y, Math.hypot(w, h) * .65);
    vignette.addColorStop(0, "#00000012");
    vignette.addColorStop(.5, "#00000042");
    vignette.addColorStop(1, "#000000da");
    const strands = Array.from({ length: 36 }, (_, i) => ({
      side: i % 2 ? -1 : 1, color: colors[i % 3], phase: random() * 6.28,
      row: random() * h, reach: 70 + random() * Math.min(w * .45, 460),
      curl: (random() - .5) * 215, weight: 5 + random() * 21,
    }));
    const drops = Array.from({ length: 128 }, (_, i) => ({
      side: i % 2 ? 1 : -1, row: random() * h, speed: 25 + random() ** 2 * 260,
      drift: (random() - .5) * 160, radius: .4 + random() ** 3 * 5,
    }));
    const edges = [-1, 1].map(() => Array.from({ length: 100 }, () => random() ** 3));
    const haze = colors.map(color => {
      const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      gradient.addColorStop(0, color);
      gradient.addColorStop(.45, color + "88");
      gradient.addColorStop(1, color + "00");
      return gradient;
    });

    function mist(px, py, spread, tone, alpha) {
      ctx.save();
      ctx.translate(px, py);
      ctx.scale(spread, spread * 1.45);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = tone;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }

    // A tapered ribbon with a soft outer wash and a thin, broken-looking rim.
    function ribbon(s, start, top, end, base, time, alpha, title) {
      const curve = s.curl * (.65 + .4 * Math.sin(time / 240 + s.phase));
      const mid = (start + end) / 2;
      const weight = s.weight * alpha;
      ctx.beginPath();
      ctx.moveTo(start, top);
      ctx.bezierCurveTo(mid + curve, top + curve, mid - curve, base - curve, end, base);
      ctx.bezierCurveTo(mid - curve + weight, base - curve, mid + curve + weight, top + curve, start, top);
      ctx.fillStyle = title ? s.color : black;
      ctx.globalAlpha = alpha * (title ? energy * .46 : .9);
      ctx.fill();
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = alpha * energy * .15;
      ctx.lineWidth = weight * 1.3;
      ctx.stroke();
      ctx.lineWidth = 1.3;
      ctx.globalAlpha = alpha * energy * .8;
      ctx.stroke();
    }

    function callout(time, opacity, bitmap) {
      ctx.save();
      ctx.translate(w / 2, h / 2);
      const span = size * (.94 + .06 * ease(time / 650));
      for (const side of [-1, 1]) {
        const px = side * span * .31;
        mist(px, -span * .12, span * .22, haze[0], opacity * energy);
        mist(px, span * .1, span * .2, haze[1], opacity * energy);
      }
      for (const s of strands) {
        const row = (s.row / h - .5) * span * .67;
        const edge = s.side * span * .35;
        ribbon(s, edge * .55, row, edge + s.side * 55, row + s.curl, time, opacity, true);
      }
      ctx.globalAlpha = opacity;
      if (bitmap) {
        const height = span * bitmap.height / bitmap.width;
        ctx.globalCompositeOperation = "screen";
        ctx.drawImage(bitmap, -span / 2, -height / 2, span, height);
      } else {
        ctx.fillStyle = white;
        ctx.textAlign = "center";
        ctx.font = "bold " + span * .4 + 'px "Yu Mincho", "Noto Serif CJK JP", serif';
        ctx.fillText("無月", 0, span * .08);
        ctx.font = "italic bold " + span * .11 + "px serif";
        ctx.fillText("MUGETSU", 0, span * .24);
      }
      ctx.restore();
    }

    function rift(time, half, dark, alpha, blade) {
      for (const side of [-1, 1]) {
        const noise = edges[side > 0 ? 1 : 0];
        const extent = side < 0 ? x : w - x;
        const reach = half + (extent + 4) * dark;
        ctx.beginPath();
        for (let i = 0; i < noise.length; i++) {
          const ripple = Math.sin(i * .52 + time / 154);
          const tooth = (noise[i] * (4 + half * .55) + ripple * 1.8) * (1 - dark);
          ctx.lineTo(side * (reach + Math.max(-half * .5, tooth)), h * i / (noise.length - 1));
        }
        ctx.strokeStyle = side < 0 ? colors[2] : colors[1];
        ctx.lineWidth = 2 + half * .14;
        ctx.globalAlpha = alpha * energy * .9;
        ctx.stroke();
        ctx.lineTo(0, h);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = black;
        ctx.fill();
      }
      if (blade > 0) {
        ctx.globalAlpha = blade;
        ctx.fillStyle = white;
        ctx.fillRect(-1, 0, 2, h);
      }
    }

    return (stage, time, progress, fade, bitmap) => {
      ctx.save();
      ctx.clearRect(0, 0, w, h);
      if (stage === "BLACKOUT" || stage === "CALLOUT") {
        ctx.fillStyle = black;
        ctx.fillRect(0, 0, w, h);
        if (stage === "CALLOUT") callout(time, ease(time / 135), bitmap);
        ctx.restore();
        return;
      }

      const charging = stage === "CHARGING";
      const collapse = stage === "COLLAPSE";
      const slash = stage === "SLASH";
      const open = stage === "FRACTURE" ? 1 - (1 - progress) ** 3 :
        stage === "RECOVERY" ? fade : 0;
      const alpha = charging ? progress * fade : fade;
      const age = slash ? time : stage === "FRACTURE" ? time + 150 :
        stage === "RECOVERY" ? time + 510 : 0;
      const travel = 1 - Math.exp(-age / 275);
      const half = charging ? 1 + progress * 3 : (7 + (settings.width * .5 - 7) * open) * fade;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, w, h);
      if (collapse) callout(settings.callout, 1 - ease(progress * 4), bitmap);
      ctx.translate(x, 0);
      const shake = slash && settings.shake ? Math.sin(time / 13) * 4 * (1 - progress) : 0;
      ctx.save();
      ctx.translate(0, shake);
      for (let i = 0; i < strands.length; i += 3) {
        const s = strands[i];
        const spread = 42 + travel * 70;
        const px = s.side * (half + travel * s.reach * .4);
        mist(px, s.row, spread, haze[i % 2], alpha * energy * .45);
      }
      for (const s of strands) {
        const reach = charging ? s.reach * (1 - .84 * ease(progress)) : s.reach * (.14 + travel * .56);
        const row = charging ? y + (s.row - y) * (1 - .7 * progress) : s.row;
        const base = charging ? y + (s.row - y) * .16 : s.row + s.curl * .35;
        ribbon(s, s.side * (half + reach), row, s.side * (half + travel * 42), base,
          time, alpha * (collapse ? progress : 1), false);
      }
      for (const drop of drops) {
        const distance = charging ? drop.speed * (1 - progress) : drop.speed * travel;
        const px = drop.side * (half + distance * force);
        const py = drop.row + drop.drift * travel;
        const radius = drop.radius * alpha * force;
        ctx.globalAlpha = alpha * (collapse ? progress : 1);
        ctx.fillStyle = black;
        ctx.beginPath();
        ctx.moveTo(px, py - radius);
        ctx.lineTo(px + drop.side * radius * (charging ? 2 : 6), py + radius * .3);
        ctx.lineTo(px, py + radius);
        ctx.fill();
      }
      ctx.restore();
      const blade = slash ? 1 - ease((time - 50) / 100) : charging ? progress ** 3 * .38 : 0;
      rift(time, half, collapse ? 1 - ease(progress) : 0, alpha, blade);
      ctx.restore();
    };
  }

  globalThis.createMugetsu = function (session, graphics, fracture, quiet, settings) {
    const phases = [
      ["BLACKOUT", 100], ["CALLOUT", settings.callout], ["COLLAPSE", 25000 / settings.collapse],
      ["SLASH", 150], ["FRACTURE", 360], ["RECOVERY", 84000 / settings.recovery],
    ];
    let stage = "IDLE", frame = 0, triggered = 0, distance = 0;
    let canvas, field, draw, axis, bitmap, listeners, chargeProgress;
    let phase, start, preview, saturation;

    function stop() {
      if (stage === "IDLE") return;
      cancelAnimationFrame(frame);
      listeners.abort();
      bitmap?.close();
      field.dispose();
      canvas.remove();
      canvas = field = draw = axis = bitmap = listeners = preview = undefined;
      stage = "IDLE";
      frame = distance = 0;
      quiet(false, true);
    }

    function paint(time, progress, fade = 1) {
      const open = stage === "FRACTURE" ? 1 - (1 - progress) ** 3 : stage === "RECOVERY" ? fade : 0;
      const offset = Math.round(settings.displacement * open);
      const gray = stage === "CHARGING" ? progress * fade : fade;
      if (offset !== distance || gray !== saturation) {
        field.update(offset, gray);
        distance = offset;
        saturation = gray;
      }
      draw(stage, time, progress, fade, bitmap);
    }

    function begin(origin) {
      stage = "CHARGING";
      axis = origin.x;
      start = origin.start;
      listeners = new AbortController();
      const { signal } = listeners;
      quiet(true, true);
      field = fracture.begin(axis, settings.displacement, true);
      saturation = -1;
      canvas = graphics.layer("slash");
      canvas.setAttribute("data-ml-mugetsu", "");
      draw = artwork(canvas.getContext("2d"), graphics, axis, origin.y, settings);
      loadTitle().then(image => {
        if (signal.aborted) image?.close();
        else bitmap = image;
      }).catch(() => {});
      const options = { signal, capture: true, passive: true };
      const interrupt = () => {
        if (stage === "BLACKOUT" || stage === "CALLOUT" || stage === "COLLAPSE") stop();
      };
      for (const type of ["pointerdown", "keydown", "wheel", "contextmenu"]) {
        document.addEventListener(type, interrupt, options);
      }
      document.addEventListener("selectionchange", () => {
        if (!document.getSelection()?.isCollapsed) stop();
      }, options);
    }

    function tick(now) {
      if (!session.canMove()) return stop();
      let time = Math.max(0, now - start);
      if (stage === "CHARGING") {
        chargeProgress = clamp(time / settings.duration);
        if (chargeProgress === 1) {
          activate();
          return;
        }
        paint(time, chargeProgress);
      } else {
        let duration = phases[phase][1];
        if (time >= duration) {
          if (++phase === phases.length) return stop();
          [stage, duration] = phases[phase];
          start = now;
          time = 0;
        }
        const progress = time / duration;
        paint(time, progress, stage === "RECOVERY" ? 1 - ease(progress) : 1);
      }
      frame = requestAnimationFrame(tick);
    }

    function activate() {
      if (stage !== "CHARGING") return;
      triggered++;
      phase = 0;
      stage = "BLACKOUT";
      start = performance.now();
      paint(0, 0);
      frame = requestAnimationFrame(tick);
    }

    return {
      active: () => stage !== "IDLE",
      eligible(event, sensitive) {
        if (stage !== "IDLE" || event.pointerType !== "mouse") return false;
        const excluded = sensitive + ",[tabindex]:not([tabindex='-1']),[role=checkbox],[role=switch]," +
          "[role=tab],[role=radio],[role=option],[role=combobox],[role=spinbutton],[draggable=true]";
        return !event.composedPath().some(el => el.matches?.(excluded) || el.isContentEditable);
      },
      charge(progress, origin) {
        if (stage === "IDLE") begin(origin);
        chargeProgress = progress;
        paint(progress * settings.duration, progress);
      },
      activate,
      cancel() {
        if (stage !== "CHARGING") return;
        const released = performance.now();
        function fade(now) {
          const opacity = 1 - ease((now - released) / 140);
          if (!opacity || !session.canMove()) return stop();
          paint(now - start, chargeProgress, opacity);
          frame = requestAnimationFrame(fade);
        }
        frame = requestAnimationFrame(fade);
      },
      stop,
      preview() {
        if (stage !== "IDLE" || !session.canMove() || document.getSelection()?.isCollapsed === false) return false;
        begin({ x: innerWidth / 2, y: innerHeight / 2, start: performance.now() });
        preview = true;
        frame = requestAnimationFrame(tick);
        return true;
      },
      debug: () => ({ stage, axis, triggered, distance, coverage: field?.coverage ?? [],
        title: Boolean(bitmap), preview: Boolean(preview), scheduled: Boolean(frame) }),
    };
  };
})();
