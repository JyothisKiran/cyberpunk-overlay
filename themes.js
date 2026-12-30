// Shared by the popup, worker and isolated world. Only registered renderers
// may be injected. Preview-only entries have no settings or executable files.
(() => {
  const key = "overlayConfig";
  const version = 1;
  const defaultTheme = "cyberpunk";
  const registry = {
    cyberpunk: {
      id: "cyberpunk",
      name: "Cyberpunk",
      description: "Neon contrast, CRT scanlines and ripples that bend page content.",
      preview: "cyberpunk",
      palette: { background: "#090a0f", primary: "#00f3ff", accent: "#ff2daa", highlight: "#fcee0a" },
      typography: "system-ui, sans-serif",
      model: globalThis.cyberpunkSettings,
      renderer: {
        styles: ["overlay.css"],
        scripts: ["settings.js", "display.js", "interaction.js"],
        entry: "overlay.js",
      },
    },
    sketchbook: {
      id: "sketchbook",
      name: "Sketchbook",
      description: "Graphite strokes, paper grain and hand-drawn borders.",
      preview: "sketchbook",
      palette: { background: "#F3EBDD", light: "#FAF6ED", aged: "#D8CEBD", faint: "#A29D95",
        primary: "#55514D", accent: "#242321" },
      typography: '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive',
      model: globalThis.sketchbookSettings,
      renderer: {
        styles: ["sketchbook.css"],
        scripts: ["sketchbook-settings.js", "sketchbook-graphics.js", "sketchbook-content.js", "sketchbook-input.js"],
        entry: "sketchbook.js",
      },
    },
    moonless: {
      id: "moonless",
      name: "Moonless",
      description: "Abyssal black, white brushwork and drifting spiritual smoke.",
      preview: "moonless",
      palette: { background: "#030303", shadow: "#121214", ash: "#343438", primary: "#F5F5F5",
        crimson: "#721B35", violet: "#35203F" },
      typography: "serif",
      model: globalThis.moonlessSettings,
      renderer: {
        styles: ["moonless.css"],
        scripts: ["moonless-settings.js", "moonless-graphics.js", "moonless-content.js", "moonless-fracture.js", "mugetsu.js", "moonless-slash.js", "moonless-input.js"],
        entry: "moonless.js",
      },
    },
  };

  function available(id) {
    return Object.hasOwn(registry, id) && Boolean(registry[id].renderer && registry[id].model);
  }

  function normalizeRecord(model, record) {
    const preferences = model.normalize(record?.preferences);
    const customPreferences =
      preferences.profile === "Custom"
        ? preferences
        : record?.customPreferences?.profile === "Custom"
          ? model.normalize(record.customPreferences)
          : null;
    return { preferences, customPreferences };
  }

  function normalize(value, legacy) {
    const source = value?.version === version ? value : null;
    const selectedTheme = available(source?.selectedTheme) ? source.selectedTheme : defaultTheme;
    // Keep unknown records so a temporary downgrade cannot erase another
    // theme's settings. Only a registered model can read or activate one.
    const saved = source?.themes;
    const themes = saved && typeof saved === "object" && !Array.isArray(saved) ? { ...saved } : {};
    for (const [id, theme] of Object.entries(registry)) {
      if (!available(id)) continue;
      const record = !source && id === defaultTheme ? legacy : themes[id];
      themes[id] = normalizeRecord(theme.model, record);
    }
    return { version, selectedTheme, themes };
  }

  globalThis.overlayThemes = { key, version, defaultTheme, registry, available, normalize, normalizeRecord };
})();
