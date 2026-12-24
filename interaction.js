(() => {
  const palette = [[0, 243, 255], [255, 45, 170], [252, 238, 10], [168, 85, 247]];
  const sensitive = "input, textarea, select, iframe, video, audio, [contenteditable]:not([contenteditable=false]), [role=textbox], [role=combobox], [role=slider], [role=spinbutton]";

  function colour(time, speed) {
    const position = time * speed / 90000;
    const index = Math.floor(position);
    const start = palette[index % palette.length];
    const end = palette[(index + 1) % palette.length];
    return start.map((channel, i) => Math.round(channel + (end[i] - channel) * (position - index)));
  }

  function drawTrail(ctx, points, now, trail) {
    ctx.lineCap = "round";
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const opacity = Math.max(0, 1 - (now - b.time) / trail.length) ** 1.6 * trail.intensity / 100;
      const thickness = (1.5 + b.velocity * 2.2) * (.5 + opacity * .5);
      const gradient = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
      gradient.addColorStop(0, "rgb(" + a.colour.join(",") + ")");
      gradient.addColorStop(1, "rgb(" + b.colour.join(",") + ")");
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = gradient;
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

  // The fringe follows the displacement front across gaps between eligible surfaces.
  function drawFringe(ctx, wave, radius, strength) {
    if (!wave.fringe) return;
    const { x, y, width } = wave;
    const start = Math.max(0, radius - width * .8);
    const gradient = ctx.createRadialGradient(x, y, start, x, y, radius + width * .6);
    gradient.addColorStop(0, "transparent");
    gradient.addColorStop(.35, "rgba(255,45,170,.12)");
    gradient.addColorStop(.56, "rgba(0,243,255,.22)");
    gradient.addColorStop(.65, "rgba(0,243,255,.07)");
    gradient.addColorStop(1, "transparent");
    ctx.globalAlpha = strength * wave.fringe;
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, innerWidth, innerHeight);
    ctx.globalAlpha = 1;
  }

  globalThis.createCyberpunkInteraction = function (spatial, canMove, canStart) {
    let preferences, canvas, ctx, wave, press;
    let frame = 0;
    let lastKey = -Infinity;
    let lastClick = -Infinity;
    const points = [];
    const listeners = new AbortController();

    function clearWave() {
      if (wave?.update) spatial.stop();
      wave = null;
    }

    function stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      clearWave();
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
      if (wave && now - wave.start >= wave.duration) clearWave();
      if (!wave && points.length < 2) {
        canvas?.remove();
        canvas = ctx = null;
        return;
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
        document.documentElement.appendChild(canvas);
      }
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      if (wave) {
        if (!wave.update) {
          wave.update = spatial.ripple(wave.x, wave.y, wave.amplitude, wave.width, wave.fringe * 3);
          if (!wave.update) clearWave();
        }
        if (wave) {
          const progress = Math.max(0, (now - wave.start) / wave.duration);
          const radius = progress * wave.distance;
          const strength = Math.min(1, progress * 12) * (1 - progress ** 2);
          wave.update(radius, strength);
          drawFringe(ctx, wave, radius, strength);
        }
      }
      if (points.length > 1) drawTrail(ctx, points, now, trail);
      schedule();
    }

    function allowed() {
      return canMove() && document.getSelection()?.isCollapsed !== false &&
        !document.activeElement?.closest(sensitive) && performance.now() - lastKey > 650;
    }

    function move(event) {
      if (event.pointerType !== "mouse" || event.buttons) {
        if (event.buttons && press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 5) press.drag = true;
        if (points.length) points.length = 0;
        if (event.buttons && wave) clearWave();
        return;
      }
      if (!preferences?.trail.enabled || !preferences.trail.intensity || !allowed()) return;
      const trail = preferences.trail;
      const now = performance.now();
      const last = points.at(-1);
      const distance = last ? Math.hypot(event.clientX - last.x, event.clientY - last.y) : 0;
      if (last && distance < .5) return;
      if (last && now - last.time > 100) points.length = 0;
      const velocity = Math.min(2.2, distance / Math.max(8, now - (last?.time ?? now)));
      points.push({ x: event.clientX, y: event.clientY, time: now, velocity, colour: colour(now, trail.speed) });
      if (points.length > 96) points.shift();
      if (points.length > 1) schedule();
    }

    function start(x, y) {
      const ripple = preferences?.ripple;
      if (!ripple?.enabled || !ripple.intensity || wave || !allowed() || !canStart()) return false;
      const width = ripple.width;
      wave = {
        x, y, width, start: performance.now(), duration: ripple.duration,
        amplitude: ripple.intensity * .18, fringe: ripple.fringe / 100,
        distance: Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + width * 2,
      };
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
        Math.hypot(previous.x - event.clientX, previous.y - event.clientY) > 5 ||
        performance.now() - lastClick < 160) return;
      if (start(event.clientX, event.clientY)) lastClick = performance.now();
    }

    const options = { capture: true, passive: true, signal: listeners.signal };
    document.addEventListener("pointermove", move, options);
    document.addEventListener("pointerdown", down, options);
    document.addEventListener("click", click, options);
    document.addEventListener("pointercancel", stop, options);
    document.addEventListener("dragstart", stop, options);
    document.addEventListener("keydown", () => { lastKey = performance.now(); stop(); }, options);

    return {
      configure(value) { stop(); preferences = value; },
      preview() { return start(innerWidth / 2, innerHeight / 2); },
      get active() { return Boolean(wave); },
      stop,
      disable() { listeners.abort(); stop(); },
    };
  };
})();
