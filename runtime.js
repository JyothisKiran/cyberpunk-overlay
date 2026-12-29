// Isolated-world lifetime shared by all renderers. Each document owns one
// session. A renderer can opt into hold gestures without adding listeners to
// other themes.
(() => {
  const sensitive =
    "input, textarea, select, iframe, video, audio, [contenteditable]:not([contenteditable=false]), [role=textbox], [role=combobox], [role=slider], [role=spinbutton]";
  function restoreAttribute(element, name, value) {
    if (value === null) element.removeAttribute(name);
    else element.setAttribute(name, value);
  }

  function createSession() {
    const listeners = new AbortController();
    const signal = listeners.signal;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const forced = matchMedia("(forced-colors: active)");
    const timers = new Set();
    const animations = new Set();
    const holds = new Set();
    const canMove = () => !signal.aborted && !document.hidden && !reduced.matches && !forced.matches;

    function listen(target, type, callback, capture = false) {
      target.addEventListener(type, callback, { signal, capture, passive: true });
    }

    function later(callback, delay) {
      const timer = setTimeout(() => {
        timers.delete(timer);
        if (!signal.aborted) callback();
      }, delay);
      timers.add(timer);
    }

    function animate(element, frames, options) {
      const animation = element.animate(frames, options);
      animations.add(animation);
      animation.onfinish = animation.oncancel = () => animations.delete(animation);
      return animation;
    }

    function clearMotion() {
      for (const cancel of holds) cancel();
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      for (const animation of animations) animation.cancel();
      animations.clear();
    }

    function longPress({ duration = 550, tolerance = 6, eligible, allowTargetFocus = false, onCharge, onActivate, onCancel }) {
      let held;
      let frame = 0;
      const allowed = () =>
        canMove() &&
        document.getSelection()?.isCollapsed !== false &&
        !document.activeElement?.closest(sensitive);
      function cancel() {
        if (!held) return;
        cancelAnimationFrame(frame);
        held = undefined;
        frame = 0;
        onCancel?.();
      }
      function tick(now) {
        if (!held || !allowed()) return cancel();
        const progress = Math.min(1, Math.max(0, (now - held.start) / held.duration));
        onCharge?.(progress, held);
        if (!held) return;
        if (progress === 1) {
          const origin = held;
          held = undefined;
          frame = 0;
          onActivate(origin);
        } else frame = requestAnimationFrame(tick);
      }
      function press(event) {
        cancel();
        if (!event.isPrimary || event.button !== 0 || !allowed() || event.target.closest?.(sensitive)) return;
        if (eligible && !eligible(event)) return;
        held = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, start: performance.now(),
          target: event.target,
          duration: typeof duration === "function" ? duration() : duration };
        frame = requestAnimationFrame(tick);
      }
      function move(event) {
        if (
          held &&
          held.pointerId === event.pointerId &&
          Math.hypot(event.clientX - held.x, event.clientY - held.y) > tolerance
        )
          cancel();
      }
      holds.add(cancel);
      listen(document, "pointerdown", press, true);
      listen(document, "pointermove", move, true);
      for (const type of [
        "pointerup",
        "pointercancel",
        "dragstart",
        "contextmenu",
        "scroll",
        "keydown",
      ]) {
        listen(document, type, cancel, true);
      }
      listen(document, "focusin", event => {
        // A native press can focus a heading or its scrollable wrapper.
        if (allowTargetFocus && held && event.target.contains(held.target) && allowed()) return;
        cancel();
      }, true);
      listen(document, "selectionchange", () => {
        if (document.getSelection()?.isCollapsed === false) cancel();
      });
      listen(window, "blur", cancel);
      return cancel;
    }

    return {
      signal,
      listen,
      later,
      animate,
      clearMotion,
      canMove,
      longPress,
      restoreAttribute,
      get animationCount() {
        return animations.size;
      },
      onAvailability(callback) {
        const changed = () => {
          clearMotion();
          callback();
        };
        listen(document, "visibilitychange", changed);
        listen(reduced, "change", changed);
        listen(forced, "change", changed);
      },
      dispose() {
        listeners.abort();
        clearMotion();
        holds.clear();
      },
    };
  }

  function mount(id, factory) {
    if (globalThis.domOverlay) return globalThis.domOverlay.id === id;
    const { registry, key, available } = globalThis.overlayThemes;
    if (!available(id)) return false;
    const session = createSession();
    const model = registry[id].model;
    const initial = model.normalize(globalThis.domOverlayInitial);
    delete globalThis.domOverlayInitial;
    let current = initial;
    let renderer;
    function update(config) {
      if (session.signal.aborted) return;
      const next = model.normalize(config?.themes?.[id]?.preferences);
      if (JSON.stringify(next) === JSON.stringify(current)) return;
      current = next;
      renderer.update(next);
    }
    function changed(changes, area) {
      if (area === "local" && Object.hasOwn(changes, key)) update(changes[key].newValue);
    }
    function disable() {
      if (session.signal.aborted) return;
      chrome.storage.onChanged.removeListener(changed);
      try {
        renderer?.disable();
      } finally {
        session.dispose();
        delete globalThis.domOverlay;
      }
    }
    try {
      renderer = factory(session, initial);
      globalThis.domOverlay = { id, preview: renderer.preview, debug: renderer.debug, disable };
      chrome.storage.onChanged.addListener(changed);
      renderer.start();
      // A settings write may have landed between preparation and injection.
      chrome.storage.local
        .get(key)
        .then((storage) => {
          if (current === initial && storage[key]) update(storage[key]);
        })
        .catch(() => {});
      return true;
    } catch (error) {
      disable();
      throw error;
    }
  }

  globalThis.overlayRuntime = { mount };
})();
