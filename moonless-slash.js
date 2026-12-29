(() => {
  const clamp = t => Math.min(1, Math.max(0, t));
  const ease = t => clamp(t) ** 2 * (3 - 2 * clamp(t));
  const light = "#f5f5f5";
  const ink = "#030303";

  // The same time function drives the live hold, preview and synthetic test scene.
  function pose(elapsed, settings) {
    const charge = clamp(elapsed / settings.duration);
    const age = elapsed - settings.duration;
    const release = clamp(age / 310);
    const recovery = clamp((age - 310) * settings.recovery / 100000);
    const open = (1 - (1 - release) ** 3) * (1 - ease(recovery));
    const stage = age < 0 ? "charge" : age < 100 ? "slash" : age < 310 ? "fracture" :
      recovery < 1 ? "recovery" : "idle";
    return { charge, age, open, recovery, stage, distance: settings.displacement * open };
  }

  function artwork(graphics, width, height, x, y, settings, accents) {
    const random = graphics.random(127 + Math.round(x * 3 + y));
    const tendrils = Array.from({ length: 22 }, (_, i) => ({
      side: i % 2 ? -1 : 1, reach: 65 + random() * Math.min(360, width * .36),
      rise: (random() - .5) * height * .95, curl: (random() - .5) * 180,
      thickness: 3 + random() * 22, phase: random() * 6.28,
    }));
    const shards = Array.from({ length: 72 }, (_, i) => ({
      side: i % 2 ? -1 : 1, y: random() * height, reach: 25 + random() * 160,
      rise: (random() - .5) * 120, size: .4 + random() ** 2 * 5, phase: random() * 6.28,
    }));
    const edges = [-1, 1].map(() => Array.from({length: 74}, () => random() ** 3));
    const energy = settings.energy / 100;
    const intensity = settings.intensity / 100;
    const accent = side => side < 0 ? "#721b35" : "#35203f";
    const strength = side => energy * (side < 0 ? accents.crimson : accents.violet);

    function tendril(ctx, strand, state, fade) {
      const { side, reach, rise, curl, thickness, phase } = strand;
      const { charge, age, recovery, open } = state;
      const flow = Math.sin(phase + charge * 5 + Math.max(age,0) / 180);
      const drawIn = 1 - .78 * ease(charge);
      const spread = open * (1 + recovery * 1.7);
      const start = side * (reach * drawIn + spread * 115);
      const end = side * (open * settings.width / 2 + recovery * reach * .5);
      const top = rise * (drawIn + spread * .6);
      const bend = curl * (.6 + flow * .35);
      const weight = thickness * (.35 + charge * .65) * (1 - recovery);
      ctx.beginPath();
      ctx.moveTo(start, top);
      ctx.bezierCurveTo(start * .74, top + bend, end + start * .32, -bend, end, 0);
      ctx.bezierCurveTo(end + start * .28, -bend + weight, start * .82, top + bend + weight, start, top);
      ctx.fillStyle = ink;
      ctx.strokeStyle = ink;
      ctx.lineWidth = weight * .8;
      ctx.globalAlpha = fade * .16;
      ctx.stroke();
      ctx.globalAlpha = fade * (.32 + charge * .65);
      ctx.fill();
      ctx.lineWidth = 1.2 + weight * .14;
      ctx.strokeStyle = accent(side);
      ctx.globalAlpha = fade * strength(side) * (.3 + charge * .65);
      ctx.stroke();
      ctx.lineWidth = .7;
      ctx.strokeStyle = light;
      ctx.globalAlpha = fade * energy * (.05 + charge * .31);
      ctx.stroke();
    }

    function cut(ctx, state, fade) {
      const { charge, age, open, recovery } = state;
      const beam = age < 0 ? charge ** 3 * .55 : (1 - ease(age / 185)) * intensity;
      const half = settings.width * open / 2;
      const reach = ease(charge);
      const top = -y * reach;
      const bottom = (height - y) * reach;
      for (const side of [-1, 1]) {
        const noise = edges[side > 0 ? 1 : 0];
        ctx.beginPath();
        ctx.moveTo(0, top);
        for (let i = 0; i < noise.length; i++) {
          const row = top + (bottom - top) * i / (noise.length - 1);
          const ripple = Math.sin(i * .56 + age / 140);
          const tooth = noise[i] * (3 + 14 * open) + ripple * (1 + open * 3);
          ctx.lineTo(side * (half + 1 + charge * 2 + tooth * charge), row);
        }
        ctx.lineTo(0, bottom);
        ctx.closePath();
        ctx.globalAlpha = fade * (age < 0 ? charge : 1);
        ctx.fillStyle = "#000";
        ctx.fill();
        ctx.strokeStyle = accent(side);
        ctx.lineWidth = 2 + open * 5;
        ctx.globalAlpha = fade * strength(side) * (.45 + beam * .55);
        ctx.stroke();
        if (beam) {
          ctx.strokeStyle = light;
          ctx.lineWidth = 1.2;
          ctx.globalAlpha = fade * energy * beam * .52;
          ctx.stroke();
        }
      }
      if (beam > 0) {
        ctx.globalAlpha = fade * beam;
        ctx.fillStyle = light;
        ctx.beginPath();
        ctx.moveTo(0, top);
        ctx.lineTo(1 + beam * 4, 0);
        ctx.lineTo(0, bottom);
        ctx.lineTo(-1 - beam * 4, 0);
        ctx.fill();
        ctx.fillRect(-1, top, 2, bottom - top);
      }
      if (age < 0) return;
      const travel = 1 - Math.exp(-age / 340);
      for (const shard of shards) {
        const px = shard.side * (half + shard.reach * travel);
        const py = shard.y - y + shard.rise * travel;
        const size = shard.size * (1 - recovery);
        ctx.globalAlpha = fade * (.2 + .7 * travel);
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + shard.side * size * 5, py + size * Math.sin(shard.phase));
        ctx.lineTo(px, py + size);
        ctx.fill();
        ctx.strokeStyle = light;
        ctx.lineWidth = .8;
        ctx.globalAlpha = fade * energy * .55;
        ctx.stroke();
      }
    }

    return (ctx, state, opacity = 1) => {
      const { charge, age, recovery } = state;
      if (!charge || recovery === 1) return;
      const fade = opacity * (1 - ease(recovery));
      ctx.save();
      ctx.fillStyle = ink;
      ctx.globalAlpha = fade * charge * (.18 + energy * .24);
      ctx.fillRect(0, 0, width, height);
      ctx.translate(x,y);
      for (const strand of tendrils) tendril(ctx, strand, state, fade * charge);
      cut(ctx, state, fade);
      const flare = age < 0 ? charge ** 3 : 1 - ease(age / 170);
      ctx.globalAlpha = fade * flare * intensity;
      ctx.fillStyle = light;
      ctx.beginPath();
      ctx.ellipse(0, 0, 2 + flare * 3, 5 + flare * 22, 0, 0, 2 * Math.PI);
      ctx.fill();
      ctx.restore();
    };
  }

  globalThis.moonlessSlashArt = { pose, artwork };

  globalThis.createMoonlessSlash = function (session, graphics, fracture, quiet, createMugetsu) {
    const sensitive = "a,button,input,select,textarea,label,summary,form,video,audio,iframe,canvas," +
      "[role=link],[role=button],[role=menuitem],[role=slider],[role=dialog],[role=grid]," +
      "[contenteditable]:not([contenteditable=false]),.CodeMirror,.cm-editor,.monaco-editor,[data-editor]";
    let settings, accents, active, canvas, ctx, field, mode, frame = 0;
    let stage = "idle", distance = 0, triggered = 0, consumed = false;

    function stop() {
      mode?.stop();
      cancelAnimationFrame(frame);
      frame = 0;
      field?.dispose();
      field = active = undefined;
      canvas?.remove();
      stage = "idle";
      distance = 0;
      quiet(false);
    }

    function start(origin) {
      if (!canvas) {
        canvas = graphics.layer("slash");
        ctx = canvas.getContext("2d");
      } else {
        document.documentElement.append(canvas);
        graphics.resize(canvas, innerWidth, innerHeight);
      }
      const { x, y, start } = origin;
      active = { x, y, start, draw: artwork(graphics, innerWidth, innerHeight, x, y, settings, accents) };
      quiet(true);
    }

    function paint(state, opacity) {
      stage = state.stage;
      ctx.clearRect(0,0,innerWidth,innerHeight);
      active.draw(ctx,state,opacity);
      const next = Math.round(state.distance);
      if (field && distance !== next) {
        distance = next;
        field.update(distance);
      }
    }

    function release() {
      triggered++;
      field = fracture.begin(active.x, settings.displacement);
      field.update(0);
      active.start = performance.now() - settings.duration;
    }

    function tick(now) {
      frame = 0;
      if (!session.canMove() || !active) return stop();
      const state = pose(now - active.start, settings);
      if (!field && state.age >= 0) release();
      if (state.stage === "idle") return stop();
      paint(state, 1);
      frame = requestAnimationFrame(tick);
    }

    function cancel() {
      if (!active || field) return;
      const start = performance.now();
      const state = pose(Math.min(settings.duration - 1, start - active.start), settings);
      stage = "cancel";
      function fade(now) {
        const opacity = 1 - ease((now - start) / 160);
        if (!opacity || !session.canMove()) return stop();
        paint(state,opacity);
        stage = "cancel";
        frame = requestAnimationFrame(fade);
      }
      frame = requestAnimationFrame(fade);
    }

    const cancelHold = session.longPress({
      duration: () => settings.duration,
      allowTargetFocus: true,
      eligible(event) {
        consumed = false;
        if (mode) return mode.eligible(event, sensitive);
        if (stage === "cancel") stop();
        return settings.enabled && !active && event.pointerType === "mouse" && !event.target.matches?.("[tabindex]:not([tabindex='-1'])") &&
          !event.composedPath().some(el => el.matches?.(sensitive) || el.isContentEditable);
      },
      onCharge(progress, origin) {
        if (mode) return mode.charge(progress, origin);
        if (progress < .04) return;
        if (!active) start(origin);
        paint(pose(progress * settings.duration, settings), 1);
      },
      onActivate() {
        consumed = true;
        if (mode) return mode.activate();
        release();
        frame = requestAnimationFrame(tick);
      },
      onCancel: () => mode ? mode.cancel() : cancel(),
    });
    function halt() {
      cancelHold();
      stop();
    }
    for (const type of ["scroll","dragstart","pointercancel"]) session.listen(document, type, halt, true);
    session.listen(document, "keydown", event => { if (event.key === "Escape") halt(); }, true);
    for (const type of ["resize","pagehide","blur"]) session.listen(window, type, halt);
    return {
      configure(value, strengths, cinematic) {
        halt();
        settings = cinematic.enabled ? cinematic : value;
        mode = cinematic.enabled ? createMugetsu(session, graphics, fracture, quiet, cinematic) : undefined;
        accents = strengths;
      },
      stop: halt,
      preview(kind) {
        if (kind === "mugetsu") {
          if (!mode || mode.active()) return false;
          cancelHold();
          return mode.preview();
        }
        if (mode) return false;
        if (!settings.enabled || !session.canMove() || active) return false;
        cancelHold();
        start({ x:innerWidth/2, y:innerHeight/2, start:performance.now() });
        frame = requestAnimationFrame(tick);
        return true;
      },
      consumed: () => consumed,
      cinematic: () => Boolean(mode?.active()),
      debug: () => mode ? mode.debug() : ({ stage, distance, triggered, axis:active?.x, coverage:field?.coverage ?? [] }),
    };
  };
})();
