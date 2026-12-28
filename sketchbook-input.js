globalThis.createSketchbookInput = function (session, graphics) {
  const { canMove, listen } = session;
  const sensitive =
    "input, select, textarea, iframe, video, audio, [contenteditable]:not([contenteditable=false]), [role=textbox], [role=combobox], [role=slider], [role=spinbutton]";
  const samples = Array.from({ length: 80 }, () => ({}));
  const marks = [];
  let first = 0,
    count = 0,
    frame = 0,
    serial = 0;
  let canvas, ctx, press, settings, demo;
  const at = (i) => samples[(first + i) % samples.length];
  const lifetime = 320;

  function stop() {
    cancelAnimationFrame(frame);
    frame = first = count = marks.length = 0;
    demo = press = undefined;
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
    if (last && distance < 0.35) return;
    if (dt < 0 || dt > 100) count = 0;
    const speed = Math.min(2.4, distance / Math.max(1, dt));
    if (count === samples.length) {
      first = (first + 1) % samples.length;
      count--;
    }
    const point = at(count++);
    point.x = x;
    point.y = y;
    point.time = time;
    point.speed = count > 1 ? last.speed + (speed - last.speed) * (1 - Math.exp(-dt / 18)) : 0;
    point.seed = ++serial;
  }

  function trail(now) {
    const pressure = settings.trail.intensity / 100;
    let a = at(0),
      x = a.x,
      y = a.y;
    ctx.lineCap = ctx.lineJoin = "round";
    for (let i = 1; i < count; i++) {
      const b = at(i),
        c = i + 1 < count ? at(i + 1) : null;
      const endX = c ? (b.x + c.x) / 2 : b.x,
        endY = c ? (b.y + c.y) / 2 : b.y;
      const fade = Math.max(0, 1 - (now - b.time) / lifetime) ** 1.6;
      const weight = 1.1 + Math.min(1.8, b.speed) * 1.25;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(b.x, b.y, endX, endY);
      ctx.strokeStyle = "#242321";
      ctx.lineWidth = weight * 1.8;
      ctx.globalAlpha = fade * pressure * 0.16;
      ctx.stroke();
      ctx.lineWidth = weight * 0.74;
      ctx.globalAlpha = fade * pressure * (0.55 + b.speed * 0.14);
      ctx.stroke();
      // A stable grain pattern along each stroke, with no frame-to-frame flicker.
      ctx.fillStyle = "#55514d";
      ctx.globalAlpha = fade * pressure * 0.36;
      const dots = Math.min(12, Math.ceil(Math.hypot(endX - x, endY - y) / 5));
      for (let j = 0; j < dots; j++) {
        const t = j / dots;
        const offset = Math.sin((b.seed * 17 + j) * 3.7) * weight;
        ctx.fillRect(x + (endX - x) * t + offset, y + (endY - y) * t - offset, 0.85, 0.8);
      }
      x = endX;
      y = endY;
    }
  }

  function clickMark(x, y) {
    if (marks.length === 10) marks.shift();
    const rand = graphics.random(++serial);
    const path = new Path2D();
    const radius = 12 + rand() * 5;
    for (let i = 0; i <= 52; i++) {
      const angle = i * 0.15,
        r = radius + rand() * 2 + Math.sin(angle * 3);
      const px = Math.cos(angle) * r,
        py = Math.sin(angle) * r * 0.84;
      if (i) path.lineTo(px, py);
      else path.moveTo(px, py);
    }
    const dust = Array.from({ length: 18 }, () => ({
      x: (rand() - 0.5) * 48,
      y: (rand() - 0.5) * 44,
      size: 0.45 + rand() * 1.3,
    }));
    marks.push({ x, y, time: performance.now(), path, dust });
    schedule();
  }

  function drawClick(mark, now) {
    const progress = Math.max(0, (now - mark.time) / 410);
    const alpha = ((1 - progress) ** 1.3 * settings.pencil.intensity) / 100;
    ctx.save();
    ctx.translate(mark.x, mark.y);
    ctx.strokeStyle = "#242321";
    ctx.lineWidth = 1.45;
    ctx.globalAlpha = alpha;
    ctx.stroke(mark.path);
    ctx.translate(0.6, -0.8);
    ctx.globalAlpha = alpha * 0.38;
    ctx.stroke(mark.path);
    ctx.fillStyle = "#55514d";
    ctx.globalAlpha = alpha * 0.72;
    for (const dot of mark.dust) {
      const spread = 0.6 + progress * 0.8;
      ctx.fillRect(dot.x * spread, dot.y * spread, dot.size, dot.size);
    }
    ctx.restore();
  }

  function render(now) {
    frame = 0;
    if (!canMove()) return stop();
    if (demo) {
      const t = Math.max(0, (now - demo) / 550);
      sample(innerWidth / 2 + (t - 0.5) * 180, innerHeight / 2 + Math.sin(t * 9) * 30, now);
      if (t >= 1) demo = undefined;
    }
    while (count && now - at(0).time > lifetime) {
      first = (first + 1) % samples.length;
      count--;
    }
    while (marks.length && now - marks[0].time >= 410) marks.shift();
    if (!demo && count < 2 && !marks.length) {
      canvas?.remove();
      return;
    }
    if (!canvas) {
      canvas = graphics.layer("pencil");
      ctx = graphics.size(canvas, innerWidth, innerHeight);
    }
    if (!canvas.isConnected) document.documentElement.append(canvas);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    if (count > 1) trail(now);
    for (const mark of marks) drawClick(mark, now);
    ctx.globalAlpha = 1;
    schedule();
  }

  const allowed = (event) =>
    canMove() &&
    !event.target.closest?.(sensitive) &&
    !document.activeElement?.closest(sensitive) &&
    document.getSelection()?.isCollapsed !== false;
  const enabled = (kind) => settings?.[kind]?.enabled && settings[kind].intensity > 0;
  listen(
    document,
    "pointermove",
    (event) => {
      if (event.pointerType !== "mouse" || event.buttons) {
        if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 5) press.drag = true;
        count = 0;
        return;
      }
      if (!enabled("trail") || !allowed(event)) return;
      demo = undefined;
      const inputs = event.getCoalescedEvents?.();
      if (inputs?.length) for (const input of inputs) sample(input.clientX, input.clientY, input.timeStamp);
      sample(event.clientX, event.clientY, event.timeStamp);
      if (count > 1) schedule();
    },
    true,
  );
  listen(
    document,
    "pointerdown",
    (event) => {
      press =
        enabled("pencil") && event.pointerType === "mouse" && event.button === 0 && allowed(event)
          ? { x: event.clientX, y: event.clientY }
          : undefined;
    },
    true,
  );
  listen(
    document,
    "click",
    (event) => {
      const origin = press;
      press = undefined;
      if (
        !origin ||
        origin.drag ||
        !event.isTrusted ||
        !event.detail ||
        event.button !== 0 ||
        !allowed(event)
      )
        return;
      if (Math.hypot(event.clientX - origin.x, event.clientY - origin.y) <= 5)
        clickMark(event.clientX, event.clientY);
    },
    true,
  );
  for (const type of ["pointercancel", "scroll", "dragstart", "keydown"]) listen(document, type, stop, true);
  listen(window, "resize", stop);

  return {
    configure(value) {
      stop();
      settings = value;
    },
    stop,
    preview(kind) {
      if (!canMove() || !enabled(kind)) return false;
      if (kind === "pencil") clickMark(innerWidth / 2, innerHeight / 2);
      else if (kind === "trail") {
        count = 0;
        demo = performance.now();
        schedule();
      } else return false;
      return true;
    },
    debug: () => ({ samples: count, marks: marks.length, scheduled: !!frame }),
  };
};
