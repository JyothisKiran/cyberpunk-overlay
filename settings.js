(() => {
  const key = "preferences";
  const effects = {
    chromatic: "Chromatic aberration", fracture: "Fractured displacement",
    scanlines: "CRT scanlines", signal: "Signal distortion", pixels: "Pixel corruption",
    glow: "Neon glow", scanner: "Scanner beam",
  };
  const profiles = {
    Minimal: [25, 0, 40, 0, 0, 35, 0, 20, 220, false, true, false],
    Balanced: [58, 57, 76, 52, 66, 80, 71, 53, 280, true, true, true],
    Overdrive: [100, 100, 100, 100, 100, 100, 100, 100, 320, true, true, true],
  };
  function preset(profile) {
    const values = profiles[profile];
    return {
      profile, effects: Object.fromEntries(Object.keys(effects).map((name, i) =>
        [name, { enabled: values[i] > 0, intensity: values[i] || 50 }])),
      frequency: values[7], duration: values[8], activation: values[9], hud: values[10], ambient: values[11],
    };
  }
  function number(value, min, max, fallback) {
    return Number.isFinite(value) ? Math.round(Math.min(max, Math.max(min, value))) : fallback;
  }
  function normalize(value) {
    const profile = value?.profile;
    if (typeof profile === "string" && Object.hasOwn(profiles, profile)) return preset(profile);
    const defaults = preset("Overdrive");
    if (profile !== "Custom") return defaults;
    const enabled = (value, fallback) => typeof value === "boolean" ? value : fallback;
    const result = { profile };
    result.effects = Object.fromEntries(Object.entries(defaults.effects).map(([name, fallback]) => {
      const item = value.effects?.[name];
      return [name, { enabled: enabled(item?.enabled, fallback.enabled),
        intensity: number(item?.intensity, 0, 100, fallback.intensity) }];
    }));
    result.frequency = number(value.frequency, 0, 100, defaults.frequency);
    result.duration = number(value.duration, 180, 420, defaults.duration);
    for (const name of ["activation", "hud", "ambient"]) result[name] = enabled(value[name], defaults[name]);
    return result;
  }
  const interval = frequency => [Math.round(30000 - 22000 * frequency / 100),
    Math.round(55000 - 40000 * frequency / 100)];
  globalThis.cyberpunkSettings = { key, effects, profiles, preset, normalize, interval };
})();
