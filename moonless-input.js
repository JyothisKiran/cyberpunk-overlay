globalThis.createMoonlessInput = function (session, graphics) {
  const { canMove, listen } = session;
  const sensitive = "input, textarea, select, iframe, video, audio, [contenteditable]:not([contenteditable=false]), [role=textbox], [role=combobox], [role=slider], [role=spinbutton]";
  const samples = Array.from({ length: 72 }, () => ({}));
  const clicks = [];
  let first = 0, count = 0, frame = 0, seed = 0;
  let canvas, ctx, settings, effects, origin, demo;
  const at = i => samples[(first + i) % samples.length];
  const enabled = name => settings?.[name]?.enabled && settings[name].intensity > 0;
  const allowed = target => canMove() && !target?.closest?.(sensitive) &&
    document.getSelection()?.isCollapsed !== false && !document.activeElement?.closest(sensitive);

  function stop() {
    cancelAnimationFrame(frame);
    first = count = frame = clicks.length = 0;
    demo = origin = undefined;
    canvas?.remove();
    canvas = ctx = undefined;
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(render);
  }

  function sample(x, y, time) {
    const last = count && at(count - 1);
    const dt = last ? time - last.time : 0;
    const distance = last ? Math.hypot(x - last.x, y - last.y) : 0;
    if (last && distance < .4) return;
    if (dt < 0 || dt > 100) count = 0;
    if (count === samples.length) {
      first = (first + 1) % samples.length;
      count--;
    }
    const point = at(count++);
    point.x = x;
    point.y = y;
    point.time = time;
    const speed = Math.min(2.6, distance / Math.max(1, dt));
    point.speed = count > 1 ? last.speed + (speed - last.speed) * (1 - Math.exp(-dt / 21)) : 0;
  }

  function drawTrail(now) {
    const pressure = settings.trail.intensity / 100;
    let x = at(0).x, y = at(0).y;
    for (let i = 1; i < count; i++) {
      const p = at(i), next = i + 1 < count ? at(i + 1) : null;
      const endX = next ? (p.x + next.x) / 2 : p.x;
      const endY = next ? (p.y + next.y) / 2 : p.y;
      const age = Math.max(0, (now - p.time) / 380);
      const opacity = (1 - age) ** 1.7 * pressure;
      const width = 3 + p.speed * 3.3 + age * 5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(p.x, p.y, endX, endY);
      ctx.strokeStyle = effects.violet > 0 ? "#a580bc" : "#F5F5F5";
      ctx.globalAlpha = opacity * (.16 + effects.violet * effects.energy * .45);
      ctx.lineWidth = width + 5;
      ctx.stroke();
      ctx.strokeStyle = "#F5F5F5";
      ctx.globalAlpha = opacity * .88;
      ctx.lineWidth = width + 1.65;
      ctx.stroke();
      ctx.strokeStyle = "#030303";
      ctx.globalAlpha = opacity;
      ctx.lineWidth = width;
      ctx.stroke();
      x = endX;
      y = endY;
    }
  }

  function scatter(x, y) {
    if (clicks.length === 12) clicks.shift();
    const rand = graphics.random(++seed);
    const fragments = Array.from({length: 16}, () => {
      const angle = rand() * Math.PI * 2;
      const reach = 12 + 41 * rand();
      const path = new Path2D();
      path.moveTo(-2, 0);
      path.bezierCurveTo(1, -3 * rand(), 6, -4 * rand(), 9 + rand() * 13, -1);
      path.quadraticCurveTo(6, 4 * rand(), -2, 0);
      return { angle, reach, path, size: .35 + rand() * .9 };
    });
    clicks.push({ x, y, time: performance.now(), fragments });
    schedule();
  }

  function drawClick(mark, now) {
    const t = Math.max(0, (now - mark.time) / 460);
    const alpha = (1 - t) ** 1.4 * settings.dispersion.intensity / 100;
    const travel = 1 - (1 - t) ** 3;
    ctx.save();
    ctx.translate(mark.x, mark.y);
    ctx.fillStyle = effects.crimson ? "#721B35" : effects.violet ? "#35203F" : "#F5F5F5";
    ctx.globalAlpha = alpha * (effects.crimson || effects.violet
      ? effects.energy * (effects.crimson || effects.violet) : .25);
    ctx.beginPath();
    ctx.arc(0, 0, 5 + t * 6, 0, Math.PI * 2);
    ctx.fill();
    for (const part of mark.fragments) {
      ctx.save();
      ctx.rotate(part.angle);
      ctx.translate(3 + part.reach * travel, 2 * Math.sin(t * 4));
      ctx.scale(part.size * (1 - t * .45), part.size);
      ctx.globalAlpha = alpha * .8;
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = "#F5F5F5";
      ctx.stroke(part.path);
      if (effects.energy && effects.violet) {
        ctx.globalAlpha = alpha * effects.energy * effects.violet;
        ctx.strokeStyle = "#a580bc";
        ctx.lineWidth = 2.8;
        ctx.stroke(part.path);
      }
      ctx.globalAlpha = alpha * .8;
      ctx.fillStyle = "#030303";
      ctx.fill(part.path);
      ctx.restore();
    }
    ctx.restore();
  }

  function render(now) {
    frame = 0;
    if (!canMove()) return stop();
    if (demo) {
      const t = Math.max(0, (now - demo) / 630);
      sample(innerWidth / 2 + (t - .5) * 220, innerHeight / 2 + Math.sin(t * 8) * 34, now);
      if (t >= 1) demo = undefined;
    }
    while (count && now - at(0).time >= 380) {
      first = (first + 1) % samples.length;
      count--;
    }
    while (clicks.length && now - clicks[0].time >= 460) clicks.shift();
    if (count < 2 && !clicks.length && !demo) {
      canvas?.remove();
      return;
    }
    if (!canvas) {
      canvas = graphics.layer("ink");
      ctx = canvas.getContext("2d");
    }
    if (!canvas.isConnected) document.documentElement.append(canvas);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    if (count > 1) drawTrail(now);
    for (const mark of clicks) drawClick(mark, now);
    ctx.globalAlpha = 1;
    schedule();
  }

  listen(document, "pointermove", event => {
    if (event.pointerType !== "mouse" || event.buttons) {
      if (origin && Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 5) origin = undefined;
      count = 0;
      return;
    }
    if (!enabled("trail") || !allowed(event.target)) return;
    demo = undefined;
    const coalesced = event.getCoalescedEvents?.();
    if (coalesced?.length) for (const p of coalesced) sample(p.clientX, p.clientY, p.timeStamp);
    sample(event.clientX, event.clientY, event.timeStamp);
    if (count > 1) schedule();
  }, true);
  listen(document, "pointerdown", event => {
    origin = event.pointerType === "mouse" && event.button === 0 && enabled("dispersion") && allowed(event.target)
      ? { x: event.clientX, y: event.clientY } : undefined;
  }, true);
  listen(document, "click", event => {
    const start = origin;
    origin = undefined;
    if (!start || !event.isTrusted || event.button !== 0 || !event.detail || !allowed(event.target)) return;
    if (Math.hypot(start.x - event.clientX, start.y - event.clientY) <= 5) scatter(event.clientX, event.clientY);
  }, true);
  for (const event of ["scroll", "keydown", "pointercancel", "dragstart"]) listen(document, event, stop, true);
  listen(window, "resize", stop);

  // An optional future renderer can subscribe to the shared hold lifecycle.
  // No listeners, charge animation or click suppression are installed today.
  const slash = globalThis.moonlessSettings.slash;
  if (slash.enabled && typeof globalThis.createMoonlessSlash === "function") {
    const controller = globalThis.createMoonlessSlash(session, graphics);
    session.longPress({ duration: slash.duration, tolerance: slash.tolerance,
      onCharge: controller.charge, onActivate: controller.activate, onCancel: controller.cancel });
  }
  return {
    configure(value, strengths) { stop(); settings = value; effects = strengths; },
    stop,
    preview(kind) {
      if (!canMove() || !enabled(kind)) return false;
      if (kind === "trail") { count = 0; demo = performance.now(); schedule(); }
      else if (kind === "dispersion") scatter(innerWidth / 2, innerHeight / 2);
      else return false;
      return true;
    },
    debug: () => ({ samples: count, marks: clicks.length, scheduled: !!frame,
      tip: count ? [at(count - 1).x, at(count - 1).y] : null,
      origins: clicks.map(mark => [mark.x, mark.y]) }),
  };
};
