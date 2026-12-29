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
  const interactions = {
    trail: { label: "Ink trail", controls: { intensity: ["Flow", 0, 100, "%"] } },
    dispersion: { label: "Ink click", controls: { intensity: ["Spread", 0, 100, "%"] } },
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
  ];

  function preset(profile) {
    const values = profiles[profile];
    const group = entries => Object.fromEntries(Object.keys(entries).map(name => [name, {
      enabled: values[name] > 0, intensity: values[name] || 50,
    }]));
    return { profile, effects: group(effects), interactions: group(interactions), imageMode: "original" };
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
        if (Number.isFinite(saved?.intensity)) setting.intensity = Math.min(100, Math.max(0, Math.round(saved.intensity)));
      }
    }
    return result;
  }

  // Reserved for the v1.3.3 renderer. The hold contract stays outside the
  // public controls and stored preferences while no slash renderer exists.
  const slash = { enabled: false, duration: 650, tolerance: 6 };
  globalThis.moonlessSettings = { defaultProfile, effects, interactions, choices, profiles, previews, options: {}, preset, normalize, slash };
})();
