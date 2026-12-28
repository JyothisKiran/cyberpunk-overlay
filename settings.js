(() => {
  const defaultProfile = "Overdrive";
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
  const interactions = {
    trail: {
      label: "Cursor trail",
      controls: {
        intensity: ["Intensity", 0, 100, "%"],
        length: ["Trail length", 100, 500, " ms"],
        speed: ["Colour speed", 20, 200, "%"],
      },
    },
    ripple: {
      label: "DOM ripple",
      controls: {
        intensity: ["Displacement", 0, 100, "%"],
        duration: ["Duration", 600, 1000, " ms"],
        width: ["Wavefront width", 36, 84, " px"],
        fringe: ["Chromatic fringe", 0, 100, "%"],
      },
    },
  };

  function interactionPreset(profile) {
    const subtle = profile !== "Overdrive";
    const enabled = profile !== "Minimal";
    return {
      trail: { enabled, intensity: subtle ? 40 : 85, length: subtle ? 180 : 300, speed: subtle ? 65 : 110 },
      ripple: { enabled, intensity: subtle ? 45 : 90, duration: subtle ? 720 : 840, width: 56, fringe: subtle ? 30 : 70 },
    };
  }
  function preset(profile) {
    const values = profiles[profile];
    return {
      profile, interactions: interactionPreset(profile), effects: Object.fromEntries(Object.keys(effects).map((name, i) =>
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
    // Older Custom profiles have no interaction settings. Fill in only the missing fields.
    result.interactions = defaults.interactions;
    for (const [name, { controls }] of Object.entries(interactions)) {
      const saved = value.interactions?.[name];
      const current = result.interactions[name];
      current.enabled = enabled(saved?.enabled, current.enabled);
      for (const [field, [, min, max]] of Object.entries(controls)) {
        current[field] = number(saved?.[field], min, max, current[field]);
      }
    }
    return result;
  }
  const interval = frequency => [Math.round(30000 - 22000 * frequency / 100),
    Math.round(55000 - 40000 * frequency / 100)];
  const options = {
    frequency: ["Ambient frequency", 0, 100], duration: ["Glitch duration", 180, 420],
    activation: ["Activation animation"], hud: ["Floating HUD"], ambient: ["Ambient animations"],
  };
  const previews = [
    ["chromatic", "drift", "Chromatic aberration"], ["fracture", "tear", "Fractured displacement"],
    ["signal", "wave", "Signal distortion"], ["pixels", "corruption", "Pixel corruption"],
    ["combined", "combined", "Combined glitch"], ["activation", "activation", "Full activation"],
    ["ripple", "ripple", "DOM ripple"],
  ];
  globalThis.cyberpunkSettings = {
    defaultProfile, effects, profiles, interactions, options, previews, preset, normalize, interval,
  };
})();
