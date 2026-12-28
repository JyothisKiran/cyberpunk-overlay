(() => {
  const palette = [[0, 243, 255], [255, 45, 170], [252, 238, 10], [168, 85, 247]];
  const sensitive = "input, textarea, select, iframe, video, audio, [contenteditable]:not([contenteditable=false]), [role=textbox], [role=combobox], [role=slider], [role=spinbutton]";

  // Cache a full cycle so animation frames need neither colour arrays nor strings.
  const colours = Array.from({ length: 512 }, (_, i) => {
    const start = palette[Math.floor(i / 128)];
    const end = palette[(Math.floor(i / 128) + 1) % palette.length];
    return "rgb(" + start.map((v, j) => Math.round(v + (end[j] - v) * (i % 128) / 128)).join(",") + ")";
  });

  function drawTrail(ctx, points, now, trail) {
    ctx.lineCap = ctx.lineJoin = "round";
    const span = trail.length / 14;
    let i = 1;
    let x = points[0].x, y = points[0].y;
    while (i < points.length) {
      const first = points[i];
      const until = first.time + span;
      ctx.beginPath();
      ctx.moveTo(x, y);
      let point;
      do {
        point = points[i++];
        const next = points[i];
        // Midpoints join adjacent curves tangentially. The live tip always
        // reaches the last pointer sample, even at low input rates.
        x = next ? (point.x + next.x) / 2 : point.x;
        y = next ? (point.y + next.y) / 2 : point.y;
        ctx.quadraticCurveTo(point.x, point.y, x, y);
      } while (i < points.length && points[i].time < until);
      const opacity = Math.max(0, 1 - (now - point.time) / trail.length) ** 1.6 * trail.intensity / 100;
      const thickness = (1.5 + point.velocity * 2.2) * (.5 + opacity * .5);
      ctx.strokeStyle = colours[Math.floor(point.time * trail.speed * 128 / 90000) % colours.length];
      ctx.globalAlpha = opacity * .22;
      ctx.lineWidth = thickness * 3;
      ctx.stroke();
      ctx.lineWidth = thickness;
      ctx.globalAlpha = opacity * .94;
      ctx.stroke();
      ctx.globalAlpha = opacity * .32;
      ctx.lineWidth = 1;
      ctx.strokeStyle = "#ff2daa";
      ctx.translate(1.4, 0);
      ctx.stroke();
      ctx.strokeStyle = "#00f3ff";
      ctx.translate(-2.8, 0);
      ctx.stroke();
      ctx.translate(1.4, 0);
    }
    ctx.globalAlpha = 1;
  }

  // The annulus is decorative. A response is counted separately when its
  // vector reaches a cell in an active DOM displacement filter.
  function drawFringe(ctx, wave) {
    const { x, y, width, radius, strength, fringe } = wave;
    if (!fringe && wave.radius > width * 2) return false;
    const start = Math.max(0, radius - width * .8);
    const end = radius + width * .6;
    const gradient = ctx.createRadialGradient(x, y, start, x, y, end);
    gradient.addColorStop(0, "transparent");
    gradient.addColorStop(.35, fringe ? "rgba(255,45,170,.12)" : "rgba(232,237,245,.06)");
    gradient.addColorStop(.56, fringe ? "rgba(0,243,255,.22)" : "rgba(232,237,245,.24)");
    gradient.addColorStop(.65, fringe ? "rgba(0,243,255,.07)" : "rgba(232,237,245,.07)");
    gradient.addColorStop(1, "transparent");
    ctx.globalAlpha = strength * (fringe || .55);
    ctx.strokeStyle = gradient;
    ctx.lineWidth = end - start;
    ctx.beginPath();
    ctx.arc(x, y, (end + start) / 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    return true;
  }

  globalThis.createCyberpunkInteraction = function (spatial, canMove, canStart) {
    let preferences, canvas, ctx, field, press, stats;
    let sequence = 0, lastField = 0, dirty = false;
    let frame = 0, lastFrame = 0, slowFrames = 0;
    let lastKey = -Infinity, lastMove = -Infinity;
    const points = [], waves = [];
    const pool = Array.from({ length: 16 }, () => ({}));
    const buffers = Array.from({ length: 96 }, () => ({}));
    let cursor = 0;
    const listeners = new AbortController();

    function retire(expired) {
      const wave = waves.shift();
      if (stats) {
        if (expired) stats.expired++;
        else stats.cancelled++;
        if (!wave.displaced) stats.skipped++;
      }
      pool.push(wave);
    }

    function clearWaves() {
      if (field) spatial.stop();
      field = undefined;
      dirty = false;
      while (waves.length) retire(false);
      lastField = 0;
      if (stats) {
        stats.regions = stats.cells = 0;
        stats.targets = [];
      }
    }

    function stop() {
      cancelAnimationFrame(frame);
      frame = lastFrame = slowFrames = 0;
      clearWaves();
      press = null;
      points.length = 0;
      canvas?.remove();
      canvas = ctx = null;
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(render);
    }

    function render(now) {
      frame = 0;
      if (!canMove()) return stop();
      const trail = preferences.trail;
      while (points.length && now - points[0].time > trail.length) points.shift();
      while (waves.length && now - waves[0].start >= waves[0].duration) retire(true);
      if (!waves.length && field !== undefined) clearWaves();
      if (!waves.length && points.length < 2) {
        canvas?.remove();
        lastFrame = slowFrames = 0;
        return;
      }

      if (field && dirty) {
        dirty = false;
        if (stats) stats.invalidations++;
        if (!field.refresh()) {
          spatial.stop();
          field = undefined;
        }
      }
      if (waves.length && field === undefined) {
        const first = waves.at(-1);
        field = spatial.ripple(first.amplitude, first.width, first.fringe * 3, first);
        lastField = now;
      }
      if (!canvas) {
        canvas = document.createElement("canvas");
        canvas.setAttribute("data-cp-overlay", "interaction");
        canvas.setAttribute("aria-hidden", "true");
        const scale = Math.min(devicePixelRatio, 1.5, Math.sqrt(3000000 / (innerWidth * innerHeight)));
        canvas.width = Math.ceil(innerWidth * scale);
        canvas.height = Math.ceil(innerHeight * scale);
        ctx = canvas.getContext("2d");
        if (!ctx) return stop();
        ctx.scale(scale, scale);
      }
      if (!canvas.isConnected) document.documentElement.appendChild(canvas);
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      if (lastFrame) {
        const elapsed = now - lastFrame;
        slowFrames = Math.max(0, Math.min(12, slowFrames + (elapsed > 23 ? 3 : -1)));
        if (stats) stats.frameMs = elapsed;
      }
      lastFrame = now;

      if (points.length > 1) drawTrail(ctx, points, now, trail);
      if (waves.length) {
        for (const wave of waves) {
          const progress = Math.max(.014, (now - wave.start) / wave.duration);
          wave.radius = Math.max(wave.width * .45, progress * wave.distance);
          wave.strength = Math.min(1, progress * 12) * (1 - progress ** 2);
          if (drawFringe(ctx, wave) && !wave.decorated) {
            wave.decorated = true;
            if (stats) {
              stats.decorative++;
              stats.decorativeMs.push(performance.now() - wave.start);
              if (stats.decorativeMs.length > 128) stats.decorativeMs.shift();
            }
          }
        }
        // Under pressure reduce update frequency, never evict an older wave.
        // The cursor and newly arrived clicks still render on every frame.
        if (field && (slowFrames < 5 || now - lastField >= 30 || !waves.at(-1).sampled)) {
          for (const wave of waves) wave.contributing = false;
          field(waves, stats);
          lastField = now;
          let contributing = 0;
          for (const wave of waves) {
            wave.sampled = true;
            if (!wave.contributing) continue;
            contributing++;
            if (!wave.displaced) {
              wave.displaced = true;
              if (stats) {
                stats.responses++;
                stats.displacementMs.push(performance.now() - wave.start);
                if (stats.displacementMs.length > 128) stats.displacementMs.shift();
              }
            }
          }
          if (stats) stats.peak = Math.max(stats.peak, contributing);
        }
      }
      schedule();
    }

    function allowed() {
      return canMove() && document.getSelection()?.isCollapsed !== false &&
        !document.activeElement?.closest(sensitive) && performance.now() - lastKey > 650;
    }

    function sample(event) {
      const time = event.timeStamp;
      const last = points.at(-1);
      const delta = last ? time - last.time : 0;
      const distance = last ? Math.hypot(event.clientX - last.x, event.clientY - last.y) : 0;
      if (last && distance < .5) return;
      if (delta > 100 || delta < 0) points.length = 0;
      const velocity = Math.min(2.2, distance / Math.max(1, delta));
      const point = buffers[cursor];
      cursor = (cursor + 1) % buffers.length;
      if (points.length === buffers.length) points.shift();
      point.x = event.clientX;
      point.y = event.clientY;
      point.time = time;
      point.velocity = points.length ? last.velocity + (velocity - last.velocity) * (1 - Math.exp(-delta / 24)) : 0;
      points.push(point);
    }

    function move(event) {
      if (event.pointerType !== "mouse" || event.buttons) {
        if (event.buttons && press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 5) press.drag = true;
        points.length = 0;
        if (event.buttons && (!press || press.drag)) clearWaves();
        return;
      }
      if (!preferences || (!preferences.trail.enabled && !preferences.ripple.enabled) || !allowed()) return;
      lastMove = performance.now();
      if (!preferences.trail.enabled || !preferences.trail.intensity) return;
      const samples = event.getCoalescedEvents?.();
      if (samples?.length) for (const input of samples) sample(input);
      sample(event);
      if (points.length > 1) schedule();
    }

    function start(x, y) {
      const ripple = preferences?.ripple;
      if (!ripple?.enabled || !ripple.intensity || !allowed() || !canStart()) return false;
      const width = ripple.width;
      if (!pool.length) retire(false);
      if (field === null && performance.now() - lastField >= 350) field = undefined;
      const wave = pool.pop();
      Object.assign(wave, {
        id: ++sequence, x, y, width, start: performance.now(), duration: ripple.duration,
        amplitude: ripple.intensity * .18, fringe: ripple.fringe / 100,
        sampled: false, displaced: false, contributing: false, decorated: false, radius: 0,
        distance: Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + width * 2,
      });
      waves.push(wave);
      if (stats) stats.eligible++;
      schedule();
      return true;
    }
    function down(event) {
      press = preferences?.ripple.enabled && event.pointerType === "mouse" && event.button === 0 && !event.target.closest?.(sensitive)
        ? { x: event.clientX, y: event.clientY, drag: false } : null;
    }

    function click(event) {
      const previous = press;
      press = null;
      if (!previous || previous.drag || !event.isTrusted || event.button !== 0 || !event.detail ||
        event.pointerType !== "mouse" || event.target.closest?.(sensitive) ||
        Math.hypot(previous.x - event.clientX, previous.y - event.clientY) > 5) return;

      start(event.clientX, event.clientY);
    }

    const options = { capture: true, passive: true, signal: listeners.signal };
    document.addEventListener("pointermove", move, options);
    document.addEventListener("pointerdown", down, options);
    document.addEventListener("click", click, options);
    document.addEventListener("pointercancel", stop, options);
    document.addEventListener("dragstart", stop, options);
    document.addEventListener("keydown", () => { lastKey = performance.now(); stop(); }, options);

    return {
      debug(enabled) {
        if (enabled === false) stats = undefined;
        if (enabled === true) stats = {
          eligible: 0, decorative: 0, responses: 0, expired: 0, cancelled: 0, skipped: 0,
          peak: 0, frameMs: 0, regions: 0, cells: 0, targets: [], invalidations: 0, displacementMs: [], decorativeMs: [],
        };
        if (!stats) return null;
        return {
          ...stats, quality: slowFrames >= 5 ? "throttled" : "normal", samples: points.length,
          activeGenuine: waves.filter(w => w.contributing).length,
          activeDecorative: waves.filter(w => w.decorated).length,
          scheduled: !!frame, pool: { used: waves.length, free: pool.length },
          tip: points.length ? { x: points.at(-1).x, y: points.at(-1).y } : null,
          waves: waves.map(({ id, x, y, radius, contributing }) => ({ id, x, y, radius, contributing })),
        };
      },
      changed(target) {
        if (field && !dirty && field.touches(target)) dirty = true;
      },
      invalidate() {
        if (stats) stats.invalidations++;
        stop();
      },
      configure(value) { stop(); preferences = value; },
      preview() { return start(innerWidth / 2, innerHeight / 2); },
      get active() { return waves.length > 0; },
      get busy() { return waves.length > 0 || performance.now() - lastMove < 350; },
      stop,
      disable() { listeners.abort(); stop(); },
    };
  };
})();
