// Test-only renderer. The Chromium test registers it in a disposable
// browser session. It never appears in the production registry or popup.
(() => {
  const { registry } = globalThis.overlayThemes;
  registry.fixture = { ...registry.cyberpunk, id: "fixture" };
  return globalThis.overlayRuntime.mount("fixture", (session, initial) => {
    const root = document.documentElement;
    const previous = root.getAttribute("data-fixture-profile");
    const update = (value) => root.setAttribute("data-fixture-profile", value.profile);
    return {
      start() {
        update(initial);
        session.listen(document, "pointermove", () => root.setAttribute("data-fixture-motion", ""));
        session.later(() => root.setAttribute("data-fixture-timer", ""), 500);
      },
      update,
      preview() {
        return session.canMove();
      },
      disable() {
        session.restoreAttribute(root, "data-fixture-profile", previous);
        root.removeAttribute("data-fixture-motion");
        root.removeAttribute("data-fixture-timer");
      },
    };
  });
})();
