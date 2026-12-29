(() => {
  const defaultProfile = "Abyss";
  const effects = {
    ink: "Ink texture",
    brush: "Border roughness",
    energy: "Spiritual energy",
    crimson: "Crimson accents",
    violet: "Violet accents",
    smoke: "Ambient smoke",
  };
  const slashControls = {
    energy: ["Spiritual energy", 0, 100, "%"],
    intensity: ["Slash intensity", 10, 100, "%"],
    displacement: ["Fracture displacement", 12, 30, " px"],
    width: ["Void width", 25, 70, " px"],
    recovery: ["Recovery speed", 65, 160, "%"],
  };
  const interactions = {
    trail: { label: "Ink trail", controls: { intensity: ["Flow", 0, 100, "%"] } },
    dispersion: { label: "Ink click", controls: { intensity: ["Spread", 0, 100, "%"] } },
    slash: { label: "Long-click slash", controls: {
      duration: ["Hold duration", 500, 1500, " ms"],
      ...slashControls,
    } },
    mugetsu: { label: "Mugetsu Cinematic Mode", controls: {
      duration: ["Charge duration", 500, 1500, " ms"],
      callout: ["Calligraphy duration", 500, 2000, " ms"],
      collapse: ["Darkness collapse speed", 50, 150, "%"],
      ...slashControls,
    } },
  };
  const choices = {
    imageMode: ["Image treatment", { original: "Original", grayscale: "Grayscale", contrast: "High-contrast monochrome" }],
  };
  const profiles = {
    Silent: { ink: 12, brush: 18, energy: 0, crimson: 0, violet: 0, smoke: 0, trail: 0, dispersion: 0 },
    Abyss: { ink: 55, brush: 58, energy: 48, crimson: 34, violet: 42, smoke: 42, trail: 64, dispersion: 65 },
    Awakened: { ink: 90, brush: 92, energy: 90, crimson: 68, violet: 80, smoke: 85, trail: 95, dispersion: 95 },
  };
  const previews = [
    ["ink", "ink", "Ink texture"], ["brush", "brush", "Brush border"],
    ["energy", "energy", "Spirit energy"], ["smoke", "smoke", "Smoke wisps"],
    ["crimson", "crimson", "Crimson accents"], ["violet", "violet", "Violet accents"],
    ["imageMode", "imageMode", "Image treatment"],
    ["trail", "trail", "Ink trail"], ["dispersion", "dispersion", "Ink dispersion"],
    ["slash", "slash", "Moonless Slash"],
    ["mugetsu", "mugetsu", "Mugetsu Cinematic Sequence"],
  ];

  const slash = {
    enabled: true, duration: 850, energy: 62, intensity: 72, displacement: 20, width: 46, recovery: 100,
  };

  function preset(profile) {
    const values = profiles[profile];
    const group = entries => Object.fromEntries(Object.keys(entries).map(name => [name, {
      enabled: values[name] > 0, intensity: values[name] || 50,
    }]));
    const controls = group(interactions);
    controls.slash = { ...slash, enabled: profile !== "Silent" };
    if (profile === "Awakened") {
      Object.assign(controls.slash, { energy: 95, intensity: 100, displacement: 29, width: 66 });
    }
    controls.mugetsu = {
      ...controls.slash, enabled: false, duration: 700, callout: 1000, collapse: 100,
      displacement: 24, width: 48, shake: false,
    };
    return { profile, effects: group(effects), interactions: controls, imageMode: "original" };
  }

  function normalize(value) {
    if (typeof value?.profile === "string" && Object.hasOwn(profiles, value.profile)) return preset(value.profile);
    const result = preset(defaultProfile);
    if (value?.profile !== "Custom") return result;
    result.profile = "Custom";
    if (Object.hasOwn(choices.imageMode[1], value.imageMode)) result.imageMode = value.imageMode;
    for (const group of ["effects", "interactions"]) {
      for (const [name, setting] of Object.entries(result[group])) {
        const saved = value[group]?.[name];
        if (typeof saved?.enabled === "boolean") setting.enabled = saved.enabled;
        if (name === "mugetsu" && typeof saved?.shake === "boolean") setting.shake = saved.shake;
        const fields = group === "effects" ? { intensity: ["", 0, 100] } : interactions[name].controls;
        for (const [field, [, min, max]] of Object.entries(fields)) {
          if (Number.isFinite(saved?.[field])) setting[field] = Math.min(max, Math.max(min, Math.round(saved[field])));
        }
      }
    }
    return result;
  }

  globalThis.moonlessSettings = { defaultProfile, effects, interactions, choices, profiles, previews, options: {}, preset, normalize };
})();
